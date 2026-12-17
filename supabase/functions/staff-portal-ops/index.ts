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

const VALID_APP_STATUSES = new Set(['pending', 'in_progress', 'action_required', 'completed']);
const VALID_STAGES = new Set([
  'submitted',
  'document_verification',
  'processing',
  'govt_portal_submission',
  'completed',
]);
const VALID_DOC_STATUSES = new Set(['pending', 'verified', 'rejected']);
const PBKDF2_ITERATIONS = 210_000;

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(str: string): Uint8Array {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derivePinHash(pin: string, saltBytes: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return toBase64(new Uint8Array(derivedBits));
}

async function deriveAuthPassword(userId: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId));
  return toBase64(new Uint8Array(sig)) + '!V1';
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
    const authPepper = Deno.env.get('VENUS_AUTH_PEPPER') ?? serviceRoleKey;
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

    const { data: staffProfile } = await admin
      .from('profiles')
      .select('id, role, is_active, full_name, staff_code, permissions')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (
      !staffProfile ||
      staffProfile.role !== 'staff' ||
      staffProfile.is_active === false
    ) {
      return json({ error: 'Forbidden: Active Staff privileges required.' }, 403);
    }

    const staffId = userData.user.id;
    const body = await req.json();
    const action = String(body.action ?? '');

    if (action === 'get_staff_dashboard') {
      const { data: assignedApps } = await admin
        .from('applications')
        .select('*')
        .eq('assigned_staff_id', staffId)
        .order('submitted_at', { ascending: false })
        .limit(200);

      const appList = assignedApps ?? [];
      const appIds = appList.map((a) => a.id);
      const customerIds = [...new Set(appList.map((a) => a.customer_id).filter(Boolean))];

      const [
        customersRes,
        docsRes,
        paymentsRes,
        txnsRes,
        followupsRes,
        attendanceRes,
        commissionsRes,
        categoriesRes,
        servicesRes,
        divisionsRes,
      ] = await Promise.all([
        customerIds.length > 0
          ? admin
              .from('profiles')
              .select('id, full_name, mobile, email, customer_code, city, state')
              .in('id', customerIds)
          : Promise.resolve({ data: [] }),
        appIds.length > 0
          ? admin
              .from('application_documents')
              .select('*')
              .in('application_id', appIds)
              .order('uploaded_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        appIds.length > 0
          ? admin.from('payments').select('*').in('application_id', appIds)
          : Promise.resolve({ data: [] }),
        admin
          .from('payment_transactions')
          .select('*')
          .eq('recorded_by', staffId)
          .order('created_at', { ascending: false })
          .limit(100),
        admin
          .from('staff_followups')
          .select('*')
          .eq('staff_id', staffId)
          .order('due_date', { ascending: true }),
        admin
          .from('staff_attendance')
          .select('*')
          .eq('staff_id', staffId)
          .order('work_date', { ascending: false })
          .limit(120),
        admin
          .from('staff_commissions')
          .select('*')
          .eq('staff_id', staffId)
          .order('created_at', { ascending: false }),
        admin
          .from('service_categories')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        admin
          .from('services')
          .select('*')
          .eq('is_active', true)
          .order('name', { ascending: true }),
        admin
          .from('business_divisions')
          .select('*')
          .eq('is_visible', true)
          .order('sort_order', { ascending: true }),
      ]);

      return json({
        applications: appList,
        customers: customersRes.data ?? [],
        documents: docsRes.data ?? [],
        payments: paymentsRes.data ?? [],
        payment_transactions: txnsRes.data ?? [],
        followups: followupsRes.data ?? [],
        attendance: attendanceRes.data ?? [],
        commissions: commissionsRes.data ?? [],
        categories: categoriesRes.data ?? [],
        services: servicesRes.data ?? [],
        business_divisions: divisionsRes.data ?? [],
      });
    }

    if (action === 'lookup_walkin_customer') {
      const mobileDigits = String(body.mobile ?? '').replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
        return json({ error: 'Enter a valid 10-digit Indian mobile number.' }, 400);
      }
      const mobileE164 = `+91${mobileDigits}`;
      const nowIso = new Date().toISOString();

      let customerId: string | null = null;
      const { data: credRow } = await admin
        .from('customer_pin_credentials')
        .select('user_id')
        .eq('mobile_e164', mobileE164)
        .maybeSingle();

      if (credRow?.user_id) {
        customerId = credRow.user_id;
      } else {
        const { data: profByMobile } = await admin
          .from('profiles')
          .select('id')
          .or(`mobile.eq.${mobileE164},mobile.eq.${mobileDigits}`)
          .eq('role', 'customer')
          .limit(1)
          .maybeSingle();
        if (profByMobile?.id) customerId = profByMobile.id;
      }

      if (!customerId) {
        return json({ customer: null, reusable_documents: [], has_active_membership: false });
      }

      const [{ data: customerRow }, { data: activeMem }, { data: vaultDocs }] = await Promise.all([
        admin
          .from('profiles')
          .select('id, full_name, mobile, email, customer_code, city, state, role')
          .eq('id', customerId)
          .maybeSingle(),
        admin
          .from('customer_memberships')
          .select('id, discount_percent, expires_at')
          .eq('customer_id', customerId)
          .eq('status', 'active')
          .gte('expires_at', nowIso)
          .limit(1)
          .maybeSingle(),
        admin
          .from('application_documents')
          .select('id, document_name, doc_key, original_filename, storage_path, mime_type, file_size, verification_status, expires_at, uploaded_at')
          .eq('customer_id', customerId)
          .eq('verification_status', 'verified')
          .eq('is_reusable', true)
          .eq('replacement_requested', false)
          .order('uploaded_at', { ascending: false })
          .limit(20),
      ]);

      const validVaultDocs = (vaultDocs ?? []).filter(
        (d) => !d.expires_at || new Date(String(d.expires_at)).getTime() > Date.now()
      );

      return json({
        customer: customerRow ?? null,
        reusable_documents: validVaultDocs,
        has_active_membership: Boolean(activeMem),
        membership_discount_percent: Number(activeMem?.discount_percent ?? 0),
      });
    }

    if (action === 'submit_walkin_application') {
      const serviceId = String(body.service_id ?? '').trim();
      const customerName = String(body.customer_name ?? '').trim();
      const mobileDigits = String(body.customer_mobile ?? '').replace(/\D/g, '').slice(-10);
      const customerEmail = body.customer_email
        ? String(body.customer_email).trim().toLowerCase()
        : null;
      const customerCity = body.customer_city ? String(body.customer_city).trim().slice(0, 80) : null;
      const applyingFor = body.applying_for === 'someone_else' ? 'someone_else' : 'self';
      const applicantRelationship = body.applicant_relationship
        ? String(body.applicant_relationship).trim().slice(0, 60)
        : null;
      const urgentRequested = Boolean(body.urgent_requested);
      const formData = (body.form_data && typeof body.form_data === 'object' ? body.form_data : {}) as Record<string, unknown>;
      const paymentMode: 'pay_later' | 'cash' | 'upi' =
        body.payment_mode === 'cash' ? 'cash' : body.payment_mode === 'upi' ? 'upi' : 'pay_later';
      const collectedAmountRaw = Math.max(0, Number(body.collected_amount ?? 0));
      const upiReference = body.upi_reference ? String(body.upi_reference).trim().slice(0, 120) : null;
      const collectionNotes = body.collection_notes ? String(body.collection_notes).trim().slice(0, 400) : null;
      const uploadedDocs = Array.isArray(body.documents) ? body.documents : [];
      const leadId = body.lead_id ? String(body.lead_id).trim() : null;

      if (!serviceId) {
        return json({ error: 'Please select a service first.' }, 400);
      }
      if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
        return json({ error: 'Enter a valid 10-digit Indian mobile number for the walk-in customer.' }, 400);
      }
      if (customerName.length < 2 || customerName.length > 100) {
        return json({ error: 'Customer full name must be 2–100 characters.' }, 400);
      }

      let linkedLead: { id: string; lead_code: string | null } | null = null;
      if (leadId) {
        const { data: leadRow } = await admin
          .from('leads')
          .select('id, lead_code, status, is_archived')
          .eq('id', leadId)
          .maybeSingle();

        if (!leadRow) {
          return json({ error: 'Referenced Lead record was not found.' }, 404);
        }
        if (!leadRow.lead_code) {
          return json({ error: 'Lead ID must be generated before converting a lead to an application.' }, 400);
        }
        linkedLead = { id: leadRow.id, lead_code: leadRow.lead_code };
      }

      const { data: service, error: serviceErr } = await admin
        .from('services')
        .select('*')
        .eq('id', serviceId)
        .maybeSingle();

      if (serviceErr || !service || service.is_active === false) {
        return json({ error: 'Selected service is unavailable or inactive.' }, 404);
      }

      const mobileE164 = `+91${mobileDigits}`;
      const now = new Date();
      const nowIso = now.toISOString();

      // 1. Find existing customer or auto-provision walk-in customer account
      let customerId: string | null = null;
      let generatedPin: string | null = null;

      const { data: existingCred } = await admin
        .from('customer_pin_credentials')
        .select('user_id')
        .eq('mobile_e164', mobileE164)
        .maybeSingle();

      if (existingCred?.user_id) {
        customerId = existingCred.user_id;
      } else {
        const { data: existingProfile } = await admin
          .from('profiles')
          .select('id')
          .or(`mobile.eq.${mobileE164},mobile.eq.${mobileDigits}`)
          .limit(1)
          .maybeSingle();
        if (existingProfile?.id) customerId = existingProfile.id;
      }

      if (!customerId) {
        const internalEmail = `customer.${mobileDigits}@venusone.internal`;
        const initialPassword = toBase64(crypto.getRandomValues(new Uint8Array(32)));
        const { data: createdUser, error: userCreateErr } = await admin.auth.admin.createUser({
          email: internalEmail,
          password: initialPassword,
          email_confirm: true,
          user_metadata: {
            full_name: customerName,
            mobile: mobileE164,
            role: 'customer',
          },
        });

        if (userCreateErr || !createdUser.user) {
          return json(
            { error: userCreateErr?.message ?? 'Could not register walk-in customer account.' },
            400
          );
        }

        customerId = createdUser.user.id;
        const derivedPassword = await deriveAuthPassword(customerId, authPepper);
        await admin.auth.admin.updateUserById(customerId, { password: derivedPassword });

        const randBuf = new Uint32Array(1);
        crypto.getRandomValues(randBuf);
        const tempPin = String(100000 + (randBuf[0] % 900000));
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const pinHash = await derivePinHash(tempPin, saltBytes);
        const pinSalt = toBase64(saltBytes);

        const { error: credErr } = await admin.from('customer_pin_credentials').insert({
          user_id: customerId,
          mobile_e164: mobileE164,
          pin_hash: pinHash,
          pin_salt: pinSalt,
        });

        if (credErr) {
          await admin.auth.admin.deleteUser(customerId);
          return json({ error: 'Could not initialize walk-in customer PIN credentials.' }, 500);
        }

        const customerCode = `VON${mobileDigits.slice(-6)}`;
        const { error: profErr } = await admin.from('profiles').upsert({
          id: customerId,
          full_name: customerName,
          mobile: mobileE164,
          email: customerEmail,
          city: customerCity,
          state: 'Maharashtra',
          role: 'customer',
          account_status: 'approved',
          is_active: true,
          customer_code: customerCode,
        });

        if (profErr) {
          return json({ error: `Customer profile initialization failed: ${profErr.message}` }, 500);
        }
        generatedPin = tempPin;
      }

      const { data: customerProfile } = await admin
        .from('profiles')
        .select('id, full_name, mobile, email, customer_code, city, state')
        .eq('id', customerId)
        .single();

      // 2. Authoritative server-side fee calculation (Staff cannot alter service rates)
      const baseFee = Number(service.service_fee ?? service.fee ?? service.price ?? 0);
      const govtFeeSnap = Number(service.govt_fee ?? 0);
      const thirdPartyFeeSnap = Number(service.third_party_fee ?? 0);
      const urgentChargeSnap = urgentRequested ? Number(service.urgent_charge ?? 0) : 0;
      const serviceChargeSnap =
        Number(service.service_charge ?? 0) > 0
          ? Number(service.service_charge)
          : Math.max(0, baseFee - govtFeeSnap - thirdPartyFeeSnap);
      const originalFee = baseFee + urgentChargeSnap;

      const [{ data: activeMembership }, { data: planConfig }] = await Promise.all([
        admin
          .from('customer_memberships')
          .select('*')
          .eq('customer_id', customerId)
          .eq('status', 'active')
          .gte('expires_at', nowIso)
          .order('expires_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
      ]);

      let membershipDiscountAmount = 0;
      if (activeMembership && service.membership_discount_eligible !== false) {
        const pct = Number(activeMembership.discount_percent ?? planConfig?.service_discount_percent ?? 10);
        if (pct > 0) {
          const rawMemDisc = Math.round((serviceChargeSnap * pct) / 100);
          const maxAllowed = Math.max(0, originalFee - govtFeeSnap - thirdPartyFeeSnap);
          membershipDiscountAmount = Math.min(rawMemDisc, maxAllowed);
        }
      }

      const finalPayable = Math.max(0, Math.round((originalFee - membershipDiscountAmount) * 100) / 100);
      const randomSuffix = Math.floor(100000 + Math.random() * 900000);
      const applicationNumber = `VNS-${now.getFullYear()}-${randomSuffix}`;
      const paymentPreference = paymentMode === 'upi' ? 'pay_now' : 'pay_later';

      const enrichedFormData = {
        ...formData,
        applicant_full_name: String(formData.applicant_full_name ?? '').trim() || customerName,
        mobile_number: String(formData.mobile_number ?? '').trim() || mobileDigits,
        submission_channel: 'staff_walkin',
        walk_in_staff_id: staffId,
        walk_in_staff_name: staffProfile.full_name,
        walk_in_staff_code: staffProfile.staff_code ?? null,
      };

      const { data: createdApp, error: appErr } = await admin
        .from('applications')
        .insert({
          application_number: applicationNumber,
          customer_id: customerId,
          service_id: serviceId,
          service_name: service.name,
          assigned_staff_id: staffId,
          status: 'pending',
          processing_stage: 'submitted',
          form_data: enrichedFormData,
          service_fee: originalFee,
          govt_fee_snapshot: govtFeeSnap,
          third_party_fee_snapshot: thirdPartyFeeSnap,
          service_charge_snapshot: serviceChargeSnap,
          urgent_charge_snapshot: urgentChargeSnap,
          urgent_requested: urgentRequested,
          discount_amount: 0,
          membership_id: activeMembership?.id ?? null,
          membership_discount_amount: membershipDiscountAmount,
          tokens_used: 0,
          final_payable_amount: finalPayable,
          applying_for: applyingFor,
          applicant_relationship: applicantRelationship,
          payment_preference: paymentPreference,
          lead_id: linkedLead?.id ?? null,
          lead_code: linkedLead?.lead_code ?? null,
        })
        .select('*')
        .single();

      if (appErr || !createdApp) {
        return json({ error: appErr?.message ?? 'Failed to submit walk-in application.' }, 500);
      }

      // 3. Payment & optional desk collection
      const collectedAmount =
        paymentMode === 'cash' || paymentMode === 'upi'
          ? collectedAmountRaw > 0
            ? Math.min(finalPayable, collectedAmountRaw)
            : finalPayable
          : 0;

      const isCashPaid = paymentMode === 'cash' && collectedAmount > 0;
      const balanceDue = isCashPaid
        ? Math.max(0, Math.round((finalPayable - collectedAmount) * 100) / 100)
        : finalPayable;

      const { data: paymentRow } = await admin
        .from('payments')
        .insert({
          application_id: createdApp.id,
          customer_id: customerId,
          service_fee: finalPayable,
          amount_paid: isCashPaid ? collectedAmount : 0,
          tokens_used: 0,
          balance_due: balanceDue,
          payment_status: isCashPaid && balanceDue <= 0 ? 'paid' : 'pending',
          payment_mode: paymentMode === 'pay_later' ? null : paymentMode,
          upi_reference: paymentMode === 'upi' ? upiReference : null,
          collected_by: isCashPaid ? staffId : null,
          payment_method:
            paymentMode === 'cash'
              ? 'Walk-In Desk Cash'
              : paymentMode === 'upi'
              ? 'Walk-In UPI (Pending Verification)'
              : 'Pay Later (Cash / Offline)',
          payment_preference: paymentPreference,
          paid_at: isCashPaid && balanceDue <= 0 ? nowIso : null,
        })
        .select('*')
        .single();

      let createdTxn: unknown = null;
      if ((paymentMode === 'cash' || paymentMode === 'upi') && collectedAmount > 0) {
        const { data: txn } = await admin
          .from('payment_transactions')
          .insert({
            payment_id: paymentRow?.id ?? null,
            application_id: createdApp.id,
            customer_id: customerId,
            transaction_type: paymentMode === 'upi' ? 'upi_verification_request' : 'collection',
            payment_mode: paymentMode,
            amount: collectedAmount,
            upi_reference: paymentMode === 'upi' ? upiReference : null,
            verification_status: paymentMode === 'cash' ? 'verified' : 'pending',
            recorded_by: staffId,
            notes: collectionNotes || `Walk-in desk ${paymentMode.toUpperCase()} entry`,
          })
          .select('*')
          .single();
        createdTxn = txn ?? null;
      }

      // 4. Attach optional uploaded or reused vault documents (moved to customer folder for RLS consistency)
      const insertedDocs: unknown[] = [];
      for (const rawDoc of uploadedDocs) {
        const doc = (rawDoc ?? {}) as Record<string, unknown>;
        const sourceDocId = doc.source_document_id ? String(doc.source_document_id).trim() : null;
        const docName = String(doc.document_name ?? 'Document').trim().slice(0, 120);
        const docKey = doc.doc_key
          ? String(doc.doc_key).trim().slice(0, 80)
          : docName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);

        if (sourceDocId) {
          const { data: src } = await admin
            .from('application_documents')
            .select('*')
            .eq('id', sourceDocId)
            .eq('customer_id', customerId)
            .eq('verification_status', 'verified')
            .maybeSingle();

          if (src) {
            const { data: linkedDoc } = await admin
              .from('application_documents')
              .insert({
                application_id: createdApp.id,
                customer_id: customerId,
                document_name: docName || src.document_name,
                doc_key: docKey || src.doc_key,
                original_filename: src.original_filename ?? null,
                storage_path: src.storage_path,
                mime_type: src.mime_type,
                file_size: Number(src.file_size ?? 0),
                verification_status: 'verified',
                document_category: 'staff_upload',
                source_document_id: src.id,
                verified_by: src.verified_by ?? staffId,
                verified_at: src.verified_at ?? nowIso,
                expires_at: src.expires_at ?? null,
                is_reusable: false,
                uploaded_by: staffId,
              })
              .select('*')
              .single();
            if (linkedDoc) insertedDocs.push(linkedDoc);
          }
          continue;
        }

        let storagePath = String(doc.storage_path ?? '').trim();
        if (
          !storagePath ||
          storagePath.includes('..') ||
          (!storagePath.startsWith(`walkin/${staffId}/`) && !storagePath.startsWith(`${customerId}/`))
        ) {
          continue;
        }

        if (storagePath.startsWith(`walkin/${staffId}/`)) {
          const filenamePart = storagePath.split('/').pop() || `${Date.now()}.bin`;
          const targetPath = `${customerId}/walkin/${createdApp.id}-${filenamePart}`;
          const { error: moveErr } = await admin.storage
            .from('customer-documents')
            .move(storagePath, targetPath);
          if (!moveErr) {
            storagePath = targetPath;
          }
        }

        const { data: savedDoc } = await admin
          .from('application_documents')
          .insert({
            application_id: createdApp.id,
            customer_id: customerId,
            document_name: docName,
            doc_key: docKey || null,
            original_filename: doc.original_filename
              ? String(doc.original_filename).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)
              : null,
            storage_path: storagePath,
            mime_type: String(doc.mime_type ?? 'application/pdf'),
            file_size: Number(doc.file_size ?? 0),
            verification_status: 'verified',
            document_category: 'staff_upload',
            verified_by: staffId,
            verified_at: nowIso,
            is_reusable: true,
            uploaded_by: staffId,
          })
          .select('*')
          .single();
        if (savedDoc) insertedDocs.push(savedDoc);
      }

      await Promise.all([
        admin.from('application_status_history').insert({
          application_id: createdApp.id,
          status: 'pending',
          stage: 'submitted',
          customer_remarks: `Walk-in application submitted at desk by ${staffProfile.full_name}.`,
        }),
        admin.from('notifications').insert({
          user_id: customerId,
          application_id: createdApp.id,
          type: 'application_submitted',
          title: `Walk-In Application Submitted (${applicationNumber})`,
          message: `Your application for ${service.name} has been registered at the Venus desk by ${staffProfile.full_name}.`,
          is_read: false,
        }),
        admin.from('audit_logs').insert({
          actor_id: staffId,
          action: 'staff_submitted_walkin_application',
          entity_type: 'applications',
          entity_id: createdApp.id,
          metadata: {
            application_number: applicationNumber,
            customer_id: customerId,
            lead_id: linkedLead?.id ?? null,
            lead_code: linkedLead?.lead_code ?? null,
            new_customer_created: Boolean(generatedPin),
            payment_mode: paymentMode,
            final_payable: finalPayable,
          },
        }),
      ]);

      if (linkedLead) {
        await admin
          .from('leads')
          .update({
            status: 'Converted',
            customer_id: customerId,
            converted_application_id: createdApp.id,
            converted_at: nowIso,
            assigned_executive_id: staffId,
            assigned_executive_name: staffProfile.full_name,
            updated_at: nowIso,
          })
          .eq('id', linkedLead.id);

        await admin.from('lead_activities').insert({
          lead_id: linkedLead.id,
          actor_id: staffId,
          actor_name: staffProfile.full_name,
          actor_role: staffProfile.role,
          action_type: 'lead_converted',
          summary: `Converted to Application ${applicationNumber} (Lead ID ${linkedLead.lead_code})`,
          metadata: {
            application_id: createdApp.id,
            application_number: applicationNumber,
            lead_code: linkedLead.lead_code,
            customer_id: customerId,
          },
        });
      }

      return json(
        {
          application: createdApp,
          customer: customerProfile,
          payment: paymentRow,
          transaction: createdTxn,
          documents: insertedDocs,
          generated_pin: generatedPin,
        },
        201
      );
    }

    // Staff can update ONLY applications assigned to them (and NEVER delete or alter service fee/rate)
    if (action === 'update_assigned_application') {
      const applicationId = String(body.application_id ?? '').trim();
      const nextStatus = String(body.status ?? '').trim();
      const nextStage = String(body.processing_stage ?? '').trim();
      const govtRef = body.government_reference_number
        ? String(body.government_reference_number).trim().slice(0, 120)
        : null;
      const remarks = body.customer_remarks
        ? String(body.customer_remarks).trim().slice(0, 1000)
        : null;

      if (!applicationId || !VALID_APP_STATUSES.has(nextStatus) || !VALID_STAGES.has(nextStage)) {
        return json({ error: 'Invalid application status or stage.' }, 400);
      }

      const { data: existingApp } = await admin
        .from('applications')
        .select('id, assigned_staff_id, customer_id, application_number, service_id, service_name, final_payable_amount, service_fee')
        .eq('id', applicationId)
        .maybeSingle();

      if (!existingApp || existingApp.assigned_staff_id !== staffId) {
        return json({ error: 'Forbidden: Application is not assigned to you.' }, 403);
      }

      const { data: updatedApp, error } = await admin
        .from('applications')
        .update({
          status: nextStatus,
          processing_stage: nextStage,
          government_reference_number: govtRef,
          customer_remarks: remarks,
          updated_at: new Date().toISOString(),
        })
        .eq('id', applicationId)
        .eq('assigned_staff_id', staffId)
        .select('*')
        .single();

      if (error || !updatedApp) {
        return json({ error: error?.message ?? 'Update failed.' }, 400);
      }

      if (nextStatus === 'completed' && existingApp.service_id) {
        const { data: svc } = await admin
          .from('services')
          .select('name, service_fee, staff_commission_type, staff_commission_value')
          .eq('id', existingApp.service_id)
          .maybeSingle();

        if (svc && Number(svc.staff_commission_value ?? 0) > 0) {
          const baseFee = Number(existingApp.final_payable_amount ?? existingApp.service_fee ?? svc.service_fee ?? 0);
          const commVal = Number(svc.staff_commission_value ?? 0);
          const commAmount =
            svc.staff_commission_type === 'percentage'
              ? Math.round(((baseFee * commVal) / 100) * 100) / 100
              : commVal;

          await admin.from('staff_commissions').upsert(
            {
              staff_id: staffId,
              application_id: existingApp.id,
              service_id: existingApp.service_id,
              service_name: existingApp.service_name || svc.name,
              commission_amount: commAmount,
              rule_snapshot: `${svc.staff_commission_type}:${commVal}`,
              payout_status: 'pending',
            },
            { onConflict: 'staff_id,application_id' }
          );
        }
      }

      await admin.from('application_status_history').insert({
        application_id: applicationId,
        status: nextStatus,
        stage: nextStage,
        customer_remarks: remarks,
      });

      await admin.from('notifications').insert({
        user_id: existingApp.customer_id,
        application_id: existingApp.id,
        type: nextStatus === 'action_required' ? 'documents_required' : 'application_processing',
        title: `Update on ${existingApp.application_number}`,
        message:
          remarks ||
          `Application stage updated to ${nextStage.replace(/_/g, ' ')}.`,
        is_read: false,
      });

      await admin.from('audit_logs').insert({
        actor_id: staffId,
        action: 'staff_updated_application',
        entity_type: 'applications',
        entity_id: applicationId,
        metadata: { status: nextStatus, processing_stage: nextStage },
      });

      return json({ application: updatedApp });
    }

    if (action === 'verify_assigned_document') {
      const documentId = String(body.document_id ?? '').trim();
      const nextStatus = String(body.verification_status ?? '').trim();
      const rejectionReason = body.rejection_reason
        ? String(body.rejection_reason).trim().slice(0, 500)
        : null;

      if (!documentId || !VALID_DOC_STATUSES.has(nextStatus)) {
        return json({ error: 'Invalid verification status.' }, 400);
      }

      const { data: docRow } = await admin
        .from('application_documents')
        .select('id, application_id, customer_id, document_name, source_document_id')
        .eq('id', documentId)
        .maybeSingle();

      if (!docRow) return json({ error: 'Document not found.' }, 404);

      const { data: appRow } = docRow.application_id
        ? await admin
            .from('applications')
            .select('assigned_staff_id')
            .eq('id', docRow.application_id)
            .maybeSingle()
        : { data: null };

      if (!appRow || appRow.assigned_staff_id !== staffId) {
        return json({ error: 'Forbidden: Document does not belong to an assigned application.' }, 403);
      }

      const nowIso = new Date().toISOString();
      const isVerified = nextStatus === 'verified';
      const isRejected = nextStatus === 'rejected';

      const { error } = await admin
        .from('application_documents')
        .update({
          verification_status: nextStatus,
          rejection_reason: isRejected ? rejectionReason : null,
          replacement_requested: isRejected,
          verified_by: isVerified ? staffId : null,
          verified_at: isVerified ? nowIso : null,
          is_reusable: isVerified && !docRow.source_document_id,
        })
        .eq('id', documentId);

      if (error) return json({ error: error.message }, 400);

      // If staff requested replacement on a reused vault attachment, flag the source vault record too
      if (isRejected && docRow.source_document_id) {
        await admin
          .from('application_documents')
          .update({
            replacement_requested: true,
            is_reusable: false,
            rejection_reason: rejectionReason,
          })
          .eq('id', docRow.source_document_id)
          .eq('customer_id', docRow.customer_id);
      }

      if (isRejected) {
        await admin.from('notifications').insert({
          user_id: docRow.customer_id,
          application_id: docRow.application_id,
          type: 'document_rejected',
          title: `Replacement Requested: ${docRow.document_name}`,
          message: rejectionReason || 'Please upload a valid, clear replacement document.',
          is_read: false,
        });
      }

      return json({ success: true });
    }

    if (action === 'upload_completed_document') {
      const applicationId = String(body.application_id ?? '').trim();
      const documentName = String(body.document_name ?? '').trim();
      const storagePath = String(body.storage_path ?? '').trim();
      const mimeType = String(body.mime_type ?? 'application/pdf').trim();
      const fileSize = Number(body.file_size ?? 0);
      const originalFilename = body.original_filename
        ? String(body.original_filename).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)
        : null;
      const category =
        body.document_category === 'staff_upload' ? 'staff_upload' : 'completed_output';
      const docKey = body.doc_key
        ? String(body.doc_key).trim().slice(0, 80)
        : documentName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 80);

      if (!applicationId || !documentName || !storagePath || storagePath.includes('..')) {
        return json({ error: 'Invalid document upload details.' }, 400);
      }

      const { data: appRow } = await admin
        .from('applications')
        .select('id, customer_id, assigned_staff_id, application_number')
        .eq('id', applicationId)
        .maybeSingle();

      if (!appRow || appRow.assigned_staff_id !== staffId) {
        return json({ error: 'Forbidden: Application is not assigned to you.' }, 403);
      }

      const nowIso = new Date().toISOString();
      const { data: docRow, error } = await admin
        .from('application_documents')
        .insert({
          application_id: applicationId,
          customer_id: appRow.customer_id,
          document_name: documentName,
          doc_key: docKey || null,
          original_filename: originalFilename,
          storage_path: storagePath,
          mime_type: mimeType,
          file_size: fileSize,
          verification_status: 'verified',
          document_category: category,
          is_reusable: true,
          verified_by: staffId,
          verified_at: nowIso,
          uploaded_by: staffId,
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('notifications').insert({
        user_id: appRow.customer_id,
        application_id: applicationId,
        type: 'application_completed',
        title: `New Document Ready (${appRow.application_number})`,
        message: `${documentName} has been uploaded and saved to your My Documents vault.`,
        is_read: false,
      });

      return json({ document: docRow }, 201);
    }

    if (action === 'record_collection') {
      const applicationId = String(body.application_id ?? '').trim();
      const mode = body.payment_mode === 'upi' ? 'upi' : 'cash';
      const amount = Number(body.amount ?? 0);
      const upiRef = body.upi_reference ? String(body.upi_reference).trim().slice(0, 120) : null;
      const notes = body.notes ? String(body.notes).trim().slice(0, 400) : null;

      if (!applicationId || Number.isNaN(amount) || amount <= 0) {
        return json({ error: 'Valid positive collection amount is required.' }, 400);
      }

      const { data: appRow } = await admin
        .from('applications')
        .select('id, customer_id, assigned_staff_id')
        .eq('id', applicationId)
        .maybeSingle();

      if (!appRow || appRow.assigned_staff_id !== staffId) {
        return json({ error: 'Forbidden: Application is not assigned to you.' }, 403);
      }

      const { data: payRow } = await admin
        .from('payments')
        .select('*')
        .eq('application_id', applicationId)
        .maybeSingle();

      // Staff cash collection updates balance; UPI requests wait for Super Admin verification
      const { data: txn, error: txnErr } = await admin
        .from('payment_transactions')
        .insert({
          payment_id: payRow?.id ?? null,
          application_id: applicationId,
          customer_id: appRow.customer_id,
          transaction_type: mode === 'upi' ? 'upi_verification_request' : 'collection',
          payment_mode: mode,
          amount,
          upi_reference: upiRef,
          verification_status: mode === 'cash' ? 'verified' : 'pending',
          recorded_by: staffId,
          notes,
        })
        .select('*')
        .single();

      if (txnErr) return json({ error: txnErr.message }, 400);

      if (mode === 'cash' && payRow) {
        const nextPaid = Number(payRow.amount_paid ?? 0) + amount;
        const fee = Number(payRow.service_fee ?? 0);
        const balanceDue = Math.max(0, Math.round((fee - nextPaid) * 100) / 100);
        await admin
          .from('payments')
          .update({
            amount_paid: nextPaid,
            balance_due: balanceDue,
            payment_status: balanceDue <= 0 ? 'paid' : 'pending',
            payment_mode: 'cash',
            collected_by: staffId,
            paid_at: balanceDue <= 0 ? new Date().toISOString() : payRow.paid_at,
          })
          .eq('id', payRow.id);
      }

      await admin.from('audit_logs').insert({
        actor_id: staffId,
        action: mode === 'upi' ? 'staff_upi_verification_requested' : 'staff_recorded_cash_collection',
        entity_type: 'payment_transactions',
        entity_id: txn.id,
        metadata: { application_id: applicationId, amount, mode },
      });

      return json({ transaction: txn }, 201);
    }

    if (action === 'upsert_followup') {
      const f = body.followup ?? {};
      const title = String(f.title ?? '').trim();
      if (!title) return json({ error: 'Follow-up title is required.' }, 400);

      const { data, error } = await admin
        .from('staff_followups')
        .upsert({
          id: f.id || undefined,
          staff_id: staffId,
          application_id: f.application_id || null,
          customer_id: f.customer_id || null,
          title,
          notes: f.notes ? String(f.notes) : null,
          due_date: f.due_date || new Date().toISOString().slice(0, 10),
          priority: ['low', 'medium', 'high'].includes(String(f.priority)) ? String(f.priority) : 'medium',
          status: f.status === 'completed' ? 'completed' : 'pending',
          completed_at: f.status === 'completed' ? new Date().toISOString() : null,
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ followup: data });
    }

    if (action === 'attendance_action') {
      const workDate = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      const type = body.type === 'check_out' ? 'check_out' : 'check_in';

      const { data: existingRow } = await admin
        .from('staff_attendance')
        .select('*')
        .eq('staff_id', staffId)
        .eq('work_date', workDate)
        .maybeSingle();

      if (type === 'check_in') {
        if (existingRow) {
          // Keep the day's earliest check-in timestamp intact across repeat logins
          return json({ attendance: existingRow });
        }

        const { data, error } = await admin
          .from('staff_attendance')
          .insert({
            staff_id: staffId,
            work_date: workDate,
            check_in_at: nowIso,
            notes: body.notes ? String(body.notes) : 'Auto login attendance',
          })
          .select('*')
          .single();
        if (error) return json({ error: error.message }, 400);
        return json({ attendance: data });
      }

      if (existingRow) {
        const { data, error } = await admin
          .from('staff_attendance')
          .update({ check_out_at: nowIso })
          .eq('id', existingRow.id)
          .select('*')
          .single();

        if (error) return json({ error: error.message }, 400);
        return json({ attendance: data });
      }

      const { data, error } = await admin
        .from('staff_attendance')
        .insert({
          staff_id: staffId,
          work_date: workDate,
          check_in_at: nowIso,
          check_out_at: nowIso,
          notes: body.notes ? String(body.notes) : 'Auto logout attendance',
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ attendance: data });
    }

    if (action === 'change_own_pin') {
      const currentPin = String(body.current_pin ?? '').trim();
      const newPin = String(body.new_pin ?? '').trim();
      if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
        return json({ error: 'Both current and new PIN must be 6 digits.' }, 400);
      }

      const { data: cred } = await admin
        .from('customer_pin_credentials')
        .select('*')
        .eq('user_id', staffId)
        .single();

      if (!cred) return json({ error: 'Credentials not found.' }, 404);
      const currentDerived = await derivePinHash(currentPin, fromBase64(cred.pin_salt));
      const valid = constantTimeEqual(fromBase64(currentDerived), fromBase64(cred.pin_hash));
      if (!valid) return json({ error: 'Current PIN is incorrect.' }, 401);

      const newSalt = crypto.getRandomValues(new Uint8Array(16));
      const newHash = await derivePinHash(newPin, newSalt);
      const { error } = await admin
        .from('customer_pin_credentials')
        .update({
          pin_hash: newHash,
          pin_salt: toBase64(newSalt),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', staffId);

      if (error) return json({ error: error.message }, 400);
      return json({ success: true });
    }

    return json({ error: 'Unknown staff action.' }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected server error.' }, 500);
  }
});
