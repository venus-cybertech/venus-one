import type {
  ApplicationDocument,
  ApplicationStatusHistoryItem,
  AuditLogItem,
  CustomerApplication,
  CustomerAttendance,
  CustomerMembership,
  CustomerProfile,
  CustomerReferral,
  FinancialEntry,
  LeadActivity,
  LeadManagementSettings,
  LeadRecord,
  LeadStatus,
  LeadWhatsAppLog,
  LeadWhatsAppTemplate,
  MembershipPayment,
  MembershipPlanConfig,
  MembershipWallet,
  NotificationItem,
  OfferCoupon,
  OfferItem,
  PaymentRecord,
  PaymentTransaction,
  ReferralProgram,
  ServiceCategory,
  ServiceItem,
  StaffAttendance,
  StaffCommission,
  StaffFollowup,
  WalletTransaction,
} from '../types/database';
import { DEFAULT_BUSINESS_DIVISIONS } from './businessDivisions';

export const DEMO_BUSINESS_DIVISIONS = DEFAULT_BUSINESS_DIVISIONS;

/**
 * DEMO / PREVIEW DATA ONLY
 * Used strictly when the user explicitly activates Preview / Demo Mode
 * because Supabase environment variables or Edge Functions are not yet configured.
 */

const DEMO_TODAY_ISO = new Date().toISOString().slice(0, 10);

export const DEMO_PROFILE: CustomerProfile = {
  id: 'demo-customer-001',
  full_name: 'Prathamesh R. Bhagat',
  mobile: '+91 98765 43210',
  email: 'prathamesh@venusgroup.in',
  role: 'customer',
  account_status: 'approved',
  is_active: true,
  customer_code: 'VON100245',
  address: '14, Shivaji Nagar, MG Road',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411005',
};

export const DEMO_ADMIN_PROFILE: CustomerProfile = {
  id: 'demo-admin-001',
  full_name: 'Admin',
  mobile: '+91 9359169551',
  email: 'admin@venuspublicservices.in',
  role: 'super_admin',
  account_status: 'approved',
  is_active: true,
  customer_code: 'ADMIN01',
  address: 'Venus Public Servises & Venus Computer Institute',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411005',
};

export const DEMO_STAFF_PROFILE: CustomerProfile = {
  id: 'demo-staff-001',
  full_name: 'Rohit Deshmukh',
  mobile: '+91 98111 22334',
  email: 'rohit.staff@venuspublicservices.in',
  role: 'staff',
  account_status: 'approved',
  is_active: true,
  staff_code: 'STF-1001',
  department: 'Citizen & Business Desk',
    permissions: {
      view_assigned_apps: true,
      update_app_status: true,
      verify_documents: true,
      upload_completed_docs: true,
      record_cash_collections: true,
      request_upi_verification: true,
      manage_followups: true,
      view_own_commissions: true,
      create_lead_id: true,
      assign_leads: true,
      convert_leads: true,
      archive_leads: true,
      bulk_whatsapp: true,
    },
    assigned_service_ids: ['svc-passport', 'svc-shop-act', 'svc-pan', 'svc-udyam'],
    city: 'Pune',
    state: 'Maharashtra',
  };

export const DEMO_LEAD_MANAGER_PROFILE: CustomerProfile = {
  id: 'demo-lead-mgr-001',
  full_name: 'Kiran Patil',
  mobile: '+91 98333 44556',
  email: 'kiran.leads@venuspublicservices.in',
  role: 'lead_manager',
  account_status: 'approved',
  is_active: true,
  staff_code: 'LDM-2001',
  department: 'Lead & Follow-up Operations',
  permissions: {
    view_assigned_apps: false,
    update_app_status: false,
    verify_documents: false,
    upload_completed_docs: false,
    record_cash_collections: false,
    request_upi_verification: false,
    manage_followups: true,
    view_own_commissions: false,
    create_lead_id: false,
    assign_leads: true,
    convert_leads: false,
    archive_leads: true,
    bulk_whatsapp: true,
    export_lead_reports: true,
    view_archived_leads: true,
  },
  assigned_service_ids: [],
  city: 'Pune',
  state: 'Maharashtra',
};

export const DEMO_STAFF_LIST: CustomerProfile[] = [
  {
    ...DEMO_STAFF_PROFILE,
    permissions: {
      ...DEMO_STAFF_PROFILE.permissions,
      create_lead_id: true,
      assign_leads: true,
      convert_leads: true,
      archive_leads: true,
      bulk_whatsapp: true,
    },
  },
  {
    id: 'demo-staff-002',
    full_name: 'Sneha Joshi',
    mobile: '+91 98222 33445',
    email: 'sneha.staff@venuspublicservices.in',
    role: 'staff',
    account_status: 'approved',
    is_active: true,
    staff_code: 'STF-1002',
    department: 'Education & Certificates',
    permissions: {
      view_assigned_apps: true,
      update_app_status: true,
      verify_documents: true,
      upload_completed_docs: true,
      record_cash_collections: true,
      request_upi_verification: true,
      manage_followups: true,
      view_own_commissions: true,
      create_lead_id: true,
      assign_leads: true,
      convert_leads: true,
      archive_leads: true,
      bulk_whatsapp: true,
    },
    assigned_service_ids: ['svc-ccc', 'svc-life-cert', 'svc-dl'],
    city: 'Pune',
    state: 'Maharashtra',
  },
  DEMO_LEAD_MANAGER_PROFILE,
];

export const DEMO_ADMIN_CUSTOMERS: CustomerProfile[] = [
  DEMO_PROFILE,
  {
    id: 'demo-customer-002',
    full_name: 'Saurabh Kulkarni',
    mobile: '+91 98230 11420',
    email: 'saurabh.k@example.in',
    role: 'customer',
    account_status: 'approved',
    is_active: true,
    customer_code: 'VON011420',
    city: 'Pune',
    state: 'Maharashtra',
    created_at: '2026-12-01T09:30:00Z',
  },
  {
    id: 'demo-customer-003',
    full_name: 'Neha Deshmukh',
    mobile: '+91 97654 22190',
    email: 'neha.d@example.in',
    role: 'customer',
    account_status: 'approved',
    is_active: true,
    customer_code: 'VON022190',
    city: 'Nashik',
    state: 'Maharashtra',
    created_at: '2026-11-28T14:20:00Z',
  },
];

export const DEMO_CATEGORIES: ServiceCategory[] = [
  { id: 'cat-gov', name: 'Government', slug: 'government', sort_order: 1, is_active: true },
  { id: 'cat-edu', name: 'Education', slug: 'education', sort_order: 2, is_active: true },
  { id: 'cat-cert', name: 'Certificates', slug: 'certificates', sort_order: 3, is_active: true },
  { id: 'cat-biz', name: 'Business', slug: 'business', sort_order: 4, is_active: true },
  { id: 'cat-trans', name: 'Transport', slug: 'transport', sort_order: 5, is_active: true },
  { id: 'cat-other', name: 'Other Services', slug: 'other-services', sort_order: 6, is_active: true },
];

export const DEMO_SERVICES: ServiceItem[] = [
  {
    id: 'svc-passport',
    category_id: 'cat-gov',
    category_name: 'Government',
    name: 'Passport Application',
    description: 'New Passport, Renewal, or Tatkal application assistance with document review.',
    govt_fee: 1500,
    service_charge: 1500,
    urgent_charge: 500,
    discount_amount: 0,
    service_fee: 3000,
    staff_commission_type: 'fixed',
    staff_commission_value: 250,
    estimated_time: '5 – 7 Working Days',
    is_popular: true,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Aadhaar Card (Front & Back)', required: true },
      { key: 'pan', label: 'PAN Card', required: false },
      { key: 'address_proof', label: 'Address Proof (if different)', required: false },
      { key: 'photo', label: 'Photo (White Background)', required: true },
      { key: 'signature', label: 'Signature (On White Paper)', required: true },
    ],
    form_schema: [
      {
        key: 'service_type',
        label: 'Select Service Type',
        type: 'radio',
        required: true,
        essential: true,
        options: ['New Passport', 'Renewal Passport', 'Tatkal Passport'],
      },
      {
        key: 'applicant_full_name',
        label: 'Applicant Full Name (as per Aadhaar)',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter full name',
      },
      {
        key: 'mobile_number',
        label: 'Applicant Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-pan',
    category_id: 'cat-gov',
    category_name: 'Government',
    name: 'PAN Card (New / Correction)',
    description: 'Apply for a new PAN card or update name, date of birth, or photograph.',
    govt_fee: 107,
    third_party_fee: 0,
    service_charge: 143,
    urgent_charge: 50,
    discount_amount: 0,
    service_fee: 250,
    estimated_time: '3 – 5 Working Days',
    is_popular: true,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'photo', label: 'Passport Photo', required: true },
      { key: 'signature', label: 'Signature Scan', required: true },
    ],
    form_schema: [
      {
        key: 'service_type',
        label: 'Application Type',
        type: 'radio',
        required: true,
        essential: true,
        options: ['New PAN Card', 'PAN Correction / Update'],
      },
      {
        key: 'applicant_full_name',
        label: 'Applicant Full Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter full name',
      },
      {
        key: 'mobile_number',
        label: 'Applicant Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-shop-act',
    category_id: 'cat-biz',
    category_name: 'Business',
    name: 'Shop Act Licence',
    description: 'Shop & Establishment registration certificate for retail & commercial units.',
    service_fee: 1500,
    estimated_time: '3 – 5 Working Days',
    is_popular: true,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Owner Aadhaar Card', required: true },
      { key: 'address_proof', label: 'Shop Electricity Bill / Rent Agreement', required: true },
      { key: 'photo', label: 'Shop Front Photo with Nameplate', required: true },
    ],
    form_schema: [
      {
        key: 'shop_name',
        label: 'Establishment / Shop Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter registered shop name',
      },
      {
        key: 'applicant_full_name',
        label: 'Owner Full Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter owner name',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-udyam',
    category_id: 'cat-biz',
    category_name: 'Business',
    name: 'Udyam Registration (MSME)',
    description: 'Official MSME Udyam certificate for micro, small, and medium enterprises.',
    service_fee: 500,
    estimated_time: '1 – 3 Working Days',
    is_popular: false,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'pan', label: 'PAN Card', required: true },
      { key: 'bank_passbook', label: 'Bank Account Details / Passbook', required: true },
    ],
    form_schema: [
      {
        key: 'enterprise_name',
        label: 'Enterprise / Firm Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter business name',
      },
      {
        key: 'applicant_full_name',
        label: 'Authorized Signatory Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter full name',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-gst',
    category_id: 'cat-biz',
    category_name: 'Business',
    name: 'GST Registration',
    description: 'New GSTIN registration, amendment, or cancellation filing.',
    service_fee: 1000,
    estimated_time: '3 – 5 Working Days',
    is_popular: false,
    is_active: true,
    required_documents: [
      { key: 'pan', label: 'PAN Card', required: true },
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'business_proof', label: 'Electricity Bill & NOC / Rent Agreement', required: true },
    ],
    form_schema: [
      {
        key: 'gst_action',
        label: 'Request Type',
        type: 'radio',
        required: true,
        essential: true,
        options: ['New GST Registration', 'Amendment', 'Cancellation'],
      },
      {
        key: 'applicant_full_name',
        label: 'Applicant / Proprietor Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'As per PAN records',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-dl',
    category_id: 'cat-trans',
    category_name: 'Transport',
    name: 'Driving Licence (New / Renewal)',
    description: 'Learner and Permanent Driving Licence (LMV / MCWG / HMV) application.',
    service_fee: 2000,
    estimated_time: '7 – 15 Working Days',
    is_popular: false,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'address_proof', label: 'Address Proof', required: true },
      { key: 'photo', label: 'Passport Photos (2)', required: true },
    ],
    form_schema: [
      {
        key: 'vehicle_class',
        label: 'Vehicle Class',
        type: 'radio',
        required: true,
        essential: true,
        options: ['MCWG (Two Wheeler)', 'LMV (Four Wheeler)', 'Both MCWG + LMV'],
      },
      {
        key: 'applicant_full_name',
        label: 'Applicant Full Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter full name',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-ccc',
    category_id: 'cat-edu',
    category_name: 'Education',
    name: 'CCC / Tally Skill Certification',
    description: 'Registration and exam enrollment for certified computer & accounting courses.',
    service_fee: 1200,
    estimated_time: '2 – 4 Working Days',
    is_popular: true,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Student Aadhaar Card', required: true },
      { key: 'marksheet', label: '10th / 12th Marksheet', required: true },
      { key: 'photo', label: 'Passport Photo', required: true },
    ],
    form_schema: [
      {
        key: 'course_name',
        label: 'Select Course',
        type: 'select',
        required: true,
        essential: true,
        options: ['CCC Government Certificate', 'Tally Prime with GST', 'Cyber Security Basics'],
      },
      {
        key: 'applicant_full_name',
        label: 'Student Full Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'As per marksheet',
      },
      {
        key: 'mobile_number',
        label: 'Student Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-life-cert',
    category_id: 'cat-cert',
    category_name: 'Certificates',
    name: 'Income / Domicile Certificate',
    description: 'Revenue department income, caste, or domicile certificate application filing.',
    govt_fee: 100,
    third_party_fee: 0,
    service_charge: 250,
    service_fee: 350,
    estimated_time: '7 – 10 Working Days',
    is_popular: false,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'ration_card', label: 'Ration Card / Address Proof', required: false },
      { key: 'declaration', label: 'Self Declaration Form', required: true },
    ],
    form_schema: [
      {
        key: 'certificate_type',
        label: 'Certificate Type',
        type: 'radio',
        required: true,
        essential: true,
        options: ['Income Certificate', 'Domicile Certificate'],
      },
      {
        key: 'applicant_full_name',
        label: 'Applicant Full Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter full name',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-jeevan-pramaan',
    category_id: 'cat-cert',
    category_name: 'Certificates',
    name: 'Life Certificates (Jeevan Pramaan)',
    description: 'Biometric digital Jeevan Pramaan life certificate filing & PPO pension verification.',
    govt_fee: 50,
    third_party_fee: 0,
    service_charge: 150,
    service_fee: 200,
    estimated_time: 'Same Day / 24 Hours',
    is_popular: true,
    is_active: true,
    required_documents: [
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'bank_passbook', label: 'Bank Account Details / Passbook', required: true },
      { key: 'ppo_copy', label: 'PPO Pension Copy (Optional)', required: false },
    ],
    form_schema: [
      {
        key: 'applicant_full_name',
        label: 'Pensioner Full Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'Enter full name',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
  {
    id: 'svc-digital-sign',
    category_id: 'cat-other',
    category_name: 'Other Services',
    name: 'Digital Signature (DSC Class 3)',
    description: 'Class 3 Individual or Organization Digital Signature Certificate with FIPS USB token.',
    govt_fee: 500,
    third_party_fee: 600,
    service_charge: 700,
    service_fee: 1800,
    estimated_time: '2 – 3 Working Days',
    is_popular: false,
    is_active: true,
    required_documents: [
      { key: 'pan', label: 'PAN Card', required: true },
      { key: 'aadhaar', label: 'Aadhaar Card', required: true },
      { key: 'photo', label: 'Passport Photo', required: true },
    ],
    form_schema: [
      {
        key: 'applicant_full_name',
        label: 'Applicant Name',
        type: 'text',
        required: true,
        essential: true,
        placeholder: 'As per PAN card',
      },
      {
        key: 'mobile_number',
        label: 'Mobile Number',
        type: 'tel',
        required: true,
        essential: true,
        placeholder: '10-digit mobile number',
      },
    ],
  },
];

export const DEMO_OFFERS: OfferItem[] = [
  {
    id: 'offer-demo-featured',
    title: 'Startup Business Launch Combo',
    subtitle: 'Shop Act Licence + Udyam MSME + GST Registration',
    description:
      'Complete business compliance bundle with priority document verification by Venus Group specialists.',
    offer_type: 'combo',
    festive_tag: 'Featured Bundle',
    discount_type: 'fixed',
    discount_value: 700,
    combo_price: 2300,
    min_order_amount: 0,
    start_date: '2026-11-01T00:00:00Z',
    expiry_date: '2027-03-31T23:59:59Z',
    terms_conditions:
      'Valid for new business registrations. All three services are processed together under a single application.',
    is_featured: true,
    members_only: true,
    status: 'published',
    usage_limit: 500,
    used_count: 42,
    eligible_services: [DEMO_SERVICES[2], DEMO_SERVICES[3], DEMO_SERVICES[4]],
  },
  {
    id: 'offer-demo-festive-diwali',
    title: 'Diwali & New Year Citizen Special',
    subtitle: 'Flat ₹400 OFF on Passport Application',
    description:
      'Celebrate the festive season with instant service fee savings on New, Renewal, and Tatkal Passport filings.',
    offer_type: 'festive',
    festive_tag: 'New Year Special',
    discount_type: 'fixed',
    discount_value: 400,
    min_order_amount: 1000,
    start_date: '2026-11-15T00:00:00Z',
    expiry_date: '2027-01-15T23:59:59Z',
    terms_conditions:
      'Applicable once per customer on Passport Application service fee.',
    is_featured: true,
    members_only: true,
    status: 'published',
    usage_limit: 200,
    used_count: 19,
    eligible_services: [DEMO_SERVICES[0]],
  },
  {
    id: 'offer-demo-ganesh',
    title: 'Ganesh Festival Youth Skill Offer',
    subtitle: '20% OFF on CCC / Tally Skill Certification',
    description:
      'Special festival discount for students enrolling in CCC or Tally Prime courses.',
    offer_type: 'festive',
    festive_tag: 'Ganesh Festival',
    discount_type: 'percentage',
    discount_value: 20,
    max_discount: 300,
    min_order_amount: 500,
    start_date: '2026-11-01T00:00:00Z',
    expiry_date: '2027-02-28T23:59:59Z',
    terms_conditions: 'Valid on single enrollment. Maximum discount ₹300.',
    is_featured: false,
    status: 'published',
    usage_limit: null,
    used_count: 11,
    eligible_services: [DEMO_SERVICES[6]],
  },
  {
    id: 'offer-demo-service-disc',
    title: 'Digital Signature Flat Discount',
    subtitle: 'Save ₹300 on DSC Class 3',
    description:
      'Direct service fee reduction for proprietors, directors, and tax professionals.',
    offer_type: 'service_discount',
    discount_type: 'fixed',
    discount_value: 300,
    min_order_amount: 1000,
    start_date: '2026-11-01T00:00:00Z',
    expiry_date: '2027-04-30T23:59:59Z',
    terms_conditions: 'Applies automatically when selected from Offers.',
    is_featured: false,
    status: 'published',
    usage_limit: null,
    used_count: 8,
    eligible_services: [DEMO_SERVICES[9]],
  },
  {
    id: 'offer-demo-limited',
    title: 'Flash Week: Driving Licence Assistance',
    subtitle: '15% OFF until 31 Dec 2026',
    description: 'Limited-time reduction on Learner & Permanent Driving Licence filing.',
    offer_type: 'limited_time',
    discount_type: 'percentage',
    discount_value: 15,
    max_discount: 350,
    min_order_amount: 1000,
    start_date: '2026-12-01T00:00:00Z',
    expiry_date: '2026-12-31T23:59:59Z',
    terms_conditions: 'Automatically expires after 31 Dec 2026.',
    is_featured: false,
    status: 'published',
    usage_limit: 100,
    used_count: 6,
    eligible_services: [DEMO_SERVICES[5]],
  },
];

export const DEMO_COUPONS: OfferCoupon[] = [
  {
    id: 'coupon-demo-1',
    offer_id: 'offer-demo-festive-diwali',
    coupon_code: 'VENUS100',
    title: 'Flat ₹100 Off Any Service',
    description: 'Instant ₹100 discount on services ₹500 or above.',
    discount_type: 'fixed',
    discount_value: 100,
    min_order_amount: 500,
    usage_limit: 500,
    per_customer_limit: 1,
    used_count: 34,
    start_date: '2026-11-01T00:00:00Z',
    expiry_date: '2027-03-31T23:59:59Z',
    customer_eligibility: 'all',
    terms_conditions: 'Minimum service fee ₹500. Cannot be combined with combo prices.',
    is_active: true,
    customer_status: 'available',
  },
  {
    id: 'coupon-demo-2',
    coupon_code: 'BIZSAVE15',
    title: '15% Off Business Services',
    description: 'Save 15% (up to ₹250) on Shop Act, GST, or Udyam.',
    discount_type: 'percentage',
    discount_value: 15,
    max_discount: 250,
    min_order_amount: 500,
    usage_limit: 200,
    per_customer_limit: 1,
    used_count: 15,
    start_date: '2026-11-01T00:00:00Z',
    expiry_date: '2027-02-28T23:59:59Z',
    customer_eligibility: 'all',
    terms_conditions: 'Maximum discount ₹250.',
    is_active: true,
    customer_status: 'available',
  },
  {
    id: 'coupon-demo-used',
    coupon_code: 'PAN50',
    title: '₹50 Off PAN Card Service',
    description: 'Used on PAN correction request.',
    discount_type: 'fixed',
    discount_value: 50,
    min_order_amount: 200,
    usage_limit: 100,
    per_customer_limit: 1,
    used_count: 88,
    start_date: '2026-10-01T00:00:00Z',
    expiry_date: '2027-01-31T23:59:59Z',
    customer_eligibility: 'all',
    terms_conditions: 'Single use per customer.',
    is_active: true,
    customer_status: 'used',
  },
  {
    id: 'coupon-demo-expired',
    coupon_code: 'DIWALI250',
    title: 'Diwali ₹250 Special',
    description: 'Seasonal Diwali offer.',
    discount_type: 'fixed',
    discount_value: 250,
    min_order_amount: 1000,
    usage_limit: 100,
    per_customer_limit: 1,
    used_count: 100,
    start_date: '2026-10-15T00:00:00Z',
    expiry_date: '2026-11-15T23:59:59Z',
    customer_eligibility: 'all',
    terms_conditions: 'Expired on 15 Nov 2026.',
    is_active: false,
    customer_status: 'expired',
  },
];

export const DEMO_REFERRAL_PROGRAM: ReferralProgram = {
  id: 1,
  title: 'Refer Friends & Earn ₹150 Reward',
  description:
    'Share your Venus One referral code. When a referred friend completes their first paid service, you earn a ₹150 credit toward your next service.',
  reward_amount: 150,
  terms_conditions:
    'Reward is credited after the referred customer completes verification and settles their first service application.',
  is_active: true,
};

export const DEMO_REFERRALS: CustomerReferral[] = [
  {
    id: 'ref-demo-1',
    referrer_id: DEMO_PROFILE.id,
    referral_code: 'VENUS-VON100245',
    referred_name: 'Saurabh Kulkarni',
    reward_amount: 150,
    reward_status: 'credited',
    created_at: '2026-11-12T10:00:00Z',
  },
  {
    id: 'ref-demo-2',
    referrer_id: DEMO_PROFILE.id,
    referral_code: 'VENUS-VON100245',
    referred_name: 'Neha Deshmukh',
    reward_amount: 150,
    reward_status: 'pending',
    created_at: '2026-11-28T14:20:00Z',
  },
];

export const DEMO_APPLICATIONS: CustomerApplication[] = [
  {
    id: 'app-demo-1',
    application_number: 'VNS-2026-482190',
    customer_id: DEMO_PROFILE.id,
    service_id: 'svc-passport',
    service_name: 'Passport Application',
    assigned_staff_id: 'demo-staff-001',
    status: 'in_progress',
    processing_stage: 'govt_portal_submission',
    government_reference_number: 'PSK-PN-2026-99142',
    customer_remarks: 'Documents verified. Submitted to PSK appointment scheduling queue.',
    service_fee: 3000,
    govt_fee_snapshot: 1500,
    service_charge_snapshot: 1500,
    urgent_charge_snapshot: 0,
    discount_amount: 0,
    final_payable_amount: 3000,
    applying_for: 'self',
    payment_preference: 'pay_now',
    form_data: {
      service_type: 'New Passport',
      applicant_full_name: 'Prathamesh R. Bhagat',
      mobile_number: '9876543210',
    },
    submitted_at: '2026-11-24T10:15:00Z',
  },
  {
    id: 'app-demo-2',
    application_number: 'VNS-2026-479012',
    customer_id: DEMO_PROFILE.id,
    service_id: 'svc-shop-act',
    service_name: 'Shop Act Licence',
    assigned_staff_id: 'demo-staff-001',
    status: 'action_required',
    processing_stage: 'document_verification',
    government_reference_number: null,
    customer_remarks:
      'Shop front photo is slightly blurred. Please re-upload a clear photo showing the shop signboard.',
    service_fee: 1500,
    govt_fee_snapshot: 500,
    service_charge_snapshot: 1000,
    urgent_charge_snapshot: 0,
    discount_amount: 0,
    final_payable_amount: 1500,
    applying_for: 'someone_else',
    applicant_relationship: 'Brother',
    payment_preference: 'pay_later',
    form_data: {
      shop_name: 'Bhagat Enterprises',
      applicant_full_name: 'Rohan R. Bhagat',
      mobile_number: '9876500112',
    },
    submitted_at: '2026-11-20T14:30:00Z',
  },
  {
    id: 'app-demo-3',
    application_number: 'VNS-2026-461105',
    customer_id: DEMO_PROFILE.id,
    service_id: 'svc-pan',
    service_name: 'PAN Card (New / Correction)',
    assigned_staff_id: 'demo-staff-001',
    status: 'completed',
    processing_stage: 'completed',
    government_reference_number: 'NSDL-884120934',
    customer_remarks: 'e-PAN generated and dispatched. Download copy below.',
    service_fee: 250,
    govt_fee_snapshot: 107,
    service_charge_snapshot: 143,
    urgent_charge_snapshot: 0,
    discount_amount: 50,
    final_payable_amount: 200,
    applying_for: 'self',
    payment_preference: 'pay_later',
    form_data: {
      service_type: 'PAN Correction / Update',
      applicant_full_name: 'Prathamesh R. Bhagat',
    },
    submitted_at: '2026-11-05T09:00:00Z',
  },
];

export const DEMO_HISTORY: Record<string, ApplicationStatusHistoryItem[]> = {
  'app-demo-1': [
    {
      id: 'h-1',
      application_id: 'app-demo-1',
      status: 'pending',
      stage: 'submitted',
      customer_remarks: 'Application submitted via Venus One.',
      created_at: '2026-11-24T10:15:00Z',
    },
    {
      id: 'h-2',
      application_id: 'app-demo-1',
      status: 'in_progress',
      stage: 'document_verification',
      customer_remarks: 'All required KYC documents verified by Venus Operations.',
      created_at: '2026-11-25T11:20:00Z',
    },
    {
      id: 'h-3',
      application_id: 'app-demo-1',
      status: 'in_progress',
      stage: 'govt_portal_submission',
      customer_remarks: 'Submitted to PSK portal. Reference PSK-PN-2026-99142 recorded.',
      created_at: '2026-11-27T16:45:00Z',
    },
  ],
  'app-demo-2': [
    {
      id: 'h-4',
      application_id: 'app-demo-2',
      status: 'pending',
      stage: 'submitted',
      customer_remarks: 'Application received.',
      created_at: '2026-11-20T14:30:00Z',
    },
    {
      id: 'h-5',
      application_id: 'app-demo-2',
      status: 'action_required',
      stage: 'document_verification',
      customer_remarks: 'Shop front photo needs clearer signboard visibility.',
      created_at: '2026-11-22T09:10:00Z',
    },
  ],
  'app-demo-3': [
    {
      id: 'h-6',
      application_id: 'app-demo-3',
      status: 'pending',
      stage: 'submitted',
      customer_remarks: 'PAN correction request logged.',
      created_at: '2026-11-05T09:00:00Z',
    },
    {
      id: 'h-7',
      application_id: 'app-demo-3',
      status: 'completed',
      stage: 'completed',
      customer_remarks: 'PAN update completed. Reference NSDL-884120934.',
      created_at: '2026-11-11T17:00:00Z',
    },
  ],
};

export const DEMO_DOCUMENTS: ApplicationDocument[] = [
  {
    id: 'doc-demo-1',
    application_id: 'app-demo-1',
    application_number: 'VNS-2026-482190',
    service_name: 'Passport Application',
    customer_id: DEMO_PROFILE.id,
    document_name: 'Aadhaar Card (Front & Back)',
    doc_key: 'aadhaar',
    original_filename: 'aadhaar_card_front_back.pdf',
    storage_path: 'demo/aadhaar.pdf',
    mime_type: 'application/pdf',
    file_size: 842100,
    verification_status: 'verified',
    document_category: 'customer_upload',
    is_reusable: true,
    expires_at: '2028-12-31T23:59:59Z',
    verified_at: '2026-11-25T11:15:00Z',
    uploaded_at: '2026-11-24T10:14:00Z',
  },
  {
    id: 'doc-demo-2',
    application_id: 'app-demo-1',
    application_number: 'VNS-2026-482190',
    service_name: 'Passport Application',
    customer_id: DEMO_PROFILE.id,
    document_name: 'Photo (White Background)',
    doc_key: 'photo',
    original_filename: 'passport_photo_white_bg.jpg',
    storage_path: 'demo/photo.jpg',
    mime_type: 'image/jpeg',
    file_size: 215400,
    verification_status: 'verified',
    document_category: 'customer_upload',
    is_reusable: true,
    verified_at: '2026-11-25T11:16:00Z',
    uploaded_at: '2026-11-24T10:14:20Z',
  },
  {
    id: 'doc-demo-3',
    application_id: 'app-demo-2',
    application_number: 'VNS-2026-479012',
    service_name: 'Shop Act Licence',
    customer_id: DEMO_PROFILE.id,
    document_name: 'Shop Front Photo with Nameplate',
    doc_key: 'shop_photo',
    original_filename: 'shop_front_photo.jpg',
    storage_path: 'demo/shop-front.jpg',
    mime_type: 'image/jpeg',
    file_size: 1120400,
    verification_status: 'rejected',
    replacement_requested: true,
    rejection_reason: 'Signboard text is unreadable due to glare.',
    document_category: 'customer_upload',
    is_reusable: false,
    uploaded_at: '2026-11-20T14:28:00Z',
  },
  {
    id: 'doc-demo-4',
    application_id: 'app-demo-3',
    application_number: 'VNS-2026-461105',
    service_name: 'PAN Card (New / Correction)',
    customer_id: DEMO_PROFILE.id,
    document_name: 'PAN Card Copy (Verified KYC)',
    doc_key: 'pan',
    original_filename: 'pan_card_verified.pdf',
    storage_path: 'demo/pan-verified.pdf',
    mime_type: 'application/pdf',
    file_size: 410200,
    verification_status: 'verified',
    document_category: 'completed_output',
    is_reusable: true,
    verified_at: '2026-11-11T17:00:00Z',
    uploaded_at: '2026-11-11T17:00:00Z',
  },
];

export const DEMO_PAYMENTS: PaymentRecord[] = [
  {
    id: 'pay-demo-1',
    application_id: 'app-demo-1',
    application_number: 'VNS-2026-482190',
    service_name: 'Passport Application',
    customer_id: DEMO_PROFILE.id,
    service_fee: 3000,
    amount_paid: 3000,
    payment_status: 'paid',
    transaction_reference: 'VNS-TXN-9841205',
    payment_method: 'UPI Verified',
    payment_preference: 'pay_now',
    paid_at: '2026-11-24T10:16:00Z',
    created_at: '2026-11-24T10:15:00Z',
  },
  {
    id: 'pay-demo-2',
    application_id: 'app-demo-2',
    application_number: 'VNS-2026-479012',
    service_name: 'Shop Act Licence',
    customer_id: DEMO_PROFILE.id,
    service_fee: 1500,
    amount_paid: 0,
    payment_status: 'pending',
    transaction_reference: null,
    payment_method: 'Pay Later (Cash / Offline)',
    payment_preference: 'pay_later',
    created_at: '2026-11-20T14:30:00Z',
  },
  {
    id: 'pay-demo-3',
    application_id: 'app-demo-3',
    application_number: 'VNS-2026-461105',
    service_name: 'PAN Card (New / Correction)',
    customer_id: DEMO_PROFILE.id,
    service_fee: 200,
    amount_paid: 200,
    payment_status: 'paid',
    transaction_reference: 'VNS-TXN-9720114',
    payment_method: 'Office Counter Receipt',
    payment_preference: 'pay_later',
    paid_at: '2026-11-05T09:05:00Z',
    created_at: '2026-11-05T09:00:00Z',
  },
];

export const DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-demo-1',
    user_id: DEMO_PROFILE.id,
    application_id: 'app-demo-2',
    type: 'document_rejected',
    title: 'Document Re-upload Required',
    message:
      'Shop Front Photo for VNS-2026-479012 needs a clearer signboard image. Please review remarks.',
    is_read: false,
    created_at: '2026-11-22T09:10:00Z',
  },
  {
    id: 'notif-demo-2',
    user_id: DEMO_PROFILE.id,
    application_id: 'app-demo-1',
    type: 'application_processing',
    title: 'Submitted to Government Portal',
    message: 'Your Passport Application (VNS-2026-482190) has been submitted to the PSK portal.',
    is_read: false,
    created_at: '2026-11-27T16:45:00Z',
  },
  {
    id: 'notif-demo-3',
    user_id: DEMO_PROFILE.id,
    application_id: 'app-demo-3',
    type: 'application_completed',
    title: 'Application Completed',
    message: 'PAN Card request VNS-2026-461105 is completed.',
    is_read: true,
    created_at: '2026-11-11T17:00:00Z',
  },
];

export const DEMO_FINANCIAL_ENTRIES: FinancialEntry[] = [
  {
    id: 'fin-demo-1',
    entry_type: 'income',
    category: 'Walk-in Desk Services',
    title: 'Walk-in Aadhaar Print & Lamination Batch',
    amount: 4850,
    payment_mode: 'cash',
    entry_date: '2026-12-03',
    reference_no: 'RCP-401',
    notes: 'Daily counter receipts',
    created_at: '2026-12-03T18:00:00Z',
  },
  {
    id: 'fin-demo-2',
    entry_type: 'income',
    category: 'Institute Admissions',
    title: 'CCC & Tally Prime Batch Fee',
    amount: 9600,
    payment_mode: 'upi',
    entry_date: '2026-12-01',
    reference_no: 'UPI-88210',
    notes: '4 student installments',
    created_at: '2026-12-01T14:20:00Z',
  },
  {
    id: 'fin-demo-3',
    entry_type: 'expense',
    category: 'Govt Portal Fees',
    title: 'PSK & NSDL Wallet Recharge',
    amount: 3200,
    payment_mode: 'bank_transfer',
    entry_date: '2026-12-02',
    reference_no: 'NEFT-22019',
    notes: 'Government filing wallet top-up',
    created_at: '2026-12-02T11:00:00Z',
  },
  {
    id: 'fin-demo-4',
    entry_type: 'expense',
    category: 'Office Rent & Utilities',
    title: 'Office Broadband & Toner Refill',
    amount: 1850,
    payment_mode: 'upi',
    entry_date: '2026-11-30',
    reference_no: 'EXP-108',
    notes: 'Monthly office stationery and internet',
    created_at: '2026-11-30T16:15:00Z',
  },
];

export const DEMO_COMMISSIONS: StaffCommission[] = [
  {
    id: 'comm-demo-1',
    staff_id: 'demo-staff-001',
    application_id: 'app-demo-3',
    service_id: 'svc-pan',
    service_name: 'PAN Card (New / Correction)',
    commission_amount: 50,
    rule_snapshot: 'fixed:50',
    payout_status: 'paid',
    payout_reference: 'PAYOUT-NOV-01',
    payout_period_type: 'monthly',
    payout_period_label: '2026-11',
    paid_at: '2026-11-30T17:00:00Z',
    created_at: '2026-11-11T17:05:00Z',
  },
  {
    id: 'comm-demo-2',
    staff_id: 'demo-staff-001',
    application_id: 'app-demo-1',
    service_id: 'svc-passport',
    service_name: 'Passport Application',
    commission_amount: 250,
    rule_snapshot: 'fixed:250',
    payout_status: 'pending',
    created_at: `${DEMO_TODAY_ISO}T11:30:00Z`,
  },
  {
    id: 'comm-demo-3',
    staff_id: 'demo-staff-001',
    application_id: 'app-demo-2',
    service_id: 'svc-shop-act',
    service_name: 'Shop Act Licence',
    commission_amount: 150,
    rule_snapshot: 'fixed:150',
    payout_status: 'pending',
    created_at: `${DEMO_TODAY_ISO}T15:10:00Z`,
  },
  {
    id: 'comm-demo-4',
    staff_id: 'demo-staff-002',
    application_id: 'app-demo-4',
    service_id: 'svc-ccc',
    service_name: 'CCC / Tally Skill Certification',
    commission_amount: 180,
    rule_snapshot: 'percentage:15',
    payout_status: 'pending',
    created_at: '2026-12-02T14:00:00Z',
  },
  {
    id: 'comm-demo-5',
    staff_id: 'demo-staff-002',
    application_id: 'app-demo-5',
    service_id: 'svc-life-cert',
    service_name: 'Income / Domicile Certificate',
    commission_amount: 70,
    rule_snapshot: 'fixed:70',
    payout_status: 'paid',
    payout_reference: `DAILY-${DEMO_TODAY_ISO}`,
    payout_period_type: 'daily',
    payout_period_label: DEMO_TODAY_ISO,
    paid_at: `${DEMO_TODAY_ISO}T16:20:00Z`,
    created_at: `${DEMO_TODAY_ISO}T10:15:00Z`,
  },
];

export const DEMO_FOLLOWUPS: StaffFollowup[] = [
  {
    id: 'fup-demo-1',
    staff_id: 'demo-staff-001',
    application_id: 'app-demo-2',
    customer_id: DEMO_PROFILE.id,
    title: 'Call applicant for clear Shop Act signboard photo',
    notes: 'Remind Rohan Bhagat to upload daytime shop front image.',
    due_date: DEMO_TODAY_ISO,
    priority: 'high',
    status: 'pending',
    created_at: `${DEMO_TODAY_ISO}T10:00:00Z`,
  },
  {
    id: 'fup-demo-2',
    staff_id: 'demo-staff-001',
    application_id: 'app-demo-1',
    customer_id: DEMO_PROFILE.id,
    title: 'Confirm PSK appointment slot SMS',
    notes: 'Check portal for appointment confirmation.',
    due_date: DEMO_TODAY_ISO,
    priority: 'medium',
    status: 'completed',
    completed_at: `${DEMO_TODAY_ISO}T12:30:00Z`,
    created_at: '2026-12-02T09:00:00Z',
  },
];

function buildDemoAttendanceRecords(): StaffAttendance[] {
  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const todayDay = now.getDate();
  const records: StaffAttendance[] = [];

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const formatDay = (d: number) => `${year}-${pad2(monthIdx + 1)}-${pad2(d)}`;

  // Populate past days in the current month for both demo staff members, skipping a couple of days as leave/absent
  for (let d = 1; d < todayDay; d += 1) {
    const dateStr = formatDay(d);
    const weekday = new Date(year, monthIdx, d).getDay();
    // Treat Sundays and day 5 / day 9 (when elapsed) as absent/leave for demo realism
    const isLeaveDayStaff1 = weekday === 0 || d === 5 || d === 9;
    const isLeaveDayStaff2 = weekday === 0 || d === 3 || d === 8;

    if (!isLeaveDayStaff1) {
      const inMin = 20 + ((d * 3) % 18);
      const outMin = 25 + ((d * 5) % 25);
      records.push({
        id: `att-demo-s1-${dateStr}`,
        staff_id: 'demo-staff-001',
        work_date: dateStr,
        check_in_at: `${dateStr}T09:${pad2(inMin)}:00`,
        check_out_at: `${dateStr}T18:${pad2(outMin)}:00`,
        notes: 'Full day shift',
      });
    }

    if (!isLeaveDayStaff2) {
      const inMin = 15 + ((d * 7) % 22);
      const outMin = 10 + ((d * 4) % 30);
      records.push({
        id: `att-demo-s2-${dateStr}`,
        staff_id: 'demo-staff-002',
        work_date: dateStr,
        check_in_at: `${dateStr}T09:${pad2(inMin)}:00`,
        check_out_at: `${dateStr}T18:${pad2(outMin)}:00`,
        notes: 'Institute & Certificates Desk',
      });
    }
  }

  // Always add an active check-in today for demo-staff-002 so Admin sees multiple staff
  records.unshift({
    id: `att-demo-today-s2-${DEMO_TODAY_ISO}`,
    staff_id: 'demo-staff-002',
    work_date: DEMO_TODAY_ISO,
    check_in_at: `${DEMO_TODAY_ISO}T09:35:00`,
    check_out_at: null,
    notes: 'Institute & Certificates Desk',
  });

  return records.sort((a, b) => b.work_date.localeCompare(a.work_date));
}

export const DEMO_ATTENDANCE: StaffAttendance[] = buildDemoAttendanceRecords();

const DEMO_ATTENDANCE_STORAGE_KEY = 'venus_demo_staff_attendance_v1';

export function getDemoStaffAttendance(): StaffAttendance[] {
  try {
    const raw = window.localStorage.getItem(DEMO_ATTENDANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as StaffAttendance[];
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEMO_ATTENDANCE;
}

export function saveDemoStaffAttendance(records: StaffAttendance[]): StaffAttendance[] {
  try {
    window.localStorage.setItem(DEMO_ATTENDANCE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors
  }
  return records;
}

export function recordDemoStaffCheckIn(
  staffId: string,
  notes = 'Auto login attendance'
): StaffAttendance[] {
  const workDate = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const current = getDemoStaffAttendance();
  const existing = current.find(
    (item) => item.staff_id === staffId && item.work_date === workDate
  );
  if (existing) {
    // Preserve today's first login check_in_at
    return current;
  }
  const next: StaffAttendance[] = [
    {
      id: `att-demo-${staffId}-${workDate}`,
      staff_id: staffId,
      work_date: workDate,
      check_in_at: nowIso,
      check_out_at: null,
      notes,
    },
    ...current,
  ];
  return saveDemoStaffAttendance(next);
}

export function recordDemoStaffCheckOut(staffId: string): StaffAttendance[] {
  const workDate = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const current = getDemoStaffAttendance();
  const idx = current.findIndex(
    (item) => item.staff_id === staffId && item.work_date === workDate
  );
  let next: StaffAttendance[];
  if (idx >= 0) {
    next = current.map((item, i) =>
      i === idx ? { ...item, check_out_at: nowIso } : item
    );
  } else {
    next = [
      {
        id: `att-demo-${staffId}-${workDate}`,
        staff_id: staffId,
        work_date: workDate,
        check_in_at: nowIso,
        check_out_at: nowIso,
        notes: 'Logged out',
      },
      ...current,
    ];
  }
  return saveDemoStaffAttendance(next);
}

export const DEMO_CUSTOMER_ATTENDANCE: CustomerAttendance[] = [
  {
    id: 'catt-demo-1',
    customer_id: DEMO_PROFILE.id,
    attendance_date: DEMO_TODAY_ISO,
    status: 'desk_visit',
    notes: 'Visited office for Passport KYC verification',
    recorded_by: 'demo-admin-001',
  },
  {
    id: 'catt-demo-2',
    customer_id: 'demo-customer-002',
    attendance_date: DEMO_TODAY_ISO,
    status: 'batch_class',
    notes: 'Tally Prime 10:00 AM Batch',
    recorded_by: 'demo-admin-001',
  },
  {
    id: 'catt-demo-3',
    customer_id: DEMO_PROFILE.id,
    attendance_date: '2026-12-01',
    status: 'present',
    notes: 'Document collection at counter',
    recorded_by: 'demo-admin-001',
  },
];

export const DEMO_PAYMENT_TRANSACTIONS: PaymentTransaction[] = [
  {
    id: 'txn-demo-1',
    payment_id: 'pay-demo-1',
    application_id: 'app-demo-1',
    customer_id: DEMO_PROFILE.id,
    transaction_type: 'collection',
    payment_mode: 'upi',
    amount: 3000,
    upi_reference: 'VNS-TXN-9841205',
    verification_status: 'verified',
    recorded_by: 'demo-admin-001',
    verified_by: 'demo-admin-001',
    notes: 'Verified full online payment',
    created_at: '2026-11-24T10:16:00Z',
  },
  {
    id: 'txn-demo-2',
    payment_id: 'pay-demo-2',
    application_id: 'app-demo-2',
    customer_id: DEMO_PROFILE.id,
    transaction_type: 'upi_verification_request',
    payment_mode: 'upi',
    amount: 750,
    upi_reference: 'UTR4321980045',
    verification_status: 'pending',
    recorded_by: 'demo-staff-001',
    notes: 'Advance partial UPI sent by applicant at desk',
    created_at: '2026-12-03T11:20:00Z',
  },
];

export const DEMO_AUDIT_LOGS: AuditLogItem[] = [
  {
    id: 'aud-demo-1',
    actor_id: 'demo-admin-001',
    action: 'admin_updated_application',
    entity_type: 'applications',
    entity_id: 'app-demo-1',
    metadata: { status: 'in_progress', processing_stage: 'govt_portal_submission' },
    created_at: '2026-11-27T16:45:00Z',
  },
  {
    id: 'aud-demo-2',
    actor_id: 'demo-staff-001',
    action: 'staff_upi_verification_requested',
    entity_type: 'payment_transactions',
    entity_id: 'txn-demo-2',
    metadata: { amount: 750, mode: 'upi' },
    created_at: '2026-12-03T11:20:00Z',
  },
];

export const DEMO_MEMBERSHIP_PLAN: MembershipPlanConfig = {
  id: 1,
  plan_name: 'VENUS ONE Annual Membership',
  tagline: 'ONE PLATFORM. EVERY SERVICE.',
  price: 999,
  validity_days: 365,
  token_credit_amount: 999,
  service_discount_percent: 10,
  exclude_govt_fees: true,
  priority_support_enabled: true,
  priority_support_note: 'Priority Call Desk & WhatsApp Support for active Annual Members',
  benefits: [
    '₹999 credited to your Membership Token Wallet after verified payment',
    'Additional 10% discount on eligible Venus service charges',
    'Exclusive member-only combo offers & festive campaigns',
    'Priority customer support on Call Desk & WhatsApp',
  ],
  terms_conditions:
    'Preview sample terms: 365-day single annual pass. ₹999 token wallet credited after verified payment. 10% discount applies only to Venus service charges (Govt fees excluded).',
  is_active: true,
};

const DEMO_MEM_START = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString();
const DEMO_MEM_EXPIRY = new Date(Date.now() + 340 * 24 * 60 * 60 * 1000).toISOString();
const DEMO_MEM_EXPIRED_START = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString();
const DEMO_MEM_EXPIRED_END = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString();

export const DEMO_CUSTOMER_MEMBERSHIPS: CustomerMembership[] = [
  {
    id: 'mem-demo-1',
    customer_id: DEMO_PROFILE.id,
    membership_number: 'VNS-MEM-2026-001',
    plan_id: 1,
    status: 'active',
    purchase_price: 999,
    discount_percent: 10,
    starts_at: DEMO_MEM_START,
    expires_at: DEMO_MEM_EXPIRY,
    priority_support: true,
    activated_by: 'demo-admin-001',
    created_at: DEMO_MEM_START,
  },
  {
    id: 'mem-demo-2',
    customer_id: 'demo-customer-002',
    membership_number: 'VNS-MEM-2025-084',
    plan_id: 1,
    status: 'expired',
    purchase_price: 999,
    discount_percent: 10,
    starts_at: DEMO_MEM_EXPIRED_START,
    expires_at: DEMO_MEM_EXPIRED_END,
    priority_support: true,
    activated_by: 'demo-admin-001',
    created_at: DEMO_MEM_EXPIRED_START,
  },
  {
    id: 'mem-demo-3',
    customer_id: 'demo-customer-003',
    membership_number: 'VNS-MEM-2026-109',
    plan_id: 1,
    status: 'pending_payment',
    purchase_price: 999,
    discount_percent: 10,
    starts_at: null,
    expires_at: null,
    priority_support: true,
    created_at: `${DEMO_TODAY_ISO}T09:15:00Z`,
  },
];

export const DEMO_MEMBERSHIP_PAYMENTS: MembershipPayment[] = [
  {
    id: 'mpay-demo-1',
    membership_id: 'mem-demo-1',
    customer_id: DEMO_PROFILE.id,
    payment_type: 'purchase',
    amount: 999,
    payment_mode: 'upi',
    payment_status: 'verified',
    transaction_reference: 'VNS-MEM-TXN-9012',
    upi_reference: 'UPI609911420',
    tokens_credited: 999,
    verified_by: 'demo-admin-001',
    verified_at: DEMO_MEM_START,
    notes: 'Verified online UPI transfer',
    created_at: DEMO_MEM_START,
  },
  {
    id: 'mpay-demo-2',
    membership_id: 'mem-demo-2',
    customer_id: 'demo-customer-002',
    payment_type: 'purchase',
    amount: 999,
    payment_mode: 'cash',
    payment_status: 'verified',
    transaction_reference: 'CASH-RCP-2025-84',
    tokens_credited: 999,
    verified_by: 'demo-admin-001',
    verified_at: DEMO_MEM_EXPIRED_START,
    notes: 'Annual membership counter cash receipt',
    created_at: DEMO_MEM_EXPIRED_START,
  },
  {
    id: 'mpay-demo-3',
    membership_id: 'mem-demo-3',
    customer_id: 'demo-customer-003',
    payment_type: 'purchase',
    amount: 999,
    payment_mode: 'upi',
    payment_status: 'pending',
    upi_reference: 'UTR7821904411',
    tokens_credited: 0,
    notes: 'Awaiting payment verification before crediting tokens',
    created_at: `${DEMO_TODAY_ISO}T09:15:00Z`,
  },
];

export const DEMO_MEMBERSHIP_WALLETS: MembershipWallet[] = [
  {
    customer_id: DEMO_PROFILE.id,
    token_balance: 799,
    total_credited: 999,
    total_debited: 200,
    updated_at: '2026-11-24T10:15:00Z',
  },
  {
    customer_id: 'demo-customer-002',
    token_balance: 499,
    total_credited: 999,
    total_debited: 500,
    updated_at: '2026-10-12T12:00:00Z',
  },
];

export const DEMO_WALLET_TRANSACTIONS: WalletTransaction[] = [
  {
    id: 'wtxn-demo-2',
    customer_id: DEMO_PROFILE.id,
    membership_id: 'mem-demo-1',
    application_id: 'app-demo-1',
    transaction_type: 'debit',
    amount: 200,
    balance_before: 999,
    balance_after: 799,
    description: 'Token redemption for Passport Application (VNS-2026-482190)',
    reference_code: 'VNS-2026-482190',
    created_by: DEMO_PROFILE.id,
    created_at: '2026-11-24T10:15:00Z',
  },
  {
    id: 'wtxn-demo-1',
    customer_id: DEMO_PROFILE.id,
    membership_id: 'mem-demo-1',
    membership_payment_id: 'mpay-demo-1',
    transaction_type: 'credit',
    amount: 999,
    balance_before: 0,
    balance_after: 999,
    description: 'Annual Membership token credit (verified payment)',
    reference_code: 'VNS-MEM-TXN-9012',
    created_by: 'demo-admin-001',
    created_at: DEMO_MEM_START,
  },
  {
    id: 'wtxn-demo-3',
    customer_id: 'demo-customer-002',
    membership_id: 'mem-demo-2',
    membership_payment_id: 'mpay-demo-2',
    transaction_type: 'credit',
    amount: 999,
    balance_before: 0,
    balance_after: 999,
    description: 'Annual Membership token credit (verified payment)',
    reference_code: 'CASH-RCP-2025-84',
    created_by: 'demo-admin-001',
    created_at: DEMO_MEM_EXPIRED_START,
  },
  {
    id: 'wtxn-demo-4',
    customer_id: 'demo-customer-002',
    membership_id: 'mem-demo-2',
    transaction_type: 'debit',
    amount: 500,
    balance_before: 999,
    balance_after: 499,
    description: 'Token redemption for Shop Act Licence',
    reference_code: 'VNS-2026-410021',
    created_by: 'demo-customer-002',
    created_at: '2026-10-12T12:00:00Z',
  },
];

// ============================================================================
// LEAD MANAGEMENT DEMO STORE
// ============================================================================

const DEMO_TOMORROW_ISO = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const DEMO_YESTERDAY_ISO = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const DEMO_3DAYS_AGO_ISO = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);

export const DEMO_LEAD_SETTINGS: LeadManagementSettings = {
  id: 1,
  lead_id_prefix: 'LD',
  next_lead_seq: 8,
  default_bulk_delay_sec: 8,
  followup_reminder_hours: 24,
  duplicate_message_cooldown_min: 60,
  lead_manager_permissions: {
    assign_leads: true,
    export_reports: true,
    view_archived: true,
    modify_applications: false,
  },
  updated_at: `${DEMO_TODAY_ISO}T09:00:00Z`,
};

export const DEMO_WA_TEMPLATES: LeadWhatsAppTemplate[] = [
  {
    id: 'wa-tpl-1',
    template_key: 'doc_checklist_default',
    title: 'Document Checklist (Enquiry)',
    category_tag: 'document_checklist',
    body_template:
      'Namaskar {{customer_name}}! 🙏\nThank you for your enquiry at *Venus One (Venus Group)* for *{{service_name}}* ({{category_name}}).\n\n📋 *Required Documents Checklist:*\n{{document_list}}\n\nPlease reply with your documents or visit our office desk. Our executive {{staff_name}} is ready to assist you!',
    is_active: true,
    created_at: `${DEMO_TODAY_ISO}T08:00:00Z`,
  },
  {
    id: 'wa-tpl-2',
    template_key: 'followup_reminder_default',
    title: 'Follow-up Reminder',
    category_tag: 'followup_reminder',
    body_template:
      'Namaskar {{customer_name}}! 🙏\nThis is a friendly follow-up from *Venus One* regarding your *{{service_name}}* enquiry ({{lead_id}}).\nLet us know when would be a good time to proceed or share the documents.',
    is_active: true,
    created_at: `${DEMO_TODAY_ISO}T08:00:00Z`,
  },
  {
    id: 'wa-tpl-3',
    template_key: 'interested_customer_default',
    title: 'Interested Customer Next Steps',
    category_tag: 'interested',
    body_template:
      'Namaskar {{customer_name}}! 🌟\nThank you for confirming your interest in *{{service_name}}* with *Venus One*.\nPlease keep the following documents ready so we can submit your application promptly:\n{{document_list}}\n\nReference: {{lead_id}}',
    is_active: true,
    created_at: `${DEMO_TODAY_ISO}T08:00:00Z`,
  },
  {
    id: 'wa-tpl-4',
    template_key: 'call_not_received_default',
    title: 'Call Not Received',
    category_tag: 'call_not_received',
    body_template:
      'Namaskar {{customer_name}}! 📞\nWe tried reaching you from *Venus One* regarding your enquiry for *{{service_name}}*.\nPlease call or WhatsApp us back at your convenience so we can assist you.',
    is_active: true,
    created_at: `${DEMO_TODAY_ISO}T08:00:00Z`,
  },
  {
    id: 'wa-tpl-5',
    template_key: 'documents_pending_default',
    title: 'Documents Pending Reminder',
    category_tag: 'documents_pending',
    body_template:
      'Namaskar {{customer_name}}! 📄\nYour *{{service_name}}* process at *Venus One* is waiting for these documents:\n{{document_list}}\n\nYou can send clear photos/PDF here on WhatsApp or visit our counter.',
    is_active: true,
    created_at: `${DEMO_TODAY_ISO}T08:00:00Z`,
  },
];

export const DEMO_LEADS: LeadRecord[] = [
  {
    id: 'lead-demo-new-1',
    lead_code: null,
    customer_name: 'Rajeshwar Patil',
    mobile_number: '+91 9822456712',
    normalized_mobile: '9822456712',
    category_id: 'cat-gov',
    category_name: 'Government',
    service_id: 'svc-pan',
    service_name: 'PAN Card (New / Correction)',
    required_documents_snapshot: ['Aadhaar Card', 'Passport Photo', 'Signature Scan'],
    lead_source: 'Application Enquiry',
    status: 'New Lead',
    assigned_staff_id: null,
    assigned_staff_name: null,
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    notes_summary: 'Fresh PAN correction enquiry; call & assign to desk executive.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T11:25:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T11:25:00Z`,
  },
  {
    id: 'lead-demo-new-2',
    lead_code: null,
    customer_name: 'Priyanka Chavan',
    mobile_number: '+91 9764310982',
    normalized_mobile: '9764310982',
    category_id: 'cat-gov',
    category_name: 'Government',
    service_id: 'svc-passport',
    service_name: 'Passport Application',
    required_documents_snapshot: [
      'Aadhaar Card (Front & Back)',
      'PAN Card',
      'Photo (White Background)',
      'Signature (On White Paper)',
    ],
    lead_source: 'WhatsApp Enquiry',
    status: 'New Lead',
    assigned_staff_id: null,
    assigned_staff_name: null,
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    notes_summary: 'Asked about Tatkal Passport appointment timeline.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T11:10:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T11:10:00Z`,
  },
  {
    id: 'lead-demo-new-3',
    lead_code: null,
    customer_name: 'Vikram Jadhav',
    mobile_number: '+91 9890441122',
    normalized_mobile: '9890441122',
    category_id: 'cat-biz',
    category_name: 'Business',
    service_id: 'svc-gst',
    service_name: 'GST Registration',
    required_documents_snapshot: [
      'PAN Card',
      'Aadhaar Card',
      'Electricity Bill & NOC / Rent Agreement',
    ],
    lead_source: 'Phone Enquiry',
    status: 'New Lead',
    assigned_staff_id: null,
    assigned_staff_name: null,
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    notes_summary: 'New hardware store GSTIN registration enquiry.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T10:55:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T10:55:00Z`,
  },
  {
    id: 'lead-demo-new-4',
    lead_code: null,
    customer_name: 'Snehal Bhosale',
    mobile_number: '+91 9921883401',
    normalized_mobile: '9921883401',
    category_id: 'cat-cert',
    category_name: 'Certificates',
    service_id: 'svc-life-cert',
    service_name: 'Income / Domicile Certificate',
    required_documents_snapshot: ['Aadhaar Card', 'Ration Card / Address Proof', 'Self Declaration Form'],
    lead_source: 'Walk-in Enquiry',
    status: 'New Lead',
    assigned_staff_id: null,
    assigned_staff_name: null,
    created_by: 'demo-staff-001',
    created_by_name: 'Rohit Deshmukh',
    notes_summary: 'Required for college scholarship admission.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T10:40:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T10:40:00Z`,
  },
  {
    id: 'lead-demo-new-5',
    lead_code: null,
    customer_name: 'Mahesh Gaikwad',
    mobile_number: '+91 9850112299',
    normalized_mobile: '9850112299',
    category_id: 'cat-gov',
    category_name: 'Government',
    service_id: 'svc-pan',
    service_name: 'PAN Card (New / Correction)',
    required_documents_snapshot: ['Aadhaar Card', 'Passport Photo', 'Signature'],
    lead_source: 'Application Enquiry',
    status: 'New Lead',
    assigned_staff_id: null,
    assigned_staff_name: null,
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    notes_summary: 'Needs urgent PAN card correction before scholarship form deadline.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T10:25:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T10:25:00Z`,
  },
  {
    id: 'lead-demo-fu-1',
    lead_code: null,
    customer_name: 'Aarti Sonawane',
    mobile_number: '+91 9823774411',
    normalized_mobile: '9823774411',
    category_id: 'cat-other',
    category_name: 'Other Services',
    service_id: 'svc-digital-sign',
    service_name: 'Digital Signature (DSC Class 3)',
    required_documents_snapshot: ['PAN Card', 'Aadhaar Card', 'Passport Photo'],
    lead_source: 'Phone Enquiry',
    status: 'Follow-up Required',
    assigned_staff_id: 'demo-staff-001',
    assigned_staff_name: 'Rohit Deshmukh',
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    last_call_at: `${DEMO_TODAY_ISO}T09:10:00Z`,
    next_followup_at: `${DEMO_TODAY_ISO}T16:00:00Z`,
    notes_summary: 'Tender filing urgent; asked to call back at 4 PM with fee quote.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T08:50:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T09:10:00Z`,
  },
  {
    id: 'lead-demo-fu-2',
    lead_code: 'LD-2026-0004',
    lead_code_created_by: 'demo-staff-001',
    lead_code_created_at: `${DEMO_TODAY_ISO}T09:40:00Z`,
    customer_name: 'Ketan Suryawanshi',
    mobile_number: '+91 9765119900',
    normalized_mobile: '9765119900',
    category_id: 'cat-biz',
    category_name: 'Business',
    service_id: 'svc-shop-act',
    service_name: 'Shop Act Licence',
    required_documents_snapshot: [
      'Owner Aadhaar Card',
      'Shop Electricity Bill / Rent Agreement',
      'Shop Front Photo with Nameplate',
    ],
    lead_source: 'Application Enquiry',
    status: 'Ready to Apply',
    assigned_staff_id: 'demo-staff-001',
    assigned_staff_name: 'Rohit Deshmukh',
    created_by: 'demo-staff-001',
    created_by_name: 'Rohit Deshmukh',
    last_call_at: `${DEMO_TODAY_ISO}T09:35:00Z`,
    next_followup_at: `${DEMO_TODAY_ISO}T17:30:00Z`,
    notes_summary: 'Visiting desk today evening with shop front photo & rent agreement.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T09:05:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T09:40:00Z`,
  },
  {
    id: 'lead-demo-fu-3',
    lead_code: null,
    customer_name: 'Pratiksha More',
    mobile_number: '+91 9922003344',
    normalized_mobile: '9922003344',
    category_id: 'cat-edu',
    category_name: 'Education',
    service_id: 'svc-ccc',
    service_name: 'CCC / Tally Skill Certification',
    required_documents_snapshot: ['Student Aadhaar Card', '10th / 12th Marksheet', 'Passport Photo'],
    lead_source: 'Marketing Campaign',
    status: 'Will Think Later',
    assigned_staff_id: 'demo-staff-002',
    assigned_staff_name: 'Sneha Joshi',
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    last_call_at: `${DEMO_TODAY_ISO}T10:05:00Z`,
    next_followup_at: `${DEMO_TOMORROW_ISO}T11:00:00Z`,
    notes_summary: 'Discussing batch timing with parents; follow up tomorrow morning.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T09:20:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T10:05:00Z`,
  },
  {
    id: 'lead-demo-old-1',
    lead_code: null,
    customer_name: 'Rameshwar Gawande',
    mobile_number: '+91 9823551100',
    normalized_mobile: '9823551100',
    category_id: 'cat-gov',
    category_name: 'Government',
    service_id: 'svc-passport',
    service_name: 'Passport Application',
    required_documents_snapshot: [
      'Aadhaar Card (Front & Back)',
      'PAN Card',
      'Photo (White Background)',
      'Signature (On White Paper)',
    ],
    lead_source: 'Phone Enquiry',
    status: 'Follow-up Required',
    assigned_staff_id: 'demo-staff-001',
    assigned_staff_name: 'Rohit Deshmukh',
    created_by: 'demo-lead-mgr-001',
    created_by_name: 'Kiran Patil',
    last_call_at: `${DEMO_3DAYS_AGO_ISO}T15:10:00Z`,
    next_followup_at: `${DEMO_YESTERDAY_ISO}T11:30:00Z`,
    notes_summary: 'Pending birth certificate scan from 3 days ago; reminder call needed.',
    is_archived: false,
    created_at: `${DEMO_3DAYS_AGO_ISO}T12:00:00Z`,
    updated_at: `${DEMO_3DAYS_AGO_ISO}T15:10:00Z`,
  },
  {
    id: 'lead-demo-old-2',
    lead_code: null,
    customer_name: 'Pallavi Lokhande',
    mobile_number: '+91 9765008811',
    normalized_mobile: '9765008811',
    category_id: 'cat-biz',
    category_name: 'Business',
    service_id: 'svc-udyam',
    service_name: 'Udyam Registration (MSME)',
    required_documents_snapshot: ['Aadhaar Card', 'PAN Card', 'Bank Account Details / Passbook'],
    lead_source: 'Walk-in Enquiry',
    status: 'Will Think Later',
    assigned_staff_id: 'demo-staff-002',
    assigned_staff_name: 'Sneha Joshi',
    created_by: 'demo-staff-002',
    created_by_name: 'Sneha Joshi',
    last_call_at: `${DEMO_3DAYS_AGO_ISO}T16:40:00Z`,
    next_followup_at: `${DEMO_YESTERDAY_ISO}T16:00:00Z`,
    notes_summary: 'Discussing bank passbook details with partner; follow up pending.',
    is_archived: false,
    created_at: `${DEMO_3DAYS_AGO_ISO}T14:20:00Z`,
    updated_at: `${DEMO_3DAYS_AGO_ISO}T16:40:00Z`,
  },
  {
    id: 'lead-demo-fu-4',
    lead_code: null,
    customer_name: 'Nitin Pawar',
    mobile_number: '+91 9881223300',
    normalized_mobile: '9881223300',
    category_id: 'cat-cert',
    category_name: 'Certificates',
    service_id: 'svc-jeevan-pramaan',
    service_name: 'Life Certificates (Jeevan Pramaan)',
    required_documents_snapshot: [
      'Aadhaar Card',
      'Bank Account Details / Passbook',
      'PPO Pension Copy (Optional)',
    ],
    lead_source: 'Walk-in Enquiry',
    status: 'Follow-up Required',
    assigned_staff_id: 'demo-staff-002',
    assigned_staff_name: 'Sneha Joshi',
    created_by: 'demo-staff-002',
    created_by_name: 'Sneha Joshi',
    last_call_at: `${DEMO_TODAY_ISO}T10:20:00Z`,
    next_followup_at: `${DEMO_TODAY_ISO}T15:30:00Z`,
    notes_summary: 'Enquired for father; biometric appointment reminder today.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T09:00:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T10:20:00Z`,
  },
  {
    id: 'lead-demo-1',
    lead_code: 'LD-2026-0001',
    lead_code_created_by: 'demo-staff-001',
    lead_code_created_at: `${DEMO_TODAY_ISO}T09:15:00Z`,
    customer_name: 'Saurabh Kulkarni',
    mobile_number: '+91 9823011420',
    normalized_mobile: '9823011420',
    category_id: 'cat-biz',
    category_name: 'Business',
    service_id: 'svc-shop-act',
    service_name: 'Shop Act Registration (Gumasta)',
    required_documents_snapshot: ['Aadhaar Card', 'PAN Card', 'Shop Photo & Electricity Bill', 'Passport Photo'],
    lead_source: 'Application Enquiry',
    status: 'Interested',
    assigned_staff_id: 'demo-staff-001',
    assigned_staff_name: 'Rohit Deshmukh',
    assigned_executive_id: 'demo-staff-001',
    assigned_executive_name: 'Rohit Deshmukh',
    created_by: 'demo-staff-001',
    created_by_name: 'Rohit Deshmukh',
    customer_id: 'demo-customer-002',
    last_call_at: `${DEMO_TODAY_ISO}T10:15:00Z`,
    next_followup_at: `${DEMO_TODAY_ISO}T16:30:00Z`,
    notes_summary: 'Customer confirmed existing account; ready to upload electricity bill today.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T08:40:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T10:15:00Z`,
  },
  {
    id: 'lead-demo-2',
    lead_code: null,
    customer_name: 'Pooja Mahajan',
    mobile_number: '+91 9766512345',
    normalized_mobile: '9766512345',
    category_id: 'cat-gov',
    category_name: 'Government',
    service_id: 'svc-passport',
    service_name: 'New Passport Application',
    required_documents_snapshot: ['Aadhaar Card', 'PAN Card', 'Birth Certificate / 10th Marksheet'],
    lead_source: 'Application Enquiry',
    status: 'Follow-up Required',
    assigned_staff_id: 'demo-staff-001',
    assigned_staff_name: 'Rohit Deshmukh',
    created_by: 'demo-staff-001',
    created_by_name: 'Rohit Deshmukh',
    last_call_at: `${DEMO_TODAY_ISO}T09:45:00Z`,
    next_followup_at: `${DEMO_TODAY_ISO}T15:00:00Z`,
    notes_summary: 'Sent passport document checklist via WhatsApp; customer checking birth certificate.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T09:30:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T09:45:00Z`,
  },
  {
    id: 'lead-demo-3',
    lead_code: 'LD-2026-0002',
    lead_code_created_by: 'demo-staff-002',
    lead_code_created_at: `${DEMO_TODAY_ISO}T10:00:00Z`,
    customer_name: 'Omkar Shinde',
    mobile_number: '+91 9890122334',
    normalized_mobile: '9890122334',
    category_id: 'cat-trans',
    category_name: 'Transport',
    service_id: 'svc-dl',
    service_name: 'Driving Licence Renewal / Smart Card',
    required_documents_snapshot: ['Existing Driving Licence', 'Aadhaar Card', 'Medical Form 1A (if 40+)'],
    lead_source: 'Walk-in Enquiry',
    status: 'Call Not Received',
    assigned_staff_id: 'demo-staff-002',
    assigned_staff_name: 'Sneha Joshi',
    created_by: 'demo-staff-002',
    created_by_name: 'Sneha Joshi',
    last_call_at: `${DEMO_TODAY_ISO}T11:10:00Z`,
    next_followup_at: `${DEMO_TODAY_ISO}T17:00:00Z`,
    notes_summary: 'Called twice; line busy. Sent Call Not Received reminder.',
    is_archived: false,
    created_at: `${DEMO_TODAY_ISO}T09:50:00Z`,
    updated_at: `${DEMO_TODAY_ISO}T11:10:00Z`,
  },
  {
    id: 'lead-demo-4',
    lead_code: 'LD-2026-0003',
    lead_code_created_by: 'demo-staff-001',
    lead_code_created_at: '2026-12-10T11:00:00Z',
    customer_name: 'Neha Deshmukh',
    mobile_number: '+91 9765422190',
    normalized_mobile: '9765422190',
    category_id: 'cat-biz',
    category_name: 'Business',
    service_id: 'svc-udyam',
    service_name: 'Udyam MSME Registration',
    required_documents_snapshot: ['Aadhaar Card (Linked to Mobile)', 'PAN Card', 'Bank Account IFSC Details'],
    lead_source: 'Application Enquiry',
    status: 'Converted',
    assigned_staff_id: 'demo-staff-001',
    assigned_staff_name: 'Rohit Deshmukh',
    assigned_executive_id: 'demo-staff-001',
    assigned_executive_name: 'Rohit Deshmukh',
    created_by: 'demo-staff-001',
    created_by_name: 'Rohit Deshmukh',
    customer_id: 'demo-customer-003',
    converted_application_id: 'app-demo-3',
    converted_at: '2026-12-10T12:30:00Z',
    notes_summary: 'Converted cleanly to Udyam MSME application.',
    is_archived: false,
    created_at: '2026-12-10T10:30:00Z',
    updated_at: '2026-12-10T12:30:00Z',
  },
  {
    id: 'lead-demo-5',
    lead_code: null,
    customer_name: 'Amol Kale',
    mobile_number: '+91 9850098500',
    normalized_mobile: '9850098500',
    category_id: 'cat-edu',
    category_name: 'Education',
    service_id: 'svc-ccc',
    service_name: 'CCC / MS-CIT Course Admission',
    required_documents_snapshot: ['Aadhaar Card', '10th / 12th Marksheet', '2 Passport Photos'],
    lead_source: 'Marketing Campaign',
    status: 'Not Interested',
    assigned_staff_id: 'demo-staff-002',
    assigned_staff_name: 'Sneha Joshi',
    created_by: 'demo-staff-002',
    created_by_name: 'Sneha Joshi',
    notes_summary: 'Joined another batch nearby; mark archived.',
    is_archived: false,
    created_at: '2026-12-11T11:20:00Z',
    updated_at: '2026-12-12T10:00:00Z',
  },
];

export const DEMO_LEAD_ACTIVITIES: LeadActivity[] = [
  {
    id: 'lact-demo-new-1',
    lead_id: 'lead-demo-new-1',
    actor_id: 'demo-lead-mgr-001',
    actor_name: 'Kiran Patil',
    actor_role: 'lead_manager',
    action_type: 'lead_created',
    summary: 'New Lead added for PAN Card (New / Correction). Ready to call & assign.',
    metadata: {},
    created_at: `${DEMO_TODAY_ISO}T11:25:00Z`,
  },
  {
    id: 'lact-demo-fu-1',
    lead_id: 'lead-demo-fu-1',
    actor_id: 'demo-lead-mgr-001',
    actor_name: 'Kiran Patil',
    actor_role: 'lead_manager',
    action_type: 'followup_scheduled',
    summary: `Follow-up scheduled for ${DEMO_TODAY_ISO} 16:00 and assigned to Rohit Deshmukh.`,
    metadata: {},
    created_at: `${DEMO_TODAY_ISO}T09:10:00Z`,
  },
  {
    id: 'lact-demo-1',
    lead_id: 'lead-demo-1',
    actor_id: 'demo-staff-001',
    actor_name: 'Rohit Deshmukh',
    actor_role: 'staff',
    action_type: 'lead_created',
    summary: 'Lead created via Application Enquiry for Shop Act Registration (Gumasta).',
    metadata: {},
    created_at: `${DEMO_TODAY_ISO}T08:40:00Z`,
  },
  {
    id: 'lact-demo-2',
    lead_id: 'lead-demo-1',
    actor_id: 'demo-staff-001',
    actor_name: 'Rohit Deshmukh',
    actor_role: 'staff',
    action_type: 'lead_id_created',
    summary: 'Lead ID LD-2026-0001 generated permanently',
    metadata: { lead_code: 'LD-2026-0001' },
    created_at: `${DEMO_TODAY_ISO}T09:15:00Z`,
  },
  {
    id: 'lact-demo-3',
    lead_id: 'lead-demo-2',
    actor_id: 'demo-staff-001',
    actor_name: 'Rohit Deshmukh',
    actor_role: 'staff',
    action_type: 'whatsapp_sent',
    summary: 'Document checklist prepared for WhatsApp (9766512345).',
    metadata: {},
    created_at: `${DEMO_TODAY_ISO}T09:31:00Z`,
  },
];

export const DEMO_WA_LOGS: LeadWhatsAppLog[] = [
  {
    id: 'walog-demo-1',
    lead_id: 'lead-demo-2',
    template_id: 'wa-tpl-1',
    message_type: 'document_checklist',
    message_body:
      'Namaskar Pooja Mahajan! Thank you for your enquiry at Venus One for New Passport Application.\nRequired Documents: Aadhaar Card, PAN Card, Birth Certificate / 10th Marksheet.',
    recipient_mobile: '9766512345',
    sent_by: 'demo-staff-001',
    sent_by_name: 'Rohit Deshmukh',
    status: 'confirmed_sent',
    created_at: `${DEMO_TODAY_ISO}T09:31:00Z`,
  },
];

const DEMO_LEADS_STORAGE_KEY_V1 = 'venus_one_demo_leads_bundle_v1';
const DEMO_LEADS_STORAGE_KEY = 'venus_one_demo_leads_bundle_v2';

export interface DemoLeadBundleState {
  settings: LeadManagementSettings;
  leads: LeadRecord[];
  activities: LeadActivity[];
  templates: LeadWhatsAppTemplate[];
  whatsapp_logs: LeadWhatsAppLog[];
}

export function loadDemoLeadBundle(): DemoLeadBundleState {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const rawV2 = window.localStorage.getItem(DEMO_LEADS_STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Partial<DemoLeadBundleState>;
        if (Array.isArray(parsed.leads) && parsed.settings) {
          const existingIds = new Set(parsed.leads.map((l) => l.id));
          const missingOldSeeds = DEMO_LEADS.filter(
            (s) => s.id.startsWith('lead-demo-old-') && !existingIds.has(s.id)
          );
          const mergedLeads =
            missingOldSeeds.length > 0 ? [...parsed.leads, ...missingOldSeeds] : parsed.leads;
          const result: DemoLeadBundleState = {
            settings: parsed.settings,
            leads: mergedLeads,
            activities: Array.isArray(parsed.activities) ? parsed.activities : DEMO_LEAD_ACTIVITIES,
            templates: Array.isArray(parsed.templates) ? parsed.templates : DEMO_WA_TEMPLATES,
            whatsapp_logs: Array.isArray(parsed.whatsapp_logs) ? parsed.whatsapp_logs : DEMO_WA_LOGS,
          };
          if (missingOldSeeds.length > 0) saveDemoLeadBundle(result);
          return result;
        }
      }

      // Migrate any custom leads created in v1 while merging all new seed leads & follow-ups
      const rawV1 = window.localStorage.getItem(DEMO_LEADS_STORAGE_KEY_V1);
      if (rawV1) {
        const parsedV1 = JSON.parse(rawV1) as Partial<DemoLeadBundleState>;
        if (Array.isArray(parsedV1.leads)) {
          const existingIds = new Set(parsedV1.leads.map((l) => l.id));
          const missingSeeds = DEMO_LEADS.filter((s) => !existingIds.has(s.id));
          const merged: DemoLeadBundleState = {
            settings: parsedV1.settings ?? DEMO_LEAD_SETTINGS,
            leads: [...missingSeeds, ...parsedV1.leads],
            activities: Array.isArray(parsedV1.activities)
              ? [
                  ...DEMO_LEAD_ACTIVITIES.filter(
                    (a) => !parsedV1.activities?.some((pa) => pa.id === a.id)
                  ),
                  ...parsedV1.activities,
                ]
              : DEMO_LEAD_ACTIVITIES,
            templates: Array.isArray(parsedV1.templates) ? parsedV1.templates : DEMO_WA_TEMPLATES,
            whatsapp_logs: Array.isArray(parsedV1.whatsapp_logs)
              ? parsedV1.whatsapp_logs
              : DEMO_WA_LOGS,
          };
          saveDemoLeadBundle(merged);
          return merged;
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }
  return {
    settings: DEMO_LEAD_SETTINGS,
    leads: DEMO_LEADS,
    activities: DEMO_LEAD_ACTIVITIES,
    templates: DEMO_WA_TEMPLATES,
    whatsapp_logs: DEMO_WA_LOGS,
  };
}

export function saveDemoLeadBundle(next: DemoLeadBundleState): DemoLeadBundleState {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DEMO_LEADS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function appendDemoLeadActivity(
  bundle: DemoLeadBundleState,
  leadId: string,
  actor: CustomerProfile | null,
  actionType: string,
  summary: string,
  metadata: Record<string, unknown> = {}
): LeadActivity {
  const act: LeadActivity = {
    id: `lact-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    lead_id: leadId,
    actor_id: actor?.id ?? 'demo-staff-001',
    actor_name: actor?.full_name ?? 'Team Member',
    actor_role: actor?.role ?? 'staff',
    action_type: actionType,
    summary,
    metadata,
    created_at: new Date().toISOString(),
  };
  bundle.activities = [act, ...bundle.activities];
  return act;
}

export function demoMarkLeadConverted(
  leadId: string,
  applicationId: string,
  customerId: string,
  actor: CustomerProfile | null
): LeadRecord | null {
  const bundle = loadDemoLeadBundle();
  const idx = bundle.leads.findIndex((l) => l.id === leadId);
  if (idx === -1) return null;
  const nowIso = new Date().toISOString();
  const updated: LeadRecord = {
    ...bundle.leads[idx],
    status: 'Converted' as LeadStatus,
    customer_id: customerId,
    converted_application_id: applicationId,
    converted_at: nowIso,
    updated_at: nowIso,
  };
  bundle.leads[idx] = updated;
  appendDemoLeadActivity(
    bundle,
    leadId,
    actor,
    'lead_converted',
    `Lead converted to Application ${applicationId} (Linked to ${updated.lead_code ?? leadId}).`,
    { application_id: applicationId, customer_id: customerId }
  );
  saveDemoLeadBundle(bundle);
  return updated;
}


