import {
  ALLOWED_DOCUMENT_TYPES,
  APP_CONFIG,
  MAX_DOCUMENT_BYTES,
  normalizeSupportHours,
  normalizeSupportPhone,
  normalizeSupportWhatsapp,
} from '../config/appConfig';
import type {
  ApplicationDocument,
  ApplicationStatus,
  ApplicationStatusHistoryItem,
  BusinessDivision,
  CustomerApplication,
  CustomerProfile,
  CustomerReferral,
  NotificationItem,
  OfferCoupon,
  OfferItem,
  PaymentRecord,
  ProcessingStage,
  ReferralProgram,
  RequiredDocumentSpec,
  ServiceCategory,
  ServiceFormField,
  ServiceItem,
  SupportConfig,
} from '../types/database';
import { DEFAULT_BUSINESS_DIVISIONS } from './businessDivisions';
import {
  normalizeBucketObjectPath,
  normalizeUploadMimeType,
  resolveEffectiveMimeType,
  resolveStorageObjectPath,
} from './documentPreviewService';
import { callEdgeFunction, getSupabaseClient } from './supabaseClient';

export interface RepositoryResult<T> {
  data: T | null;
  error: string | null;
}

// Minimal essential fields only — remaining details are extracted by Venus staff from uploaded documents.
const DEFAULT_ESSENTIAL_SCHEMA: ServiceFormField[] = [
  {
    key: 'applicant_full_name',
    label: 'Applicant Full Name (as per ID)',
    type: 'text',
    required: true,
    placeholder: 'Enter applicant full name',
    essential: true,
  },
  {
    key: 'mobile_number',
    label: 'Applicant Mobile Number',
    type: 'tel',
    required: true,
    placeholder: '10-digit mobile number',
    essential: true,
  },
  {
    key: 'staff_note',
    label: 'Quick Note for Staff (Optional)',
    type: 'text',
    required: false,
    placeholder: 'Any special request (remaining details taken from documents)',
    essential: true,
  },
];

function parseRequiredDocuments(raw: unknown): RequiredDocumentSpec[] {
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => {
      if (typeof item === 'string') {
        return { key: `doc_${idx}`, label: item, required: true };
      }
      const obj = item as Record<string, unknown>;
      return {
        key: String(obj.key ?? `doc_${idx}`),
        label: String(obj.label ?? obj.name ?? `Document ${idx + 1}`),
        required: obj.required !== false,
        hint: obj.hint ? String(obj.hint) : undefined,
      };
    });
  }
  return [
    { key: 'aadhaar', label: 'Aadhaar Card (Front & Back)', required: true },
    { key: 'photo', label: 'Passport Size Photo', required: true },
  ];
}

function parseFormSchema(raw: unknown): ServiceFormField[] {
  if (Array.isArray(raw) && raw.length > 0) {
    // Keep only essential fields (or first 3 core fields) so customer does minimal typing
    const typed = raw as ServiceFormField[];
    const essentialOnly = typed.filter(
      (f) =>
        f.essential === true ||
        f.key === 'service_type' ||
        f.key === 'applicant_full_name' ||
        f.key === 'mobile_number' ||
        f.key === 'shop_name' ||
        f.key === 'enterprise_name' ||
        f.key === 'vehicle_class' ||
        f.key === 'certificate_type' ||
        f.key === 'course_name'
    );
    return essentialOnly.length > 0 ? essentialOnly : DEFAULT_ESSENTIAL_SCHEMA;
  }
  return DEFAULT_ESSENTIAL_SCHEMA;
}

function normalizeStatus(raw: unknown): ApplicationStatus {
  const val = String(raw ?? 'pending').toLowerCase().replace(/\s+/g, '_');
  if (val === 'in_progress' || val === 'processing') return 'in_progress';
  if (val === 'action_required' || val === 'documents_required') return 'action_required';
  if (val === 'completed' || val === 'approved') return 'completed';
  if (val === 'rejected' || val === 'cancelled') return 'rejected';
  return 'pending';
}

function normalizeStage(raw: unknown): ProcessingStage {
  const val = String(raw ?? 'submitted').toLowerCase().replace(/\s+/g, '_');
  if (val.includes('verif')) return 'document_verification';
  if (val.includes('govt') || val.includes('portal')) return 'govt_portal_submission';
  if (val.includes('complet')) return 'completed';
  if (val.includes('process')) return 'processing';
  return 'submitted';
}

function mapServiceRow(row: Record<string, unknown>, catMap?: Map<string, string>): ServiceItem {
  return {
    id: String(row.id),
    category_id: row.category_id ? String(row.category_id) : null,
    category_name: row.category_id
      ? catMap?.get(String(row.category_id)) ?? 'Other Services'
      : 'Other Services',
    name: String(row.name ?? row.title ?? 'Service'),
    slug: row.slug ? String(row.slug) : undefined,
    description: row.description ? String(row.description) : null,
    govt_fee: typeof row.govt_fee === 'number' ? row.govt_fee : Number(row.govt_fee ?? 0),
    third_party_fee:
      typeof row.third_party_fee === 'number'
        ? row.third_party_fee
        : Number(row.third_party_fee ?? 0),
    service_charge:
      typeof row.service_charge === 'number' ? row.service_charge : Number(row.service_charge ?? 0),
    urgent_charge:
      typeof row.urgent_charge === 'number' ? row.urgent_charge : Number(row.urgent_charge ?? 0),
    discount_amount:
      typeof row.discount_amount === 'number' ? row.discount_amount : Number(row.discount_amount ?? 0),
    service_fee:
      typeof row.service_fee === 'number'
        ? row.service_fee
        : typeof row.fee === 'number'
        ? row.fee
        : typeof row.price === 'number'
        ? row.price
        : null,
    staff_commission_type:
      row.staff_commission_type === 'percentage' ? 'percentage' : 'fixed',
    staff_commission_value: Number(row.staff_commission_value ?? 0),
    image_url: row.image_url ? String(row.image_url) : null,
    estimated_time: row.estimated_time
      ? String(row.estimated_time)
      : row.processing_time
      ? String(row.processing_time)
      : null,
    required_documents: parseRequiredDocuments(row.required_documents),
    form_schema: parseFormSchema(row.form_schema),
    membership_discount_eligible: row.membership_discount_eligible !== false,
    token_redemption_eligible: row.token_redemption_eligible !== false,
    is_popular: Boolean(row.is_popular),
    is_active: row.is_active !== false,
  };
}

export async function fetchServiceCatalog(): Promise<
  RepositoryResult<{ categories: ServiceCategory[]; services: ServiceItem[] }>
> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  const [catRes, svcRes] = await Promise.all([
    supabase.from('service_categories').select('*').order('sort_order', { ascending: true }),
    supabase.from('services').select('*').eq('is_active', true),
  ]);

  if (catRes.error) {
    return {
      data: null,
      error: `Unable to load service categories (${catRes.error.code ?? 'DB'}): ${catRes.error.message}`,
    };
  }
  if (svcRes.error) {
    return {
      data: null,
      error: `Unable to load services (${svcRes.error.code ?? 'DB'}): ${svcRes.error.message}`,
    };
  }

  const categories: ServiceCategory[] = (catRes.data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    name: String(row.name ?? row.title ?? 'Category'),
    slug: String(row.slug ?? String(row.name ?? '').toLowerCase().replace(/\s+/g, '-')),
    description: row.description ? String(row.description) : null,
    icon: row.icon ? String(row.icon) : null,
    sort_order: typeof row.sort_order === 'number' ? row.sort_order : 0,
    is_active: row.is_active !== false,
  }));

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const services = (svcRes.data ?? []).map((row: Record<string, unknown>) =>
    mapServiceRow(row, catMap)
  );

  return { data: { categories, services }, error: null };
}

export async function fetchBusinessDivisions(includeHidden = false): Promise<BusinessDivision[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return includeHidden
      ? DEFAULT_BUSINESS_DIVISIONS
      : DEFAULT_BUSINESS_DIVISIONS.filter((d) => d.is_visible);
  }

  let query = supabase
    .from('business_divisions')
    .select('*')
    .order('sort_order', { ascending: true });

  if (!includeHidden) {
    query = query.eq('is_visible', true);
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) {
    return includeHidden
      ? DEFAULT_BUSINESS_DIVISIONS
      : DEFAULT_BUSINESS_DIVISIONS.filter((d) => d.is_visible);
  }

  return (data as Record<string, unknown>[])
    .filter((row) => {
      const s = String(row.slug ?? row.id ?? '').toLowerCase();
      return !s.includes('properties') && !s.includes('medicare') && !s.includes('banking');
    })
    .map((row, idx) => ({
      id: String(row.id),
      slug: String(row.slug ?? row.id),
      name: String(row.name ?? 'Venus Business'),
      name_mr: row.name_mr ? String(row.name_mr) : null,
      name_hi: row.name_hi ? String(row.name_hi) : null,
      short_description: String(row.short_description ?? ''),
      short_description_mr: row.short_description_mr ? String(row.short_description_mr) : null,
      short_description_hi: row.short_description_hi ? String(row.short_description_hi) : null,
      full_description: row.full_description ? String(row.full_description) : null,
      image_url: row.image_url ? String(row.image_url) : null,
      icon_key: (row.icon_key ? String(row.icon_key) : 'building_2') as BusinessDivision['icon_key'],
      listed_services: Array.isArray(row.listed_services)
        ? (row.listed_services as BusinessDivision['listed_services'])
        : [],
      sort_order: typeof row.sort_order === 'number' ? row.sort_order : idx + 1,
      is_visible: row.is_visible !== false,
      created_at: row.created_at ? String(row.created_at) : undefined,
      updated_at: row.updated_at ? String(row.updated_at) : undefined,
    }));
}

export async function fetchOffersMarketplace(userId: string): Promise<
  RepositoryResult<{
    offers: OfferItem[];
    coupons: OfferCoupon[];
    referralProgram: ReferralProgram | null;
    referrals: CustomerReferral[];
  }>
> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const [offersRes, couponsRes, redempRes, refProgRes, refListRes] = await Promise.all([
    supabase
      .from('offers')
      .select('*, offer_services(service_id, services(*))')
      .eq('status', 'published')
      .order('is_featured', { ascending: false })
      .order('expiry_date', { ascending: true }),
    supabase.from('offer_coupons').select('*').order('expiry_date', { ascending: true }),
    supabase
      .from('offer_redemptions')
      .select('coupon_id')
      .eq('customer_id', userId)
      .eq('status', 'applied'),
    supabase.from('referral_programs').select('*').eq('id', 1).maybeSingle(),
    supabase
      .from('customer_referrals')
      .select('*')
      .eq('referrer_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (offersRes.error) {
    return {
      data: null,
      error: `Offers module error (${offersRes.error.code ?? 'DB'}): ${offersRes.error.message}`,
    };
  }

  const now = Date.now();
  const offers: OfferItem[] = (offersRes.data ?? [])
    .filter((row: Record<string, unknown>) => new Date(String(row.expiry_date)).getTime() >= now)
    .map((row: Record<string, unknown>) => {
      const linked = Array.isArray(row.offer_services)
        ? (row.offer_services as Array<{ services: Record<string, unknown> | null }>)
            .map((os) => (os.services ? mapServiceRow(os.services) : null))
            .filter((s): s is ServiceItem => s !== null)
        : [];
      return {
        id: String(row.id),
        title: String(row.title),
        slug: row.slug ? String(row.slug) : null,
        subtitle: row.subtitle ? String(row.subtitle) : null,
        description: String(row.description ?? ''),
        offer_type: String(row.offer_type) as OfferItem['offer_type'],
        festive_tag: row.festive_tag ? String(row.festive_tag) : null,
        banner_url: row.banner_url ? String(row.banner_url) : null,
        discount_type: String(row.discount_type) as OfferItem['discount_type'],
        discount_value: Number(row.discount_value ?? 0),
        max_discount: row.max_discount !== null ? Number(row.max_discount) : null,
        combo_price: row.combo_price !== null ? Number(row.combo_price) : null,
        min_order_amount: Number(row.min_order_amount ?? 0),
        start_date: String(row.start_date),
        expiry_date: String(row.expiry_date),
        eligibility_rules: (row.eligibility_rules as Record<string, unknown>) ?? {},
        members_only: Boolean(
          row.members_only ||
            ((row.eligibility_rules as Record<string, unknown> | null)?.members_only ?? false)
        ),
        terms_conditions: String(row.terms_conditions ?? ''),
        is_featured: Boolean(row.is_featured),
        status: String(row.status) as OfferItem['status'],
        usage_limit: row.usage_limit !== null ? Number(row.usage_limit) : null,
        used_count: Number(row.used_count ?? 0),
        eligible_services: linked,
      };
    });

  const usedCouponIds = new Set(
    (redempRes.data ?? []).map((r: Record<string, unknown>) => String(r.coupon_id))
  );

  const coupons: OfferCoupon[] = (couponsRes.data ?? []).map((row: Record<string, unknown>) => {
    const expired = new Date(String(row.expiry_date)).getTime() < now;
    const isUsed = usedCouponIds.has(String(row.id));
    return {
      id: String(row.id),
      offer_id: row.offer_id ? String(row.offer_id) : null,
      coupon_code: String(row.coupon_code),
      title: String(row.title),
      description: row.description ? String(row.description) : null,
      discount_type: String(row.discount_type) as OfferCoupon['discount_type'],
      discount_value: Number(row.discount_value ?? 0),
      max_discount: row.max_discount !== null ? Number(row.max_discount) : null,
      min_order_amount: Number(row.min_order_amount ?? 0),
      usage_limit: row.usage_limit !== null ? Number(row.usage_limit) : null,
      per_customer_limit: Number(row.per_customer_limit ?? 1),
      used_count: Number(row.used_count ?? 0),
      start_date: String(row.start_date),
      expiry_date: String(row.expiry_date),
      customer_eligibility: String(
        row.customer_eligibility ?? 'all'
      ) as OfferCoupon['customer_eligibility'],
      terms_conditions: String(row.terms_conditions ?? ''),
      is_active: Boolean(row.is_active),
      customer_status: isUsed ? 'used' : expired ? 'expired' : 'available',
    };
  });

  const referralProgram = refProgRes.data
    ? (refProgRes.data as ReferralProgram)
    : null;
  const referrals = (refListRes.data ?? []) as CustomerReferral[];

  return {
    data: { offers, coupons, referralProgram, referrals },
    error: null,
  };
}

export async function validateOfferOnServer(
  params: { offer_id?: string; coupon_code?: string; service_ids: string[] },
  accessToken: string
): Promise<
  RepositoryResult<{
    valid: boolean;
    offer_id?: string;
    coupon_id?: string;
    coupon_code?: string;
    title: string;
    original_amount: number;
    discount_amount: number;
    final_amount: number;
  }>
> {
  const res = await callEdgeFunction<{
    valid: boolean;
    offer_id?: string;
    coupon_id?: string;
    coupon_code?: string;
    title: string;
    original_amount: number;
    discount_amount: number;
    final_amount: number;
  }>('validate-offer', params, accessToken);

  if (res.error || !res.data) {
    return { data: null, error: res.error ?? 'Offer validation failed.' };
  }
  return { data: res.data, error: null };
}

export async function fetchCustomerApplications(
  customerId: string,
  page = 0,
  pageSize = 20
): Promise<RepositoryResult<{ items: CustomerApplication[]; total: number }>> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from('applications')
    .select('*, services(name)', { count: 'exact' })
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    return {
      data: null,
      error: `Could not fetch applications (${error.code ?? 'DB'}): ${error.message}`,
    };
  }

  const items: CustomerApplication[] = (data ?? []).map((row: Record<string, unknown>) => {
    const svc = row.services as Record<string, unknown> | null;
    return {
      id: String(row.id),
      application_number: String(row.application_number ?? row.id),
      customer_id: String(row.customer_id),
      service_id: String(row.service_id ?? ''),
      service_name: svc?.name ? String(svc.name) : String(row.service_name ?? 'Service Request'),
      assigned_staff_id: row.assigned_staff_id ? String(row.assigned_staff_id) : null,
      urgent_requested: Boolean(row.urgent_requested),
      govt_fee_snapshot:
        row.govt_fee_snapshot !== null && row.govt_fee_snapshot !== undefined
          ? Number(row.govt_fee_snapshot)
          : null,
      service_charge_snapshot:
        row.service_charge_snapshot !== null && row.service_charge_snapshot !== undefined
          ? Number(row.service_charge_snapshot)
          : null,
      urgent_charge_snapshot:
        row.urgent_charge_snapshot !== null && row.urgent_charge_snapshot !== undefined
          ? Number(row.urgent_charge_snapshot)
          : null,
      status: normalizeStatus(row.status),
      processing_stage: normalizeStage(row.processing_stage ?? row.stage),
      government_reference_number: row.government_reference_number
        ? String(row.government_reference_number)
        : null,
      customer_remarks: row.customer_remarks ? String(row.customer_remarks) : null,
      service_fee: typeof row.service_fee === 'number' ? row.service_fee : null,
      applied_offer_id: row.applied_offer_id ? String(row.applied_offer_id) : null,
      applied_coupon_id: row.applied_coupon_id ? String(row.applied_coupon_id) : null,
      discount_amount: typeof row.discount_amount === 'number' ? row.discount_amount : 0,
      membership_id: row.membership_id ? String(row.membership_id) : null,
      membership_discount_amount: Number(row.membership_discount_amount ?? 0),
      tokens_used: Number(row.tokens_used ?? 0),
      final_payable_amount:
        typeof row.final_payable_amount === 'number' ? row.final_payable_amount : null,
      applying_for: row.applying_for === 'someone_else' ? 'someone_else' : 'self',
      applicant_relationship: row.applicant_relationship
        ? String(row.applicant_relationship)
        : null,
      payment_preference: row.payment_preference === 'pay_now' ? 'pay_now' : 'pay_later',
      form_data: (row.form_data as Record<string, string>) ?? {},
      submitted_at: String(row.submitted_at ?? row.created_at ?? new Date().toISOString()),
      updated_at: row.updated_at ? String(row.updated_at) : undefined,
    };
  });

  return { data: { items, total: count ?? items.length }, error: null };
}

export async function fetchApplicationDetail(applicationId: string): Promise<
  RepositoryResult<{
    history: ApplicationStatusHistoryItem[];
    documents: ApplicationDocument[];
  }>
> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const [histRes, docRes] = await Promise.all([
    supabase
      .from('application_status_history')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: true }),
    supabase
      .from('application_documents')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false }),
  ]);

  if (histRes.error) {
    return { data: null, error: `Could not load status history: ${histRes.error.message}` };
  }
  if (docRes.error) {
    return { data: null, error: `Could not load documents: ${docRes.error.message}` };
  }

  const history: ApplicationStatusHistoryItem[] = (histRes.data ?? []).map(
    (row: Record<string, unknown>) => ({
      id: String(row.id),
      application_id: String(row.application_id),
      status: String(row.status ?? 'pending'),
      stage: row.stage ? String(row.stage) : null,
      customer_remarks: row.customer_remarks ? String(row.customer_remarks) : null,
      created_at: String(row.created_at ?? new Date().toISOString()),
    })
  );

  const documents: ApplicationDocument[] = (docRes.data ?? []).map(
    (row: Record<string, unknown>) => {
      const storagePath = resolveStorageObjectPath(row as Partial<ApplicationDocument>);
      const originalFilename = row.original_filename ? String(row.original_filename) : null;
      const mimeType = resolveEffectiveMimeType(
        row.mime_type ? String(row.mime_type) : undefined,
        originalFilename,
        storagePath
      );
      return {
        id: String(row.id),
        application_id: row.application_id ? String(row.application_id) : null,
        customer_id: String(row.customer_id),
        document_name: String(row.document_name ?? 'Document'),
        doc_key: row.doc_key ? String(row.doc_key) : null,
        original_filename: originalFilename,
        storage_path: storagePath,
        mime_type: mimeType,
        file_size: Number(row.file_size ?? 0),
        verification_status: String(
          row.verification_status ?? 'pending'
        ) as ApplicationDocument['verification_status'],
        rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
        replacement_requested: Boolean(row.replacement_requested),
        document_category:
          (row.document_category as ApplicationDocument['document_category']) ?? 'customer_upload',
        uploaded_by: row.uploaded_by ? String(row.uploaded_by) : null,
        verified_by: row.verified_by ? String(row.verified_by) : null,
        verified_at: row.verified_at ? String(row.verified_at) : null,
        expires_at: row.expires_at ? String(row.expires_at) : null,
        is_reusable: row.is_reusable !== false,
        source_document_id: row.source_document_id ? String(row.source_document_id) : null,
        uploaded_at: String(row.uploaded_at ?? row.created_at ?? new Date().toISOString()),
      };
    }
  );

  return { data: { history, documents }, error: null };
}

export async function fetchCustomerDocuments(
  customerId: string
): Promise<RepositoryResult<ApplicationDocument[]>> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('application_documents')
    .select('*, applications(application_number, services(name))')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (error) {
    return {
      data: null,
      error: `Could not fetch documents (${error.code ?? 'DB'}): ${error.message}`,
    };
  }

  const docs: ApplicationDocument[] = (data ?? []).map((row: Record<string, unknown>) => {
    const app = row.applications as Record<string, unknown> | null;
    const svc = app?.services as Record<string, unknown> | null;
    const storagePath = resolveStorageObjectPath(row as Partial<ApplicationDocument>);
    const originalFilename = row.original_filename ? String(row.original_filename) : null;
    const mimeType = resolveEffectiveMimeType(
      row.mime_type ? String(row.mime_type) : undefined,
      originalFilename,
      storagePath
    );
    return {
      id: String(row.id),
      application_id: row.application_id ? String(row.application_id) : null,
      application_number: app?.application_number ? String(app.application_number) : undefined,
      service_name: svc?.name ? String(svc.name) : undefined,
      customer_id: String(row.customer_id),
      document_name: String(row.document_name ?? 'Document'),
      doc_key: row.doc_key ? String(row.doc_key) : null,
      original_filename: originalFilename,
      storage_path: storagePath,
      mime_type: mimeType,
      file_size: Number(row.file_size ?? 0),
      verification_status: String(
        row.verification_status ?? 'pending'
      ) as ApplicationDocument['verification_status'],
      rejection_reason: row.rejection_reason ? String(row.rejection_reason) : null,
      replacement_requested: Boolean(row.replacement_requested),
      document_category: (row.document_category as ApplicationDocument['document_category']) ?? 'customer_upload',
      uploaded_by: row.uploaded_by ? String(row.uploaded_by) : null,
      verified_by: row.verified_by ? String(row.verified_by) : null,
      verified_at: row.verified_at ? String(row.verified_at) : null,
      expires_at: row.expires_at ? String(row.expires_at) : null,
      is_reusable: row.is_reusable !== false,
      source_document_id: row.source_document_id ? String(row.source_document_id) : null,
      uploaded_at: String(row.uploaded_at ?? row.created_at ?? new Date().toISOString()),
    };
  });

  return { data: docs, error: null };
}

export async function fetchCustomerPayments(
  customerId: string
): Promise<RepositoryResult<PaymentRecord[]>> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('payments')
    .select('*, applications(application_number, services(name))')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (error) {
    return {
      data: null,
      error: `Could not fetch payment history (${error.code ?? 'DB'}): ${error.message}`,
    };
  }

  const items: PaymentRecord[] = (data ?? []).map((row: Record<string, unknown>) => {
    const app = row.applications as Record<string, unknown> | null;
    const svc = app?.services as Record<string, unknown> | null;
    return {
      id: String(row.id),
      application_id: String(row.application_id),
      application_number: app?.application_number ? String(app.application_number) : undefined,
      service_name: svc?.name ? String(svc.name) : undefined,
      customer_id: String(row.customer_id),
      service_fee: Number(row.service_fee ?? 0),
      amount_paid: Number(row.amount_paid ?? 0),
      tokens_used: Number(row.tokens_used ?? 0),
      balance_due:
        typeof row.balance_due === 'number'
          ? row.balance_due
          : Math.max(0, Number(row.service_fee ?? 0) - Number(row.amount_paid ?? 0)),
      payment_status: String(
        row.payment_status ?? row.status ?? 'pending'
      ) as PaymentRecord['payment_status'],
      transaction_reference: row.transaction_reference ? String(row.transaction_reference) : null,
      payment_method: row.payment_method ? String(row.payment_method) : null,
      payment_mode: row.payment_mode ? String(row.payment_mode) : null,
      upi_reference: row.upi_reference ? String(row.upi_reference) : null,
      refund_reason: row.refund_reason ? String(row.refund_reason) : null,
      refunded_at: row.refunded_at ? String(row.refunded_at) : null,
      payment_preference:
        row.payment_preference === 'pay_now'
          ? 'pay_now'
          : row.payment_preference === 'pay_later'
          ? 'pay_later'
          : undefined,
      receipt_url: row.receipt_url ? String(row.receipt_url) : null,
      paid_at: row.paid_at ? String(row.paid_at) : null,
      created_at: String(row.created_at ?? new Date().toISOString()),
    };
  });

  return { data: items, error: null };
}

export async function fetchCustomerNotifications(
  userId: string
): Promise<RepositoryResult<NotificationItem[]>> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return {
      data: null,
      error: `Could not fetch notifications (${error.code ?? 'DB'}): ${error.message}`,
    };
  }

  const items: NotificationItem[] = (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    user_id: String(row.user_id),
    application_id: row.application_id ? String(row.application_id) : null,
    type: String(row.type ?? 'application_processing'),
    title: String(row.title ?? 'Notification'),
    message: String(row.message ?? ''),
    is_read: Boolean(row.is_read),
    created_at: String(row.created_at ?? new Date().toISOString()),
  }));

  return { data: items, error: null };
}

export async function markNotificationRead(notificationId: string): Promise<RepositoryResult<boolean>> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: true, error: null };
}

export async function updateCustomerProfile(
  userId: string,
  updates: Pick<CustomerProfile, 'full_name' | 'email' | 'address' | 'city' | 'state' | 'pincode'>
): Promise<RepositoryResult<CustomerProfile>> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, error: 'Supabase is not configured.' };

  const safePayload = {
    full_name: updates.full_name.trim(),
    email: updates.email ? updates.email.trim() : null,
    address: updates.address ? updates.address.trim() : null,
    city: updates.city ? updates.city.trim() : null,
    state: updates.state ? updates.state.trim() : null,
    pincode: updates.pincode ? updates.pincode.trim() : null,
  };

  const { data, error } = await supabase
    .from('profiles')
    .update(safePayload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    return {
      data: null,
      error: `Could not update profile (${error.code ?? 'DB'}): ${error.message}`,
    };
  }

  return { data: data as CustomerProfile, error: null };
}

export async function fetchSupportConfig(): Promise<SupportConfig> {
  const fallback: SupportConfig = {
    phone: APP_CONFIG.support.phone,
    whatsapp: APP_CONFIG.support.whatsapp,
    email: APP_CONFIG.support.email,
    hours: APP_CONFIG.support.hours,
    businessName: APP_CONFIG.brandName,
    tagline: APP_CONFIG.tagline,
    officeAddress: APP_CONFIG.office.addressLine,
    officeMapUrl: APP_CONFIG.office.mapUrl,
    androidApkUrl: APP_CONFIG.mobileApp.apkUrl || undefined,
    androidApkVersion: APP_CONFIG.mobileApp.apkVersion,
    bannerText: '',
    announcements: [],
    faqs: [
      {
        question: 'How do I activate my Venus One customer account?',
        answer:
          'Customer registration is automatic! Once you complete registration with your 10-digit mobile number and 6-digit PIN, you can sign in immediately.',
      },
      {
        question: 'Can I submit an application for a family member or someone else?',
        answer:
          'Yes. In Step 2 of Apply, choose "Someone Else" and enter the applicant name, mobile number, and relationship. Our staff extracts remaining particulars directly from the uploaded documents.',
      },
      {
        question: 'What payment options are available when submitting?',
        answer:
          'You can choose Pay Now (Online) or Pay Later (Cash / Offline at the Venus office). Offers and coupon discounts are calculated on the server before payment confirmation.',
      },
      {
        question: 'Which document formats are accepted for service applications?',
        answer:
          'Only PDF, JPG, and PNG files up to 5 MB per document are accepted. All uploaded identity documents are stored in private storage.',
      },
    ],
  };

  const supabase = getSupabaseClient();
  if (!supabase) return fallback;

  const { data, error } = await supabase
    .from('app_support_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return fallback;

  return {
    phone: normalizeSupportPhone((data.support_phone as string) || fallback.phone),
    whatsapp: normalizeSupportWhatsapp((data.support_whatsapp as string) || fallback.whatsapp),
    email: (data.support_email as string) || fallback.email,
    hours: normalizeSupportHours((data.support_hours as string) || fallback.hours),
    businessName: (data.business_name as string) || fallback.businessName,
    tagline: (data.tagline as string) || fallback.tagline,
    officeAddress: (data.office_address as string) || fallback.officeAddress,
    officeMapUrl: (data.office_map_url as string) || fallback.officeMapUrl,
    androidApkUrl: (data.android_apk_url as string) || fallback.androidApkUrl,
    androidApkVersion: (data.android_apk_version as string) || fallback.androidApkVersion,
    bannerText: (data.banner_text as string) || '',
    announcements: Array.isArray(data.announcements) ? data.announcements : [],
    faqs: Array.isArray(data.faqs) && data.faqs.length > 0 ? data.faqs : fallback.faqs,
  };
}

export function validateDocumentFile(file: File): string | null {
  const effectiveType = normalizeUploadMimeType(file);
  if (!ALLOWED_DOCUMENT_TYPES.includes(effectiveType as (typeof ALLOWED_DOCUMENT_TYPES)[number])) {
    return 'Unsupported file format. Only PDF, JPG, JPEG, and PNG files are allowed.';
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return 'File size exceeds the 5 MB limit. Please upload a smaller file.';
  }
  return null;
}

export async function compressImageIfNeeded(file: File): Promise<File> {
  const effectiveType = normalizeUploadMimeType(file);
  if (!effectiveType.startsWith('image/') || file.size < 450 * 1024) {
    if (file.type !== effectiveType && effectiveType) {
      return new File([file], file.name, { type: effectiveType });
    }
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function uploadPrivateDocument(
  customerId: string,
  docKey: string,
  file: File
): Promise<RepositoryResult<{ storage_path: string; mime_type: string; file_size: number }>> {
  const validationError = validateDocumentFile(file);
  if (validationError) {
    return { data: null, error: validationError };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  const prepared = await compressImageIfNeeded(file);
  const uploadMime = normalizeUploadMimeType(prepared) || 'application/octet-stream';
  const extFromMime =
    uploadMime === 'application/pdf'
      ? 'pdf'
      : uploadMime === 'image/png'
      ? 'png'
      : 'jpg';
  const ext = prepared.name.split('.').pop()?.toLowerCase() || extFromMime;
  const safeKey = docKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `${customerId}/${Date.now()}-${safeKey}.${ext}`;

  const { error } = await supabase.storage
    .from(APP_CONFIG.documentsBucket)
    .upload(objectPath, prepared, {
      contentType: uploadMime,
      upsert: false,
    });

  if (error) {
    return {
      data: null,
      error: `Private document upload failed: ${error.message}`,
    };
  }

  return {
    data: {
      storage_path: objectPath,
      mime_type: uploadMime,
      file_size: prepared.size,
    },
    error: null,
  };
}

export async function requestDocumentSignedUrl(
  documentId: string,
  accessToken: string,
  download = false,
  storagePath?: string,
  preferredFileName?: string
): Promise<RepositoryResult<string>> {
  const res = await callEdgeFunction<{ signed_url: string; filename?: string }>(
    'sign-document-url',
    { document_id: documentId, download, filename: preferredFileName },
    accessToken
  );

  if (res.data?.signed_url) {
    return { data: res.data.signed_url, error: null };
  }

  // Strictly enforce explicit permission / session denials from backend
  if (res.status === 401 || res.status === 403) {
    return { data: null, error: res.error ?? 'Access denied to this document.' };
  }

  // Fallback to direct RLS-authorized storage signed URL if Edge Function is unavailable or file is in alternate private bucket.
  // Storage RLS enforces private bucket access strictly for owner, admin, or staff assigned to that customer.
  if (storagePath && !storagePath.includes('..')) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userCheck } = await supabase.auth.getUser();
      if (!userCheck.user) {
        return { data: null, error: 'Active login session required to access documents.' };
      }

      const safeName = preferredFileName
        ? preferredFileName.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 100)
        : true;
      const candidateBuckets = Array.from(
        new Set([APP_CONFIG.documentsBucket, 'customer-documents', 'application-documents'])
      );

      for (const bucketName of candidateBuckets) {
        const objectPath = normalizeBucketObjectPath(storagePath, bucketName);
        if (!objectPath || objectPath.includes('..')) continue;
        const { data, error } = await supabase.storage
          .from(bucketName)
          .createSignedUrl(objectPath, 300, download ? { download: safeName } : undefined);
        if (!error && data?.signedUrl) {
          return { data: data.signedUrl, error: null };
        }
      }
    }
  }

  return { data: null, error: res.error ?? 'Could not generate temporary view link.' };
}

export async function createCustomerVaultDocument(params: {
  customerId: string;
  docKey: string;
  documentName: string;
  file: File;
}): Promise<RepositoryResult<ApplicationDocument>> {
  const { customerId, docKey, documentName, file } = params;
  const cleanName = documentName.trim();
  if (!cleanName) {
    return { data: null, error: 'Document name is required.' };
  }

  const uploadRes = await uploadPrivateDocument(customerId, docKey, file);
  if (uploadRes.error || !uploadRes.data) {
    return { data: null, error: uploadRes.error ?? 'Could not upload document.' };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  const cleanFilename = file.name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('application_documents')
    .insert({
      application_id: null,
      customer_id: customerId,
      document_name: cleanName,
      doc_key: docKey,
      original_filename: cleanFilename,
      storage_path: uploadRes.data.storage_path,
      mime_type: uploadRes.data.mime_type,
      file_size: uploadRes.data.file_size,
      verification_status: 'pending',
      document_category: 'kyc_vault',
      is_reusable: true,
      uploaded_by: customerId,
    })
    .select('*')
    .single();

  if (error || !data) {
    // Clean up orphaned file on DB insert failure
    await supabase.storage
      .from(APP_CONFIG.documentsBucket)
      .remove([uploadRes.data.storage_path])
      .catch(() => undefined);
    return {
      data: null,
      error: error
        ? `Could not save document record: ${error.message}`
        : 'Could not save document record.',
    };
  }

  const row = data as Record<string, unknown>;
  const createdDoc: ApplicationDocument = {
    id: String(row.id),
    application_id: row.application_id ? String(row.application_id) : null,
    customer_id: String(row.customer_id ?? customerId),
    document_name: String(row.document_name ?? cleanName),
    doc_key: row.doc_key ? String(row.doc_key) : docKey,
    original_filename: row.original_filename ? String(row.original_filename) : cleanFilename,
    storage_path: String(row.storage_path ?? uploadRes.data.storage_path),
    mime_type: String(row.mime_type ?? uploadRes.data.mime_type),
    file_size: Number(row.file_size ?? uploadRes.data.file_size),
    verification_status: (row.verification_status as ApplicationDocument['verification_status']) ?? 'pending',
    document_category: (row.document_category as ApplicationDocument['document_category']) ?? 'kyc_vault',
    uploaded_by: row.uploaded_by ? String(row.uploaded_by) : customerId,
    is_reusable: row.is_reusable !== false,
    uploaded_at: String(row.uploaded_at ?? row.created_at ?? nowIso),
  };

  return { data: createdDoc, error: null };
}

export async function deleteCustomerDocument(params: {
  documentId: string;
  customerId: string;
  storagePath?: string | null;
}): Promise<RepositoryResult<boolean>> {
  const { documentId, customerId, storagePath } = params;
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  const { data: deletedRows, error } = await supabase
    .from('application_documents')
    .delete()
    .eq('id', documentId)
    .eq('customer_id', customerId)
    .select('id');

  if (error) {
    return {
      data: null,
      error: `Could not remove document (${error.code ?? 'DB'}): ${error.message}`,
    };
  }

  if (!deletedRows || deletedRows.length === 0) {
    return {
      data: null,
      error: 'Document could not be removed or permission was denied.',
    };
  }

  // Best-effort storage cleanup only if no other document record references the same object
  if (storagePath && !storagePath.includes('..')) {
    const { data: remainingRefs } = await supabase
      .from('application_documents')
      .select('id')
      .eq('storage_path', storagePath)
      .limit(1);

    if (!remainingRefs || remainingRefs.length === 0) {
      const candidateBuckets = Array.from(
        new Set([APP_CONFIG.documentsBucket, 'customer-documents', 'application-documents'])
      );
      for (const bucketName of candidateBuckets) {
        const objectPath = normalizeBucketObjectPath(storagePath, bucketName);
        if (!objectPath || !objectPath.startsWith(`${customerId}/`)) continue;
        await supabase.storage.from(bucketName).remove([objectPath]).catch(() => undefined);
      }
    }
  }

  return { data: true, error: null };
}

