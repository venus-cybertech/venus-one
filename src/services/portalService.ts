import { APP_CONFIG } from '../config/appConfig';
import type {
  ApplicationDocument,
  AuditLogItem,
  BusinessDivision,
  BusinessSettings,
  CustomerApplication,
  CustomerAttendance,
  CustomerMembership,
  CustomerProfile,
  FinancialEntry,
  MembershipPayment,
  MembershipPlanConfig,
  MembershipStatus,
  MembershipWallet,
  PaymentRecord,
  PaymentStatus,
  PaymentTransaction,
  ProcessingStage,
  ApplicationStatus,
  ServiceCategory,
  ServiceItem,
  StaffAttendance,
  StaffCommission,
  StaffFollowup,
  StaffPermissions,
  WalletTransaction,
} from '../types/database';
import { callEdgeFunction, getSupabaseClient } from './supabaseClient';
import { DEFAULT_BUSINESS_DIVISIONS } from './businessDivisions';
import { DEFAULT_ANNUAL_MEMBERSHIP_PLAN } from './membershipService';
import {
  compressImageIfNeeded,
  fetchBusinessDivisions,
  fetchServiceCatalog,
  validateDocumentFile,
} from './supabaseRepository';
import {
  normalizeUploadMimeType,
  resolveEffectiveMimeType,
  resolveStorageObjectPath,
} from './documentPreviewService';

export interface AdminDashboardBundle {
  customers: CustomerProfile[];
  staff: CustomerProfile[];
  applications: CustomerApplication[];
  documents: ApplicationDocument[];
  payments: PaymentRecord[];
  payment_transactions: PaymentTransaction[];
  categories: ServiceCategory[];
  services: ServiceItem[];
  financial_entries: FinancialEntry[];
  commissions: StaffCommission[];
  staff_attendance: StaffAttendance[];
  customer_attendance: CustomerAttendance[];
  settings: BusinessSettings | null;
  audit_logs: AuditLogItem[];
  membership_plan: MembershipPlanConfig | null;
  memberships: CustomerMembership[];
  membership_payments: MembershipPayment[];
  membership_wallets: MembershipWallet[];
  wallet_transactions: WalletTransaction[];
  business_divisions?: BusinessDivision[];
}

export interface StaffDashboardBundle {
  applications: CustomerApplication[];
  customers: CustomerProfile[];
  documents: ApplicationDocument[];
  payments: PaymentRecord[];
  payment_transactions: PaymentTransaction[];
  followups: StaffFollowup[];
  attendance: StaffAttendance[];
  commissions: StaffCommission[];
  categories?: ServiceCategory[];
  services?: ServiceItem[];
  business_divisions?: BusinessDivision[];
}

function isEdgeFunctionUnavailable(status: number): boolean {
  return status === 0 || status === 404;
}

function normalizeDocumentRows(rows: Record<string, unknown>[] | null | undefined): ApplicationDocument[] {
  return (rows ?? []).map((row) => {
    const storagePath = resolveStorageObjectPath(row as Partial<ApplicationDocument>);
    const originalFilename = row.original_filename ? String(row.original_filename) : null;
    const mimeType = resolveEffectiveMimeType(
      row.mime_type ? String(row.mime_type) : undefined,
      originalFilename,
      storagePath
    );
    return {
      ...(row as unknown as ApplicationDocument),
      storage_path: storagePath,
      mime_type: mimeType,
    };
  });
}

export async function uploadStaffOrAdminDocument(
  customerId: string,
  applicationId: string | null,
  docLabel: string,
  file: File
): Promise<{ storage_path: string; mime_type: string; file_size: number } | { error: string }> {
  const err = validateDocumentFile(file);
  if (err) return { error: err };

  const supabase = getSupabaseClient();
  if (!supabase) return { error: 'Supabase is not configured.' };

  const prepared = await compressImageIfNeeded(file);
  const uploadMime = normalizeUploadMimeType(prepared) || 'application/octet-stream';
  const extFromMime =
    uploadMime === 'application/pdf'
      ? 'pdf'
      : uploadMime === 'image/png'
      ? 'png'
      : 'jpg';
  const ext = prepared.name.split('.').pop()?.toLowerCase() || extFromMime;
  const safeName = docLabel.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'document';
  const appPart = applicationId || 'customer-vault';
  const objectPath = `${customerId}/completed/${appPart}-${Date.now()}-${safeName}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(APP_CONFIG.documentsBucket)
    .upload(objectPath, prepared, { contentType: uploadMime, upsert: false });

  if (uploadErr) {
    return { error: `Document storage upload failed: ${uploadErr.message}` };
  }

  return {
    storage_path: objectPath,
    mime_type: uploadMime,
    file_size: prepared.size,
  };
}

// ============================================================================
// SUPER ADMIN PORTAL OPERATIONS
// ============================================================================

export async function fetchAdminDashboardData(
  accessToken: string
): Promise<{ data: AdminDashboardBundle | null; error: string | null }> {
  const res = await callEdgeFunction<AdminDashboardBundle>(
    'admin-portal-ops',
    { action: 'get_dashboard_data' },
    accessToken
  );

  if (res.data && !res.error) {
    return {
      data: {
        ...res.data,
        documents: normalizeDocumentRows(
          res.data.documents as unknown as Record<string, unknown>[] | null
        ),
      },
      error: null,
    };
  }

  // Fallback to direct RLS-protected Supabase queries if Edge Function is not deployed yet
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const [
        custRes,
        staffRes,
        appsRes,
        docsRes,
        payRes,
        txnRes,
        catRes,
        svcRes,
        finRes,
        commRes,
        staffAttRes,
        custAttRes,
        setRes,
        audRes,
        memPlanRes,
        memListRes,
        memPayRes,
        walletRes,
        walletTxnRes,
        bizDivRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('role', 'customer').order('created_at', { ascending: false }).limit(300),
        supabase.from('profiles').select('*').in('role', ['staff', 'lead_manager']).order('created_at', { ascending: false }).limit(100),
        supabase.from('applications').select('*').order('submitted_at', { ascending: false }).limit(300),
        supabase.from('application_documents').select('*').order('uploaded_at', { ascending: false }).limit(500),
        supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('payment_transactions').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('service_categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('services').select('*').order('name', { ascending: true }),
        supabase.from('financial_entries').select('*').order('entry_date', { ascending: false }).limit(300),
        supabase.from('staff_commissions').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('staff_attendance').select('*').order('work_date', { ascending: false }).limit(500),
        supabase.from('customer_attendance').select('*').order('attendance_date', { ascending: false }).limit(500),
        supabase.from('app_support_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(150),
        supabase.from('membership_plan_config').select('*').eq('id', 1).maybeSingle(),
        supabase.from('customer_memberships').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('membership_payments').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('membership_wallets').select('*').order('updated_at', { ascending: false }).limit(500),
        supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('business_divisions').select('*').order('sort_order', { ascending: true }),
      ]);

      if (!appsRes.error) {
        return {
          data: {
            customers: (custRes.data ?? []) as CustomerProfile[],
            staff: (staffRes.data ?? []) as CustomerProfile[],
            applications: (appsRes.data ?? []) as CustomerApplication[],
            documents: normalizeDocumentRows(docsRes.data as Record<string, unknown>[] | null),
            payments: (payRes.data ?? []) as PaymentRecord[],
            payment_transactions: (txnRes.data ?? []) as PaymentTransaction[],
            categories: (catRes.data ?? []) as ServiceCategory[],
            services: (svcRes.data ?? []) as ServiceItem[],
            financial_entries: (finRes.data ?? []) as FinancialEntry[],
            commissions: (commRes.data ?? []) as StaffCommission[],
            staff_attendance: staffAttRes.error ? [] : ((staffAttRes.data ?? []) as StaffAttendance[]),
            customer_attendance: custAttRes.error ? [] : ((custAttRes.data ?? []) as CustomerAttendance[]),
            settings: (setRes.data ?? null) as BusinessSettings | null,
            audit_logs: (audRes.data ?? []) as AuditLogItem[],
            membership_plan: memPlanRes.error
              ? DEFAULT_ANNUAL_MEMBERSHIP_PLAN
              : ((memPlanRes.data ?? DEFAULT_ANNUAL_MEMBERSHIP_PLAN) as MembershipPlanConfig),
            memberships: memListRes.error ? [] : ((memListRes.data ?? []) as CustomerMembership[]),
            membership_payments: memPayRes.error ? [] : ((memPayRes.data ?? []) as MembershipPayment[]),
            membership_wallets: walletRes.error ? [] : ((walletRes.data ?? []) as MembershipWallet[]),
            wallet_transactions: walletTxnRes.error ? [] : ((walletTxnRes.data ?? []) as WalletTransaction[]),
            business_divisions:
              bizDivRes.error || !bizDivRes.data || bizDivRes.data.length === 0
                ? DEFAULT_BUSINESS_DIVISIONS
                : (bizDivRes.data as BusinessDivision[]),
          },
          error: null,
        };
      }
      return { data: null, error: appsRes.error.message };
    }
  }

  return { data: null, error: res.error ?? 'Failed to load Super Admin dashboard.' };
}

export async function adminCreateStaffAccount(
  accessToken: string,
  payload: {
    full_name: string;
    mobile: string;
    email?: string | null;
    pin: string;
    role?: 'staff' | 'lead_manager';
    staff_code?: string;
    department?: string;
    permissions: StaffPermissions;
    assigned_service_ids: string[];
  }
) {
  return callEdgeFunction<{ staff: CustomerProfile }>(
    'admin-portal-ops',
    { action: 'create_staff', ...payload },
    accessToken
  );
}

export async function adminUpdateStaffAccount(
  accessToken: string,
  payload: {
    staff_id: string;
    full_name?: string;
    department?: string;
    permissions?: StaffPermissions;
    assigned_service_ids?: string[];
    is_active?: boolean;
  }
) {
  const res = await callEdgeFunction<{ staff: CustomerProfile }>(
    'admin-portal-ops',
    { action: 'update_staff', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (payload.full_name !== undefined) updates.full_name = payload.full_name;
      if (payload.department !== undefined) updates.department = payload.department;
      if (payload.permissions !== undefined) updates.permissions = payload.permissions;
      if (payload.assigned_service_ids !== undefined) updates.assigned_service_ids = payload.assigned_service_ids;
      if (payload.is_active !== undefined) {
        updates.is_active = payload.is_active;
        updates.account_status = payload.is_active ? 'approved' : 'suspended';
      }
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', payload.staff_id)
        .select('*')
        .single();
      return { data: data ? { staff: data as CustomerProfile } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminUpsertCategory(accessToken: string, category: Partial<ServiceCategory>) {
  const res = await callEdgeFunction<{ category: ServiceCategory }>(
    'admin-portal-ops',
    { action: 'upsert_category', category },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.from('service_categories').upsert(category).select('*').single();
      return { data: data ? { category: data as ServiceCategory } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminUpsertService(accessToken: string, service: Partial<ServiceItem>) {
  const res = await callEdgeFunction<{ service: ServiceItem }>(
    'admin-portal-ops',
    { action: 'upsert_service', service },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.from('services').upsert(service).select('*').single();
      return { data: data ? { service: data as ServiceItem } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminUpdateApplication(
  accessToken: string,
  payload: {
    application_id: string;
    status: ApplicationStatus;
    processing_stage: ProcessingStage;
    government_reference_number?: string | null;
    customer_remarks?: string | null;
    assigned_staff_id?: string | null;
    final_payable_amount?: number;
  }
) {
  const res = await callEdgeFunction<{ application: CustomerApplication }>(
    'admin-portal-ops',
    { action: 'update_application', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const updates: Record<string, unknown> = {
        status: payload.status,
        processing_stage: payload.processing_stage,
        government_reference_number: payload.government_reference_number ?? null,
        customer_remarks: payload.customer_remarks ?? null,
        updated_at: new Date().toISOString(),
      };
      if (payload.assigned_staff_id !== undefined) updates.assigned_staff_id = payload.assigned_staff_id;
      if (payload.final_payable_amount !== undefined) updates.final_payable_amount = payload.final_payable_amount;
      const { data, error } = await supabase
        .from('applications')
        .update(updates)
        .eq('id', payload.application_id)
        .select('*')
        .single();
      return { data: data ? { application: data as CustomerApplication } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminAddApplicationDocument(
  accessToken: string,
  payload: {
    application_id?: string | null;
    customer_id: string;
    document_name: string;
    doc_key?: string | null;
    original_filename?: string | null;
    storage_path: string;
    mime_type: string;
    file_size: number;
    document_category?: 'admin_upload' | 'completed_output' | 'customer_upload' | 'staff_upload';
  }
) {
  const res = await callEdgeFunction<{ document: ApplicationDocument }>(
    'admin-portal-ops',
    { action: 'add_application_document', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('application_documents')
        .insert({
          ...payload,
          application_id: payload.application_id || null,
          doc_key: payload.doc_key ?? null,
          original_filename: payload.original_filename ?? null,
          verification_status: 'verified',
          is_reusable: true,
          verified_at: new Date().toISOString(),
        })
        .select('*')
        .single();
      return { data: data ? { document: data as ApplicationDocument } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminRecordPaymentOrRefund(
  accessToken: string,
  payload: {
    payment_id: string;
    payment_status: PaymentStatus;
    amount_paid: number;
    transaction_reference?: string | null;
    payment_mode?: string;
    refund_reason?: string | null;
    transaction_id?: string;
  }
) {
  return callEdgeFunction<{ payment: PaymentRecord }>(
    'admin-portal-ops',
    { action: 'record_payment_or_refund', ...payload },
    accessToken
  );
}

export async function adminUpsertFinancialEntry(
  accessToken: string,
  entry: Partial<FinancialEntry>
) {
  const res = await callEdgeFunction<{ entry: FinancialEntry }>(
    'admin-portal-ops',
    { action: 'upsert_financial_entry', entry },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.from('financial_entries').upsert(entry).select('*').single();
      return { data: data ? { entry: data as FinancialEntry } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminDeleteFinancialEntry(accessToken: string, entryId: string) {
  const res = await callEdgeFunction(
    'admin-portal-ops',
    { action: 'delete_financial_entry', entry_id: entryId },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('financial_entries').delete().eq('id', entryId);
      return { data: { success: !error }, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminUpdateCommissionPayout(
  accessToken: string,
  payload: { commission_id: string; payout_status: 'pending' | 'approved' | 'paid'; payout_reference?: string | null }
) {
  const res = await callEdgeFunction<{ commission: StaffCommission }>(
    'admin-portal-ops',
    { action: 'update_commission_payout', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('staff_commissions')
        .update({
          payout_status: payload.payout_status,
          payout_reference: payload.payout_reference ?? null,
          paid_at: payload.payout_status === 'paid' ? new Date().toISOString() : null,
        })
        .eq('id', payload.commission_id)
        .select('*')
        .single();
      return { data: data ? { commission: data as StaffCommission } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminBulkPayCommissions(
  accessToken: string,
  payload: {
    staff_id?: string | 'all';
    period_type: 'daily' | 'monthly' | 'all';
    period_value?: string;
    payout_reference?: string;
  }
) {
  const res = await callEdgeFunction<{ commissions: StaffCommission[]; count: number; total_amount: number }>(
    'admin-portal-ops',
    { action: 'bulk_pay_commissions', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      let query = supabase
        .from('staff_commissions')
        .select('*')
        .in('payout_status', ['pending', 'approved']);
      if (payload.staff_id && payload.staff_id !== 'all') {
        query = query.eq('staff_id', payload.staff_id);
      }
      const { data: rows, error: fetchErr } = await query;
      if (fetchErr) {
        return { data: null, error: fetchErr.message, status: 400 };
      }
      const matching = (rows ?? []).filter((r) => {
        const day = String(r.created_at ?? '').slice(0, 10);
        if (payload.period_type === 'daily' && payload.period_value) return day === payload.period_value;
        if (payload.period_type === 'monthly' && payload.period_value) return day.slice(0, 7) === payload.period_value;
        return true;
      });
      if (matching.length === 0) {
        return { data: null, error: 'No pending commissions found for selected period.', status: 400 };
      }
      const ids = matching.map((r) => r.id);
      const totalAmount = matching.reduce((s, r) => s + Number(r.commission_amount ?? 0), 0);
      const { data: updated, error: updErr } = await supabase
        .from('staff_commissions')
        .update({
          payout_status: 'paid',
          payout_reference:
            payload.payout_reference ||
            `BULK-${payload.period_type.toUpperCase()}-${payload.period_value || 'ALL'}`,
          paid_at: new Date().toISOString(),
        })
        .in('id', ids)
        .select('*');
      return {
        data: updated ? { commissions: updated as StaffCommission[], count: ids.length, total_amount: totalAmount } : null,
        error: updErr?.message ?? null,
        status: updErr ? 400 : 200,
      };
    }
  }
  return res;
}

export async function adminMarkCustomerAttendance(
  accessToken: string,
  payload: {
    customer_id: string;
    attendance_date: string;
    status: 'present' | 'desk_visit' | 'batch_class' | 'absent';
    notes?: string;
  }
) {
  const res = await callEdgeFunction<{ attendance: CustomerAttendance }>(
    'admin-portal-ops',
    { action: 'mark_customer_attendance', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('customer_attendance')
        .upsert(payload, { onConflict: 'customer_id,attendance_date' })
        .select('*')
        .single();
      return { data: data ? { attendance: data as CustomerAttendance } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminUpdateBusinessSettings(
  accessToken: string,
  settings: BusinessSettings
) {
  const res = await callEdgeFunction<{ settings: BusinessSettings }>(
    'admin-portal-ops',
    { action: 'update_business_settings', settings },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('app_support_settings')
        .upsert({ id: 1, ...settings, updated_at: new Date().toISOString() })
        .select('*')
        .single();
      return { data: data ? { settings: data as BusinessSettings } : null, error: error?.message ?? null, status: error ? 400 : 200 };
    }
  }
  return res;
}

export async function adminUpdateMembershipPlan(
  accessToken: string,
  plan: Partial<MembershipPlanConfig>
) {
  return callEdgeFunction<{ plan: MembershipPlanConfig }>(
    'admin-portal-ops',
    { action: 'update_membership_plan', plan },
    accessToken
  );
}

export async function adminVerifyMembershipPayment(
  accessToken: string,
  payload: { membership_payment_id: string; transaction_reference?: string }
) {
  return callEdgeFunction<{ result: unknown }>(
    'admin-portal-ops',
    { action: 'verify_membership_payment', ...payload },
    accessToken
  );
}

export async function adminRejectMembershipPayment(
  accessToken: string,
  payload: { membership_payment_id: string; reason?: string }
) {
  return callEdgeFunction<{ success: boolean }>(
    'admin-portal-ops',
    { action: 'reject_membership_payment', ...payload },
    accessToken
  );
}

export async function adminUpdateServiceMembershipRules(
  accessToken: string,
  payload: {
    service_id: string;
    membership_discount_eligible: boolean;
    token_redemption_eligible: boolean;
  }
) {
  const res = await callEdgeFunction<{ service: ServiceItem }>(
    'admin-portal-ops',
    { action: 'update_service_membership_rules', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('services')
        .update({
          membership_discount_eligible: payload.membership_discount_eligible,
          token_redemption_eligible: payload.token_redemption_eligible,
          updated_at: new Date().toISOString(),
        })
        .eq('id', payload.service_id)
        .select('*')
        .single();
      return {
        data: data ? { service: data as ServiceItem } : null,
        error: error?.message ?? null,
        status: error ? 400 : 200,
      };
    }
  }
  return res;
}

export async function adminUpdateMembershipStatus(
  accessToken: string,
  payload: { membership_id: string; status: Exclude<MembershipStatus, 'active' | 'pending_payment'> }
) {
  return callEdgeFunction<{ membership: CustomerMembership }>(
    'admin-portal-ops',
    { action: 'admin_update_membership_status', ...payload },
    accessToken
  );
}

export async function adminUpsertBusinessDivision(
  accessToken: string,
  division: BusinessDivision
) {
  const res = await callEdgeFunction<{ division: BusinessDivision }>(
    'admin-portal-ops',
    { action: 'upsert_business_division', division },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('business_divisions')
        .upsert({
          id: division.id,
          slug: division.slug,
          name: division.name,
          name_mr: division.name_mr ?? null,
          short_description: division.short_description,
          short_description_mr: division.short_description_mr ?? null,
          full_description: division.full_description ?? null,
          image_url: division.image_url ?? null,
          icon_key: division.icon_key,
          listed_services: division.listed_services ?? [],
          sort_order: division.sort_order ?? 10,
          is_visible: division.is_visible !== false,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();
      return {
        data: data ? { division: data as BusinessDivision } : null,
        error: error?.message ?? null,
        status: error ? 400 : 200,
      };
    }
  }
  return res;
}

export async function adminDeleteBusinessDivision(
  accessToken: string,
  divisionId: string
) {
  const res = await callEdgeFunction<{ success: boolean }>(
    'admin-portal-ops',
    { action: 'delete_business_division', division_id: divisionId },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('business_divisions').delete().eq('id', divisionId);
      return {
        data: { success: !error },
        error: error?.message ?? null,
        status: error ? 400 : 200,
      };
    }
  }
  return res;
}

// ============================================================================
// STAFF PORTAL OPERATIONS (STRICTLY SCOPED TO ASSIGNED WORK & OWN ACCOUNT)
// ============================================================================

export async function fetchStaffDashboardData(
  accessToken: string,
  staffId: string
): Promise<{ data: StaffDashboardBundle | null; error: string | null }> {
  const [res, catalogRes, divisions] = await Promise.all([
    callEdgeFunction<StaffDashboardBundle>(
      'staff-portal-ops',
      { action: 'get_staff_dashboard' },
      accessToken
    ),
    fetchServiceCatalog(),
    fetchBusinessDivisions(),
  ]);

  if (res.data && !res.error) {
    return {
      data: {
        ...res.data,
        documents: normalizeDocumentRows(
          res.data.documents as unknown as Record<string, unknown>[] | null
        ),
        categories:
          catalogRes.data?.categories && catalogRes.data.categories.length > 0
            ? catalogRes.data.categories
            : res.data.categories ?? [],
        services:
          catalogRes.data?.services && catalogRes.data.services.length > 0
            ? catalogRes.data.services
            : res.data.services ?? [],
        business_divisions:
          divisions.length > 0 ? divisions : res.data.business_divisions ?? DEFAULT_BUSINESS_DIVISIONS,
      },
      error: null,
    };
  }

  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: appList, error: appErr } = await supabase
        .from('applications')
        .select('*')
        .eq('assigned_staff_id', staffId)
        .order('submitted_at', { ascending: false })
        .limit(200);

      if (appErr) return { data: null, error: appErr.message };

      const apps = (appList ?? []) as CustomerApplication[];
      const appIds = apps.map((a) => a.id);
      const customerIds = [...new Set(apps.map((a) => a.customer_id))];

      const [custRes, docsRes, payRes, txnRes, fupRes, attRes, commRes] = await Promise.all([
        customerIds.length > 0
          ? supabase.from('profiles').select('id, full_name, mobile, email, customer_code, city, state').in('id', customerIds)
          : Promise.resolve({ data: [] }),
        appIds.length > 0
          ? supabase.from('application_documents').select('*').in('application_id', appIds).order('uploaded_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        appIds.length > 0
          ? supabase.from('payments').select('*').in('application_id', appIds)
          : Promise.resolve({ data: [] }),
        supabase.from('payment_transactions').select('*').eq('recorded_by', staffId).order('created_at', { ascending: false }).limit(100),
        supabase.from('staff_followups').select('*').eq('staff_id', staffId).order('due_date', { ascending: true }),
        supabase.from('staff_attendance').select('*').eq('staff_id', staffId).order('work_date', { ascending: false }).limit(120),
        supabase.from('staff_commissions').select('*').eq('staff_id', staffId).order('created_at', { ascending: false }),
      ]);

      return {
        data: {
          applications: apps,
          customers: (custRes.data ?? []) as CustomerProfile[],
          documents: normalizeDocumentRows(docsRes.data as Record<string, unknown>[] | null),
          payments: (payRes.data ?? []) as PaymentRecord[],
          payment_transactions: (txnRes.data ?? []) as PaymentTransaction[],
          followups: (fupRes.data ?? []) as StaffFollowup[],
          attendance: (attRes.data ?? []) as StaffAttendance[],
          commissions: (commRes.data ?? []) as StaffCommission[],
          categories: catalogRes.data?.categories ?? [],
          services: catalogRes.data?.services ?? [],
          business_divisions: divisions.length > 0 ? divisions : DEFAULT_BUSINESS_DIVISIONS,
        },
        error: null,
      };
    }
  }

  return { data: null, error: res.error ?? 'Failed to load staff dashboard.' };
}

export async function staffUpdateAssignedApplication(
  accessToken: string,
  payload: {
    application_id: string;
    status: ApplicationStatus;
    processing_stage: ProcessingStage;
    government_reference_number?: string | null;
    customer_remarks?: string | null;
  }
) {
  const res = await callEdgeFunction<{ application: CustomerApplication }>(
    'staff-portal-ops',
    { action: 'update_assigned_application', ...payload },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status) || payload.status === 'rejected') {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('applications')
        .update({
          status: payload.status,
          processing_stage: payload.processing_stage,
          government_reference_number: payload.government_reference_number ?? null,
          customer_remarks: payload.customer_remarks ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', payload.application_id)
        .select('*')
        .single();
      return {
        data: data ? { application: data as CustomerApplication } : null,
        error: error?.message ?? null,
        status: error ? 400 : 200,
      };
    }
  }
  return res;
}

export async function staffVerifyAssignedDocument(
  accessToken: string,
  payload: {
    document_id: string;
    verification_status: 'verified' | 'rejected';
    rejection_reason?: string | null;
  }
) {
  return callEdgeFunction(
    'staff-portal-ops',
    { action: 'verify_assigned_document', ...payload },
    accessToken
  );
}

export async function staffUploadCompletedDocument(
  accessToken: string,
  payload: {
    application_id: string;
    document_name: string;
    doc_key?: string | null;
    original_filename?: string | null;
    document_category?: 'completed_output' | 'staff_upload';
    storage_path: string;
    mime_type: string;
    file_size: number;
  }
) {
  return callEdgeFunction<{ document: ApplicationDocument }>(
    'staff-portal-ops',
    { action: 'upload_completed_document', ...payload },
    accessToken
  );
}

export async function staffRecordCollection(
  accessToken: string,
  payload: {
    application_id: string;
    payment_mode: 'cash' | 'upi';
    amount: number;
    upi_reference?: string | null;
    notes?: string | null;
  }
) {
  return callEdgeFunction<{ transaction: PaymentTransaction }>(
    'staff-portal-ops',
    { action: 'record_collection', ...payload },
    accessToken
  );
}

export async function staffUpsertFollowup(
  accessToken: string,
  followup: Partial<StaffFollowup>
) {
  return callEdgeFunction<{ followup: StaffFollowup }>(
    'staff-portal-ops',
    { action: 'upsert_followup', followup },
    accessToken
  );
}

export async function staffSubmitDailyReport(
  accessToken: string,
  report: {
    report_date: string;
    apps_processed: number;
    docs_verified: number;
    completed_today: number;
    amount_collected: number;
    notes: string;
  }
) {
  const res = await callEdgeFunction<{ followup?: StaffFollowup; success?: boolean }>(
    'staff-portal-ops',
    { action: 'submit_daily_report', ...report },
    accessToken
  );
  if (!res.error) return res;
  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userRes } = await supabase.auth.getUser();
      const staffId = userRes?.user?.id;
      if (!staffId) {
        return { data: null, error: 'Not signed in.', status: 401 };
      }
      const summaryLine = `Apps: ${report.apps_processed} | Docs: ${report.docs_verified} | Completed: ${report.completed_today} | Collected: Rs.${report.amount_collected}${report.notes ? ` | Notes: ${report.notes}` : ''}`;
      const { data, error } = await supabase
        .from('staff_followups')
        .insert({
          staff_id: staffId,
          title: `[Daily Report] ${report.report_date}`,
          notes: summaryLine,
          due_date: report.report_date,
          priority: 'medium',
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .select('*')
        .single();
      return {
        data: data ? { followup: data as StaffFollowup, success: true } : null,
        error: error?.message ?? null,
        status: error ? 400 : 200,
      };
    }
  }
  return res;
}

export async function staffAttendanceAction(
  accessToken: string,
  type: 'check_in' | 'check_out',
  notes?: string
) {
  const res = await callEdgeFunction<{ attendance: StaffAttendance }>(
    'staff-portal-ops',
    { action: 'attendance_action', type, notes },
    accessToken
  );

  if (res.data && !res.error) {
    return res;
  }

  if (isEdgeFunctionUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userRes } = await supabase.auth.getUser();
      const staffId = userRes?.user?.id;
      if (staffId) {
        const workDate = new Date().toISOString().slice(0, 10);
        const nowIso = new Date().toISOString();
        const { data: existingRow } = await supabase
          .from('staff_attendance')
          .select('*')
          .eq('staff_id', staffId)
          .eq('work_date', workDate)
          .maybeSingle();

        if (type === 'check_in') {
          if (existingRow) {
            return { data: { attendance: existingRow as StaffAttendance }, error: null, status: 200 };
          }
          const { data: inserted, error: insErr } = await supabase
            .from('staff_attendance')
            .insert({
              staff_id: staffId,
              work_date: workDate,
              check_in_at: nowIso,
              notes: notes ?? 'Auto login attendance',
            })
            .select('*')
            .single();
          if (!insErr && inserted) {
            return { data: { attendance: inserted as StaffAttendance }, error: null, status: 200 };
          }
          return { data: null, error: insErr?.message ?? 'Check-in failed', status: 400 };
        }

        if (existingRow) {
          const { data: updated, error: updErr } = await supabase
            .from('staff_attendance')
            .update({ check_out_at: nowIso })
            .eq('id', existingRow.id)
            .select('*')
            .single();
          if (!updErr && updated) {
            return { data: { attendance: updated as StaffAttendance }, error: null, status: 200 };
          }
          return { data: null, error: updErr?.message ?? 'Check-out failed', status: 400 };
        }

        const { data: insertedOut, error: outErr } = await supabase
          .from('staff_attendance')
          .insert({
            staff_id: staffId,
            work_date: workDate,
            check_in_at: nowIso,
            check_out_at: nowIso,
            notes: notes ?? 'Auto logout attendance',
          })
          .select('*')
          .single();
        if (!outErr && insertedOut) {
          return { data: { attendance: insertedOut as StaffAttendance }, error: null, status: 200 };
        }
        return { data: null, error: outErr?.message ?? 'Check-out failed', status: 400 };
      }
    }
  }

  return res;
}

export async function staffChangeOwnPin(
  accessToken: string,
  currentPin: string,
  newPin: string
) {
  return callEdgeFunction<{ success: boolean }>(
    'staff-portal-ops',
    { action: 'change_own_pin', current_pin: currentPin, new_pin: newPin },
    accessToken
  );
}

export async function uploadStaffWalkInDocument(
  staffId: string,
  customerId: string | null,
  docLabel: string,
  file: File
): Promise<{ storage_path: string; mime_type: string; file_size: number } | { error: string }> {
  const err = validateDocumentFile(file);
  if (err) return { error: err };

  const supabase = getSupabaseClient();
  if (!supabase) return { error: 'Supabase is not configured.' };

  const prepared = await compressImageIfNeeded(file);
  const uploadMime = normalizeUploadMimeType(prepared) || 'application/octet-stream';
  const extFromMime =
    uploadMime === 'application/pdf'
      ? 'pdf'
      : uploadMime === 'image/png'
      ? 'png'
      : 'jpg';
  const ext = prepared.name.split('.').pop()?.toLowerCase() || extFromMime;
  const safeName = docLabel.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'document';
  const prefix = customerId ? `${customerId}/walkin` : `walkin/${staffId}`;
  const objectPath = `${prefix}/${Date.now()}-${safeName}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(APP_CONFIG.documentsBucket)
    .upload(objectPath, prepared, { contentType: uploadMime, upsert: false });

  if (uploadErr) {
    return { error: `Document storage upload failed: ${uploadErr.message}` };
  }

  return {
    storage_path: objectPath,
    mime_type: uploadMime,
    file_size: prepared.size,
  };
}

export interface WalkInLookupResult {
  customer: CustomerProfile | null;
  reusable_documents: ApplicationDocument[];
  has_active_membership: boolean;
  membership_discount_percent?: number;
}

export async function staffLookupWalkInCustomer(
  accessToken: string,
  mobile: string
) {
  return callEdgeFunction<WalkInLookupResult>(
    'staff-portal-ops',
    { action: 'lookup_walkin_customer', mobile },
    accessToken
  );
}

export interface StaffWalkInSubmitPayload {
  service_id: string;
  lead_id?: string | null;
  customer_name: string;
  customer_mobile: string;
  customer_email?: string | null;
  customer_city?: string | null;
  applying_for: 'self' | 'someone_else';
  applicant_relationship?: string | null;
  urgent_requested?: boolean;
  form_data: Record<string, unknown>;
  payment_mode: 'pay_later' | 'cash' | 'upi';
  collected_amount?: number;
  upi_reference?: string | null;
  collection_notes?: string | null;
  documents: Array<{
    document_name: string;
    doc_key?: string | null;
    original_filename?: string | null;
    storage_path: string;
    mime_type: string;
    file_size: number;
    source_document_id?: string | null;
  }>;
}

export interface StaffWalkInSubmitResult {
  application: CustomerApplication;
  customer: CustomerProfile;
  payment: PaymentRecord | null;
  transaction: PaymentTransaction | null;
  documents: ApplicationDocument[];
  generated_pin: string | null;
}

export async function staffSubmitWalkInApplication(
  accessToken: string,
  payload: StaffWalkInSubmitPayload
) {
  return callEdgeFunction<StaffWalkInSubmitResult>(
    'staff-portal-ops',
    { action: 'submit_walkin_application', ...payload },
    accessToken
  );
}

