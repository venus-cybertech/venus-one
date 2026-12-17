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

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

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
      return json({ error: 'Unauthorized' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const userId = userData.user.id;
    const body = await req.json();
    const action = String(body.action ?? '');

    // Auto-expire past-due active memberships for this customer
    const nowIso = new Date().toISOString();
    await admin
      .from('customer_memberships')
      .update({ status: 'expired', updated_at: nowIso })
      .eq('customer_id', userId)
      .eq('status', 'active')
      .lt('expires_at', nowIso);

    if (action === 'get_my_membership_state') {
      const [planRes, memRes, payRes, walletRes, txnRes] = await Promise.all([
        admin.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
        admin
          .from('customer_memberships')
          .select('*')
          .eq('customer_id', userId)
          .order('created_at', { ascending: false }),
        admin
          .from('membership_payments')
          .select('*')
          .eq('customer_id', userId)
          .order('created_at', { ascending: false }),
        admin.from('membership_wallets').select('*').eq('customer_id', userId).maybeSingle(),
        admin
          .from('wallet_transactions')
          .select('*')
          .eq('customer_id', userId)
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      const memberships = memRes.data ?? [];
      const activeMembership =
        memberships.find(
          (m) => m.status === 'active' && m.expires_at && new Date(m.expires_at).getTime() >= Date.now()
        ) ?? null;

      return json({
        plan: planRes.data ?? null,
        activeMembership,
        memberships,
        membershipPayments: payRes.data ?? [],
        wallet: walletRes.data ?? {
          customer_id: userId,
          token_balance: 0,
          total_credited: 0,
          total_debited: 0,
          updated_at: nowIso,
        },
        walletTransactions: txnRes.data ?? [],
      });
    }

    if (action === 'initiate_membership_purchase') {
      const paymentMode = ['online', 'upi', 'cash'].includes(String(body.payment_mode))
        ? String(body.payment_mode)
        : 'online';
      const upiReference = body.upi_reference ? String(body.upi_reference).trim().slice(0, 120) : null;
      const notes = body.notes ? String(body.notes).trim().slice(0, 400) : null;

      if ((paymentMode === 'upi' || paymentMode === 'online') && upiReference && upiReference.length < 6) {
        return json({ error: 'Please enter a valid UPI / Transaction reference (min 6 characters).' }, 400);
      }

      const { data: plan, error: planErr } = await admin
        .from('membership_plan_config')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (planErr || !plan || plan.is_active === false) {
        return json({ error: 'Annual Membership plan is currently unavailable.' }, 400);
      }

      // Check for an already-pending membership payment request to prevent duplicate requests
      const { data: existingPending } = await admin
        .from('membership_payments')
        .select('*')
        .eq('customer_id', userId)
        .eq('payment_status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingPending) {
        return json(
          {
            error:
              'You already have a pending membership payment awaiting verification. Tokens will be credited automatically once verified.',
          },
          409
        );
      }

      const { data: priorMem } = await admin
        .from('customer_memberships')
        .select('id, status')
        .eq('customer_id', userId)
        .in('status', ['active', 'expired'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const paymentType = priorMem ? 'renewal' : 'purchase';
      const membershipNumber = `VNS-MEM-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

      // Create pending_payment membership (NEVER active until payment verified!)
      const { data: createdMem, error: memErr } = await admin
        .from('customer_memberships')
        .insert({
          customer_id: userId,
          membership_number: membershipNumber,
          plan_id: 1,
          status: 'pending_payment',
          purchase_price: Number(plan.price),
          discount_percent: Number(plan.service_discount_percent),
          renewed_from_id: priorMem?.id ?? null,
          priority_support: Boolean(plan.priority_support_enabled),
        })
        .select('*')
        .single();

      if (memErr || !createdMem) {
        return json({ error: memErr?.message ?? 'Failed to initiate membership request.' }, 400);
      }

      // Create pending payment record with tokens_credited = 0 (NEVER credit before verified payment!)
      const { data: createdPay, error: payErr } = await admin
        .from('membership_payments')
        .insert({
          membership_id: createdMem.id,
          customer_id: userId,
          payment_type: paymentType,
          amount: Number(plan.price),
          payment_mode: paymentMode,
          payment_status: 'pending',
          upi_reference: upiReference,
          tokens_credited: 0,
          notes:
            notes ||
            (paymentMode === 'cash'
              ? 'Customer requested cash / counter payment for Annual Membership.'
              : 'Customer submitted online/UPI membership payment request awaiting verification.'),
        })
        .select('*')
        .single();

      if (payErr || !createdPay) {
        await admin.from('customer_memberships').delete().eq('id', createdMem.id);
        return json({ error: payErr?.message ?? 'Failed to record pending membership payment.' }, 400);
      }

      await admin.from('audit_logs').insert({
        actor_id: userId,
        action: 'customer_initiated_membership_payment',
        entity_type: 'membership_payments',
        entity_id: createdPay.id,
        metadata: {
          membership_id: createdMem.id,
          payment_type: paymentType,
          payment_mode: paymentMode,
          amount: plan.price,
          upi_reference: upiReference,
        },
      });

      return json({ membership: createdMem, payment: createdPay, plan }, 201);
    }

    if (action === 'preview_service_pricing') {
      const serviceIds: string[] = Array.isArray(body.service_ids) ? body.service_ids.map(String) : [];
      const offerId = body.offer_id ? String(body.offer_id).trim() : null;
      const couponCode = body.coupon_code ? String(body.coupon_code).trim().toUpperCase() : null;
      const urgentRequested = Boolean(body.urgent_requested);
      const useTokens = Boolean(body.use_tokens);
      const requestedTokenAmount =
        body.requested_token_amount !== undefined && body.requested_token_amount !== null
          ? Math.max(0, Number(body.requested_token_amount))
          : null;

      if (serviceIds.length === 0) {
        return json({ error: 'service_ids required.' }, 400);
      }

      const [svcRes, planRes, activeMemRes, walletRes] = await Promise.all([
        admin.from('services').select('*').in('id', serviceIds),
        admin.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
        admin
          .from('customer_memberships')
          .select('*')
          .eq('customer_id', userId)
          .eq('status', 'active')
          .gte('expires_at', nowIso)
          .order('expires_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin.from('membership_wallets').select('token_balance').eq('customer_id', userId).maybeSingle(),
      ]);

      const svcRows = svcRes.data ?? [];
      if (svcRows.length === 0) {
        return json({ error: 'No matching services found.' }, 404);
      }

      let originalPrice = 0;
      let govtFeeTotal = 0;
      let serviceChargeTotal = 0;
      let eligibleServiceChargeTotal = 0;
      let urgentChargeTotal = 0;
      let anyMembershipDiscountEligible = false;
      let allTokenRedemptionEligible = true;

      for (const s of svcRows) {
        const fee = Number(s.service_fee ?? s.fee ?? s.price ?? 0);
        const govt = Number(s.govt_fee ?? 0);
        const svcCharge = Number(s.service_charge ?? 0) > 0 ? Number(s.service_charge) : Math.max(0, fee - govt);
        const urgent = urgentRequested ? Number(s.urgent_charge ?? 0) : 0;

        originalPrice += fee + urgent;
        govtFeeTotal += govt;
        serviceChargeTotal += svcCharge;
        urgentChargeTotal += urgent;

        if (s.membership_discount_eligible !== false) {
          anyMembershipDiscountEligible = true;
          eligibleServiceChargeTotal += svcCharge;
        }
        if (s.token_redemption_eligible === false) {
          allTokenRedemptionEligible = false;
        }
      }

      let offerDiscount = 0;
      const now = new Date();
      if (offerId) {
        const { data: offer } = await admin.from('offers').select('*').eq('id', offerId).maybeSingle();
        if (offer && offer.status === 'published' && new Date(offer.expiry_date) >= now && new Date(offer.start_date) <= now) {
          if (offer.offer_type === 'combo' && offer.combo_price !== null) {
            offerDiscount = Math.max(0, originalPrice - urgentChargeTotal - Number(offer.combo_price));
          } else {
            offerDiscount =
              offer.discount_type === 'percentage'
                ? (originalPrice * Number(offer.discount_value)) / 100
                : Number(offer.discount_value);
            if (offer.max_discount !== null) {
              offerDiscount = Math.min(offerDiscount, Number(offer.max_discount));
            }
          }
        }
      }

      if (couponCode) {
        const { data: coupon } = await admin
          .from('offer_coupons')
          .select('*')
          .eq('coupon_code', couponCode)
          .maybeSingle();
        if (coupon && coupon.is_active && new Date(coupon.expiry_date) >= now && new Date(coupon.start_date) <= now) {
          let cDisc =
            coupon.discount_type === 'percentage'
              ? (originalPrice * Number(coupon.discount_value)) / 100
              : Number(coupon.discount_value);
          if (coupon.max_discount !== null) {
            cDisc = Math.min(cDisc, Number(coupon.max_discount));
          }
          offerDiscount = Math.max(offerDiscount, cDisc);
        }
      }

      offerDiscount = Math.min(originalPrice, Math.max(0, Math.round(offerDiscount)));

      const activeMem = activeMemRes.data;
      const plan = planRes.data;
      const membershipActive = Boolean(activeMem);
      const discountPercent = membershipActive
        ? Number(activeMem?.discount_percent ?? plan?.service_discount_percent ?? 10)
        : 0;

      let membershipDiscount = 0;
      if (membershipActive && anyMembershipDiscountEligible && discountPercent > 0) {
        // Strictly apply % discount ONLY on eligible Venus service charges (excluding govt & urgent fees)
        const rawMemDisc = Math.round((eligibleServiceChargeTotal * discountPercent) / 100);
        const maxBeforeGovt = Math.max(0, originalPrice - offerDiscount - govtFeeTotal);
        membershipDiscount = Math.min(rawMemDisc, maxBeforeGovt);
      }

      const afterDiscounts = Math.max(0, originalPrice - offerDiscount - membershipDiscount);
      const walletBal = Math.max(0, Number(walletRes.data?.token_balance ?? 0));
      const maxTokensUsable = allTokenRedemptionEligible ? Math.min(walletBal, afterDiscounts) : 0;

      let tokensUsed = 0;
      if (useTokens && maxTokensUsable > 0) {
        tokensUsed =
          requestedTokenAmount !== null
            ? Math.min(maxTokensUsable, Math.round(requestedTokenAmount * 100) / 100)
            : maxTokensUsable;
      }

      return json({
        breakdown: {
          original_price: originalPrice,
          govt_fee: govtFeeTotal,
          service_charge: serviceChargeTotal,
          urgent_charge: urgentChargeTotal,
          offer_discount: offerDiscount,
          membership_discount: membershipDiscount,
          membership_discount_percent: discountPercent,
          membership_discount_eligible: anyMembershipDiscountEligible,
          membership_active: membershipActive,
          token_redemption_eligible: allTokenRedemptionEligible,
          max_tokens_usable: maxTokensUsable,
          tokens_used: tokensUsed,
          final_payable_amount: Math.max(0, Math.round((afterDiscounts - tokensUsed) * 100) / 100),
        },
      });
    }

    return json({ error: 'Unknown membership action.' }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected server error.' }, 500);
  }
});
