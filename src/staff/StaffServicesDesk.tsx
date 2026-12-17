import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  FilePlus2,
  Loader2,
  MessageCircle,
  Phone,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  registerLocalDocumentPreview,
  normalizeUploadMimeType,
} from '../services/documentPreviewService';
import { resolveCanonicalDocType } from '../services/documentVaultService';
import {
  DEFAULT_BUSINESS_DIVISIONS,
  resolveActiveDivisionServices,
  resolveDivisionLucideIcon,
} from '../services/businessDivisions';
import {
  staffLookupWalkInCustomer,
  staffSubmitWalkInApplication,
  uploadStaffWalkInDocument,
  type StaffWalkInSubmitResult,
} from '../services/portalService';
import {
  computeLocalPricingBreakdown,
  DEFAULT_ANNUAL_MEMBERSHIP_PLAN,
} from '../services/membershipService';
import { scoreHeadlineMatch } from '../services/serviceSearch';
import {
  buildDocumentChecklistWhatsAppMessage,
  createLeadAction,
  extractRequiredDocumentLabels,
  openWhatsAppChatWindow,
} from '../services/leadService';
import { demoMarkLeadConverted } from '../services/demoStore';
import { validateDocumentFile } from '../services/supabaseRepository';
import type {
  ApplicationDocument,
  BusinessDivision,
  CustomerApplication,
  CustomerProfile,
  LeadRecord,
  PaymentRecord,
  PaymentTransaction,
  ServiceCategory,
  ServiceItem,
} from '../types/database';

interface StagedWalkInDoc {
  localId: string;
  document_name: string;
  doc_key: string;
  original_filename: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  source_document_id?: string | null;
}

interface StaffServicesDeskProps {
  staffProfile: CustomerProfile | null;
  accessToken: string | null;
  isDemoMode: boolean;
  categories: ServiceCategory[];
  services: ServiceItem[];
  businessDivisions: BusinessDivision[];
  knownCustomers: CustomerProfile[];
  knownDocuments: ApplicationDocument[];
  onWalkInCreated: (result: {
    application: CustomerApplication;
    customer: CustomerProfile;
    payment: PaymentRecord | null;
    transaction: PaymentTransaction | null;
    documents: ApplicationDocument[];
    generatedPin: string | null;
  }) => void;
  onOpenApplication: (applicationId: string) => void;
  initialConversionLead?: LeadRecord | null;
  onClearConversionLead?: () => void;
  onEnquirySent?: (lead: LeadRecord) => void;
}

export const StaffServicesDesk: React.FC<StaffServicesDeskProps> = ({
  staffProfile,
  accessToken,
  isDemoMode,
  categories,
  services,
  businessDivisions,
  knownCustomers,
  knownDocuments,
  onWalkInCreated,
  onOpenApplication,
  initialConversionLead = null,
  onClearConversionLead,
  onEnquirySent,
}) => {
  const { tr, language } = useLanguage();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Selected service for Walk-In entry
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [divisionContextName, setDivisionContextName] = useState<string | null>(null);

  // Walk-In Customer & Form State
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerCity, setCustomerCity] = useState('');
  const [applyingFor, setApplyingFor] = useState<'self' | 'someone_else'>('self');
  const [relationship, setRelationship] = useState('Family Member');
  const [urgentRequested, setUrgentRequested] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});

  // Returning customer lookup state
  const [lookupLoading, setLookupLoading] = useState(false);
  const [matchedCustomer, setMatchedCustomer] = useState<CustomerProfile | null>(null);
  const [hasActiveMembership, setHasActiveMembership] = useState(false);
  const [membershipDiscountPct, setMembershipDiscountPct] = useState(10);
  const [reusableVaultDocs, setReusableVaultDocs] = useState<ApplicationDocument[]>([]);
  const [lookupDoneMobile, setLookupDoneMobile] = useState('');

  // Optional Documents staged for walk-in submission
  const [stagedDocs, setStagedDocs] = useState<StagedWalkInDoc[]>([]);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [customDocLabel, setCustomDocLabel] = useState('');

  // Desk Payment Mode
  const [paymentMode, setPaymentMode] = useState<'pay_later' | 'cash' | 'upi'>('pay_later');
  const [collectedAmountInput, setCollectedAmountInput] = useState('');
  const [upiReference, setUpiReference] = useState('');
  const [collectionNotes, setCollectionNotes] = useState('');

  // Submission & feedback
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<StaffWalkInSubmitResult | null>(null);

  // Active Lead Conversion state
  const [activeConversionLead, setActiveConversionLead] = useState<LeadRecord | null>(null);

  // Quick Enquiry Modal state (Only 2 fields: Customer Name optional, Mobile required)
  const [enquiryTarget, setEnquiryTarget] = useState<{
    service: ServiceItem;
    displayTitle: string;
    categoryName: string;
    categoryId?: string | null;
    requiredDocuments: string[];
  } | null>(null);
  const [enquiryCustomerName, setEnquiryCustomerName] = useState('');
  const [enquiryMobile, setEnquiryMobile] = useState('');
  const [enquirySending, setEnquirySending] = useState(false);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);
  const [enquirySuccessToast, setEnquirySuccessToast] = useState<string | null>(null);

  const activeServices = useMemo(
    () => services.filter((s) => s.is_active !== false),
    [services]
  );

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active !== false),
    [categories]
  );

  const visibleDivisions = useMemo(
    () =>
      (businessDivisions.length > 0 ? businessDivisions : DEFAULT_BUSINESS_DIVISIONS).filter(
        (d) => d.is_visible !== false
      ),
    [businessDivisions]
  );

  const trimmedQuery = searchQuery.trim();

  const filteredServices = useMemo(() => {
    const list = activeServices
      .filter((svc) => selectedCategory === 'all' || svc.category_name === selectedCategory)
      .map((svc) => ({
        svc,
        score: trimmedQuery ? scoreHeadlineMatch(svc.name, trimmedQuery) : 0,
      }))
      .filter((x) => x.score >= 0);

    if (trimmedQuery) {
      list.sort((a, b) => b.score - a.score);
    }
    return list.map((x) => x.svc);
  }, [activeServices, selectedCategory, trimmedQuery]);

  const matchingDivisionItems = useMemo(() => {
    if (!trimmedQuery) return [];
    const matchedCatalogIds = new Set(filteredServices.map((s) => s.id));
    const results: Array<{
      division: BusinessDivision;
      title: string;
      description: string;
      catalogService: ServiceItem | null;
      score: number;
    }> = [];

    for (const div of visibleDivisions) {
      const activeItems = resolveActiveDivisionServices(div, activeServices);
      for (const item of activeItems) {
        if (item.catalogService && matchedCatalogIds.has(item.catalogService.id)) {
          continue;
        }
        const itemScore = scoreHeadlineMatch(item.listed.title, trimmedQuery);
        if (itemScore >= 0) {
          results.push({
            division: div,
            title: item.listed.title,
            description: item.listed.description ?? '',
            catalogService: item.catalogService,
            score: itemScore,
          });
        }
      }
    }
    return results.sort((a, b) => b.score - a.score);
  }, [activeServices, filteredServices, trimmedQuery, visibleDivisions]);

  const openWalkInForm = (
    service: ServiceItem,
    divisionNote?: string,
    linkedLead?: LeadRecord | null
  ) => {
    setSelectedService(service);
    setDivisionContextName(divisionNote ?? null);
    setSubmittedResult(null);
    setFormError(null);
    setUrgentRequested(false);
    setStagedDocs([]);
    setPaymentMode('pay_later');
    setUpiReference('');
    setCollectionNotes('');
    setActiveConversionLead(linkedLead ?? null);
    const initialFields: Record<string, string> = {};
    for (const field of service.form_schema ?? []) {
      if (field.type === 'select' || field.type === 'radio') {
        if (field.options && field.options.length > 0) {
          initialFields[field.key] = field.options[0];
        }
      }
    }
    if (divisionNote) {
      initialFields.staff_note = `Walk-in Desk Inquiry: ${divisionNote}`;
    } else if (linkedLead?.lead_code) {
      initialFields.staff_note = `Converted from Lead ${linkedLead.lead_code}`;
    }
    setFormData(initialFields);
  };

  useEffect(() => {
    if (!initialConversionLead) return;
    const matchedSvc =
      services.find((s) => s.id === initialConversionLead.service_id && s.is_active !== false) ??
      services.find(
        (s) =>
          s.is_active !== false &&
          (s.category_name || '').toLowerCase() === initialConversionLead.category_name.toLowerCase()
      ) ??
      services.find((s) => s.is_active !== false) ??
      null;

    if (matchedSvc) {
      openWalkInForm(
        matchedSvc,
        initialConversionLead.service_name && initialConversionLead.service_name !== matchedSvc.name
          ? initialConversionLead.service_name
          : undefined,
        initialConversionLead
      );
      setCustomerName(initialConversionLead.customer_name || '');
      setCustomerMobile(initialConversionLead.normalized_mobile || initialConversionLead.mobile_number || '');
      setLookupDoneMobile('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialConversionLead]);

  const openQuickEnquiry = (
    service: ServiceItem,
    overrideTitle?: string
  ) => {
    const resolvedCategoryName =
      service.category_name ||
      activeCategories.find((c) => c.id === service.category_id)?.name ||
      'Other Services';
    const docLabels = extractRequiredDocumentLabels(service.required_documents);
    setEnquiryTarget({
      service,
      displayTitle: overrideTitle || service.name,
      categoryName: resolvedCategoryName,
      categoryId: service.category_id ?? null,
      requiredDocuments:
        docLabels.length > 0 ? docLabels : ['Aadhaar Card', 'PAN Card', 'Passport Size Photo'],
    });
    setEnquiryCustomerName('');
    setEnquiryMobile('');
    setEnquiryError(null);
  };

  const handleSendQuickEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryTarget) return;
    const digits = enquiryMobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setEnquiryError(
        tr(
          'Please enter a valid 10-digit Indian mobile number.',
          'कृपया वैध १० अंकी मोबाइल क्रमांक टाका.'
        )
      );
      return;
    }

    setEnquiryError(null);
    setEnquirySending(true);

    const waMessage = buildDocumentChecklistWhatsAppMessage({
      customerName: enquiryCustomerName.trim() || null,
      serviceName: enquiryTarget.displayTitle,
      categoryName: enquiryTarget.categoryName,
      requiredDocuments: enquiryTarget.requiredDocuments,
      staffName: staffProfile?.full_name ?? null,
    });

    // Open WhatsApp with pre-filled checklist message
    openWhatsAppChatWindow(digits, waMessage);

    const res = await createLeadAction(accessToken, isDemoMode, staffProfile, {
      customer_name: enquiryCustomerName.trim() || null,
      mobile_number: digits,
      category_id: enquiryTarget.categoryId ?? null,
      category_name: enquiryTarget.categoryName,
      service_id: enquiryTarget.service.id,
      service_name: enquiryTarget.displayTitle,
      required_documents_snapshot: enquiryTarget.requiredDocuments,
      lead_source: 'Application Enquiry',
      status: 'Follow-up Required',
      assigned_staff_id: staffProfile?.id ?? null,
      whatsapp_message: waMessage,
    });

    setEnquirySending(false);
    if (res.error || !res.data?.lead) {
      setEnquiryError(res.error ?? 'Could not save enquiry lead.');
      return;
    }

    const createdLead = res.data.lead;
    onEnquirySent?.(createdLead);
    setEnquiryTarget(null);
    setEnquirySuccessToast(
      tr(
        `Enquiry lead created in "${createdLead.category_name}" Follow-up list (${digits}) & WhatsApp checklist opened.`,
        `"${createdLead.category_name}" फॉलो-अप यादीत लीड तयार झाले (${digits}) आणि WhatsApp संदेश उघडला.`
      )
    );
  };

  const resetWalkInCustomer = () => {
    setCustomerMobile('');
    setCustomerName('');
    setCustomerEmail('');
    setCustomerCity('');
    setApplyingFor('self');
    setRelationship('Family Member');
    setMatchedCustomer(null);
    setHasActiveMembership(false);
    setReusableVaultDocs([]);
    setLookupDoneMobile('');
    setStagedDocs([]);
    setFormError(null);
    setSubmittedResult(null);
    setActiveConversionLead(null);
    onClearConversionLead?.();
  };

  const handleCloseWalkInForm = () => {
    setSelectedService(null);
    setDivisionContextName(null);
    setSubmittedResult(null);
    setFormError(null);
    setActiveConversionLead(null);
    onClearConversionLead?.();
  };

  // Automatic returning customer lookup when 10 valid Indian mobile digits are entered
  const normalizedMobileDigits = customerMobile.replace(/\D/g, '').slice(-10);

  const runCustomerLookup = async (digits: string) => {
    if (!/^[6-9]\d{9}$/.test(digits)) return;
    if (lookupDoneMobile === digits) return;

    setLookupLoading(true);
    setLookupDoneMobile(digits);

    if (isDemoMode) {
      const matched = knownCustomers.find(
        (c) => String(c.mobile ?? '').replace(/\D/g, '').slice(-10) === digits
      );
      setMatchedCustomer(matched ?? null);
      if (matched) {
        setCustomerName((prev) => prev.trim() || matched.full_name || '');
        setCustomerEmail((prev) => prev.trim() || matched.email || '');
        setCustomerCity((prev) => prev.trim() || matched.city || '');
        setReusableVaultDocs(
          knownDocuments.filter(
            (d) =>
              d.customer_id === matched.id &&
              d.verification_status === 'verified' &&
              d.is_reusable !== false
          )
        );
      } else {
        setReusableVaultDocs([]);
      }
      setHasActiveMembership(false);
      setLookupLoading(false);
      return;
    }

    if (!accessToken) {
      setLookupLoading(false);
      return;
    }

    const res = await staffLookupWalkInCustomer(accessToken, digits);
    setLookupLoading(false);
    if (res.data && !res.error) {
      setMatchedCustomer(res.data.customer ?? null);
      setReusableVaultDocs(res.data.reusable_documents ?? []);
      setHasActiveMembership(Boolean(res.data.has_active_membership));
      setMembershipDiscountPct(Number(res.data.membership_discount_percent ?? 10));
      if (res.data.customer) {
        setCustomerName((prev) => prev.trim() || res.data?.customer?.full_name || '');
        setCustomerEmail((prev) => prev.trim() || res.data?.customer?.email || '');
        setCustomerCity((prev) => prev.trim() || res.data?.customer?.city || '');
      }
    }
  };

  useEffect(() => {
    if (selectedService && /^[6-9]\d{9}$/.test(normalizedMobileDigits)) {
      void runCustomerLookup(normalizedMobileDigits);
    } else if (normalizedMobileDigits.length < 10 && lookupDoneMobile) {
      setLookupDoneMobile('');
      setMatchedCustomer(null);
      setReusableVaultDocs([]);
      setHasActiveMembership(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedMobileDigits, selectedService]);

  const feeBreakdown = useMemo(() => {
    if (!selectedService) return null;
    const syntheticMembershipState = hasActiveMembership
      ? {
          plan: {
            ...DEFAULT_ANNUAL_MEMBERSHIP_PLAN,
            service_discount_percent: membershipDiscountPct,
          },
          activeMembership: {
            id: 'lookup-active',
            customer_id: matchedCustomer?.id ?? 'cust',
            plan_id: 1,
            membership_number: 'MEM-ACTIVE',
            plan_name: 'VENUS ONE Annual Membership',
            purchase_price: 999,
            price_paid: 999,
            discount_percent: membershipDiscountPct,
            priority_support: true,
            status: 'active' as const,
            starts_at: new Date(Date.now() - 86_400_000).toISOString(),
            expires_at: new Date(Date.now() + 86_400_000 * 180).toISOString(),
            created_at: new Date().toISOString(),
          },
          memberships: [],
          membershipPayments: [],
          wallet: {
            customer_id: matchedCustomer?.id ?? 'cust',
            token_balance: 0,
            total_credited: 0,
            total_debited: 0,
            updated_at: new Date().toISOString(),
          },
          walletTransactions: [],
        }
      : null;

    const breakdown = computeLocalPricingBreakdown({
      service: selectedService,
      urgent: urgentRequested,
      membershipState: syntheticMembershipState,
    });
    return {
      govtFee: breakdown.govt_fee,
      thirdPartyFee: breakdown.third_party_fee,
      serviceCharge: breakdown.service_charge,
      urgentFee: breakdown.urgent_charge,
      baseTotalFee: breakdown.original_price,
      membershipDiscountAmount: breakdown.membership_discount,
      finalPayable: breakdown.final_payable_amount,
    };
  }, [hasActiveMembership, matchedCustomer?.id, membershipDiscountPct, selectedService, urgentRequested]);

  useEffect(() => {
    if (feeBreakdown) {
      setCollectedAmountInput(String(feeBreakdown.finalPayable));
    }
  }, [feeBreakdown]);

  const handleFileUploadForSlot = async (
    slotKey: string,
    docLabel: string,
    file: File
  ) => {
    const fileErr = validateDocumentFile(file);
    if (fileErr) {
      setFormError(fileErr);
      return;
    }

    setFormError(null);
    setUploadingSlot(slotKey);
    const canonicalKey = resolveCanonicalDocType(slotKey, docLabel) || slotKey;

    if (isDemoMode) {
      const demoPath = `walkin/demo/${Date.now()}-${file.name}`;
      const mime = normalizeUploadMimeType(file) || file.type || 'application/pdf';
      registerLocalDocumentPreview(demoPath, file);
      setStagedDocs((prev) => [
        ...prev,
        {
          localId: `staged-${Date.now()}-${Math.random()}`,
          document_name: docLabel,
          doc_key: canonicalKey,
          original_filename: file.name,
          storage_path: demoPath,
          mime_type: mime,
          file_size: file.size,
        },
      ]);
      setUploadingSlot(null);
      return;
    }

    const up = await uploadStaffWalkInDocument(
      staffProfile?.id ?? 'staff',
      matchedCustomer?.id ?? null,
      docLabel,
      file
    );
    setUploadingSlot(null);

    if ('error' in up) {
      setFormError(up.error);
      return;
    }

    setStagedDocs((prev) => [
      ...prev,
      {
        localId: `staged-${Date.now()}-${Math.random()}`,
        document_name: docLabel,
        doc_key: canonicalKey,
        original_filename: file.name,
        storage_path: up.storage_path,
        mime_type: up.mime_type,
        file_size: up.file_size,
      },
    ]);
  };

  const handleAttachFromVault = (vaultDoc: ApplicationDocument, slotLabel?: string) => {
    const already = stagedDocs.some((s) => s.source_document_id === vaultDoc.id);
    if (already) return;
    setStagedDocs((prev) => [
      ...prev,
      {
        localId: `vault-${vaultDoc.id}`,
        document_name: slotLabel || vaultDoc.document_name,
        doc_key: vaultDoc.doc_key || resolveCanonicalDocType(undefined, vaultDoc.document_name) || 'other',
        original_filename: vaultDoc.original_filename || vaultDoc.document_name,
        storage_path: vaultDoc.storage_path,
        mime_type: vaultDoc.mime_type,
        file_size: vaultDoc.file_size,
        source_document_id: vaultDoc.id,
      },
    ]);
  };

  const handleSubmitWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !feeBreakdown) return;
    setFormError(null);

    if (!/^[6-9]\d{9}$/.test(normalizedMobileDigits)) {
      setFormError(
        tr(
          'Please enter a valid 10-digit mobile number for the customer.',
          'कृपया ग्राहकाचा वैध १० अंकी मोबाइल क्रमांक टाका.',
          'कृपया ग्राहक का मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।'
        )
      );
      return;
    }

    if (customerName.trim().length < 2) {
      setFormError(
        tr(
          'Please enter the customer’s full name.',
          'कृपया ग्राहकाचे पूर्ण नाव टाका.',
          'कृपया ग्राहक का पूरा नाम दर्ज करें।'
        )
      );
      return;
    }

    const collectedAmt =
      paymentMode === 'cash' || paymentMode === 'upi'
        ? Math.max(0, Number(collectedAmountInput || feeBreakdown.finalPayable))
        : 0;

    if (paymentMode === 'upi' && !upiReference.trim()) {
      setFormError(
        tr(
          'Please enter the UPI UTR / Reference number for verification.',
          'कृपया पडताळणीसाठी UPI संदर्भ / UTR क्रमांक टाका.',
          'कृपया सत्यापन के लिए UPI UTR / रेफरेंस नंबर दर्ज करें।'
        )
      );
      return;
    }

    setSubmitting(true);

    if (isDemoMode) {
      const now = new Date();
      const nowIso = now.toISOString();
      const appNumber = `VNS-${now.getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      const appId = `app-walkin-${Date.now()}`;
      const custId = matchedCustomer?.id ?? `cust-walkin-${Date.now()}`;
      const isNewCust = !matchedCustomer;
      const demoPin = isNewCust ? String(Math.floor(100000 + Math.random() * 900000)) : null;

      const walkInCustomer: CustomerProfile = matchedCustomer ?? {
        id: custId,
        full_name: customerName.trim(),
        mobile: `+91 ${normalizedMobileDigits}`,
        email: customerEmail.trim() || null,
        city: customerCity.trim() || 'Pune',
        state: 'Maharashtra',
        role: 'customer',
        account_status: 'approved',
        is_active: true,
        customer_code: `VON${normalizedMobileDigits.slice(-6)}`,
      };

      const isCashPaid = paymentMode === 'cash' && collectedAmt > 0;
      const balanceDue = isCashPaid ? Math.max(0, feeBreakdown.finalPayable - collectedAmt) : feeBreakdown.finalPayable;

      const createdApp: CustomerApplication = {
        id: appId,
        application_number: appNumber,
        customer_id: custId,
        service_id: selectedService.id,
        service_name: selectedService.name,
        assigned_staff_id: staffProfile?.id ?? 'demo-staff-001',
        lead_id: activeConversionLead?.id ?? null,
        lead_code: activeConversionLead?.lead_code ?? null,
        status: 'pending',
        processing_stage: 'submitted',
        form_data: {
          ...formData,
          applicant_full_name: formData.applicant_full_name?.trim() || customerName.trim(),
          mobile_number: formData.mobile_number?.trim() || normalizedMobileDigits,
          submission_channel: 'staff_walkin',
          walk_in_staff_name: staffProfile?.full_name ?? 'Staff',
          ...(activeConversionLead?.lead_code ? { linked_lead_code: activeConversionLead.lead_code } : {}),
        },
        service_fee: feeBreakdown.baseTotalFee + feeBreakdown.urgentFee,
        govt_fee_snapshot: feeBreakdown.govtFee,
        third_party_fee_snapshot: feeBreakdown.thirdPartyFee,
        service_charge_snapshot: feeBreakdown.serviceCharge,
        urgent_charge_snapshot: feeBreakdown.urgentFee,
        urgent_requested: urgentRequested,
        discount_amount: 0,
        membership_discount_amount: feeBreakdown.membershipDiscountAmount,
        tokens_used: 0,
        final_payable_amount: feeBreakdown.finalPayable,
        applying_for: applyingFor,
        applicant_relationship: applyingFor === 'someone_else' ? relationship : null,
        payment_preference: paymentMode === 'upi' ? 'pay_now' : 'pay_later',
        submitted_at: nowIso,
        updated_at: nowIso,
      };

      if (activeConversionLead) {
        demoMarkLeadConverted(activeConversionLead.id, appId, custId, staffProfile);
      }

      const createdPayment: PaymentRecord = {
        id: `pay-walkin-${Date.now()}`,
        application_id: appId,
        customer_id: custId,
        service_fee: feeBreakdown.finalPayable,
        amount_paid: isCashPaid ? collectedAmt : 0,
        tokens_used: 0,
        balance_due: balanceDue,
        payment_status: isCashPaid && balanceDue <= 0 ? 'paid' : 'pending',
        payment_mode: paymentMode === 'pay_later' ? null : paymentMode,
        transaction_reference: paymentMode === 'upi' ? upiReference.trim() : null,
        upi_reference: paymentMode === 'upi' ? upiReference.trim() : null,
        collected_by: isCashPaid ? staffProfile?.id ?? 'demo-staff-001' : null,
        payment_method:
          paymentMode === 'cash'
            ? 'Walk-In Desk Cash'
            : paymentMode === 'upi'
            ? 'Walk-In UPI (Pending Verification)'
            : 'Pay Later (Cash / Offline)',
        payment_preference: paymentMode === 'upi' ? 'pay_now' : 'pay_later',
        paid_at: isCashPaid && balanceDue <= 0 ? nowIso : null,
        created_at: nowIso,
      };

      const createdTxn: PaymentTransaction | null =
        (paymentMode === 'cash' || paymentMode === 'upi') && collectedAmt > 0
          ? {
              id: `txn-walkin-${Date.now()}`,
              payment_id: createdPayment.id,
              application_id: appId,
              customer_id: custId,
              transaction_type: paymentMode === 'upi' ? 'upi_verification_request' : 'collection',
              payment_mode: paymentMode,
              amount: collectedAmt,
              upi_reference: paymentMode === 'upi' ? upiReference.trim() : null,
              verification_status: paymentMode === 'cash' ? 'verified' : 'pending',
              recorded_by: staffProfile?.id ?? 'demo-staff-001',
              notes: collectionNotes.trim() || `Walk-in ${paymentMode.toUpperCase()}`,
              created_at: nowIso,
            }
          : null;

      const createdDocs: ApplicationDocument[] = stagedDocs.map((d, idx) => ({
        id: `doc-walkin-${Date.now()}-${idx}`,
        application_id: appId,
        application_number: appNumber,
        service_name: selectedService.name,
        customer_id: custId,
        document_name: d.document_name,
        doc_key: d.doc_key,
        original_filename: d.original_filename,
        storage_path: d.storage_path,
        mime_type: d.mime_type,
        file_size: d.file_size,
        verification_status: 'verified',
        document_category: 'staff_upload',
        source_document_id: d.source_document_id ?? null,
        is_reusable: !d.source_document_id,
        uploaded_at: nowIso,
      }));

      const result: StaffWalkInSubmitResult = {
        application: createdApp,
        customer: walkInCustomer,
        payment: createdPayment,
        transaction: createdTxn,
        documents: createdDocs,
        generated_pin: demoPin,
      };

      onWalkInCreated({
        application: createdApp,
        customer: walkInCustomer,
        payment: createdPayment,
        transaction: createdTxn,
        documents: createdDocs,
        generatedPin: demoPin,
      });
      setSubmittedResult(result);
      setSubmitting(false);
      return;
    }

    if (!accessToken) {
      setSubmitting(false);
      setFormError(tr('Session expired. Please sign in again.', 'सत्र संपले. कृपया पुन्हा लॉगिन करा.', 'सत्र समाप्त हो गया। कृपया पुनः लॉगिन करें।'));
      return;
    }

    const res = await staffSubmitWalkInApplication(accessToken, {
      service_id: selectedService.id,
      lead_id: activeConversionLead?.id ?? null,
      customer_name: customerName.trim(),
      customer_mobile: normalizedMobileDigits,
      customer_email: customerEmail.trim() || null,
      customer_city: customerCity.trim() || null,
      applying_for: applyingFor,
      applicant_relationship: applyingFor === 'someone_else' ? relationship : null,
      urgent_requested: urgentRequested,
      form_data: {
        ...formData,
        applicant_full_name: formData.applicant_full_name?.trim() || customerName.trim(),
        mobile_number: formData.mobile_number?.trim() || normalizedMobileDigits,
        ...(activeConversionLead?.lead_code ? { linked_lead_code: activeConversionLead.lead_code } : {}),
      },
      payment_mode: paymentMode,
      collected_amount: collectedAmt,
      upi_reference: paymentMode === 'upi' ? upiReference.trim() : null,
      collection_notes: collectionNotes.trim() || null,
      documents: stagedDocs.map((d) => ({
        document_name: d.document_name,
        doc_key: d.doc_key,
        original_filename: d.original_filename,
        storage_path: d.storage_path,
        mime_type: d.mime_type,
        file_size: d.file_size,
        source_document_id: d.source_document_id ?? null,
      })),
    });

    setSubmitting(false);
    if (res.error || !res.data) {
      setFormError(
        res.error ??
          tr(
            'Could not submit walk-in application.',
            'थेट अर्ज सबमिट करता आला नाही.',
            'वॉक-इन आवेदन जमा नहीं किया जा सका।'
          )
      );
      return;
    }

    onWalkInCreated({
      application: res.data.application,
      customer: res.data.customer,
      payment: res.data.payment,
      transaction: res.data.transaction,
      documents: res.data.documents,
      generatedPin: res.data.generated_pin,
    });
    setSubmittedResult(res.data);
  };

  // RENDER 1: Walk-In Application Confirmation Screen
  if (selectedService && submittedResult) {
    return (
      <section className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
              {tr('Walk-In Application Registered', 'थेट अर्ज यशस्वीरीत्या नोंदवला', 'वॉक-इन आवेदन सफलतापूर्वक दर्ज')}
            </p>
            <h2 className="text-xl font-bold text-[#0B1E3D] mt-0.5">
              {selectedService.name}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Assigned directly to your Staff desk queue and linked to the customer profile.',
                'हा अर्ज थेट तुमच्या स्टाफ कामाच्या यादीत आणि ग्राहकाच्या खात्याशी जोडला गेला आहे.',
                'यह आवेदन सीधे आपकी स्टाफ कतार और ग्राहक खाते से जुड़ गया है।'
              )}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
          <div>
            <p className="text-slate-500">{tr('Application Number', 'अर्ज क्रमांक', 'आवेदन संख्या')}</p>
            <p className="font-mono text-base font-extrabold text-[#0B1E3D]">
              {submittedResult.application.application_number}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{tr('Customer Name & ID', 'ग्राहकाचे नाव व आयडी', 'ग्राहक नाम व आईडी')}</p>
            <p className="font-bold text-[#0B1E3D]">
              {submittedResult.customer.full_name} ({submittedResult.customer.customer_code || 'VON'})
            </p>
          </div>
          <div>
            <p className="text-slate-500">{tr('Payable Amount', 'देय रक्कम', 'देय राशि')}</p>
            <p className="font-bold text-[#0B1E3D]">
              ₹{Number(submittedResult.application.final_payable_amount ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{tr('Documents Attached', 'जोडलेली कागदपत्रे', 'संलग्न दस्तावेज')}</p>
            <p className="font-bold text-[#0B1E3D]">
              {submittedResult.documents.length}{' '}
              {tr('files uploaded', 'फायली जोडल्या', 'फ़ाइलें संलग्न')}
            </p>
          </div>
        </div>

        {submittedResult.generated_pin && (
          <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 text-xs text-[#0B1E3D]">
            <p className="font-bold text-[#EA580C]">
              {tr(
                'New Customer Account Created Automatically',
                'नवीन ग्राहक खाते आपोआप तयार केले आहे',
                'नया ग्राहक खाता स्वतः बन गया है'
              )}
            </p>
            <p className="mt-1 text-slate-700">
              {tr(
                'Share this temporary 6-digit PIN so the customer can track progress online with their mobile number:',
                'ग्राहकाला त्यांचा अर्ज ऑनलाइन पाहण्यासाठी हा ६ अंकी पिन द्या:',
                'ग्राहक को ऑनलाइन स्थिति देखने के लिए यह 6 अंकों का पिन साझा करें:'
              )}{' '}
              <strong className="font-mono text-sm bg-white px-2 py-0.5 rounded border border-orange-200">
                {submittedResult.generated_pin}
              </strong>
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              resetWalkInCustomer();
              setSelectedService(null);
            }}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>
              {tr(
                'Start Another Walk-In Application',
                'पुढील थेट अर्ज सुरू करा',
                'एक और वॉक-इन आवेदन शुरू करें'
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenApplication(submittedResult.application.id)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-5 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <FileCheck2 className="w-4 h-4 text-[#F97316]" />
            <span>
              {tr(
                'Open in Assigned Apps',
                'नेमलेल्या अर्जांमध्ये उघडा',
                'नियत आवेदनों में खोलें'
              )}
            </span>
          </button>
        </div>
      </section>
    );
  }

  // RENDER 2: Walk-In Application Form Workspace
  if (selectedService && feeBreakdown) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCloseWalkInForm}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#0B1E3D] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{tr('Back to All Services', 'सर्व सेवांकडे परत जा', 'सभी सेवाओं पर वापस जाएं')}</span>
          </button>

          <div className="text-right">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#EA580C]">
              {tr('Walk-In Customer Desk', 'थेट ग्राहक अर्ज कक्ष', 'वॉक-इन ग्राहक डेस्क')}
            </p>
            <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D]">{selectedService.name}</h2>
          </div>
        </div>

        {divisionContextName && (
          <div className="rounded-xl bg-orange-50 border border-orange-200 px-4 py-2.5 text-xs text-[#0B1E3D] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#F97316] shrink-0" />
            <span>
              {tr('Requested Service / Desk Item:', 'निवडलेली सेवा:', 'चयनित सेवा:')}{' '}
              <strong>{divisionContextName}</strong>
            </span>
          </div>
        )}

        {activeConversionLead && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {tr('Converting Lead:', 'लीड रूपांतरण सुरू:')}{' '}
                <strong className="font-mono">{activeConversionLead.lead_code || activeConversionLead.id}</strong>{' '}
                · {activeConversionLead.category_name} ({activeConversionLead.normalized_mobile})
              </span>
            </div>
            <span className="font-bold text-emerald-700">
              {tr('Auto-marks Lead Converted on Submit', 'सबमिट केल्यावर लीड Converted होईल')}
            </span>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 font-medium"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmitWalkIn} className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* Left 2 Columns: Customer Info, Service Details, Optional Docs */}
          <div className="xl:col-span-2 space-y-5">
            {/* 1. Walk-In Customer Details */}
            <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#F97316]" />
                  <span>
                    {tr('1. Walk-In Customer Details', '१. थेट ग्राहकाची माहिती', '1. वॉक-इन ग्राहक विवरण')}
                  </span>
                </h3>
                {lookupLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
                    <span>{tr('Checking customer...', 'ग्राहक तपासत आहे...', 'ग्राहक की जांच...')}</span>
                  </span>
                )}
                {!lookupLoading && matchedCustomer && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>
                      {tr('Existing Customer', 'नोंदणीकृत ग्राहक', 'मौजूदा ग्राहक')} ·{' '}
                      {matchedCustomer.customer_code || 'VON'}
                    </span>
                  </span>
                )}
                {!lookupLoading && !matchedCustomer && /^[6-9]\d{9}$/.test(normalizedMobileDigits) && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C]">
                    {tr(
                      'New customer — account will be created automatically',
                      'नवीन ग्राहक — खाते आपोआप तयार होईल',
                      'नया ग्राहक — खाता अपने आप बन जाएगा'
                    )}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">
                    {tr('10-Digit Mobile Number *', '१० अंकी मोबाइल क्रमांक *', '10 अंकों का मोबाइल नंबर *')}
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316]">
                    <span className="pl-3 pr-1.5 text-slate-500 font-semibold flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#F97316]" />
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="98XXXXXXXX"
                      value={customerMobile}
                      onChange={(e) =>
                        setCustomerMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      className="w-full px-2 py-2.5 text-sm text-[#0B1E3D] tabular-nums focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">
                    {tr('Customer Full Name *', 'ग्राहकाचे पूर्ण नाव *', 'ग्राहक का पूरा नाम *')}
                  </label>
                  <input
                    type="text"
                    placeholder={tr('As per Aadhaar / ID', 'आधार कार्डनुसार पूर्ण नाव', 'आधार कार्ड के अनुसार नाम')}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-[#0B1E3D] focus:outline-none focus:border-[#F97316]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">
                    {tr('City / Town (Optional)', 'शहर / गाव (ऐच्छिक)', 'शहर / कस्बा (वैकल्पिक)')}
                  </label>
                  <input
                    type="text"
                    placeholder={tr('e.g. Pune', 'उदा. पुणे', 'जैसे पुणे')}
                    value={customerCity}
                    onChange={(e) => setCustomerCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-[#0B1E3D] focus:outline-none focus:border-[#F97316]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#0B1E3D] mb-1">
                    {tr('Email (Optional)', 'ईमेल (ऐच्छिक)', 'ईमेल (वैकल्पिक)')}
                  </label>
                  <input
                    type="email"
                    placeholder="name@example.com"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-[#0B1E3D] focus:outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-[#0B1E3D]">
                  {tr('Applying For:', 'अर्ज कोणासाठी:', 'किसके लिए आवेदन:')}
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="walkin_applying_for"
                    checked={applyingFor === 'self'}
                    onChange={() => setApplyingFor('self')}
                  />
                  <span>{tr('Self (Customer)', 'स्वतः ग्राहक', 'स्वयं ग्राहक')}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="walkin_applying_for"
                    checked={applyingFor === 'someone_else'}
                    onChange={() => setApplyingFor('someone_else')}
                  />
                  <span>{tr('Family / Other Applicant', 'कुटुंबातील व्यक्ती', 'परिवार / अन्य व्यक्ति')}</span>
                </label>
                {applyingFor === 'someone_else' && (
                  <select
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="Spouse">Spouse</option>
                    <option value="Parent">Parent</option>
                    <option value="Child">Child</option>
                    <option value="Sibling">Sibling</option>
                    <option value="Family Member">Family Member</option>
                    <option value="Business Partner">Business Partner</option>
                  </select>
                )}
              </div>
            </section>

            {/* 2. Service-Specific Essential Fields */}
            <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#0B1E3D]">
                {tr('2. Service Form Details', '२. सेवेची आवश्यक माहिती', '2. सेवा फॉर्म विवरण')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                {(selectedService.form_schema ?? []).map((field) => {
                  const val =
                    formData[field.key] ??
                    (field.key === 'applicant_full_name'
                      ? customerName
                      : field.key === 'mobile_number'
                      ? normalizedMobileDigits
                      : '');

                  if (field.type === 'select' || field.type === 'radio') {
                    return (
                      <div key={field.key} className="sm:col-span-2">
                        <label className="block font-semibold text-[#0B1E3D] mb-1">
                          {field.label}
                        </label>
                        <select
                          value={val}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs bg-white focus:outline-none focus:border-[#F97316]"
                        >
                          {(field.options ?? []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={field.key}
                      className={field.type === 'textarea' ? 'sm:col-span-2' : ''}
                    >
                      <label className="block font-semibold text-[#0B1E3D] mb-1">
                        {field.label}
                      </label>
                      <input
                        type={field.type === 'tel' ? 'tel' : field.type === 'email' ? 'email' : 'text'}
                        placeholder={field.placeholder || ''}
                        value={val}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs text-[#0B1E3D] focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  );
                })}
              </div>

              {Number(selectedService.urgent_charge ?? 0) > 0 && (
                <label className="flex items-center justify-between gap-3 rounded-xl bg-orange-50/70 border border-orange-200 p-3 text-xs cursor-pointer">
                  <div>
                    <p className="font-bold text-[#0B1E3D]">
                      {tr(
                        'Priority / Urgent Processing',
                        'तातडीची / अर्जंट प्रक्रिया',
                        'प्राथमिकता / तत्काल प्रक्रिया'
                      )}
                    </p>
                    <p className="text-slate-600">
                      {tr('Additional fast-track desk charge:', 'अतिरिक्त तातडीचे शुल्क:', 'अतिरिक्त तत्काल शुल्क:')}{' '}
                      <strong>+₹{Number(selectedService.urgent_charge).toLocaleString('en-IN')}</strong>
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={urgentRequested}
                    onChange={(e) => setUrgentRequested(e.target.checked)}
                    className="w-4 h-4 accent-[#F97316]"
                  />
                </label>
              )}
            </section>

            {/* 3. Optional Documents Upload (Never blocks submission) */}
            <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-2">
                  <UploadCloud className="w-4 h-4 text-[#F97316]" />
                  <span>
                    {tr(
                      '3. Walk-In Documents (Optional at Desk)',
                      '३. कागदपत्रे अपलोड करा (ऐच्छिक)',
                      '3. दस्तावेज़ अपलोड करें (वैकल्पिक)'
                    )}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {tr(
                    'Upload scanned PDF/JPG/PNG files if ready, or proceed without uploading and collect later.',
                    'स्कॅन केलेली कागदपत्रे तयार असल्यास अपलोड करा, किंवा कागदपत्रांशिवायही अर्ज सबमिट करा.',
                    'यदि दस्तावेज़ तैयार हैं तो अपलोड करें, या बिना अपलोड किए भी आगे बढ़ें।'
                  )}
                </p>
              </div>

              {/* Returning Customer Verified Vault Quick Attach */}
              {reusableVaultDocs.length > 0 && (
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-2 text-xs">
                  <p className="font-bold text-emerald-900">
                    {tr(
                      'Verified Documents Already in Customer Vault',
                      'ग्राहकाच्या व्हॉल्टमधील तपासलेली कागदपत्रे',
                      'ग्राहक वॉल्ट में पहले से सत्यापित दस्तावेज़'
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {reusableVaultDocs.map((vd) => {
                      const isAdded = stagedDocs.some((s) => s.source_document_id === vd.id);
                      return (
                        <button
                          key={vd.id}
                          type="button"
                          disabled={isAdded}
                          onClick={() => handleAttachFromVault(vd)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold cursor-pointer ${
                            isAdded
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>
                            {vd.document_name} {isAdded ? '✓' : `+ ${tr('Attach', 'जोडा', 'जोड़ें')}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Service Document Checklist Slots */}
              <div className="space-y-2.5 text-xs">
                {(selectedService.required_documents ?? []).map((spec) => {
                  const uploadedForSlot = stagedDocs.filter(
                    (d) =>
                      d.doc_key === resolveCanonicalDocType(spec.key, spec.label) ||
                      d.document_name === spec.label
                  );
                  return (
                    <div
                      key={spec.key}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#0B1E3D]">
                          {spec.label}{' '}
                          <span className="font-normal text-slate-500">
                            ({spec.required !== false ? tr('Recommended', 'शिफारस केलेले', 'अनुशंसित') : tr('Optional', 'ऐच्छिक', 'वैकल्पिक')})
                          </span>
                        </p>
                        {uploadedForSlot.length > 0 && (
                          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                            ✓ {uploadedForSlot.map((u) => u.original_filename).join(', ')}
                          </p>
                        )}
                      </div>

                      <label className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#F97316] px-3 py-1.5 font-semibold text-[#0B1E3D] cursor-pointer whitespace-nowrap">
                        {uploadingSlot === spec.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
                        ) : (
                          <UploadCloud className="w-3.5 h-3.5 text-[#F97316]" />
                        )}
                        <span>{tr('Upload Scan', 'अपलोड करा', 'अपलोड करें')}</span>
                        <input
                          type="file"
                          accept=".pdf,image/jpeg,image/png"
                          className="sr-only"
                          disabled={uploadingSlot === spec.key}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void handleFileUploadForSlot(spec.key, spec.label, f);
                          }}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              {/* Extra custom document upload */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={customDocLabel}
                  onChange={(e) => setCustomDocLabel(e.target.value)}
                  placeholder={tr('Other document name (e.g. Ration Card)', 'इतर कागदपत्राचे नाव', 'अन्य दस्तावेज़ नाम')}
                  className="flex-1 min-w-[180px] rounded-xl border border-slate-200 px-3 py-2"
                />
                <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] px-3.5 py-2 font-bold cursor-pointer whitespace-nowrap">
                  <UploadCloud className="w-4 h-4" />
                  <span>{tr('Add Extra Document', 'अतिरिक्त कागदपत्र जोडा', 'अतिरिक्त दस्तावेज़ जोड़ें')}</span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        void handleFileUploadForSlot(
                          `extra-${Date.now()}`,
                          customDocLabel.trim() || f.name,
                          f
                        );
                        setCustomDocLabel('');
                      }
                    }}
                  />
                </label>
              </div>

              {stagedDocs.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {stagedDocs.map((doc) => (
                    <div
                      key={doc.localId}
                      className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-semibold text-emerald-900">
                        {doc.document_name} · {doc.original_filename}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedDocs((prev) => prev.filter((x) => x.localId !== doc.localId))
                        }
                        className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                        aria-label="Remove staged document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Official Fee Summary & Desk Payment */}
          <aside className="space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 sticky top-20">
              <h3 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#F97316]" />
                <span>
                  {tr('Fee & Desk Payment', 'शुल्क आणि भरणा', 'शुल्क और काउंटर भुगतान')}
                </span>
              </h3>

              <div className="space-y-2 text-xs tabular-nums border-b border-slate-100 pb-3">
                <div className="flex justify-between text-slate-600">
                  <span>{tr('Government Fee', 'शासकीय शुल्क', 'सरकारी शुल्क')}</span>
                  <span className="font-semibold text-[#0B1E3D]">
                    ₹{feeBreakdown.govtFee.toLocaleString('en-IN')}
                  </span>
                </div>
                {feeBreakdown.thirdPartyFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{tr('Third-Party / Portal Fee', 'तृतीय-पक्ष शुल्क', 'थर्ड-पार्टी शुल्क')}</span>
                    <span className="font-semibold text-[#0B1E3D]">
                      ₹{feeBreakdown.thirdPartyFee.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{tr('Venus Service Charge', 'सेवा शुल्क', 'सेवा शुल्क')}</span>
                  <span className="font-semibold text-[#0B1E3D]">
                    ₹{feeBreakdown.serviceCharge.toLocaleString('en-IN')}
                  </span>
                </div>
                {feeBreakdown.urgentFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{tr('Urgent / Priority Charge', 'तातडीचे शुल्क', 'तत्काल शुल्क')}</span>
                    <span className="font-semibold text-[#EA580C]">
                      +₹{feeBreakdown.urgentFee.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                {feeBreakdown.membershipDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>{tr('Annual Membership Discount', 'वार्षिक सदस्यत्व सूट', 'वार्षिक सदस्यता छूट')}</span>
                    <span>-₹{feeBreakdown.membershipDiscountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              <div className="flex items-baseline justify-between tabular-nums">
                <span className="text-xs font-bold uppercase text-slate-500">
                  {tr('Final Payable', 'एकूण देय रक्कम', 'कुल देय राशि')}
                </span>
                <span className="text-2xl font-extrabold text-[#0B1E3D]">
                  ₹{feeBreakdown.finalPayable.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="space-y-2.5 text-xs pt-1">
                <label className="block font-bold text-[#0B1E3D]">
                  {tr('Payment Mode at Desk', 'पेमेंट पद्धत', 'भुगतान का तरीका')}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      {
                        id: 'pay_later',
                        label: tr('Pay Later / Counter Due', 'नंतर भरा (थकीत)', 'बाद में भुगतान (बकाया)'),
                      },
                      {
                        id: 'cash',
                        label: tr('Cash Received at Desk Now', 'आता रोख रक्कम घेतली', 'काउंटर पर नकद प्राप्त'),
                      },
                      {
                        id: 'upi',
                        label: tr('UPI Verification Request', 'UPI पडताळणी विनंती', 'UPI सत्यापन अनुरोध'),
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMode(opt.id)}
                      className={`text-left rounded-xl px-3.5 py-2.5 font-semibold border cursor-pointer transition-colors ${
                        paymentMode === opt.id
                          ? 'bg-[#0B1E3D] text-white border-[#0B1E3D]'
                          : 'bg-slate-50 text-[#0B1E3D] border-slate-200 hover:border-[#F97316]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {(paymentMode === 'cash' || paymentMode === 'upi') && (
                  <div className="space-y-2 pt-1">
                    <div>
                      <label className="block font-semibold text-[#0B1E3D] mb-1">
                        {tr('Amount Collected (₹)', 'घेतलेली रक्कम (₹)', 'प्राप्त राशि (₹)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={feeBreakdown.finalPayable}
                        value={collectedAmountInput}
                        onChange={(e) => setCollectedAmountInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums"
                      />
                    </div>
                    {paymentMode === 'upi' && (
                      <div>
                        <label className="block font-semibold text-[#0B1E3D] mb-1">
                          {tr('UPI UTR / Reference # *', 'UPI संदर्भ क्र. *', 'UPI UTR / रेफरेंस # *')}
                        </label>
                        <input
                          type="text"
                          value={upiReference}
                          onChange={(e) => setUpiReference(e.target.value)}
                          placeholder="e.g. 502918394022"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                          required
                        />
                      </div>
                    )}
                    <input
                      type="text"
                      value={collectionNotes}
                      onChange={(e) => setCollectionNotes(e.target.value)}
                      placeholder={tr('Desk receipt note (optional)', 'पावती टीप (ऐच्छिक)', 'रसीद नोट (वैकल्पिक)')}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileCheck2 className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? tr('Submitting Application...', 'अर्ज जतन होत आहे...', 'आवेदन जमा हो रहा है...')
                    : tr('Submit Walk-In Application', 'थेट अर्ज सबमिट करा', 'वॉक-इन आवेदन जमा करें')}
                </span>
              </button>
            </div>
          </aside>
        </form>
      </div>
    );
  }

  // RENDER 3: Default Staff Landing View — Services Catalog with Prominent Search Box
  return (
    <div className="space-y-5">
      {/* Staff Welcome + Prominent Search Box */}
      <section className="rounded-2xl bg-[#0B1E3D] text-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
              {staffProfile?.staff_code || 'STAFF'} ·{' '}
              {tr('Walk-In Customer Desk', 'थेट ग्राहक सेवा कक्ष', 'वॉक-इन ग्राहक सेवा डेस्क')}
            </p>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold">
              {tr(
                'Select a Service for Walk-In Application',
                'थेट ग्राहकासाठी सेवा निवडा',
                'वॉक-इन ग्राहक के लिए सेवा चुनें'
              )}
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              {tr(
                'Search any government certificate, banking, education course, or business service to start a walk-in application immediately.',
                'कोणतीही सरकारी, बँकिंग, शैक्षणिक किंवा व्यावसायिक सेवा शोधा आणि लगेच ग्राहकाचा अर्ज भरा.',
                'किसी भी सरकारी, बैंकिंग, शिक्षा या व्यावसायिक सेवा को खोजें और तुरंत वॉक-इन आवेदन भरें।'
              )}
            </p>
          </div>
        </div>

        {/* Prominent Search Bar */}
        <div className="relative">
          <Search className="w-5 h-5 text-[#F97316] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              'Search services (e.g. PAN Card, Passport, Shop Act, CCC, Income Certificate)...',
              'सेवा शोधा (उदा. पॅन कार्ड, पासपोर्ट, शॉप अ‍ॅक्ट, CCC, उत्पन्नाचा दाखला)...',
              'सेवा खोजें (जैसे पैन कार्ड, पासपोर्ट, शॉप एक्ट, CCC, आय प्रमाणपत्र)...'
            )}
            className="w-full min-h-[48px] rounded-xl bg-white text-[#0B1E3D] pl-12 pr-10 py-3 text-sm font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F97316]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={tr('Clear search', 'शोध पुसा', 'खोज साफ़ करें')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-[#0B1E3D] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {enquirySuccessToast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{enquirySuccessToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setEnquirySuccessToast(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Category Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`min-h-[38px] shrink-0 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#F97316] text-white'
              : 'bg-white border border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
          }`}
        >
          {tr('All Services', 'सर्व सेवा', 'सभी सेवाएं')} ({activeServices.length})
        </button>

        {activeCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.name)}
            className={`min-h-[38px] shrink-0 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
              selectedCategory === cat.name
                ? 'bg-[#F97316] text-white'
                : 'bg-white border border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Services Catalog Grid (Primary Title Matches Always First) */}
      {filteredServices.length === 0 && matchingDivisionItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[#0B1E3D]">
            {tr(
              'No services match your search.',
              'तुमच्या शोधाशी जुळणारी सेवा आढळली नाही.'
            )}
          </p>
          <p className="text-xs text-slate-500">
            {tr(
              'Try another service name or clear the category filter.',
              'दुसऱ्या सेवेचे नाव शोधा किंवा सर्व सेवा निवडा.'
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] text-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {tr('Show All Services', 'सर्व सेवा दाखवा')}
          </button>
        </div>
      ) : (
        <>
          {filteredServices.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredServices.map((svc) => {
                const breakdown = computeLocalPricingBreakdown({ service: svc });
                const totalFee = breakdown.original_price;
                return (
                  <article
                    key={svc.id}
                    className="rounded-2xl bg-white border border-slate-200 hover:border-[#F97316] transition-colors p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-[#EA580C] uppercase tracking-wide">
                          {svc.category_name || 'Service'}
                        </span>
                        {svc.estimated_time && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="w-3 h-3" />
                            <span>{svc.estimated_time}</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-[#0B1E3D] leading-snug">{svc.name}</h3>

                      {svc.description && (
                        <p className="text-xs text-slate-600 line-clamp-2">{svc.description}</p>
                      )}
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100">
                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <div className="text-[11px] text-slate-500">
                          <span>
                            {tr('Govt:', 'शासकीय:')} ₹{breakdown.govt_fee}
                          </span>
                          {' · '}
                          <span>
                            {tr('Service:', 'सेवा:')} ₹{breakdown.service_charge}
                          </span>
                        </div>
                        <p className="text-base font-extrabold text-[#0B1E3D]">
                          ₹{totalFee.toLocaleString('en-IN')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openQuickEnquiry(svc)}
                          className="h-[42px] shrink-0 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4 text-emerald-600" />
                          <span>{tr('Enquiry', 'चौकशी')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openWalkInForm(svc)}
                          className="h-[42px] flex-1 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <FilePlus2 className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            {tr('Fill Walk-In Application', 'थेट ग्राहकाचा अर्ज भरा')}
                          </span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Extra Matching Division Services (Non-duplicate listed titles only) */}
          {matchingDivisionItems.length > 0 && (
            <section className="space-y-2.5 pt-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
                <span>
                  {tr(
                    'Additional Venus Group Desk Services',
                    'व्हीनस ग्रुप विभागातील इतर सेवा'
                  )}
                </span>
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {matchingDivisionItems.slice(0, 6).map((item) => {
                  const Icon = resolveDivisionLucideIcon(item.division.icon_key);
                  const fallbackSvc = item.catalogService ?? activeServices[0] ?? null;
                  return (
                    <div
                      key={`${item.division.id}-${item.title}`}
                      className="rounded-2xl bg-orange-50/70 border border-orange-200 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-[11px] font-bold text-[#EA580C]">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {language === 'mr' && item.division.name_mr
                              ? item.division.name_mr
                              : item.division.name}
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-[#0B1E3D]">{item.title}</h3>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.description}</p>
                      </div>
                      {fallbackSvc && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openQuickEnquiry(fallbackSvc, item.title)}
                            className="h-[42px] shrink-0 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4 text-emerald-600" />
                            <span>{tr('Enquiry', 'चौकशी')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openWalkInForm(
                                fallbackSvc,
                                item.catalogService ? undefined : `${item.division.name} – ${item.title}`
                              )
                            }
                            className="h-[42px] flex-1 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-3.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <FilePlus2 className="w-4 h-4 text-[#F97316] shrink-0" />
                            <span className="truncate">
                              {tr('Fill Walk-In Application', 'थेट ग्राहकाचा अर्ज भरा')}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Quick Enquiry Popup (Only 2 Fields: Customer Name Optional + Mobile Number Required) */}
      {enquiryTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-enquiry-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="bg-[#0B1E3D] text-white px-5 py-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
                  {enquiryTarget.categoryName} · {tr('Quick Enquiry', 'त्वरित चौकशी')}
                </p>
                <h2 id="quick-enquiry-title" className="text-base font-bold leading-snug">
                  {enquiryTarget.displayTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEnquiryTarget(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label={tr('Close', 'बंद करा')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendQuickEnquiry} className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                <span>
                  {tr('Auto checklist:', 'आपोआप यादी:')}{' '}
                  <strong className="text-[#0B1E3D]">
                    {enquiryTarget.requiredDocuments.length}{' '}
                    {tr('Required Documents', 'आवश्यक कागदपत्रे')}
                  </strong>
                </span>
                <span className="font-semibold text-[#EA580C]">
                  {staffProfile?.full_name || 'Staff'}
                </span>
              </div>

              {enquiryError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                  {enquiryError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Customer Name (Optional)', 'ग्राहकाचे नाव (ऐच्छिक)')}
                </label>
                <input
                  type="text"
                  value={enquiryCustomerName}
                  onChange={(e) => setEnquiryCustomerName(e.target.value)}
                  placeholder={tr('e.g. Rajesh Patil', 'उदा. राजेश पाटील')}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Mobile Number *', 'मोबाइल क्रमांक *')}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={enquiryMobile}
                  onChange={(e) => setEnquiryMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="98XXXXXXXX"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEnquiryTarget(null)}
                  className="h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B1E3D] px-4 text-xs font-bold cursor-pointer"
                >
                  {tr('Cancel', 'रद्द करा')}
                </button>
                <button
                  type="submit"
                  disabled={enquirySending}
                  className="h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {enquirySending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{tr('SEND', 'पाठवा (SEND)')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
