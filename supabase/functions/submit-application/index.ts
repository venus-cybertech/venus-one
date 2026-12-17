import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = Deno.env.get('ALLOWED_ORIGIN');
  const requestOrigin = req.headers.get('Origin');
  const allowOrigin = configuredOrigin || requestOrigin || 'https://bufogcathoyabdpoghbm.supabase.co';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const serviceId = String(body.service_id ?? '').trim();
    const comboOfferId = body.offer_id ? String(body.offer_id).trim() : null;
    const couponCode = body.coupon_code ? String(body.coupon_code).trim().toUpperCase() : null;
    const applyingFor = body.applying_for === 'someone_else' ? 'someone_else' : 'self';
    const applicantRelationship = body.applicant_relationship
      ? String(body.applicant_relationship).trim()
      : null;
    const paymentPreference = body.payment_preference === 'pay_now' ? 'pay_now' : 'pay_later';
    const useTokens = Boolean(body.use_tokens);
    const requestedTokenAmount =
      body.requested_token_amount !== undefined && body.requested_token_amount !== null
        ? Math.max(0, Number(body.requested_token_amount))
        : null;
    const formData = body.form_data ?? {};
    const uploadedDocuments = Array.isArray(body.documents) ? body.documents : [];

    if (!serviceId && !comboOfferId) {
      return new Response(JSON.stringify({ error: 'Service or combo selection is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const now = new Date();
    const nowIso = now.toISOString();

    // Auto-expire past-due active memberships before pricing checks
    await admin
      .from('customer_memberships')
      .update({ status: 'expired', updated_at: nowIso })
      .eq('customer_id', userData.user.id)
      .eq('status', 'active')
      .lt('expires_at', nowIso);

    const [{ data: activeMembership }, { data: planConfig }, { data: walletRow }] = await Promise.all([
      admin
        .from('customer_memberships')
        .select('*')
        .eq('customer_id', userData.user.id)
        .eq('status', 'active')
        .gte('expires_at', nowIso)
        .order('expires_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
      admin.from('membership_wallets').select('*').eq('customer_id', userData.user.id).maybeSingle(),
    ]);

    let primaryServiceId = serviceId;
    let originalFee = 0;
    let govtFeeSnap = 0;
    let serviceChargeSnap = 0;
    let urgentChargeSnap = 0;
    let eligibleServiceChargeTotal = 0;
    let anyMembershipDiscountEligible = false;
    let allTokenRedemptionEligible = true;

    if (serviceId) {
      const { data: service, error: serviceErr } = await admin
        .from('services')
        .select('*')
        .eq('id', serviceId)
        .maybeSingle();

      if (serviceErr || !service) {
        return new Response(JSON.stringify({ error: 'Selected service not found.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      originalFee = Number(service.service_fee ?? service.fee ?? service.price ?? 0);
      govtFeeSnap = Number(service.govt_fee ?? 0);
      serviceChargeSnap =
        Number(service.service_charge ?? 0) > 0
          ? Number(service.service_charge)
          : Math.max(0, originalFee - govtFeeSnap);
      urgentChargeSnap = Number(service.urgent_charge ?? 0);
      if (service.membership_discount_eligible !== false) {
        anyMembershipDiscountEligible = true;
        eligibleServiceChargeTotal = serviceChargeSnap;
      }
      if (service.token_redemption_eligible === false) {
        allTokenRedemptionEligible = false;
      }
    }

    // Authoritative server-side Offer / Coupon validation (NEVER trust frontend discount values)
    let discountAmount = 0;
    let validatedOfferId: string | null = null;
    let validatedCouponId: string | null = null;

    if (comboOfferId) {
      const { data: offer } = await admin
        .from('offers')
        .select(
          '*, offer_services(service_id, services(id, service_fee, fee, price, govt_fee, service_charge, membership_discount_eligible, token_redemption_eligible))'
        )
        .eq('id', comboOfferId)
        .maybeSingle();

      if (
        !offer ||
        offer.status !== 'published' ||
        new Date(offer.expiry_date) < now ||
        new Date(offer.start_date) > now
      ) {
        return new Response(JSON.stringify({ error: 'Selected offer is expired or inactive.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (offer.usage_limit !== null && offer.used_count >= offer.usage_limit) {
        return new Response(JSON.stringify({ error: 'Offer usage limit reached.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const isMembersOnly =
        Boolean(offer.members_only) ||
        Boolean((offer.eligibility_rules as Record<string, unknown> | null)?.members_only);
      if (isMembersOnly && !activeMembership) {
        return new Response(
          JSON.stringify({
            error: 'This exclusive offer requires an active VENUS ONE Annual Membership.',
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const linked = (offer.offer_services ?? []) as Array<{
        service_id: string;
        services: {
          id: string;
          service_fee?: number;
          fee?: number;
          price?: number;
          govt_fee?: number;
          service_charge?: number;
          membership_discount_eligible?: boolean;
          token_redemption_eligible?: boolean;
        } | null;
      }>;

      if (offer.offer_type === 'combo' && linked.length > 0) {
        primaryServiceId = primaryServiceId || linked[0].service_id;
        originalFee = 0;
        govtFeeSnap = 0;
        serviceChargeSnap = 0;
        eligibleServiceChargeTotal = 0;
        anyMembershipDiscountEligible = false;
        allTokenRedemptionEligible = true;

        for (const item of linked) {
          const s = item.services;
          if (!s) continue;
          const fee = Number(s.service_fee ?? s.fee ?? s.price ?? 0);
          const govt = Number(s.govt_fee ?? 0);
          const sc = Number(s.service_charge ?? 0) > 0 ? Number(s.service_charge) : Math.max(0, fee - govt);
          originalFee += fee;
          govtFeeSnap += govt;
          serviceChargeSnap += sc;
          if (s.membership_discount_eligible !== false) {
            anyMembershipDiscountEligible = true;
            eligibleServiceChargeTotal += sc;
          }
          if (s.token_redemption_eligible === false) {
            allTokenRedemptionEligible = false;
          }
        }

        const comboPrice = Number(offer.combo_price ?? originalFee);
        discountAmount = Math.max(0, originalFee - comboPrice);
      } else {
        discountAmount =
          offer.discount_type === 'percentage'
            ? (originalFee * Number(offer.discount_value)) / 100
            : Number(offer.discount_value);
        if (offer.max_discount !== null && discountAmount > Number(offer.max_discount)) {
          discountAmount = Number(offer.max_discount);
        }
      }
      validatedOfferId = offer.id;
    }

    if (couponCode) {
      const { data: coupon } = await admin
        .from('offer_coupons')
        .select('*')
        .eq('coupon_code', couponCode)
        .maybeSingle();

      if (
        !coupon ||
        !coupon.is_active ||
        new Date(coupon.expiry_date) < now ||
        new Date(coupon.start_date) > now
      ) {
        return new Response(JSON.stringify({ error: 'Coupon code is invalid or expired.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
        return new Response(JSON.stringify({ error: 'Coupon usage limit reached.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      let couponDiscount =
        coupon.discount_type === 'percentage'
          ? (originalFee * Number(coupon.discount_value)) / 100
          : Number(coupon.discount_value);
      if (coupon.max_discount !== null && couponDiscount > Number(coupon.max_discount)) {
        couponDiscount = Number(coupon.max_discount);
      }
      discountAmount = Math.max(discountAmount, couponDiscount);
      validatedCouponId = coupon.id;
    }

    discountAmount = Math.min(originalFee, Math.max(0, Math.round(discountAmount * 100) / 100));

    // Membership 10% Discount (ONLY active & unexpired, ONLY on eligible service charges, Govt fees strictly excluded)
    let membershipDiscountAmount = 0;
    if (activeMembership && anyMembershipDiscountEligible) {
      const pct = Number(activeMembership.discount_percent ?? planConfig?.service_discount_percent ?? 10);
      if (pct > 0) {
        const rawMemDisc = Math.round((eligibleServiceChargeTotal * pct) / 100);
        const maxAllowedAfterGovt = Math.max(0, originalFee - discountAmount - govtFeeSnap);
        membershipDiscountAmount = Math.min(rawMemDisc, maxAllowedAfterGovt);
      }
    }

    const amountAfterDiscounts = Math.max(
      0,
      Math.round((originalFee - discountAmount - membershipDiscountAmount) * 100) / 100
    );

    // Token Wallet Usage (Atomic check + debit after application insert; never negative)
    let tokensUsed = 0;
    if (useTokens) {
      if (!allTokenRedemptionEligible) {
        return new Response(
          JSON.stringify({ error: 'Token Wallet cannot be redeemed on this selected service.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const availableTokens = Math.max(0, Number(walletRow?.token_balance ?? 0));
      const maxUsable = Math.min(availableTokens, amountAfterDiscounts);
      tokensUsed =
        requestedTokenAmount !== null
          ? Math.min(maxUsable, Math.round(requestedTokenAmount * 100) / 100)
          : maxUsable;
    }

    const finalPayable = Math.max(0, Math.round((amountAfterDiscounts - tokensUsed) * 100) / 100);

    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    const applicationNumber = `VNS-${now.getFullYear()}-${randomSuffix}`;

    const { data: createdApp, error: appErr } = await admin
      .from('applications')
      .insert({
        application_number: applicationNumber,
        customer_id: userData.user.id,
        service_id: primaryServiceId,
        status: 'pending',
        processing_stage: 'submitted',
        form_data: formData,
        service_fee: originalFee,
        govt_fee_snapshot: govtFeeSnap,
        service_charge_snapshot: serviceChargeSnap,
        urgent_charge_snapshot: urgentChargeSnap,
        applied_offer_id: validatedOfferId,
        applied_coupon_id: validatedCouponId,
        discount_amount: discountAmount,
        membership_id: activeMembership?.id ?? null,
        membership_discount_amount: membershipDiscountAmount,
        tokens_used: tokensUsed,
        final_payable_amount: finalPayable,
        applying_for: applyingFor,
        applicant_relationship: applicantRelationship,
        payment_preference: paymentPreference,
      })
      .select('*')
      .single();

    if (appErr || !createdApp) {
      return new Response(
        JSON.stringify({ error: appErr?.message ?? 'Failed to save application.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Atomically lock & debit Token Wallet if tokensUsed > 0; rollback application if debit fails
    if (tokensUsed > 0) {
      const { error: debitErr } = await admin.rpc('debit_membership_wallet_tx', {
        p_customer_id: userData.user.id,
        p_amount: tokensUsed,
        p_application_id: createdApp.id,
        p_membership_id: activeMembership?.id ?? null,
        p_description: `Token Wallet used for ${applicationNumber}`,
        p_reference_code: applicationNumber,
        p_actor_id: userData.user.id,
      });

      if (debitErr) {
        await admin.from('applications').delete().eq('id', createdApp.id);
        return new Response(
          JSON.stringify({
            error: debitErr.message || 'Token Wallet deduction failed due to insufficient balance.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    if (validatedOfferId || validatedCouponId) {
      await admin.from('offer_redemptions').insert({
        offer_id: validatedOfferId,
        coupon_id: validatedCouponId,
        application_id: createdApp.id,
        customer_id: userData.user.id,
        original_amount: originalFee,
        discount_amount: discountAmount,
        final_amount: amountAfterDiscounts,
        status: 'applied',
      });

      if (validatedOfferId) {
        const { data: curOffer } = await admin
          .from('offers')
          .select('used_count')
          .eq('id', validatedOfferId)
          .single();
        await admin
          .from('offers')
          .update({ used_count: (curOffer?.used_count ?? 0) + 1 })
          .eq('id', validatedOfferId);
      }
      if (validatedCouponId) {
        const { data: curCoupon } = await admin
          .from('offer_coupons')
          .select('used_count')
          .eq('id', validatedCouponId)
          .single();
        await admin
          .from('offer_coupons')
          .update({ used_count: (curCoupon?.used_count ?? 0) + 1 })
          .eq('id', validatedCouponId);
      }
    }

    const fullyPaidByTokens = tokensUsed > 0 && finalPayable === 0;
    await admin.from('payments').insert({
      application_id: createdApp.id,
      customer_id: userData.user.id,
      service_fee: amountAfterDiscounts,
      amount_paid: tokensUsed,
      tokens_used: tokensUsed,
      balance_due: finalPayable,
      payment_status: fullyPaidByTokens ? 'paid' : 'pending',
      transaction_reference: tokensUsed > 0 ? `TOK-${applicationNumber}` : null,
      payment_method: fullyPaidByTokens
        ? 'Membership Token Wallet'
        : paymentPreference === 'pay_now'
        ? tokensUsed > 0
          ? 'Token Wallet + Online Payment (Pending Verification)'
          : 'Online Payment (Pending Verification)'
        : tokensUsed > 0
        ? 'Token Wallet + Pay Later (Cash / Offline)'
        : 'Pay Later (Cash / Offline)',
      payment_preference: paymentPreference,
      paid_at: fullyPaidByTokens ? nowIso : null,
    });

    if (uploadedDocuments.length > 0) {
      const docRows: Array<Record<string, unknown>> = [];

      for (const rawDoc of uploadedDocuments) {
        const doc = (rawDoc ?? {}) as Record<string, unknown>;
        const sourceDocId = doc.source_document_id ? String(doc.source_document_id).trim() : null;
        const docKey = doc.doc_key
          ? String(doc.doc_key).trim().slice(0, 80)
          : String(doc.document_name ?? 'document')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '_')
              .replace(/^_+|_+$/g, '')
              .slice(0, 80);

        if (sourceDocId) {
          // Strict backend validation: reused vault document MUST belong to this customer,
          // MUST be verified, reusable, not replacement-requested, and not expired.
          const { data: sourceDoc, error: sourceErr } = await admin
            .from('application_documents')
            .select(
              'id, customer_id, document_name, doc_key, original_filename, storage_path, mime_type, file_size, verification_status, is_reusable, replacement_requested, expires_at, verified_by, verified_at'
            )
            .eq('id', sourceDocId)
            .maybeSingle();

          const isExpired =
            sourceDoc?.expires_at && new Date(String(sourceDoc.expires_at)).getTime() <= now.getTime();

          if (
            sourceErr ||
            !sourceDoc ||
            sourceDoc.customer_id !== userData.user.id ||
            sourceDoc.verification_status !== 'verified' ||
            sourceDoc.is_reusable === false ||
            sourceDoc.replacement_requested === true ||
            isExpired ||
            !sourceDoc.storage_path ||
            String(sourceDoc.storage_path).includes('..')
          ) {
            await admin.from('applications').delete().eq('id', createdApp.id);
            return new Response(
              JSON.stringify({
                error:
                  'One or more reused vault documents are unverified, expired, flagged for replacement, or belong to another account.',
              }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }

          docRows.push({
            application_id: createdApp.id,
            customer_id: userData.user.id,
            document_name: String(doc.document_name ?? sourceDoc.document_name ?? 'Document'),
            doc_key: docKey || sourceDoc.doc_key,
            original_filename: sourceDoc.original_filename ?? null,
            storage_path: sourceDoc.storage_path,
            mime_type: sourceDoc.mime_type,
            file_size: Number(sourceDoc.file_size ?? 0),
            verification_status: 'verified',
            document_category: 'customer_upload',
            source_document_id: sourceDoc.id,
            verified_by: sourceDoc.verified_by ?? null,
            verified_at: sourceDoc.verified_at ?? nowIso,
            expires_at: sourceDoc.expires_at ?? null,
            is_reusable: false,
            uploaded_by: userData.user.id,
          });
        } else {
          const storagePath = String(doc.storage_path ?? '').trim();
          if (
            !storagePath ||
            storagePath.includes('..') ||
            !storagePath.startsWith(`${userData.user.id}/`)
          ) {
            await admin.from('applications').delete().eq('id', createdApp.id);
            return new Response(
              JSON.stringify({ error: 'Invalid uploaded document storage path.' }),
              { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }

          docRows.push({
            application_id: createdApp.id,
            customer_id: userData.user.id,
            document_name: String(doc.document_name ?? 'Document'),
            doc_key: docKey || null,
            original_filename: doc.original_filename
              ? String(doc.original_filename).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)
              : null,
            storage_path: storagePath,
            mime_type: String(doc.mime_type ?? 'application/pdf'),
            file_size: Number(doc.file_size ?? 0),
            verification_status: 'pending',
            document_category: 'customer_upload',
            is_reusable: true,
            uploaded_by: userData.user.id,
          });
        }
      }

      if (docRows.length > 0) {
        await admin.from('application_documents').insert(docRows);
      }
    }

    await admin.from('application_status_history').insert({
      application_id: createdApp.id,
      status: 'pending',
      stage: 'submitted',
      customer_remarks: fullyPaidByTokens
        ? `Application received and settled via ₹${tokensUsed} Token Wallet.`
        : paymentPreference === 'pay_now'
        ? `Application received. Online payment request awaiting verified confirmation.${
            tokensUsed > 0 ? ` (₹${tokensUsed} Token Wallet applied)` : ''
          }`
        : `Application received. Cash / Offline payment selected (Pay Later).${
            tokensUsed > 0 ? ` (₹${tokensUsed} Token Wallet applied)` : ''
          }`,
    });

    await admin.from('notifications').insert({
      user_id: userData.user.id,
      application_id: createdApp.id,
      type: 'application_submitted',
      title: 'Application Submitted',
      message: `Your application ${applicationNumber} has been submitted for verification.${
        tokensUsed > 0 ? ` ₹${tokensUsed} deducted from your Token Wallet.` : ''
      }`,
      is_read: false,
    });

    await admin.from('audit_logs').insert({
      actor_id: userData.user.id,
      action: 'application_submitted',
      entity_type: 'applications',
      entity_id: createdApp.id,
      metadata: {
        application_number: applicationNumber,
        applying_for: applyingFor,
        payment_preference: paymentPreference,
        discount_amount: discountAmount,
        membership_discount_amount: membershipDiscountAmount,
        tokens_used: tokensUsed,
        final_payable: finalPayable,
      },
    });

    return new Response(JSON.stringify({ application: createdApp }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
