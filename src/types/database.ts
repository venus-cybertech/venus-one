export type AccountStatus = 'pending' | 'approved' | 'active' | 'rejected' | 'suspended';

export interface StaffPermissions {
  view_assigned_apps?: boolean;
  update_app_status?: boolean;
  verify_documents?: boolean;
  upload_completed_docs?: boolean;
  record_cash_collections?: boolean;
  request_upi_verification?: boolean;
  manage_followups?: boolean;
  view_own_commissions?: boolean;
  // Lead Management Permissions
  create_lead_id?: boolean;
  assign_leads?: boolean;
  convert_leads?: boolean;
  archive_leads?: boolean;
  bulk_whatsapp?: boolean;
  export_lead_reports?: boolean;
  view_archived_leads?: boolean;
}

export interface CustomerProfile {
  id: string;
  full_name: string;
  mobile: string;
  email: string | null;
  role?: 'customer' | 'staff' | 'lead_manager' | 'admin' | 'super_admin' | string;
  account_status?: AccountStatus;
  is_active?: boolean;
  customer_code?: string;
  staff_code?: string | null;
  department?: string | null;
  permissions?: StaffPermissions;
  assigned_service_ids?: string[];
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface ServiceFormField {
  key: string;
  label: string;
  type: 'text' | 'tel' | 'email' | 'date' | 'select' | 'textarea' | 'radio';
  required: boolean;
  placeholder?: string;
  options?: string[];
  essential?: boolean;
}

export interface RequiredDocumentSpec {
  key: string;
  label: string;
  required: boolean;
  hint?: string;
  accepted_mime_types?: string[];
  max_age_days?: number | null;
  requires_recent?: boolean;
}

export interface ServiceItem {
  id: string;
  category_id: string | null;
  category_name?: string;
  name: string;
  slug?: string;
  description: string | null;
  govt_fee?: number;
  third_party_fee?: number;
  service_charge?: number;
  urgent_charge?: number;
  discount_amount?: number;
  service_fee: number | null;
  staff_commission_type?: 'fixed' | 'percentage';
  staff_commission_value?: number;
  membership_discount_eligible?: boolean;
  token_redemption_eligible?: boolean;
  image_url?: string | null;
  estimated_time: string | null;
  required_documents: RequiredDocumentSpec[];
  form_schema: ServiceFormField[];
  is_popular?: boolean;
  is_active?: boolean;
}

export type ApplicationStatus =
  | 'pending'
  | 'in_progress'
  | 'action_required'
  | 'completed'
  | 'rejected';

export type ProcessingStage =
  | 'submitted'
  | 'document_verification'
  | 'processing'
  | 'govt_portal_submission'
  | 'completed';

export type PaymentPreference = 'pay_now' | 'pay_later';

export interface CustomerApplication {
  id: string;
  application_number: string;
  customer_id: string;
  service_id: string;
  service_name?: string;
  assigned_staff_id?: string | null;
  urgent_requested?: boolean;
  govt_fee_snapshot?: number | null;
  third_party_fee_snapshot?: number | null;
  service_charge_snapshot?: number | null;
  urgent_charge_snapshot?: number | null;
  rate_revised_by?: string | null;
  rate_revised_at?: string | null;
  status: ApplicationStatus;
  processing_stage: ProcessingStage;
  government_reference_number?: string | null;
  customer_remarks?: string | null;
  service_fee: number | null;
  applied_offer_id?: string | null;
  applied_coupon_id?: string | null;
  discount_amount?: number;
  membership_id?: string | null;
  membership_discount_amount?: number;
  tokens_used?: number;
  final_payable_amount?: number | null;
  applying_for?: 'self' | 'someone_else';
  applicant_relationship?: string | null;
  payment_preference?: PaymentPreference;
  lead_id?: string | null;
  lead_code?: string | null;
  form_data: Record<string, string>;
  submitted_at: string;
  updated_at?: string;
}

export type DocumentVerificationStatus = 'pending' | 'verified' | 'rejected';
export type DocumentCategory =
  | 'customer_upload'
  | 'completed_output'
  | 'admin_upload'
  | 'staff_upload'
  | 'kyc_vault';

export interface ApplicationDocument {
  id: string;
  application_id: string | null;
  application_number?: string;
  service_name?: string;
  customer_id: string;
  document_name: string;
  doc_key?: string | null;
  original_filename?: string | null;
  storage_path: string;
  mime_type: string;
  file_size: number;
  verification_status: DocumentVerificationStatus;
  rejection_reason?: string | null;
  replacement_requested?: boolean;
  document_category?: DocumentCategory;
  uploaded_by?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  expires_at?: string | null;
  is_reusable?: boolean;
  source_document_id?: string | null;
  uploaded_at: string;
}

export interface ApplicationStatusHistoryItem {
  id: string;
  application_id: string;
  status: string;
  stage?: string | null;
  customer_remarks?: string | null;
  created_at: string;
}

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface PaymentRecord {
  id: string;
  application_id: string;
  application_number?: string;
  service_name?: string;
  customer_id: string;
  service_fee: number;
  amount_paid: number;
  tokens_used?: number;
  balance_due?: number;
  payment_status: PaymentStatus;
  transaction_reference: string | null;
  payment_method?: string | null;
  payment_mode?: string | null;
  upi_reference?: string | null;
  collected_by?: string | null;
  verified_by?: string | null;
  refund_reason?: string | null;
  refunded_at?: string | null;
  payment_preference?: PaymentPreference;
  receipt_url?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface PaymentTransaction {
  id: string;
  payment_id?: string | null;
  application_id: string;
  customer_id: string;
  transaction_type: 'collection' | 'upi_verification_request' | 'refund';
  payment_mode: 'cash' | 'upi' | 'online';
  amount: number;
  upi_reference?: string | null;
  verification_status: 'pending' | 'verified' | 'rejected';
  recorded_by?: string | null;
  verified_by?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface FinancialEntry {
  id: string;
  entry_type: 'income' | 'expense';
  category: string;
  title: string;
  amount: number;
  payment_mode: 'cash' | 'upi' | 'bank_transfer' | 'online';
  entry_date: string;
  reference_no?: string | null;
  notes?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface StaffCommission {
  id: string;
  staff_id: string;
  application_id: string;
  service_id?: string | null;
  service_name?: string | null;
  commission_amount: number;
  rule_snapshot?: string | null;
  payout_status: 'pending' | 'approved' | 'paid';
  payout_reference?: string | null;
  payout_period_type?: 'single' | 'daily' | 'monthly' | 'all' | null;
  payout_period_label?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface StaffFollowup {
  id: string;
  staff_id: string;
  application_id?: string | null;
  customer_id?: string | null;
  title: string;
  notes?: string | null;
  due_date: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'completed';
  completed_at?: string | null;
  created_at: string;
}

export interface StaffAttendance {
  id: string;
  staff_id: string;
  work_date: string;
  check_in_at: string;
  check_out_at?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface CustomerAttendance {
  id: string;
  customer_id: string;
  attendance_date: string;
  status: 'present' | 'desk_visit' | 'batch_class' | 'absent';
  notes?: string | null;
  recorded_by?: string | null;
  created_at?: string;
}

export interface AuditLogItem {
  id: string;
  actor_id?: string | null;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  active: boolean;
  created_at?: string;
}

export interface BusinessSettings {
  id?: number;
  business_name?: string;
  tagline?: string;
  logo_url?: string;
  android_apk_url?: string;
  android_apk_version?: string;
  office_address?: string;
  office_map_url?: string;
  support_phone?: string;
  support_whatsapp?: string;
  support_email?: string;
  support_hours?: string;
  banner_text?: string;
  announcements?: AnnouncementItem[];
}

export interface NotificationItem {
  id: string;
  user_id: string;
  application_id?: string | null;
  type:
    | 'application_submitted'
    | 'documents_required'
    | 'document_rejected'
    | 'application_processing'
    | 'application_completed'
    | 'payment_update'
    | string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export type OfferType = 'featured' | 'festive' | 'combo' | 'service_discount' | 'limited_time';
export type DiscountType = 'fixed' | 'percentage';
export type OfferStatus = 'draft' | 'published' | 'inactive';

export interface OfferItem {
  id: string;
  title: string;
  slug?: string | null;
  subtitle?: string | null;
  description: string;
  offer_type: OfferType;
  festive_tag?: string | null;
  banner_url?: string | null;
  discount_type: DiscountType;
  discount_value: number;
  max_discount?: number | null;
  combo_price?: number | null;
  min_order_amount: number;
  start_date: string;
  expiry_date: string;
  eligibility_rules?: Record<string, unknown>;
  members_only?: boolean;
  terms_conditions: string;
  is_featured: boolean;
  status: OfferStatus;
  usage_limit?: number | null;
  used_count: number;
  eligible_services: ServiceItem[];
}

export interface OfferCoupon {
  id: string;
  offer_id?: string | null;
  coupon_code: string;
  title: string;
  description?: string | null;
  discount_type: DiscountType;
  discount_value: number;
  max_discount?: number | null;
  min_order_amount: number;
  usage_limit?: number | null;
  per_customer_limit: number;
  used_count: number;
  start_date: string;
  expiry_date: string;
  customer_eligibility: 'all' | 'new_customers' | 'existing_customers';
  terms_conditions: string;
  is_active: boolean;
  customer_status?: 'available' | 'used' | 'expired';
}

export interface ReferralProgram {
  id: number;
  title: string;
  description: string;
  reward_amount: number;
  terms_conditions: string;
  is_active: boolean;
}

export interface CustomerReferral {
  id: string;
  referrer_id: string;
  referral_code: string;
  referred_name?: string | null;
  reward_amount: number;
  reward_status: 'pending' | 'eligible' | 'credited' | 'expired';
  created_at: string;
}

export interface AppliedOfferSelection {
  offer?: OfferItem | null;
  coupon?: OfferCoupon | null;
  services: ServiceItem[];
  original_amount: number;
  discount_amount: number;
  final_amount: number;
}

export type MembershipStatus = 'pending_payment' | 'active' | 'expired' | 'cancelled';
export type MembershipPaymentStatus = 'pending' | 'verified' | 'failed' | 'refunded';
export type WalletTransactionType = 'credit' | 'debit' | 'adjustment';

export interface MembershipPlanConfig {
  id: number;
  plan_name: string;
  tagline: string;
  price: number;
  validity_days: number;
  token_credit_amount: number;
  service_discount_percent: number;
  exclude_govt_fees: boolean;
  priority_support_enabled: boolean;
  priority_support_note: string;
  benefits: string[];
  terms_conditions: string;
  is_active: boolean;
  updated_at?: string;
}

export interface CustomerMembership {
  id: string;
  customer_id: string;
  membership_number: string;
  plan_id: number;
  status: MembershipStatus;
  purchase_price: number;
  discount_percent: number;
  starts_at: string | null;
  expires_at: string | null;
  renewed_from_id?: string | null;
  priority_support: boolean;
  activated_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface MembershipPayment {
  id: string;
  membership_id: string;
  customer_id: string;
  payment_type: 'purchase' | 'renewal';
  amount: number;
  payment_mode: 'online' | 'upi' | 'cash';
  payment_status: MembershipPaymentStatus;
  transaction_reference?: string | null;
  upi_reference?: string | null;
  tokens_credited: number;
  verified_by?: string | null;
  verified_at?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface MembershipWallet {
  customer_id: string;
  token_balance: number;
  total_credited: number;
  total_debited: number;
  updated_at: string;
}

export interface WalletTransaction {
  id: string;
  customer_id: string;
  membership_id?: string | null;
  membership_payment_id?: string | null;
  application_id?: string | null;
  transaction_type: WalletTransactionType;
  amount: number;
  balance_before: number;
  balance_after: number;
  description: string;
  reference_code?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface CustomerMembershipState {
  plan: MembershipPlanConfig;
  activeMembership: CustomerMembership | null;
  memberships: CustomerMembership[];
  membershipPayments: MembershipPayment[];
  wallet: MembershipWallet;
  walletTransactions: WalletTransaction[];
}

export interface ServicePricingBreakdown {
  original_price: number;
  govt_fee: number;
  third_party_fee: number;
  service_charge: number;
  urgent_charge: number;
  offer_discount: number;
  membership_discount: number;
  membership_discount_percent: number;
  membership_discount_eligible: boolean;
  membership_active: boolean;
  token_redemption_eligible: boolean;
  max_tokens_usable: number;
  tokens_used: number;
  final_payable_amount: number;
}

export interface SupportConfig {
  phone: string;
  whatsapp: string;
  email: string;
  hours: string;
  businessName?: string;
  tagline?: string;
  officeAddress?: string;
  officeMapUrl?: string;
  androidApkUrl?: string;
  androidApkVersion?: string;
  bannerText?: string;
  announcements?: AnnouncementItem[];
  faqs: Array<{ question: string; answer: string }>;
}

export type BusinessDivisionIconKey =
  | 'landmark'
  | 'file_check'
  | 'briefcase'
  | 'shield_check'
  | 'megaphone'
  | 'building_2'
  | 'graduation'
  | 'cctv'
  | 'heart_pulse'
  | 'headphones'
  | 'compass'
  | 'credit_card'
  | 'shopping_bag'
  | 'home'
  | 'cpu'
  | 'globe';

export interface BusinessDivisionListedService {
  id: string;
  title: string;
  description?: string;
  icon_key?: BusinessDivisionIconKey;
  linked_service_id?: string | null;
  linked_service_keywords?: string[];
  is_active: boolean;
}

export interface BusinessDivision {
  id: string;
  slug: string;
  name: string;
  name_mr?: string | null;
  name_hi?: string | null;
  short_description: string;
  short_description_mr?: string | null;
  short_description_hi?: string | null;
  full_description?: string | null;
  image_url?: string | null;
  icon_key: BusinessDivisionIconKey;
  listed_services: BusinessDivisionListedService[];
  sort_order: number;
  is_visible: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
}

export type LeadStatus =
  | 'New Lead'
  | 'Call Not Received'
  | 'Interested'
  | 'Will Think Later'
  | 'Follow-up Required'
  | 'Ready to Apply'
  | 'Not Interested'
  | 'Converted';

export const ALL_LEAD_STATUSES: LeadStatus[] = [
  'New Lead',
  'Call Not Received',
  'Interested',
  'Will Think Later',
  'Follow-up Required',
  'Ready to Apply',
  'Not Interested',
  'Converted',
];

export type LeadWhatsAppTemplateTag =
  | 'document_checklist'
  | 'followup_reminder'
  | 'interested'
  | 'call_not_received'
  | 'documents_pending'
  | 'custom';

export interface LeadRecord {
  id: string;
  lead_code: string | null;
  lead_code_created_by?: string | null;
  lead_code_created_at?: string | null;
  customer_name: string | null;
  mobile_number: string;
  normalized_mobile: string;
  category_id: string | null;
  category_name: string;
  service_id: string | null;
  service_name: string | null;
  required_documents_snapshot: (string | RequiredDocumentSpec)[];
  lead_source: string;
  status: LeadStatus;
  assigned_staff_id: string | null;
  assigned_staff_name?: string | null;
  assigned_executive_id?: string | null;
  assigned_executive_name?: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  customer_id?: string | null;
  customer_code?: string | null;
  converted_application_id?: string | null;
  converted_application_number?: string | null;
  converted_at?: string | null;
  last_call_at?: string | null;
  next_followup_at?: string | null;
  notes_summary?: string | null;
  is_archived: boolean;
  archived_at?: string | null;
  archived_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadActivity {
  id: string;
  lead_id: string;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_role?: string | null;
  action_type: string;
  summary: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface LeadWhatsAppTemplate {
  id: string;
  template_key: string;
  title: string;
  category_tag: LeadWhatsAppTemplateTag;
  service_category_slug?: string | null;
  body_template: string;
  is_active: boolean;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface LeadWhatsAppLog {
  id: string;
  lead_id: string;
  template_id?: string | null;
  message_type: string;
  message_body: string;
  recipient_mobile: string;
  sent_by?: string | null;
  sent_by_name?: string | null;
  status: 'prepared' | 'confirmed_sent' | 'failed' | 'skipped';
  duplicate_guard_hash?: string | null;
  created_at: string;
}

export interface LeadManagerPermissionsConfig {
  assign_leads: boolean;
  export_reports: boolean;
  view_archived: boolean;
  modify_applications: boolean;
}

export interface LeadManagementSettings {
  id: number;
  lead_id_prefix: string;
  next_lead_seq: number;
  default_bulk_delay_sec: number;
  followup_reminder_hours: number;
  duplicate_message_cooldown_min: number;
  lead_manager_permissions: LeadManagerPermissionsConfig;
  updated_by?: string | null;
  updated_at?: string;
}

