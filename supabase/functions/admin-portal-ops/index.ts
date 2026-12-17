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

const VALID_CUSTOMER_STATUSES = new Set(['approved', 'active', 'rejected', 'suspended']);
const VALID_APP_STATUSES = new Set([
  'pending',
  'in_progress',
  'action_required',
  'completed',
  'rejected',
]);
const VALID_STAGES = new Set([
  'submitted',
  'document_verification',
  'processing',
  'govt_portal_submission',
  'completed',
]);
const VALID_DOC_STATUSES = new Set(['pending', 'verified', 'rejected']);
const VALID_PAY_STATUSES = new Set(['pending', 'paid', 'failed', 'refunded']);
const PBKDF2_ITERATIONS = 210_000;

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

async function hashPin(pin: string, saltBytes: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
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

    const { data: actorProfile } = await admin
      .from('profiles')
      .select('id, role, full_name, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (
      !actorProfile ||
      !['admin', 'super_admin'].includes(String(actorProfile.role ?? '')) ||
      actorProfile.is_active === false
    ) {
      return json({ error: 'Forbidden: Super Admin privileges required.' }, 403);
    }

    const body = await req.json();
    const action = String(body.action ?? '');

    if (action === 'get_dashboard_data') {
      const nowIso = new Date().toISOString();
      await admin
        .from('customer_memberships')
        .update({ status: 'expired', updated_at: nowIso })
        .eq('status', 'active')
        .lt('expires_at', nowIso);

      const [
        customersRes,
        staffRes,
        appsRes,
        docsRes,
        paymentsRes,
        txnsRes,
        categoriesRes,
        servicesRes,
        financeRes,
        commissionsRes,
        staffAttendanceRes,
        customerAttendanceRes,
        supportRes,
        auditRes,
        memPlanRes,
        membershipsRes,
        memPaymentsRes,
        walletsRes,
        walletTxnsRes,
        bizDivisionsRes,
      ] = await Promise.all([
        admin
          .from('profiles')
          .select('*')
          .eq('role', 'customer')
          .order('created_at', { ascending: false })
          .limit(300),
        admin
          .from('profiles')
          .select('*')
          .in('role', ['staff', 'lead_manager'])
          .order('created_at', { ascending: false })
          .limit(100),
        admin.from('applications').select('*').order('submitted_at', { ascending: false }).limit(300),
        admin
          .from('application_documents')
          .select('*')
          .order('uploaded_at', { ascending: false })
          .limit(500),
        admin.from('payments').select('*').order('created_at', { ascending: false }).limit(300),
        admin
          .from('payment_transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(300),
        admin.from('service_categories').select('*').order('sort_order', { ascending: true }),
        admin.from('services').select('*').order('name', { ascending: true }),
        admin
          .from('financial_entries')
          .select('*')
          .order('entry_date', { ascending: false })
          .limit(300),
        admin
          .from('staff_commissions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
        admin
          .from('staff_attendance')
          .select('*')
          .order('work_date', { ascending: false })
          .limit(500),
        admin
          .from('customer_attendance')
          .select('*')
          .order('attendance_date', { ascending: false })
          .limit(500),
        admin.from('app_support_settings').select('*').eq('id', 1).maybeSingle(),
        admin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(150),
        admin.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
        admin
          .from('customer_memberships')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(400),
        admin
          .from('membership_payments')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(400),
        admin
          .from('membership_wallets')
          .select('*')
          .order('updated_at', { ascending: false })
          .limit(400),
        admin
          .from('wallet_transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
        admin.from('business_divisions').select('*').order('sort_order', { ascending: true }),
      ]);

      return json({
        customers: customersRes.data ?? [],
        staff: staffRes.data ?? [],
        applications: appsRes.data ?? [],
        documents: docsRes.data ?? [],
        payments: paymentsRes.data ?? [],
        payment_transactions: txnsRes.data ?? [],
        categories: categoriesRes.data ?? [],
        services: servicesRes.data ?? [],
        financial_entries: financeRes.data ?? [],
        commissions: commissionsRes.data ?? [],
        staff_attendance: staffAttendanceRes.data ?? [],
        customer_attendance: customerAttendanceRes.error ? [] : (customerAttendanceRes.data ?? []),
        settings: supportRes.data ?? null,
        audit_logs: auditRes.data ?? [],
        membership_plan: memPlanRes.error ? null : (memPlanRes.data ?? null),
        memberships: membershipsRes.error ? [] : (membershipsRes.data ?? []),
        membership_payments: memPaymentsRes.error ? [] : (memPaymentsRes.data ?? []),
        membership_wallets: walletsRes.error ? [] : (walletsRes.data ?? []),
        wallet_transactions: walletTxnsRes.error ? [] : (walletTxnsRes.data ?? []),
        business_divisions: bizDivisionsRes.error ? [] : (bizDivisionsRes.data ?? []),
      });
    }

    if (action === 'update_customer_status') {
      const customerId = String(body.customer_id ?? '').trim();
      const nextStatus = String(body.account_status ?? '').trim();
      if (!customerId || !VALID_CUSTOMER_STATUSES.has(nextStatus)) {
        return json({ error: 'Invalid customer status request.' }, 400);
      }

      const isActive = nextStatus === 'approved' || nextStatus === 'active';
      const { error } = await admin
        .from('profiles')
        .update({
          account_status: nextStatus,
          is_active: isActive,
          updated_at: new Date().toISOString(),
        })
        .eq('id', customerId)
        .eq('role', 'customer');

      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_updated_customer_status',
        entity_type: 'profiles',
        entity_id: customerId,
        metadata: { account_status: nextStatus, is_active: isActive },
      });

      return json({ success: true });
    }

    if (action === 'create_staff') {
      const fullName = String(body.full_name ?? '').trim();
      const mobileDigits = String(body.mobile ?? '').replace(/\D/g, '').slice(-10);
      const email = body.email ? String(body.email).trim().toLowerCase() : null;
      const pin = String(body.pin ?? '').trim();
      const accountRole = body.role === 'lead_manager' ? 'lead_manager' : 'staff';
      const codePrefix = accountRole === 'lead_manager' ? 'LDM' : 'STF';
      const staffCode = String(
        body.staff_code || `${codePrefix}-${Math.floor(1000 + Math.random() * 9000)}`
      )
        .trim()
        .toUpperCase();
      const department = body.department
        ? String(body.department).trim()
        : accountRole === 'lead_manager'
        ? 'Lead Management'
        : 'Operations';
      const rawPermissions = (body.permissions && typeof body.permissions === 'object'
        ? body.permissions
        : {}) as Record<string, unknown>;
      const permissions =
        accountRole === 'lead_manager'
          ? { ...rawPermissions, create_lead_id: false }
          : rawPermissions;
      const assignedServiceIds = Array.isArray(body.assigned_service_ids)
        ? body.assigned_service_ids.map(String)
        : [];

      if (fullName.length < 2 || !/^[6-9]\d{9}$/.test(mobileDigits) || !/^\d{6}$/.test(pin)) {
        return json(
          { error: 'Provide staff full name, valid 10-digit mobile number, and 6-digit PIN.' },
          400
        );
      }

      const mobileE164 = `+91${mobileDigits}`;
      const { data: existingCred } = await admin
        .from('customer_pin_credentials')
        .select('user_id')
        .eq('mobile_e164', mobileE164)
        .maybeSingle();

      if (existingCred) {
        return json({ error: 'An account with this mobile number already exists.' }, 409);
      }

      const internalEmail = `${accountRole === 'lead_manager' ? 'leadmgr' : 'staff'}.${mobileDigits}@venusone.internal`;
      const initialPassword = toBase64(crypto.getRandomValues(new Uint8Array(32)));
      const { data: createdUser, error: userCreateErr } = await admin.auth.admin.createUser({
        email: internalEmail,
        password: initialPassword,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          mobile: mobileE164,
          role: accountRole,
          staff_code: staffCode,
        },
      });

      if (userCreateErr || !createdUser.user) {
        return json({ error: userCreateErr?.message ?? 'Failed to create staff auth user.' }, 400);
      }

      const userId = createdUser.user.id;
      const derivedPassword = await deriveAuthPassword(userId, authPepper);
      await admin.auth.admin.updateUserById(userId, { password: derivedPassword });

      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const pinHash = await hashPin(pin, saltBytes);
      const pinSalt = toBase64(saltBytes);

      const { error: credErr } = await admin.from('customer_pin_credentials').insert({
        user_id: userId,
        mobile_e164: mobileE164,
        pin_hash: pinHash,
        pin_salt: pinSalt,
      });

      if (credErr) {
        await admin.auth.admin.deleteUser(userId);
        return json({ error: 'Failed to store staff security PIN.' }, 500);
      }

      const { data: staffProfile, error: profErr } = await admin
        .from('profiles')
        .upsert({
          id: userId,
          full_name: fullName,
          mobile: mobileE164,
          email,
          role: accountRole,
          account_status: 'approved',
          is_active: true,
          staff_code: staffCode,
          department,
          permissions,
          assigned_service_ids: assignedServiceIds,
        })
        .select('*')
        .single();

      if (profErr) {
        return json({ error: profErr.message }, 400);
      }

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: accountRole === 'lead_manager' ? 'admin_created_lead_manager' : 'admin_created_staff',
        entity_type: 'profiles',
        entity_id: userId,
        metadata: { staff_code: staffCode, department, role: accountRole },
      });

      return json({ staff: staffProfile }, 201);
    }

    if (action === 'update_staff') {
      const staffId = String(body.staff_id ?? '').trim();
      if (!staffId) return json({ error: 'staff_id is required.' }, 400);

      const { data: targetStaff } = await admin
        .from('profiles')
        .select('id, role')
        .eq('id', staffId)
        .in('role', ['staff', 'lead_manager'])
        .maybeSingle();

      if (!targetStaff) {
        return json({ error: 'Staff or Lead Manager account not found.' }, 404);
      }

      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (body.full_name !== undefined) updates.full_name = String(body.full_name).trim();
      if (body.department !== undefined) updates.department = String(body.department).trim();
      if (body.permissions !== undefined && typeof body.permissions === 'object') {
        const nextPerms = { ...(body.permissions as Record<string, unknown>) };
        if (targetStaff.role === 'lead_manager') {
          nextPerms.create_lead_id = false;
        }
        updates.permissions = nextPerms;
      }
      if (Array.isArray(body.assigned_service_ids)) {
        updates.assigned_service_ids = body.assigned_service_ids.map(String);
      }
      if (typeof body.is_active === 'boolean') {
        updates.is_active = body.is_active;
        updates.account_status = body.is_active ? 'approved' : 'suspended';
      }

      const { data, error } = await admin
        .from('profiles')
        .update(updates)
        .eq('id', staffId)
        .in('role', ['staff', 'lead_manager'])
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_updated_staff',
        entity_type: 'profiles',
        entity_id: staffId,
        metadata: { is_active: updates.is_active, department: updates.department, role: targetStaff.role },
      });

      return json({ staff: data });
    }

    if (action === 'upsert_category') {
      const cat = body.category ?? {};
      const name = String(cat.name ?? '').trim();
      if (!name) return json({ error: 'Category name is required.' }, 400);
      const slug =
        String(cat.slug ?? '').trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

      const { data, error } = await admin
        .from('service_categories')
        .upsert({
          id: cat.id || undefined,
          name,
          slug,
          description: cat.description ? String(cat.description) : null,
          sort_order: Number(cat.sort_order ?? 10),
          is_active: cat.is_active !== false,
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ category: data });
    }

    if (action === 'upsert_service') {
      const svc = body.service ?? {};
      const name = String(svc.name ?? '').trim();
      if (!name) return json({ error: 'Service name is required.' }, 400);

      const govtFee = Number(svc.govt_fee ?? 0);
      const serviceCharge = Number(svc.service_charge ?? 0);
      const urgentCharge = Number(svc.urgent_charge ?? 0);
      const discountAmt = Number(svc.discount_amount ?? 0);
      const sellingPrice =
        svc.service_fee !== undefined && svc.service_fee !== null
          ? Number(svc.service_fee)
          : Math.max(0, govtFee + serviceCharge - discountAmt);

      const record = {
        id: svc.id || undefined,
        category_id: svc.category_id || null,
        name,
        slug: String(svc.slug ?? '').trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: svc.description ? String(svc.description) : null,
        govt_fee: govtFee,
        service_charge: serviceCharge,
        urgent_charge: urgentCharge,
        discount_amount: discountAmt,
        service_fee: sellingPrice,
        staff_commission_type: svc.staff_commission_type === 'percentage' ? 'percentage' : 'fixed',
        staff_commission_value: Number(svc.staff_commission_value ?? 0),
        membership_discount_eligible: svc.membership_discount_eligible !== false,
        token_redemption_eligible: svc.token_redemption_eligible !== false,
        estimated_time: svc.estimated_time ? String(svc.estimated_time) : null,
        image_url: svc.image_url ? String(svc.image_url) : null,
        required_documents: Array.isArray(svc.required_documents) ? svc.required_documents : [],
        is_popular: Boolean(svc.is_popular),
        is_active: svc.is_active !== false,
      };

      const { data, error } = await admin.from('services').upsert(record).select('*').single();
      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_upserted_service',
        entity_type: 'services',
        entity_id: data.id,
        metadata: { name, service_fee: sellingPrice },
      });

      return json({ service: data });
    }

    if (action === 'update_application') {
      const applicationId = String(body.application_id ?? '').trim();
      const nextStatus = String(body.status ?? '').trim();
      const nextStage = String(body.processing_stage ?? '').trim();
      const govtRef = body.government_reference_number
        ? String(body.government_reference_number).trim().slice(0, 120)
        : null;
      const remarks = body.customer_remarks
        ? String(body.customer_remarks).trim().slice(0, 1000)
        : null;
      const assignedStaffId =
        body.assigned_staff_id === null || body.assigned_staff_id === ''
          ? null
          : body.assigned_staff_id
          ? String(body.assigned_staff_id)
          : undefined;
      const revisedFinalAmount =
        body.final_payable_amount !== undefined && body.final_payable_amount !== null
          ? Number(body.final_payable_amount)
          : undefined;

      if (!applicationId || !VALID_APP_STATUSES.has(nextStatus) || !VALID_STAGES.has(nextStage)) {
        return json({ error: 'Invalid application status or stage.' }, 400);
      }

      const updateFields: Record<string, unknown> = {
        status: nextStatus,
        processing_stage: nextStage,
        government_reference_number: govtRef,
        customer_remarks: remarks,
        updated_at: new Date().toISOString(),
      };

      if (assignedStaffId !== undefined) {
        updateFields.assigned_staff_id = assignedStaffId;
      }

      if (revisedFinalAmount !== undefined && !Number.isNaN(revisedFinalAmount) && revisedFinalAmount >= 0) {
        updateFields.final_payable_amount = revisedFinalAmount;
        updateFields.rate_revised_by = userData.user.id;
        updateFields.rate_revised_at = new Date().toISOString();
      }

      const { data: updatedApp, error } = await admin
        .from('applications')
        .update(updateFields)
        .eq('id', applicationId)
        .select('*')
        .single();

      if (error || !updatedApp) {
        return json({ error: error?.message ?? 'Update failed.' }, 400);
      }

      if (assignedStaffId) {
        await admin.from('staff_assignments').upsert(
          {
            application_id: applicationId,
            staff_id: assignedStaffId,
            assigned_by: userData.user.id,
          },
          { onConflict: 'application_id' }
        );
      }

      // Auto-calculate commission when application reaches completed and has assigned staff
      if (nextStatus === 'completed' && updatedApp.assigned_staff_id && updatedApp.service_id) {
        const { data: svc } = await admin
          .from('services')
          .select('name, service_fee, staff_commission_type, staff_commission_value')
          .eq('id', updatedApp.service_id)
          .maybeSingle();

        if (svc && Number(svc.staff_commission_value ?? 0) > 0) {
          const baseFee = Number(updatedApp.final_payable_amount ?? updatedApp.service_fee ?? svc.service_fee ?? 0);
          const commVal = Number(svc.staff_commission_value ?? 0);
          const commAmount =
            svc.staff_commission_type === 'percentage'
              ? Math.round(((baseFee * commVal) / 100) * 100) / 100
              : commVal;

          await admin.from('staff_commissions').upsert(
            {
              staff_id: updatedApp.assigned_staff_id,
              application_id: updatedApp.id,
              service_id: updatedApp.service_id,
              service_name: updatedApp.service_name || svc.name,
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
        user_id: updatedApp.customer_id,
        application_id: updatedApp.id,
        type: nextStatus === 'completed' ? 'application_completed' : 'application_processing',
        title: `Application ${updatedApp.application_number} Updated`,
        message:
          remarks ||
          `Status updated to ${nextStatus.replace(/_/g, ' ')} (${nextStage.replace(/_/g, ' ')}).`,
        is_read: false,
      });

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_updated_application',
        entity_type: 'applications',
        entity_id: applicationId,
        metadata: {
          status: nextStatus,
          processing_stage: nextStage,
          assigned_staff_id: updatedApp.assigned_staff_id,
          rate_revised: revisedFinalAmount !== undefined,
        },
      });

      return json({ application: updatedApp });
    }

    if (action === 'add_application_document') {
      const applicationId = body.application_id ? String(body.application_id).trim() : null;
      const customerId = String(body.customer_id ?? '').trim();
      const documentName = String(body.document_name ?? '').trim();
      const storagePath = String(body.storage_path ?? '').trim();
      const mimeType = String(body.mime_type ?? 'application/pdf').trim();
      const fileSize = Number(body.file_size ?? 0);
      const originalFilename = body.original_filename
        ? String(body.original_filename).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120)
        : null;
      const docKey = body.doc_key
        ? String(body.doc_key).trim().slice(0, 80)
        : documentName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 80);
      const category =
        body.document_category === 'completed_output'
          ? 'completed_output'
          : body.document_category === 'customer_upload'
          ? 'customer_upload'
          : body.document_category === 'staff_upload'
          ? 'staff_upload'
          : 'admin_upload';

      if (!customerId || !documentName || !storagePath || storagePath.includes('..')) {
        return json({ error: 'Missing or invalid customer/document fields.' }, 400);
      }

      const nowIso = new Date().toISOString();
      const { data: docRow, error } = await admin
        .from('application_documents')
        .insert({
          application_id: applicationId || null,
          customer_id: customerId,
          document_name: documentName,
          doc_key: docKey || null,
          original_filename: originalFilename,
          storage_path: storagePath,
          mime_type: mimeType,
          file_size: fileSize,
          verification_status: 'verified',
          document_category: category,
          is_reusable: true,
          verified_by: userData.user.id,
          verified_at: nowIso,
          uploaded_by: userData.user.id,
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('notifications').insert({
        user_id: customerId,
        application_id: applicationId || null,
        type: 'application_processing',
        title: `New Document Added: ${documentName}`,
        message:
          category === 'completed_output'
            ? 'Your completed service document has been uploaded to your My Documents vault.'
            : 'A verified document has been uploaded to your Venus One My Documents vault.',
        is_read: false,
      });

      return json({ document: docRow }, 201);
    }

    if (action === 'verify_document') {
      const documentId = String(body.document_id ?? '').trim();
      const nextStatus = String(body.verification_status ?? '').trim();
      const rejectionReason = body.rejection_reason
        ? String(body.rejection_reason).trim().slice(0, 500)
        : null;

      if (!documentId || !VALID_DOC_STATUSES.has(nextStatus)) {
        return json({ error: 'Invalid document verification status.' }, 400);
      }

      const nowIso = new Date().toISOString();
      const isVerified = nextStatus === 'verified';
      const isRejected = nextStatus === 'rejected';

      const { data: existingDoc } = await admin
        .from('application_documents')
        .select('id, source_document_id, customer_id')
        .eq('id', documentId)
        .maybeSingle();

      const { data: docRow, error } = await admin
        .from('application_documents')
        .update({
          verification_status: nextStatus,
          rejection_reason: isRejected ? rejectionReason : null,
          replacement_requested: isRejected,
          verified_by: isVerified ? userData.user.id : null,
          verified_at: isVerified ? nowIso : null,
          is_reusable: isVerified && !existingDoc?.source_document_id,
        })
        .eq('id', documentId)
        .select('id, application_id, customer_id, document_name, source_document_id')
        .single();

      if (error || !docRow) {
        return json({ error: error?.message ?? 'Document update failed.' }, 400);
      }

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
          title: `Document Rejected: ${docRow.document_name}`,
          message: rejectionReason || 'Please upload a clearer document image/PDF.',
          is_read: false,
        });
      }

      return json({ success: true });
    }

    if (action === 'update_payment' || action === 'record_payment_or_refund') {
      const paymentId = String(body.payment_id ?? '').trim();
      const nextStatus = String(body.payment_status ?? '').trim();
      const amountPaid = Number(body.amount_paid ?? 0);
      const txnRef = body.transaction_reference
        ? String(body.transaction_reference).trim().slice(0, 120)
        : null;
      const paymentMode = body.payment_mode ? String(body.payment_mode) : null;
      const refundReason = body.refund_reason ? String(body.refund_reason).trim() : null;

      if (!paymentId || !VALID_PAY_STATUSES.has(nextStatus) || Number.isNaN(amountPaid) || amountPaid < 0) {
        return json({ error: 'Invalid payment update parameters.' }, 400);
      }

      const { data: existingPay } = await admin
        .from('payments')
        .select('*')
        .eq('id', paymentId)
        .single();

      if (!existingPay) return json({ error: 'Payment record not found.' }, 404);

      const serviceFee = Number(existingPay.service_fee ?? 0);
      const balanceDue =
        nextStatus === 'refunded' ? 0 : Math.max(0, Math.round((serviceFee - amountPaid) * 100) / 100);

      const { data: updatedPay, error } = await admin
        .from('payments')
        .update({
          payment_status: nextStatus,
          amount_paid: amountPaid,
          balance_due: balanceDue,
          transaction_reference: txnRef ?? existingPay.transaction_reference,
          payment_mode: paymentMode ?? existingPay.payment_mode,
          verified_by: userData.user.id,
          paid_at: nextStatus === 'paid' ? new Date().toISOString() : existingPay.paid_at,
          refund_reason: nextStatus === 'refunded' ? refundReason : existingPay.refund_reason,
          refunded_at: nextStatus === 'refunded' ? new Date().toISOString() : existingPay.refunded_at,
        })
        .eq('id', paymentId)
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      if (body.transaction_id) {
        await admin
          .from('payment_transactions')
          .update({
            verification_status: nextStatus === 'failed' ? 'rejected' : 'verified',
            verified_by: userData.user.id,
          })
          .eq('id', String(body.transaction_id));
      } else {
        await admin.from('payment_transactions').insert({
          payment_id: paymentId,
          application_id: existingPay.application_id,
          customer_id: existingPay.customer_id,
          transaction_type: nextStatus === 'refunded' ? 'refund' : 'collection',
          payment_mode:
            paymentMode === 'upi' || paymentMode === 'online' ? paymentMode : 'cash',
          amount: amountPaid,
          upi_reference: txnRef,
          verification_status: 'verified',
          recorded_by: userData.user.id,
          verified_by: userData.user.id,
          notes: refundReason || `Admin updated payment to ${nextStatus}`,
        });
      }

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: nextStatus === 'refunded' ? 'admin_approved_refund' : 'admin_updated_payment',
        entity_type: 'payments',
        entity_id: paymentId,
        metadata: { payment_status: nextStatus, amount_paid: amountPaid, balance_due: balanceDue },
      });

      return json({ payment: updatedPay });
    }

    if (action === 'upsert_financial_entry') {
      const entry = body.entry ?? {};
      const entryType = entry.entry_type === 'expense' ? 'expense' : 'income';
      const title = String(entry.title ?? '').trim();
      const category = String(entry.category ?? 'General').trim();
      const amount = Number(entry.amount ?? 0);

      if (!title || Number.isNaN(amount) || amount < 0) {
        return json({ error: 'Valid entry title and non-negative amount required.' }, 400);
      }

      const { data, error } = await admin
        .from('financial_entries')
        .upsert({
          id: entry.id || undefined,
          entry_type: entryType,
          category,
          title,
          amount,
          payment_mode: ['cash', 'upi', 'bank_transfer', 'online'].includes(String(entry.payment_mode))
            ? String(entry.payment_mode)
            : 'cash',
          entry_date: entry.entry_date || new Date().toISOString().slice(0, 10),
          reference_no: entry.reference_no ? String(entry.reference_no) : null,
          notes: entry.notes ? String(entry.notes) : null,
          created_by: userData.user.id,
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ entry: data });
    }

    if (action === 'delete_financial_entry') {
      const entryId = String(body.entry_id ?? '').trim();
      const { error } = await admin.from('financial_entries').delete().eq('id', entryId);
      if (error) return json({ error: error.message }, 400);
      return json({ success: true });
    }

    if (action === 'update_commission_payout') {
      const commId = String(body.commission_id ?? '').trim();
      const payoutStatus = ['pending', 'approved', 'paid'].includes(String(body.payout_status))
        ? String(body.payout_status)
        : 'paid';
      const payoutRef = body.payout_reference ? String(body.payout_reference).trim() : null;

      const { data, error } = await admin
        .from('staff_commissions')
        .update({
          payout_status: payoutStatus,
          payout_reference: payoutRef,
          payout_period_type: 'single',
          paid_at: payoutStatus === 'paid' ? new Date().toISOString() : null,
        })
        .eq('id', commId)
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ commission: data });
    }

    if (action === 'bulk_pay_commissions') {
      const staffIdFilter = body.staff_id && body.staff_id !== 'all' ? String(body.staff_id).trim() : null;
      const periodType = ['daily', 'monthly', 'all'].includes(String(body.period_type))
        ? String(body.period_type)
        : 'all';
      const periodValue = body.period_value ? String(body.period_value).trim() : '';
      const payoutRef = body.payout_reference
        ? String(body.payout_reference).trim()
        : `BULK-${periodType.toUpperCase()}-${periodValue || new Date().toISOString().slice(0, 10)}`;

      let query = admin
        .from('staff_commissions')
        .select('*')
        .in('payout_status', ['pending', 'approved']);

      if (staffIdFilter) {
        query = query.eq('staff_id', staffIdFilter);
      }

      const { data: candidates, error: fetchErr } = await query;
      if (fetchErr) return json({ error: fetchErr.message }, 400);

      const matching = (candidates ?? []).filter((row) => {
        const createdDay = String(row.created_at ?? '').slice(0, 10);
        if (periodType === 'daily' && periodValue) {
          return createdDay === periodValue;
        }
        if (periodType === 'monthly' && periodValue) {
          return createdDay.slice(0, 7) === periodValue;
        }
        return true;
      });

      if (matching.length === 0) {
        return json({ error: 'No pending commissions found for the selected staff and period.' }, 400);
      }

      const ids = matching.map((r) => r.id);
      const paidAt = new Date().toISOString();
      const totalPaid = matching.reduce((sum, r) => sum + Number(r.commission_amount ?? 0), 0);

      const { data: updatedRows, error: updateErr } = await admin
        .from('staff_commissions')
        .update({
          payout_status: 'paid',
          payout_reference: payoutRef,
          payout_period_type: periodType,
          payout_period_label: periodValue || null,
          paid_at: paidAt,
        })
        .in('id', ids)
        .select('*');

      if (updateErr) return json({ error: updateErr.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_bulk_paid_commissions',
        entity_type: 'staff_commissions',
        entity_id: staffIdFilter ?? 'all',
        metadata: {
          period_type: periodType,
          period_value: periodValue,
          count: ids.length,
          total_amount: totalPaid,
          payout_reference: payoutRef,
        },
      });

      return json({
        commissions: updatedRows ?? [],
        count: ids.length,
        total_amount: totalPaid,
      });
    }

    if (action === 'mark_customer_attendance') {
      const customerId = String(body.customer_id ?? '').trim();
      const attendanceDate = String(body.attendance_date ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
      const status = ['present', 'desk_visit', 'batch_class', 'absent'].includes(String(body.status))
        ? String(body.status)
        : 'present';
      const notes = body.notes ? String(body.notes).trim().slice(0, 300) : null;

      if (!customerId) return json({ error: 'customer_id is required.' }, 400);

      const { data, error } = await admin
        .from('customer_attendance')
        .upsert(
          {
            customer_id: customerId,
            attendance_date: attendanceDate,
            status,
            notes,
            recorded_by: userData.user.id,
          },
          { onConflict: 'customer_id,attendance_date' }
        )
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ attendance: data });
    }

    if (action === 'update_business_settings') {
      const s = body.settings ?? {};
      const { data, error } = await admin
        .from('app_support_settings')
        .upsert({
          id: 1,
          business_name: s.business_name ? String(s.business_name) : null,
          tagline: s.tagline ? String(s.tagline) : null,
          office_address: s.office_address ? String(s.office_address) : null,
          office_map_url: s.office_map_url ? String(s.office_map_url) : null,
          support_phone: s.support_phone ? String(s.support_phone) : null,
          support_whatsapp: s.support_whatsapp ? String(s.support_whatsapp) : null,
          support_email: s.support_email ? String(s.support_email) : null,
          support_hours: s.support_hours ? String(s.support_hours) : null,
          banner_text: s.banner_text ? String(s.banner_text) : null,
          android_apk_url: s.android_apk_url ? String(s.android_apk_url) : null,
          android_apk_version: s.android_apk_version ? String(s.android_apk_version) : null,
          announcements: Array.isArray(s.announcements) ? s.announcements : [],
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_updated_business_settings',
        entity_type: 'app_support_settings',
        entity_id: '1',
      });

      return json({ settings: data });
    }

    if (action === 'update_membership_plan') {
      const p = body.plan ?? {};
      const price = Number(p.price ?? 999);
      const validityDays = Math.round(Number(p.validity_days ?? 365));
      const tokenCredit = Number(p.token_credit_amount ?? price);
      const discountPercent = Number(p.service_discount_percent ?? 10);

      if (
        Number.isNaN(price) ||
        price <= 0 ||
        Number.isNaN(validityDays) ||
        validityDays < 1 ||
        Number.isNaN(tokenCredit) ||
        tokenCredit < 0 ||
        Number.isNaN(discountPercent) ||
        discountPercent < 0 ||
        discountPercent > 100
      ) {
        return json({ error: 'Invalid membership plan values.' }, 400);
      }

      const benefits = Array.isArray(p.benefits)
        ? p.benefits.map((b: unknown) => String(b).trim()).filter(Boolean)
        : [];

      // Strictly enforce single plan id = 1
      const { data, error } = await admin
        .from('membership_plan_config')
        .upsert({
          id: 1,
          plan_name: String(p.plan_name ?? 'VENUS ONE Annual Membership').trim(),
          tagline: String(p.tagline ?? 'All Services. One Annual Pass.').trim(),
          price,
          validity_days: validityDays,
          token_credit_amount: tokenCredit,
          service_discount_percent: discountPercent,
          exclude_govt_fees: true,
          priority_support_enabled: p.priority_support_enabled !== false,
          priority_support_note: String(
            p.priority_support_note ?? 'Priority Call Desk & WhatsApp queue on +91 93565 42082'
          ).trim(),
          benefits,
          terms_conditions: String(p.terms_conditions ?? '').trim(),
          is_active: p.is_active !== false,
          updated_by: userData.user.id,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_updated_annual_membership_plan',
        entity_type: 'membership_plan_config',
        entity_id: '1',
        metadata: { price, validity_days: validityDays, token_credit_amount: tokenCredit, discountPercent },
      });

      return json({ plan: data });
    }

    if (action === 'verify_membership_payment') {
      const paymentId = String(body.payment_id ?? '').trim();
      const txnRef = body.transaction_reference ? String(body.transaction_reference).trim().slice(0, 120) : null;
      const notes = body.notes ? String(body.notes).trim().slice(0, 400) : null;

      if (!paymentId) return json({ error: 'payment_id is required.' }, 400);

      const { data, error } = await admin.rpc('verify_membership_payment_tx', {
        p_payment_id: paymentId,
        p_verifier_id: userData.user.id,
        p_txn_ref: txnRef,
        p_notes: notes,
      });

      if (error) return json({ error: error.message }, 400);
      return json({ result: data });
    }

    if (action === 'reject_membership_payment') {
      const paymentId = String(body.payment_id ?? '').trim();
      const notes = body.notes ? String(body.notes).trim().slice(0, 400) : 'Payment verification failed or rejected.';
      if (!paymentId) return json({ error: 'payment_id is required.' }, 400);

      const { data: payRow } = await admin
        .from('membership_payments')
        .select('*')
        .eq('id', paymentId)
        .maybeSingle();

      if (!payRow) return json({ error: 'Membership payment not found.' }, 404);
      if (payRow.payment_status === 'verified') {
        return json({ error: 'Verified membership payments cannot be marked failed.' }, 400);
      }

      const { error } = await admin
        .from('membership_payments')
        .update({
          payment_status: 'failed',
          verified_by: userData.user.id,
          verified_at: new Date().toISOString(),
          notes,
        })
        .eq('id', paymentId);

      if (error) return json({ error: error.message }, 400);

      await admin
        .from('customer_memberships')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', payRow.membership_id)
        .eq('status', 'pending_payment');

      await admin.from('notifications').insert({
        user_id: payRow.customer_id,
        type: 'payment_update',
        title: 'Membership Payment Verification Failed',
        message: notes,
        is_read: false,
      });

      return json({ success: true });
    }

    if (action === 'update_service_membership_rules') {
      const serviceId = String(body.service_id ?? '').trim();
      if (!serviceId) return json({ error: 'service_id is required.' }, 400);

      const updates: Record<string, unknown> = {};
      if (typeof body.membership_discount_eligible === 'boolean') {
        updates.membership_discount_eligible = body.membership_discount_eligible;
      }
      if (typeof body.token_redemption_eligible === 'boolean') {
        updates.token_redemption_eligible = body.token_redemption_eligible;
      }

      const { data, error } = await admin
        .from('services')
        .update(updates)
        .eq('id', serviceId)
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);
      return json({ service: data });
    }

    if (action === 'admin_update_membership_status') {
      const membershipId = String(body.membership_id ?? '').trim();
      const nextStatus = ['expired', 'cancelled'].includes(String(body.status))
        ? String(body.status)
        : null;
      if (!membershipId || !nextStatus) {
        return json({ error: 'Valid membership_id and status (expired|cancelled) required.' }, 400);
      }

      const { data, error } = await admin
        .from('customer_memberships')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', membershipId)
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_updated_membership_status',
        entity_type: 'customer_memberships',
        entity_id: membershipId,
        metadata: { status: nextStatus },
      });

      return json({ membership: data });
    }

    if (action === 'upsert_business_division') {
      const d = body.division ?? {};
      const name = String(d.name ?? '').trim();
      const shortDesc = String(d.short_description ?? '').trim();
      if (!name || !shortDesc) {
        return json({ error: 'Business name and short description are required.' }, 400);
      }

      const rawId = String(d.id ?? '').trim();
      const slugBase = String(d.slug ?? name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const id = rawId || slugBase || `venus-biz-${Date.now()}`;
      const slug = slugBase || id;

      let safeImageUrl: string | null = null;
      if (d.image_url) {
        const candidate = String(d.image_url).trim();
        const lower = candidate.toLowerCase();
        if (
          !lower.startsWith('javascript:') &&
          !lower.startsWith('data:') &&
          !lower.startsWith('vbscript:') &&
          (candidate.startsWith('/') ||
            lower.startsWith('https://') ||
            lower.startsWith('http://'))
        ) {
          safeImageUrl = candidate;
        }
      }

      const listedServices = Array.isArray(d.listed_services)
        ? d.listed_services
            .map((item: Record<string, unknown>, idx: number) => ({
              id: String(item.id ?? `${id}-svc-${idx + 1}`).trim(),
              title: String(item.title ?? '').trim(),
              description: item.description ? String(item.description).trim() : '',
              icon_key: String(item.icon_key ?? 'briefcase').trim(),
              linked_service_id: item.linked_service_id ? String(item.linked_service_id).trim() : null,
              linked_service_keywords: Array.isArray(item.linked_service_keywords)
                ? item.linked_service_keywords.map((k) => String(k).trim()).filter(Boolean)
                : [],
              is_active: item.is_active !== false,
            }))
            .filter((item: { title: string }) => Boolean(item.title))
        : [];

      const { data, error } = await admin
        .from('business_divisions')
        .upsert({
          id,
          slug,
          name,
          name_mr: d.name_mr ? String(d.name_mr).trim() : null,
          short_description: shortDesc,
          short_description_mr: d.short_description_mr ? String(d.short_description_mr).trim() : null,
          full_description: d.full_description ? String(d.full_description).trim() : null,
          image_url: safeImageUrl,
          icon_key: String(d.icon_key ?? 'building_2').trim(),
          listed_services: listedServices,
          sort_order: Number.isFinite(Number(d.sort_order)) ? Number(d.sort_order) : 10,
          is_visible: d.is_visible !== false,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_upserted_business_division',
        entity_type: 'business_divisions',
        entity_id: id,
        metadata: { name, is_visible: d.is_visible !== false },
      });

      return json({ division: data });
    }

    if (action === 'delete_business_division') {
      const divisionId = String(body.division_id ?? '').trim();
      if (!divisionId) return json({ error: 'division_id is required.' }, 400);

      const { error } = await admin.from('business_divisions').delete().eq('id', divisionId);
      if (error) return json({ error: error.message }, 400);

      await admin.from('audit_logs').insert({
        actor_id: userData.user.id,
        action: 'admin_deleted_business_division',
        entity_type: 'business_divisions',
        entity_id: divisionId,
      });

      return json({ success: true });
    }

    return json({ error: 'Unknown admin action.' }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected server error.' }, 500);
  }
});
