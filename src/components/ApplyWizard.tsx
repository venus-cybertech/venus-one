import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  Pencil,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  UploadCloud,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { APP_CONFIG, SERVICE_TABS, type ServiceTabLabel } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { DEMO_COUPONS } from '../services/demoStore';
import {
  normalizeUploadMimeType,
  registerLocalDocumentPreview,
  resolveDemoDocumentPreview,
  resolveEffectiveMimeType,
} from '../services/documentPreviewService';
import {
  evaluateVaultDocumentForRequirement,
  resolvePreferredFilename,
  type VaultMatchResult,
} from '../services/documentVaultService';
import { computeLocalPricingBreakdown } from '../services/membershipService';
import { scoreHeadlineMatch } from '../services/serviceSearch';
import { callEdgeFunction, getSupabaseClient } from '../services/supabaseClient';
import {
  requestDocumentSignedUrl,
  uploadPrivateDocument,
  validateDocumentFile,
  validateOfferOnServer,
} from '../services/supabaseRepository';
import type {
  ApplicationDocument,
  AppliedOfferSelection,
  CustomerApplication,
  CustomerMembershipState,
  DocumentVerificationStatus,
  PaymentPreference,
  PaymentRecord,
  RequiredDocumentSpec,
  ServiceFormField,
  ServiceItem,
} from '../types/database';
import { DocumentViewerModal } from './DocumentViewerModal';
import { HorizontalDragScroll } from './HorizontalDragScroll';

interface ApplyWizardProps {
  services: ServiceItem[];
  customerDocuments?: ApplicationDocument[];
  pastApplications?: CustomerApplication[];
  preselectedService: ServiceItem | null;
  appliedOffer: AppliedOfferSelection | null;
  membershipState?: CustomerMembershipState | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onClearPreselected: () => void;
  onClearAppliedOffer: () => void;
  onOpenMembership?: () => void;
  onDemoWalletDebit?: (tokensUsed: number, appNumber: string) => void;
  onDemoApplicationCreated: (
    app: CustomerApplication,
    uploadedDocs: Array<{
      document_name: string;
      doc_key?: string;
      original_filename?: string;
      storage_path: string;
      mime_type: string;
      file_size: number;
      source_document_id?: string | null;
      verification_status?: DocumentVerificationStatus;
    }>,
    payment: PaymentRecord
  ) => void;
  onSuccessDone: () => void;
}

interface StagedDoc {
  key: string;
  label: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  reusedFromVault?: boolean;
  sourceDocumentId?: string;
  verifiedAt?: string | null;
  localPreviewUrl?: string;
}

interface SavedApplicationDraft {
  serviceId: string;
  serviceName: string;
  step: 1 | 2 | 3;
  applyingFor: 'self' | 'someone_else';
  relationship: string;
  formValues: Record<string, string>;
  stagedDocs: Record<string, Omit<StagedDoc, 'localPreviewUrl'>>;
  dismissedVaultKeys: Record<string, boolean>;
  paymentPreference: PaymentPreference;
  useTokens: boolean;
  requestedTokenInput: string;
  updatedAt: string;
}

const RELATIONSHIP_OPTIONS = [
  'Father',
  'Mother',
  'Spouse',
  'Son',
  'Daughter',
  'Brother',
  'Sister',
  'Friend',
  'Client',
  'Other',
];

const RELATIONSHIP_LABELS: Record<string, { mr: string; hi: string }> = {
  Father: { mr: 'वडील', hi: 'पिता' },
  Mother: { mr: 'आई', hi: 'माता' },
  Spouse: { mr: 'पती / पत्नी', hi: 'पति / पत्नी' },
  Son: { mr: 'मुलगा', hi: 'बेटा' },
  Daughter: { mr: 'मुलगी', hi: 'बेटी' },
  Brother: { mr: 'भाऊ', hi: 'भाई' },
  Sister: { mr: 'बहीण', hi: 'बहन' },
  Friend: { mr: 'मित्र / मैत्रीण', hi: 'मित्र' },
  Client: { mr: 'ग्राहक', hi: 'ग्राहक' },
  Other: { mr: 'इतर', hi: 'अन्य' },
};

const TAB_MR_LABELS: Record<ServiceTabLabel, string> = {
  'All Services': 'सर्व सेवा',
  Government: 'शासकीय',
  Education: 'शिक्षण',
  Certificates: 'प्रमाणपत्रे',
  Business: 'व्यवसाय',
  Transport: 'वाहतूक',
  'Other Services': 'इतर सेवा',
};

const TAB_HI_LABELS: Record<ServiceTabLabel, string> = {
  'All Services': 'सभी सेवाएं',
  Government: 'सरकारी',
  Education: 'शिक्षा',
  Certificates: 'प्रमाण पत्र',
  Business: 'व्यवसाय',
  Transport: 'परिवहन',
  'Other Services': 'अन्य सेवाएं',
};

function sanitizeDraftDocs(
  docs: Record<string, StagedDoc>
): Record<string, Omit<StagedDoc, 'localPreviewUrl'>> {
  const cleaned: Record<string, Omit<StagedDoc, 'localPreviewUrl'>> = {};
  for (const [k, doc] of Object.entries(docs)) {
    cleaned[k] = {
      key: doc.key,
      label: doc.label,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      storagePath: doc.storagePath,
      reusedFromVault: doc.reusedFromVault,
      sourceDocumentId: doc.sourceDocumentId,
      verifiedAt: doc.verifiedAt,
    };
  }
  return cleaned;
}

const NAME_FIELD_KEYS = new Set(['applicant_full_name', 'full_name', 'applicant_name', 'name']);
const MOBILE_FIELD_KEYS = new Set(['mobile_number', 'mobile', 'phone', 'contact_number']);

function isApplicantNameField(key: string): boolean {
  return NAME_FIELD_KEYS.has(key);
}

function isApplicantMobileField(key: string): boolean {
  return MOBILE_FIELD_KEYS.has(key);
}

function buildEffectiveFormSchema(service: ServiceItem): ServiceFormField[] {
  const base = Array.isArray(service.form_schema) ? [...service.form_schema] : [];
  const hasName = base.some((f) => isApplicantNameField(f.key));
  const hasMobile = base.some((f) => isApplicantMobileField(f.key));
  const additions: ServiceFormField[] = [];
  if (!hasName) {
    additions.push({
      key: 'applicant_full_name',
      label: 'Applicant Full Name',
      type: 'text',
      required: true,
      placeholder: 'Enter applicant full name',
      essential: true,
    });
  }
  if (!hasMobile) {
    additions.push({
      key: 'mobile_number',
      label: 'Applicant Mobile Number',
      type: 'tel',
      required: true,
      placeholder: '10-digit mobile number',
      essential: true,
    });
  }
  return [...additions, ...base];
}

function buildDefaultFormValues(
  service: ServiceItem,
  applyingFor: 'self' | 'someone_else',
  profile: { full_name?: string | null; mobile?: string | null } | null
): Record<string, string> {
  const defaults: Record<string, string> = {};
  const schema = buildEffectiveFormSchema(service);
  for (const field of schema) {
    if (isApplicantNameField(field.key)) {
      defaults[field.key] = applyingFor === 'self' ? profile?.full_name ?? '' : '';
    } else if (isApplicantMobileField(field.key)) {
      defaults[field.key] =
        applyingFor === 'self' ? (profile?.mobile ?? '').replace(/^\+91\s*/, '').trim() : '';
    } else if ((field.type === 'radio' || field.type === 'select') && field.options?.length) {
      defaults[field.key] = field.options[0];
    } else {
      defaults[field.key] = '';
    }
  }
  defaults.staff_note = '';
  return defaults;
}

export const ApplyWizard: React.FC<ApplyWizardProps> = ({
  services,
  customerDocuments = [],
  pastApplications = [],
  preselectedService,
  appliedOffer,
  membershipState,
  loading = false,
  error: catalogError = null,
  onRetry,
  onClearPreselected,
  onClearAppliedOffer,
  onOpenMembership,
  onDemoWalletDebit,
  onDemoApplicationCreated,
  onSuccessDone,
}) => {
  const { profile, session, isDemoMode } = useAuth();
  const { tr, language } = useLanguage();

  const draftStorageKey = `venus_apply_draft_${profile?.id || 'guest'}`;

  const readSavedDraft = (): SavedApplicationDraft | null => {
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SavedApplicationDraft;
      if (!parsed || !parsed.serviceId) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const initialService = preselectedService || appliedOffer?.services[0] || null;
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(initialService);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<ServiceTabLabel>('All Services');

  const [applyingFor, setApplyingFor] = useState<'self' | 'someone_else'>('self');
  const [relationshipChoice, setRelationshipChoice] = useState('Father');
  const [customRelationship, setCustomRelationship] = useState('');
  const [editingProfileFields, setEditingProfileFields] = useState(false);
  const [showStaffNote, setShowStaffNote] = useState(false);

  const [formValues, setFormValues] = useState<Record<string, string>>(() =>
    initialService ? buildDefaultFormValues(initialService, 'self', profile) : {}
  );
  const [stagedDocs, setStagedDocs] = useState<Record<string, StagedDoc>>({});
  const [dismissedVaultKeys, setDismissedVaultKeys] = useState<Record<string, boolean>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string | null;
    mimeType?: string;
    fileName?: string;
    isEphemeralBlob?: boolean;
  } | null>(null);
  const [previewingKey, setPreviewingKey] = useState<string | null>(null);

  const [paymentPreference, setPaymentPreference] = useState<PaymentPreference>('pay_later');
  const [useTokens, setUseTokens] = useState(false);
  const [requestedTokenInput, setRequestedTokenInput] = useState('');
  const [showTokenAdjust, setShowTokenAdjust] = useState(false);

  const [showCouponBox, setShowCouponBox] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [couponDiscount, setCouponDiscount] = useState<{
    code: string;
    discount: number;
    couponId?: string;
  } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<CustomerApplication | null>(null);
  const [savedDraft, setSavedDraft] = useState<SavedApplicationDraft | null>(() => readSavedDraft());
  const restoredForServiceIdRef = useRef<string | null>(null);

  const relationship =
    relationshipChoice === 'Other' ? customRelationship.trim() : relationshipChoice;

  const getLocalizedRelationship = (rel: string) => {
    const entry = RELATIONSHIP_LABELS[rel];
    return entry ? tr(rel, entry.mr, entry.hi) : rel;
  };

  const savedFamilyMembers = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ name: string; mobile: string; relationship: string }> = [];
    for (const app of pastApplications) {
      if (app.applying_for !== 'someone_else') continue;
      const fd = (app.form_data || {}) as Record<string, string>;
      const name = (fd.applicant_full_name || '').trim();
      const mobile = (fd.mobile_number || '').trim();
      const rel = (app.applicant_relationship || 'Other').trim();
      if (!name) continue;
      const key = `${name.toLowerCase()}|${rel.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ name, mobile, relationship: rel });
      if (list.length >= 4) break;
    }
    return list;
  }, [pastApplications]);

  const steps: Array<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: tr('Basic Details', 'मूलभूत माहिती', 'बुनियादी जानकारी') },
    { num: 2, label: tr('Documents', 'कागदपत्रे', 'दस्तावेज') },
    { num: 3, label: tr('Review & Submit', 'तपासा व सादर करा', 'समीक्षा करें और जमा करें') },
  ];

  const effectiveFormSchema = useMemo(
    () => (selectedService ? buildEffectiveFormSchema(selectedService) : []),
    [selectedService]
  );
  const activeNameFieldKey = useMemo(
    () => effectiveFormSchema.find((f) => isApplicantNameField(f.key))?.key ?? 'applicant_full_name',
    [effectiveFormSchema]
  );
  const activeMobileFieldKey = useMemo(
    () => effectiveFormSchema.find((f) => isApplicantMobileField(f.key))?.key ?? 'mobile_number',
    [effectiveFormSchema]
  );

  // Auto-fill customer profile fields if profile finishes loading after step mount
  useEffect(() => {
    if (!selectedService || applyingFor !== 'self' || !profile) return;
    const profileName = (profile.full_name ?? '').trim();
    const profileMobile = (profile.mobile ?? '').replace(/^\+91\s*/, '').trim();
    if (!profileName && !profileMobile) return;

    setFormValues((prev) => {
      const needsName = !prev[activeNameFieldKey] && Boolean(profileName);
      const needsMobile = !prev[activeMobileFieldKey] && Boolean(profileMobile);
      if (!needsName && !needsMobile) return prev;
      return {
        ...prev,
        ...(needsName ? { [activeNameFieldKey]: profileName, applicant_full_name: profileName } : {}),
        ...(needsMobile
          ? { [activeMobileFieldKey]: profileMobile, mobile_number: profileMobile }
          : {}),
      };
    });
  }, [activeMobileFieldKey, activeNameFieldKey, applyingFor, profile, selectedService]);

  // Restore saved draft if user clicks a preselected service that matches their in-progress draft
  useEffect(() => {
    const incoming = preselectedService || appliedOffer?.services[0] || null;
    if (!incoming) return;

    setSelectedService(incoming);
    const existingDraft = readSavedDraft();
    if (
      existingDraft &&
      existingDraft.serviceId === incoming.id &&
      restoredForServiceIdRef.current !== incoming.id
    ) {
      restoredForServiceIdRef.current = incoming.id;
      applyDraftState(incoming, existingDraft);
    } else if (restoredForServiceIdRef.current !== incoming.id) {
      restoredForServiceIdRef.current = incoming.id;
      setStep(1);
      setApplyingFor('self');
      setRelationshipChoice('Father');
      setCustomRelationship('');
      setEditingProfileFields(false);
      setShowStaffNote(false);
      setFormValues(buildDefaultFormValues(incoming, 'self', profile));
      setStagedDocs({});
      setDismissedVaultKeys({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedService, appliedOffer]);

  const applyDraftState = (service: ServiceItem, draft: SavedApplicationDraft) => {
    setSelectedService(service);
    setStep(draft.step >= 1 && draft.step <= 3 ? draft.step : 1);
    setApplyingFor(draft.applyingFor === 'someone_else' ? 'someone_else' : 'self');

    const rel = draft.relationship || 'Father';
    if (RELATIONSHIP_OPTIONS.includes(rel)) {
      setRelationshipChoice(rel);
      setCustomRelationship('');
    } else {
      setRelationshipChoice('Other');
      setCustomRelationship(rel);
    }

    const defaults = buildDefaultFormValues(service, draft.applyingFor, profile);
    setFormValues({ ...defaults, ...(draft.formValues || {}) });
    setShowStaffNote(Boolean(draft.formValues?.staff_note?.trim()));
    setStagedDocs(draft.stagedDocs || {});
    setDismissedVaultKeys(draft.dismissedVaultKeys || {});
    setPaymentPreference(draft.paymentPreference === 'pay_now' ? 'pay_now' : 'pay_later');
    setUseTokens(Boolean(draft.useTokens));
    setRequestedTokenInput(draft.requestedTokenInput || '');
    setError(null);
  };

  // Auto-save progress to localStorage whenever the customer fills details or uploads docs
  useEffect(() => {
    if (!selectedService || submittedApp) return;
    const draftPayload: SavedApplicationDraft = {
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      step,
      applyingFor,
      relationship,
      formValues,
      stagedDocs: sanitizeDraftDocs(stagedDocs),
      dismissedVaultKeys,
      paymentPreference,
      useTokens,
      requestedTokenInput,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draftPayload));
      setSavedDraft(draftPayload);
    } catch {
      // Ignore storage quota issues safely
    }
  }, [
    applyingFor,
    dismissedVaultKeys,
    draftStorageKey,
    formValues,
    paymentPreference,
    relationship,
    requestedTokenInput,
    selectedService,
    stagedDocs,
    step,
    submittedApp,
    useTokens,
  ]);

  const clearSavedDraft = () => {
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore
    }
    setSavedDraft(null);
  };

  const handleApplyingForChange = (target: 'self' | 'someone_else') => {
    setApplyingFor(target);
    setError(null);
    if (!selectedService) return;

    setFormValues((prev) => {
      const next = { ...prev };
      const cleanProfileMobile = (profile?.mobile ?? '').replace(/^\+91\s*/, '').trim();
      if (target === 'self') {
        if (!next[activeNameFieldKey] && profile?.full_name) {
          next[activeNameFieldKey] = profile.full_name;
          next.applicant_full_name = profile.full_name;
        }
        if (!next[activeMobileFieldKey] && cleanProfileMobile) {
          next[activeMobileFieldKey] = cleanProfileMobile;
          next.mobile_number = cleanProfileMobile;
        }
      } else {
        if (next[activeNameFieldKey] === (profile?.full_name ?? '')) {
          next[activeNameFieldKey] = '';
        }
        if (next.applicant_full_name === (profile?.full_name ?? '')) {
          next.applicant_full_name = '';
        }
        if (next[activeMobileFieldKey] === cleanProfileMobile) {
          next[activeMobileFieldKey] = '';
        }
        if (next.mobile_number === cleanProfileMobile) {
          next.mobile_number = '';
        }
      }
      return next;
    });

    if (target === 'self') {
      setEditingProfileFields(false);
    }
  };

  const isComboOffer = appliedOffer?.offer?.offer_type === 'combo';

  const mergedRequiredDocs = useMemo<RequiredDocumentSpec[]>(() => {
    const svcList =
      isComboOffer && appliedOffer?.services.length
        ? appliedOffer.services
        : selectedService
        ? [selectedService]
        : [];
    const seen = new Map<string, RequiredDocumentSpec>();
    for (const svc of svcList) {
      for (const doc of svc.required_documents) {
        if (!seen.has(doc.key)) {
          seen.set(doc.key, doc);
        }
      }
    }
    return Array.from(seen.values());
  }, [isComboOffer, appliedOffer, selectedService]);

  const vaultEvaluations = useMemo<Record<string, VaultMatchResult>>(() => {
    const map: Record<string, VaultMatchResult> = {};
    if (applyingFor !== 'self' || !profile?.id) return map;
    for (const reqDoc of mergedRequiredDocs) {
      map[reqDoc.key] = evaluateVaultDocumentForRequirement(
        reqDoc,
        customerDocuments,
        profile.id
      );
    }
    return map;
  }, [applyingFor, customerDocuments, mergedRequiredDocs, profile?.id]);

  // Automatically fetch and attach eligible verified documents from Customer's My Documents vault
  useEffect(() => {
    setStagedDocs((prev) => {
      const next: Record<string, StagedDoc> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (!val.reusedFromVault) {
          next[key] = val;
        }
      }

      if (applyingFor === 'self' && profile?.id) {
        for (const reqDoc of mergedRequiredDocs) {
          if (next[reqDoc.key] || dismissedVaultKeys[reqDoc.key]) continue;
          const match = vaultEvaluations[reqDoc.key];
          if (match?.status === 'reusable_verified' && match.matchedDoc) {
            const vd = match.matchedDoc;
            next[reqDoc.key] = {
              key: reqDoc.key,
              label: reqDoc.label,
              fileName: resolvePreferredFilename(vd),
              mimeType: vd.mime_type,
              fileSize: vd.file_size,
              storagePath: vd.storage_path,
              reusedFromVault: true,
              sourceDocumentId: vd.id,
              verifiedAt: vd.verified_at || vd.uploaded_at,
            };
          }
        }
      }

      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (
        prevKeys.length === nextKeys.length &&
        nextKeys.every(
          (k) =>
            prev[k]?.storagePath === next[k]?.storagePath &&
            prev[k]?.sourceDocumentId === next[k]?.sourceDocumentId &&
            prev[k]?.reusedFromVault === next[k]?.reusedFromVault
        )
      ) {
        return prev;
      }
      return next;
    });
  }, [applyingFor, dismissedVaultKeys, mergedRequiredDocs, profile?.id, vaultEvaluations]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim();
    const matched = services
      .filter((svc) => {
        const cat = (svc.category_name || 'Other Services').toLowerCase();
        return (
          selectedTab === 'All Services' ||
          cat === selectedTab.toLowerCase() ||
          cat.includes(selectedTab.toLowerCase().replace(' services', ''))
        );
      })
      .map((svc) => ({
        svc,
        score: q ? scoreHeadlineMatch(svc.name, q) : 0,
      }))
      .filter((item) => item.score >= 0);

    if (q) {
      matched.sort((a, b) => b.score - a.score);
    }
    return matched.map((item) => item.svc);
  }, [services, selectedTab, searchQuery]);

  const originalFee = useMemo(() => {
    if (isComboOffer && appliedOffer) {
      return appliedOffer.original_amount;
    }
    return selectedService?.service_fee ?? 0;
  }, [isComboOffer, appliedOffer, selectedService]);

  const activeOfferDiscount = useMemo(() => {
    if (!appliedOffer) return 0;
    if (isComboOffer) return appliedOffer.discount_amount;
    if (appliedOffer.offer) {
      const o = appliedOffer.offer;
      let d =
        o.discount_type === 'percentage'
          ? (originalFee * o.discount_value) / 100
          : o.discount_value;
      if (o.max_discount && d > o.max_discount) d = o.max_discount;
      return Math.min(originalFee, Math.round(d));
    }
    return appliedOffer.discount_amount;
  }, [appliedOffer, isComboOffer, originalFee]);

  const effectiveDiscount = Math.min(
    originalFee,
    Math.max(activeOfferDiscount, couponDiscount?.discount ?? 0)
  );

  const syntheticPricingService = useMemo<ServiceItem | null>(() => {
    if (!selectedService) return null;
    if (isComboOffer && appliedOffer && appliedOffer.services.length > 0) {
      const totalGovt = appliedOffer.services.reduce(
        (sum, s) => sum + Math.max(0, Number(s.govt_fee ?? 0)),
        0
      );
      const totalThirdParty = appliedOffer.services.reduce(
        (sum, s) => sum + Math.max(0, Number(s.third_party_fee ?? 0)),
        0
      );
      const totalCharge = appliedOffer.services.reduce((sum, s) => {
        const gf = Math.max(0, Number(s.govt_fee ?? 0));
        const tf = Math.max(0, Number(s.third_party_fee ?? 0));
        const sc = Number(s.service_charge ?? 0);
        return sum + (sc > 0 ? sc : Math.max(0, Number(s.service_fee ?? 0) - gf - tf));
      }, 0);
      return {
        ...selectedService,
        govt_fee: totalGovt,
        third_party_fee: totalThirdParty,
        service_charge: totalCharge,
        service_fee: originalFee,
        membership_discount_eligible: appliedOffer.services.every(
          (s) => s.membership_discount_eligible !== false
        ),
        token_redemption_eligible: appliedOffer.services.every(
          (s) => s.token_redemption_eligible !== false
        ),
      };
    }
    return selectedService;
  }, [selectedService, isComboOffer, appliedOffer, originalFee]);

  const parsedRequestedTokens =
    requestedTokenInput.trim() === '' ? undefined : Math.max(0, Number(requestedTokenInput));

  const pricingBreakdown = useMemo(
    () =>
      computeLocalPricingBreakdown({
        service: syntheticPricingService,
        offerDiscount: effectiveDiscount,
        membershipState,
        useTokens,
        requestedTokens: parsedRequestedTokens,
      }),
    [syntheticPricingService, effectiveDiscount, membershipState, useTokens, parsedRequestedTokens]
  );

  const finalPayable = pricingBreakdown.final_payable_amount;
  const walletBalance = Number(membershipState?.wallet?.token_balance ?? 0);

  const handleSelectService = (svc: ServiceItem) => {
    restoredForServiceIdRef.current = svc.id;
    setSelectedService(svc);
    setApplyingFor('self');
    setRelationshipChoice('Father');
    setCustomRelationship('');
    setEditingProfileFields(false);
    setShowStaffNote(false);
    setFormValues(buildDefaultFormValues(svc, 'self', profile));
    setStagedDocs({});
    setDismissedVaultKeys({});
    setUseTokens(false);
    setRequestedTokenInput('');
    setShowTokenAdjust(false);
    setShowCouponBox(false);
    setCouponDiscount(null);
    setCouponMessage(null);
    setError(null);
    setStep(1);
  };

  const handleResumeDraft = () => {
    if (!savedDraft) return;
    const svc = services.find((s) => s.id === savedDraft.serviceId);
    if (!svc) {
      clearSavedDraft();
      return;
    }
    restoredForServiceIdRef.current = svc.id;
    applyDraftState(svc, savedDraft);
  };

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    setError(null);

    const profileName = (profile?.full_name ?? '').trim();
    const profileMobile = (profile?.mobile ?? '').replace(/^\+91\s*/, '').trim();
    const autoFilled = applyingFor === 'self' && Boolean(profileName) && Boolean(profileMobile);

    const rawName = (
      formValues[activeNameFieldKey] ??
      formValues.applicant_full_name ??
      (autoFilled ? profileName : '')
    ).trim();
    if (!rawName) {
      setError(
        tr(
          'Please enter applicant full name.',
          'कृपया अर्जदाराचे पूर्ण नाव भरा.'
        )
      );
      return;
    }

    const rawMobile = (
      formValues[activeMobileFieldKey] ??
      formValues.mobile_number ??
      (autoFilled ? profileMobile : '')
    ).trim();
    if (!rawMobile) {
      setError(
        tr(
          'Please enter applicant mobile number.',
          'कृपया अर्जदाराचा मोबाईल नंबर टाका.'
        )
      );
      return;
    }

    const digits = rawMobile.replace(/\D/g, '');
    if (digits.length < 10) {
      setError(
        tr(
          'Please enter a valid 10-digit mobile number.',
          'कृपया वैध १० अंकी मोबाईल नंबर टाका.'
        )
      );
      return;
    }

    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFileUpload = async (
    docKey: string,
    docLabel: string,
    file: File | undefined
  ) => {
    if (!file) return;
    setError(null);

    const validationError = validateDocumentFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    const localUrl = URL.createObjectURL(file);
    const normalizedMime = normalizeUploadMimeType(file) || file.type || 'application/octet-stream';

    if (isDemoMode) {
      const demoPath = `demo/${Date.now()}-${docKey}-${file.name}`;
      registerLocalDocumentPreview(demoPath, file, localUrl);
      setStagedDocs((prev) => ({
        ...prev,
        [docKey]: {
          key: docKey,
          label: docLabel,
          fileName: file.name,
          mimeType: normalizedMime,
          fileSize: file.size,
          storagePath: demoPath,
          reusedFromVault: false,
          localPreviewUrl: localUrl,
        },
      }));
      return;
    }

    if (!profile?.id) {
      URL.revokeObjectURL(localUrl);
      setError(
        tr(
          'Please log in again before uploading documents.',
          'कागदपत्रे अपलोड करण्यासाठी कृपया पुन्हा लॉगिन करा.',
          'दस्तावेज अपलोड करने के लिए कृपया फिर से लॉगिन करें।'
        )
      );
      return;
    }

    setUploadingKey(docKey);
    try {
      const uploadRes = await uploadPrivateDocument(profile.id, docKey, file);
      if (uploadRes.error || !uploadRes.data) {
        URL.revokeObjectURL(localUrl);
        setError(
          uploadRes.error ??
            tr(
              'Could not upload this file. Please try again.',
              'फाइल अपलोड झाली नाही. कृपया पुन्हा प्रयत्न करा.',
              'यह फाइल अपलोड नहीं हो सकी। कृपया फिर प्रयास करें।'
            )
        );
        return;
      }

      setStagedDocs((prev) => ({
        ...prev,
        [docKey]: {
          key: docKey,
          label: docLabel,
          fileName: file.name,
          mimeType: uploadRes.data!.mime_type || normalizedMime,
          fileSize: uploadRes.data!.file_size,
          storagePath: uploadRes.data!.storage_path,
          reusedFromVault: false,
          localPreviewUrl: localUrl,
        },
      }));
    } finally {
      setUploadingKey(null);
    }
  };

  const handlePreviewStagedDoc = async (doc: StagedDoc) => {
    setError(null);
    if (doc.localPreviewUrl) {
      setPreviewDoc({
        title: `${doc.label}`,
        url: doc.localPreviewUrl,
        mimeType: resolveEffectiveMimeType(
          doc.mimeType,
          doc.fileName,
          doc.storagePath,
          doc.localPreviewUrl
        ),
        fileName: doc.fileName,
      });
      return;
    }

    if (isDemoMode) {
      const preview = resolveDemoDocumentPreview(
        {
          document_name: doc.label,
          storage_path: doc.storagePath,
          mime_type: doc.mimeType,
          verification_status: 'verified',
          doc_key: doc.key,
        },
        doc.fileName
      );
      setPreviewDoc({
        title: doc.label,
        url: preview.url,
        mimeType: preview.mimeType,
        fileName: doc.fileName,
        isEphemeralBlob: preview.isEphemeralBlob,
      });
      return;
    }

    // If a draft newly uploaded file is resumed after page reload (not yet in DB), sign directly from private bucket
    if (!doc.sourceDocumentId && doc.storagePath && profile?.id && doc.storagePath.startsWith(`${profile.id}/`)) {
      const supabase = getSupabaseClient();
      if (supabase) {
        setPreviewingKey(doc.key);
        try {
          const { data, error: signErr } = await supabase.storage
            .from(APP_CONFIG.documentsBucket)
            .createSignedUrl(doc.storagePath, 180);
          if (signErr || !data?.signedUrl) {
            setError(
              tr(
                'Could not open document preview. Please re-upload.',
                'कागदपत्र उघडता आले नाही. कृपया पुन्हा अपलोड करा.',
                'दस्तावेज प्रीव्यू खुल नहीं सका। कृपया दोबारा अपलोड करें।'
              )
            );
            return;
          }
          setPreviewDoc({
            title: doc.label,
            url: data.signedUrl,
            mimeType: resolveEffectiveMimeType(
              doc.mimeType,
              doc.fileName,
              doc.storagePath,
              data.signedUrl
            ),
            fileName: doc.fileName,
          });
          return;
        } finally {
          setPreviewingKey(null);
        }
      }
    }

    if (!doc.sourceDocumentId || !session?.accessToken) {
      setError(
        tr(
          'Please log in to view saved documents.',
          'जतन केलेली कागदपत्रे पाहण्यासाठी कृपया लॉगिन करा.',
          'सहेजे गए दस्तावेज देखने के लिए कृपया लॉगिन करें।'
        )
      );
      return;
    }

    setPreviewingKey(doc.key);
    try {
      const res = await requestDocumentSignedUrl(
        doc.sourceDocumentId,
        session.accessToken,
        false,
        doc.storagePath,
        doc.fileName
      );
      if (res.error || !res.data) {
        setError(
          res.error ??
            tr(
              'Could not open document preview.',
              'कागदपत्र उघडता आले नाही.',
              'दस्तावेज प्रीव्यू खुल नहीं सका।'
            )
        );
        return;
      }
      setPreviewDoc({
        title: doc.label,
        url: res.data,
        mimeType: resolveEffectiveMimeType(
          doc.mimeType,
          doc.fileName,
          doc.storagePath,
          res.data
        ),
        fileName: doc.fileName,
      });
    } finally {
      setPreviewingKey(null);
    }
  };

  const handleStep2Next = () => {
    setError(null);
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleValidateCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponMessage(null);

    if (isDemoMode) {
      const found = DEMO_COUPONS.find((c) => c.coupon_code === code);
      if (!found || !found.is_active || new Date(found.expiry_date).getTime() < Date.now()) {
        setCouponMessage({
          type: 'err',
          text: tr(
            'This coupon code is invalid or expired.',
            'हा कूपन कोड अवैध किंवा कालबाह्य आहे.',
            'यह कूपन कोड गलत है या समाप्त हो चुका है।'
          ),
        });
        setCouponDiscount(null);
        return;
      }
      if (found.customer_status === 'used') {
        setCouponMessage({
          type: 'err',
          text: tr(
            'You have already used this coupon code.',
            'आपण हा कूपन कोड आधीच वापरला आहे.',
            'आप इस कूपन कोड का उपयोग पहले ही कर चुके हैं।'
          ),
        });
        setCouponDiscount(null);
        return;
      }
      if (originalFee < found.min_order_amount) {
        setCouponMessage({
          type: 'err',
          text: tr(
            `This coupon needs a minimum service fee of ₹${found.min_order_amount}.`,
            `या कूपनसाठी किमान ₹${found.min_order_amount} शुल्क आवश्यक आहे.`,
            `इस कूपन के लिए कम से कम ₹${found.min_order_amount} सेवा शुल्क आवश्यक है।`
          ),
        });
        setCouponDiscount(null);
        return;
      }
      let d =
        found.discount_type === 'percentage'
          ? (originalFee * found.discount_value) / 100
          : found.discount_value;
      if (found.max_discount && d > found.max_discount) d = found.max_discount;
      d = Math.min(originalFee, Math.round(d));
      setCouponDiscount({ code: found.coupon_code, discount: d, couponId: found.id });
      setCouponMessage({
        type: 'ok',
        text: tr(
          `Coupon applied! You save ₹${d.toLocaleString('en-IN')}.`,
          `कूपन लागू झाले! ₹${d.toLocaleString('en-IN')} बचत.`,
          `कूपन लागू हो गया! आपकी ₹${d.toLocaleString('en-IN')} की बचत हुई।`
        ),
      });
      return;
    }

    if (!session?.accessToken || !selectedService) {
      setCouponMessage({
        type: 'err',
        text: tr(
          'Please log in to apply a coupon.',
          'कूपन वापरण्यासाठी कृपया लॉगिन करा.',
          'कूपन लगाने के लिए कृपया लॉगिन करें।'
        ),
      });
      return;
    }

    setValidatingCoupon(true);
    try {
      const res = await validateOfferOnServer(
        {
          coupon_code: code,
          service_ids:
            isComboOffer && appliedOffer?.services.length
              ? appliedOffer.services.map((s) => s.id)
              : [selectedService.id],
        },
        session.accessToken
      );
      if (res.error || !res.data) {
        setCouponMessage({
          type: 'err',
          text:
            res.error ??
            tr(
              'This coupon cannot be used here.',
              'हे कूपन येथे लागू होत नाही.',
              'यह कूपन यहां लागू नहीं होता।'
            ),
        });
        setCouponDiscount(null);
        return;
      }
      setCouponDiscount({
        code,
        discount: res.data.discount_amount,
        couponId: res.data.coupon_id,
      });
      setCouponMessage({
        type: 'ok',
        text: tr(
          `Coupon applied! You save ₹${res.data.discount_amount.toLocaleString('en-IN')}.`,
          `कूपन लागू झाले! बचत: ₹${res.data.discount_amount.toLocaleString('en-IN')}.`,
          `कूपन लागू हो गया! बचत: ₹${res.data.discount_amount.toLocaleString('en-IN')}।`
        ),
      });
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!selectedService) return;
    setError(null);

    setIsSubmitting(true);
    try {
      const documentsPayload = Object.values(stagedDocs).map((d) => ({
        document_name: d.label,
        doc_key: d.key,
        original_filename: d.fileName,
        storage_path: d.storagePath,
        mime_type: d.mimeType,
        file_size: d.fileSize,
        source_document_id: d.reusedFromVault && d.sourceDocumentId ? d.sourceDocumentId : null,
        verification_status: (d.reusedFromVault ? 'verified' : 'pending') as DocumentVerificationStatus,
      }));

      const serviceTitle =
        isComboOffer && appliedOffer?.offer
          ? `${appliedOffer.offer.title} (Combo)`
          : selectedService.name;

      if (isDemoMode) {
        const appNum = `VNS-${new Date().getFullYear()}-${Math.floor(
          100000 + Math.random() * 900000
        )}`;
        const nowIso = new Date().toISOString();
        const tokensUsed = pricingBreakdown.tokens_used;
        const memberDisc = pricingBreakdown.membership_discount;
        const totalDiscount = pricingBreakdown.offer_discount + memberDisc;
        const amountAfterDiscounts = Math.max(0, pricingBreakdown.original_price - totalDiscount);
        const settledViaTokens = finalPayable === 0 && tokensUsed > 0;

        const demoApp: CustomerApplication = {
          id: `app-demo-${Date.now()}`,
          application_number: appNum,
          customer_id: profile?.id || 'demo-customer-001',
          service_id: selectedService.id,
          service_name: serviceTitle,
          status: 'pending',
          processing_stage: 'submitted',
          govt_fee_snapshot: pricingBreakdown.govt_fee,
          third_party_fee_snapshot: pricingBreakdown.third_party_fee,
          service_charge_snapshot: pricingBreakdown.service_charge,
          urgent_charge_snapshot: pricingBreakdown.urgent_charge,
          service_fee: pricingBreakdown.original_price,
          applied_offer_id: appliedOffer?.offer?.id ?? null,
          applied_coupon_id: couponDiscount?.couponId ?? appliedOffer?.coupon?.id ?? null,
          discount_amount: totalDiscount,
          membership_id: pricingBreakdown.membership_active
            ? membershipState?.activeMembership?.id ?? null
            : null,
          membership_discount_amount: memberDisc,
          tokens_used: tokensUsed,
          final_payable_amount: finalPayable,
          applying_for: applyingFor,
          applicant_relationship: applyingFor === 'someone_else' ? relationship || null : null,
          payment_preference: paymentPreference,
          form_data: formValues,
          submitted_at: nowIso,
          customer_remarks: settledViaTokens
            ? tr(
                `Demo application submitted. Paid using ₹${tokensUsed} Token Wallet.`,
                `डेमो अर्ज सादर झाला. ₹${tokensUsed} टोकन वॉलेटद्वारे पेमेंट पूर्ण.`,
                `डेमो आवेदन जमा हो गया। ₹${tokensUsed} टोकन वॉलेट से भुगतान पूरा हुआ।`
              )
            : paymentPreference === 'pay_now'
            ? tr(
                'Demo application submitted. Online payment requested.',
                'डेमो अर्ज सादर झाला. ऑनलाइन पेमेंट विनंती नोंदवली.',
                'डेमो आवेदन जमा हो गया। ऑनलाइन भुगतान का अनुरोध दर्ज किया गया।'
              )
            : tr(
                'Demo application submitted. Pay Later (Cash / Counter) chosen.',
                'डेमो अर्ज सादर झाला. नंतर भरा (रोख / ऑफिस) निवडले.',
                'डेमो आवेदन जमा हो गया। बाद में भुगतान (नकद / केंद्र) चुना गया।'
              ),
        };

        const demoPayment: PaymentRecord = {
          id: `pay-demo-${Date.now()}`,
          application_id: demoApp.id,
          application_number: appNum,
          service_name: serviceTitle,
          customer_id: demoApp.customer_id,
          service_fee: amountAfterDiscounts,
          amount_paid: tokensUsed,
          tokens_used: tokensUsed,
          balance_due: finalPayable,
          payment_status: settledViaTokens ? 'paid' : 'pending',
          transaction_reference: settledViaTokens ? `WALLET-${appNum}` : null,
          payment_method: settledViaTokens
            ? 'Membership Token Wallet'
            : paymentPreference === 'pay_now'
            ? 'Online Payment (Pending Verification)'
            : 'Pay Later (Cash / Offline)',
          payment_preference: paymentPreference,
          paid_at: settledViaTokens ? nowIso : null,
          created_at: nowIso,
        };

        if (tokensUsed > 0) {
          onDemoWalletDebit?.(tokensUsed, appNum);
        }
        onDemoApplicationCreated(demoApp, documentsPayload, demoPayment);
        clearSavedDraft();
        setSubmittedApp(demoApp);
        return;
      }

      if (!session?.accessToken) {
        setError(
          tr(
            'Your login session ended. Please log in again to submit.',
            'आपले लॉगिन सत्र संपले आहे. कृपया पुन्हा लॉगिन करा.',
            'आपका लॉगिन सत्र समाप्त हो गया है। कृपया फिर से लॉगिन करें।'
          )
        );
        return;
      }

      const res = await callEdgeFunction<{ application: CustomerApplication }>(
        'submit-application',
        {
          service_id: selectedService.id,
          offer_id: appliedOffer?.offer?.id ?? null,
          coupon_code: couponDiscount?.code ?? appliedOffer?.coupon?.coupon_code ?? null,
          applying_for: applyingFor,
          applicant_relationship: applyingFor === 'someone_else' ? relationship || null : null,
          payment_preference: paymentPreference,
          use_tokens: useTokens && pricingBreakdown.tokens_used > 0,
          requested_token_amount:
            useTokens && pricingBreakdown.tokens_used > 0 ? pricingBreakdown.tokens_used : 0,
          form_data: formValues,
          documents: documentsPayload,
        },
        session.accessToken
      );

      if (res.error || !res.data?.application) {
        setError(
          res.error ??
            tr(
              'Could not submit your application. Please try again.',
              'अर्ज सादर करता आला नाही. कृपया पुन्हा प्रयत्न करा.',
              'आपका आवेदन जमा नहीं हो सका। कृपया फिर प्रयास करें।'
            )
        );
        return;
      }

      clearSavedDraft();
      setSubmittedApp({
        ...res.data.application,
        service_name: serviceTitle,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // SUCCESS SCREEN
  if (submittedApp) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl bg-white p-6 sm:p-8 border border-slate-200 shadow-sm text-center space-y-5">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1E3D]">
            {tr(
              'Congratulations! Your application has been submitted successfully. Thank you for trusting Venus Group.',
              'अभिनंदन! तुमचा अर्ज यशस्वीरीत्या सबमिट झाला आहे. धन्यवाद!',
              'बधाई हो! आपका आवेदन सफलतापूर्वक जमा हो गया है। धन्यवाद!'
            )}
          </h1>
          <p className="text-base text-slate-600 mt-2">
            {submittedApp.service_name}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:p-5 text-left space-y-3 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">
              {tr('Application Number', 'अर्ज क्रमांक', 'आवेदन संख्या')}
            </span>
            <span className="font-mono font-bold text-[#0B1E3D]">
              {submittedApp.application_number}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-600">
              {tr('Applicant', 'अर्ज कोणासाठी', 'आवेदक')}
            </span>
            <span className="font-semibold text-[#0B1E3D]">
              {submittedApp.applying_for === 'someone_else'
                ? `${tr('Someone Else', 'इतर व्यक्ती', 'अन्य व्यक्ति')} (${
                    submittedApp.applicant_relationship
                      ? getLocalizedRelationship(submittedApp.applicant_relationship)
                      : tr('Other', 'इतर', 'अन्य')
                  })`
                : tr('Myself', 'स्वतः', 'स्वयं')}
            </span>
          </div>
          {(submittedApp.membership_discount_amount ?? 0) > 0 && (
            <div className="flex justify-between gap-2 text-emerald-700">
              <span>{tr('Membership Discount', 'सदस्य सवलत', 'सदस्यता छूट')}</span>
              <span className="font-bold tabular-nums">
                − ₹{(submittedApp.membership_discount_amount ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}
          {(submittedApp.tokens_used ?? 0) > 0 && (
            <div className="flex justify-between gap-2 text-[#EA580C]">
              <span>{tr('Token Wallet Used', 'वापरलेले वॉलेट टोकन्स', 'उपयोग किए गए वॉलेट टोकन')}</span>
              <span className="font-bold tabular-nums">
                − ₹{(submittedApp.tokens_used ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 font-bold text-[#0B1E3D]">
            <span>{tr('Final Amount', 'अंतिम रक्कम', 'अंतिम राशि')}</span>
            <span className="text-[#F97316] text-base tabular-nums">
              ₹{(submittedApp.final_payable_amount ?? submittedApp.service_fee ?? 0).toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              onClearPreselected();
              onClearAppliedOffer();
              onSuccessDone();
            }}
            className="flex-1 min-h-[48px] rounded-xl bg-[#F97316] text-white text-base font-semibold hover:bg-[#EA580C] transition-colors cursor-pointer"
          >
            {tr('Track Application', 'अर्ज स्थिती पहा', 'आवेदन ट्रैक करें')}
          </button>
          <button
            type="button"
            onClick={() => {
              restoredForServiceIdRef.current = null;
              onClearPreselected();
              onClearAppliedOffer();
              setSubmittedApp(null);
              setSelectedService(null);
              setDismissedVaultKeys({});
              setCouponDiscount(null);
              setCouponInput('');
              setCouponMessage(null);
              setShowCouponBox(false);
              setUseTokens(false);
              setRequestedTokenInput('');
              setShowTokenAdjust(false);
              setStep(1);
            }}
            className="flex-1 min-h-[48px] rounded-xl border border-slate-200 bg-white text-[#0B1E3D] text-base font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {tr('Apply for Another Service', 'दुसऱ्या सेवेसाठी अर्ज करा', 'किसी अन्य सेवा के लिए आवेदन करें')}
          </button>
        </div>

        <div className="pt-1">
          <a
            href={`https://wa.me/${APP_CONFIG.support.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
              `Hello Venus Team, I just submitted application ${submittedApp.application_number} for ${submittedApp.service_name}.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#0B1E3D] hover:text-[#F97316]"
          >
            <MessageCircle className="w-4 h-4 text-[#F97316]" />
            <span>
              {tr(
                'Need help or quick update? Message on WhatsApp',
                'मदत हवी आहे का? व्हॉट्सॲपवर मेसेज करा',
                'मदद चाहिए? व्हाट्सएप पर संदेश भेजें'
              )}
            </span>
          </a>
        </div>
      </div>
    );
  }

  // SERVICE PICKER (Shown only when no service is selected yet)
  if (!selectedService) {
    const draftService = savedDraft
      ? services.find((s) => s.id === savedDraft.serviceId) ?? null
      : null;

    return (
      <div className="space-y-5">
        <div className="rounded-3xl bg-[#0B1E3D] text-white p-5 sm:p-6">
          <p className="text-xs sm:text-sm font-semibold text-orange-300 mb-1">
            {tr(
              "Don't worry, we're here to help you.",
              'काळजी करू नका, आम्ही आहोत ना तुमच्या मदतीला!',
              'बेफिक्र रहिए, हम आपकी मदद के लिए हैं!'
            )}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold">
            {tr('Choose a Service to Apply', 'अर्ज करण्यासाठी सेवा निवडा', 'आवेदन करने के लिए सेवा चुनें')}
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            {tr(
              'Select the service you need below. The application takes just 3 easy steps.',
              'खालीलपैकी आपल्याला हवी असलेली सेवा निवडा. अर्ज प्रक्रिया फक्त ३ सोप्या पायऱ्यांची आहे.',
              'नीचे दी गई सेवाओं में से अपनी जरूरत की सेवा चुनें। आवेदन सिर्फ 3 आसान चरणों में पूरा होता है।'
            )}
          </p>
        </div>

        {draftService && savedDraft && (
          <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-[#EA580C]">
                {tr('Continue Saved Application', 'अपूर्ण अर्ज पुढे सुरू करा', 'सहेजा गया आवेदन जारी रखें')} ·{' '}
                {tr(`Step ${savedDraft.step} of 3`, `पायरी ${savedDraft.step} पैकी ३`, `चरण ${savedDraft.step} / 3`)}
              </p>
              <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D] mt-0.5">
                {draftService.name}
              </h2>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleResumeDraft}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                <span>{tr('Continue', 'पुढे सुरू करा', 'जारी रखें')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={clearSavedDraft}
                className="min-h-[44px] rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr('Discard', 'रद्द करा', 'हटाएं')}
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center rounded-2xl bg-white border border-slate-200 px-4 py-2 shadow-xs focus-within:border-[#F97316]">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              'Search service (e.g. Passport, PAN, Shop Act, Life Certificate...)',
              'सेवा शोधा (उदा. पासपोर्ट, पॅन, शॉप ॲक्ट, जीवन प्रमाणपत्र...)',
              'सेवा खोजें (जैसे पासपोर्ट, पैन, शॉप एक्ट, जीवन प्रमाणपत्र...)'
            )}
            aria-label={tr('Search services', 'सेवा शोधा', 'सेवाएं खोजें')}
            className="w-full px-3 py-2 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <HorizontalDragScroll role="tablist" aria-label={tr('Service categories', 'सेवा विभाग', 'सेवा श्रेणियां')}>
          {SERVICE_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={selectedTab === tab}
              onClick={() => setSelectedTab(tab)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedTab === tab
                  ? 'bg-[#F97316] text-white'
                  : 'bg-white border border-slate-200 text-[#0B1E3D] hover:bg-slate-50'
              }`}
            >
              {tr(tab, TAB_MR_LABELS[tab], TAB_HI_LABELS[tab])}
            </button>
          ))}
        </HorizontalDragScroll>

        {catalogError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-3 text-sm text-red-800"
          >
            <span>{catalogError}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 px-3.5 py-2 text-sm font-semibold text-red-700 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{tr('Retry', 'पुन्हा प्रयत्न करा', 'फिर प्रयास करें')}</span>
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-40 rounded-2xl bg-white border border-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center">
            <p className="text-base font-semibold text-[#0B1E3D]">
              {tr('No matching services found', 'संबंधित सेवा सापडली नाही', 'कोई मिलती-जुलती सेवा नहीं मिली')}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {tr(
                'Try another category or search term.',
                'कृपया दुसरा विभाग निवडा किंवा शोध शब्द बदला.',
                'कृपया दूसरी श्रेणी चुनें या खोज शब्द बदलें।'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredServices.map((svc) => {
              const catLabel = (svc.category_name || 'Other Services') as ServiceTabLabel;
              const requiredDocs = svc.required_documents?.filter((d) => d.required) ?? [];
              const readyVaultCount =
                profile?.id && customerDocuments.length > 0
                  ? requiredDocs.filter(
                      (req) =>
                        evaluateVaultDocumentForRequirement(req, customerDocuments, profile.id)
                          .status === 'reusable_verified'
                    ).length
                  : 0;

              return (
                <article
                  key={svc.id}
                  className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs flex flex-col justify-between gap-4 hover:border-orange-200 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          {tr(catLabel, TAB_MR_LABELS[catLabel] || catLabel, TAB_HI_LABELS[catLabel] || catLabel)}
                          {svc.estimated_time ? ` · ${svc.estimated_time}` : ''}
                        </p>
                        <h2 className="text-lg font-bold text-[#0B1E3D] mt-1">{svc.name}</h2>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-extrabold text-[#F97316] tabular-nums">
                          {svc.service_fee !== null
                            ? `₹${svc.service_fee.toLocaleString('en-IN')}`
                            : tr('Standard Fee', 'मानक शुल्क', 'मानक शुल्क')}
                        </p>
                      </div>
                    </div>

                    {svc.description && (
                      <p className="text-sm text-slate-600 line-clamp-2">{svc.description}</p>
                    )}

                    {requiredDocs.length > 0 && (
                      <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-[#0B1E3D]">
                            {tr('Documents Needed:', 'आवश्यक कागदपत्रे:', 'जरूरी दस्तावेज:')}
                          </span>
                          {readyVaultCount > 0 && (
                            <span className="font-bold text-emerald-700 tabular-nums">
                              {tr(
                                `${readyVaultCount}/${requiredDocs.length} Ready in Vault`,
                                `${readyVaultCount}/${requiredDocs.length} व्हॉल्टमध्ये तयार`,
                                `${readyVaultCount}/${requiredDocs.length} वॉल्ट में तैयार`
                              )}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 leading-relaxed">
                          {requiredDocs.slice(0, 4).map((d) => d.label).join(' · ')}
                          {requiredDocs.length > 4 ? ` +${requiredDocs.length - 4}` : ''}
                        </p>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectService(svc)}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors cursor-pointer"
                  >
                    <span>{tr('Apply Now', 'अर्ज सुरू करा', 'आवेदन शुरू करें')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const cleanProfileName = (profile?.full_name ?? '').trim();
  const cleanProfileMobile = (profile?.mobile ?? '').replace(/^\+91\s*/, '').trim();
  const hasAutoFilledProfile =
    applyingFor === 'self' && Boolean(cleanProfileName) && Boolean(cleanProfileMobile);

  const visibleSchemaFields = effectiveFormSchema.filter((field) => {
    if (field.key === 'staff_note') return false;
    if (
      hasAutoFilledProfile &&
      !editingProfileFields &&
      (isApplicantNameField(field.key) || isApplicantMobileField(field.key))
    ) {
      return false;
    }
    return true;
  });

  // 3-STEP APPLICATION FORM
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Compact Header & Step Progress */}
      <div className="rounded-2xl bg-white p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F97316]">
              {tr(`Step ${step} of 3`, `पायरी ${step} पैकी ३`, `चरण ${step} / 3`)}
              <span className="text-slate-400 font-normal">
                {' '}
                · {tr('Progress saved', 'माहिती जतन केली जात आहे', 'प्रगति सहेजी जा रही है')}
              </span>
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B1E3D] mt-0.5">
              {isComboOffer && appliedOffer?.offer
                ? appliedOffer.offer.title
                : selectedService.name}
            </h1>
          </div>

          {step === 1 && (
            <button
              type="button"
              onClick={() => {
                restoredForServiceIdRef.current = null;
                onClearPreselected();
                onClearAppliedOffer();
                setSelectedService(null);
                setError(null);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <span>{tr('Change Service', 'सेवा बदला', 'सेवा बदलें')}</span>
            </button>
          )}
        </div>

        {/* Visual Progress Bar + 3-Step Indicator */}
        <div className="space-y-3 pt-1">
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#F97316] transition-all duration-300"
              style={{ width: `${Math.round((step / 3) * 100)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {steps.map((s) => {
              const isCompleted = step > s.num;
              const isCurrent = step === s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={s.num > step}
                  onClick={() => {
                    if (s.num < step) {
                      setError(null);
                      setStep(s.num);
                    }
                  }}
                  className={`flex flex-col sm:flex-row items-center sm:justify-center gap-1.5 sm:gap-2 rounded-xl p-2.5 text-center transition-colors ${
                    isCurrent
                      ? 'bg-orange-50 text-[#EA580C]'
                      : isCompleted
                      ? 'bg-emerald-50 text-emerald-800 cursor-pointer'
                      : 'bg-slate-50 text-slate-500'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-[#F97316] text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isCompleted ? <Check className="w-4 h-4" /> : s.num}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold leading-tight">
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {appliedOffer?.offer && (
        <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Tag className="w-4 h-4 text-[#F97316] shrink-0" />
            <p className="text-sm font-semibold text-[#0B1E3D]">
              {appliedOffer.offer.title} —{' '}
              <span className="text-emerald-700">
                {tr(
                  `Save ₹${activeOfferDiscount.toLocaleString('en-IN')}`,
                  `₹${activeOfferDiscount.toLocaleString('en-IN')} बचत`,
                  `₹${activeOfferDiscount.toLocaleString('en-IN')} की बचत`
                )}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClearAppliedOffer}
            className="text-xs font-semibold text-[#EA580C] underline cursor-pointer"
          >
            {tr('Remove', 'काढा', 'हटाएं')}
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3 text-sm text-red-800"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1 – BASIC DETAILS */}
      {step === 1 && (
        <form onSubmit={handleStep1Next} className="space-y-5" noValidate>
          <div className="rounded-2xl bg-orange-50/70 border border-orange-200 px-4 py-3 text-sm font-semibold text-[#0B1E3D]">
            {tr(
              'Only Applicant Name and Mobile Number are required — all other fields and documents are optional.',
              'फक्त अर्जदाराचे नाव आणि मोबाईल नंबर आवश्यक आहे — इतर सर्व माहिती व कागदपत्रे ऐच्छिक आहेत.'
            )}
          </div>

          <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5">
            {/* Who is this for */}
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D] mb-3">
                {tr(
                  '1. Who is this application for?',
                  '१. हा अर्ज कोणासाठी आहे?',
                  '1. यह आवेदन किसके लिए है?'
                )}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleApplyingForChange('self')}
                  className={`min-h-[56px] p-4 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    applyingFor === 'self'
                      ? 'border-[#F97316] bg-orange-50 text-[#0B1E3D]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <User
                    className={`w-5 h-5 shrink-0 ${
                      applyingFor === 'self' ? 'text-[#F97316]' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-bold">
                      {tr('For Myself', 'माझ्या स्वतःसाठी', 'मेरे स्वयं के लिए')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Use my saved details & documents',
                        'माझी जतन केलेली माहिती वापरा',
                        'मेरी सहेजी गई जानकारी और दस्तावेज उपयोग करें'
                      )}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyingForChange('someone_else')}
                  className={`min-h-[56px] p-4 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    applyingFor === 'someone_else'
                      ? 'border-[#F97316] bg-orange-50 text-[#0B1E3D]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Users
                    className={`w-5 h-5 shrink-0 ${
                      applyingFor === 'someone_else' ? 'text-[#F97316]' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-bold">
                      {tr(
                        'For Someone Else',
                        'कुटुंबातील / इतर व्यक्तीसाठी',
                        'परिवार / किसी अन्य व्यक्ति के लिए'
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Family member, friend or client',
                        'कुटुंब, मित्र किंवा इतर व्यक्ती',
                        'परिवार के सदस्य, मित्र या अन्य व्यक्ति'
                      )}
                    </p>
                  </div>
                </button>
              </div>

              {applyingFor === 'someone_else' && (
                <div className="mt-4 space-y-4">
                  {savedFamilyMembers.length > 0 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                      <p className="text-xs font-bold text-[#0B1E3D]">
                        {tr(
                          'Quick Pick Saved Family Member',
                          'पूर्वी अर्ज केलेल्या कुटुंब सदस्याला निवडा',
                          'पहले आवेदन किए गए परिवार के सदस्य चुनें'
                        )}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {savedFamilyMembers.map((member) => (
                          <button
                            key={`${member.name}-${member.relationship}`}
                            type="button"
                            onClick={() => {
                              if (RELATIONSHIP_OPTIONS.includes(member.relationship)) {
                                setRelationshipChoice(member.relationship);
                                setCustomRelationship('');
                              } else {
                                setRelationshipChoice('Other');
                                setCustomRelationship(member.relationship);
                              }
                              setFormValues((prev) => ({
                                ...prev,
                                [activeNameFieldKey]: member.name,
                                applicant_full_name: member.name,
                                ...(member.mobile
                                  ? { [activeMobileFieldKey]: member.mobile, mobile_number: member.mobile }
                                  : {}),
                              }));
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#F97316] text-xs font-semibold text-[#0B1E3D] cursor-pointer"
                          >
                            {member.name} · {getLocalizedRelationship(member.relationship)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-600">
                      {tr('Quick Select Relationship:', 'झटपट नाते निवडा:', 'तुरंत रिश्ता चुनें:')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {['Father', 'Mother', 'Spouse', 'Son', 'Daughter', 'Other'].map((rel) => (
                        <button
                          key={rel}
                          type="button"
                          onClick={() => setRelationshipChoice(rel)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            relationshipChoice === rel
                              ? 'bg-[#F97316] text-white'
                              : 'bg-slate-50 border border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
                          }`}
                        >
                          {getLocalizedRelationship(rel)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="relationship-select"
                        className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                      >
                        {tr('Relationship', 'नाते निवडा', 'संबंध चुनें')}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          ({tr('Optional', 'ऐच्छिक')})
                        </span>
                      </label>
                      <select
                        id="relationship-select"
                        value={relationshipChoice}
                        onChange={(e) => setRelationshipChoice(e.target.value)}
                        className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                      >
                        {RELATIONSHIP_OPTIONS.map((rel) => (
                          <option key={rel} value={rel}>
                            {getLocalizedRelationship(rel)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {relationshipChoice === 'Other' && (
                      <div>
                        <label
                          htmlFor="custom-relationship"
                          className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                        >
                          {tr('Write Relationship', 'नाते लिहा', 'संबंध लिखें')}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            ({tr('Optional', 'ऐच्छिक')})
                          </span>
                        </label>
                        <input
                          id="custom-relationship"
                          type="text"
                          placeholder={tr('e.g. Uncle, Colleague', 'उदा. काका, सहकारी', 'जैसे चाचा, सहकर्मी')}
                          value={customRelationship}
                          onChange={(e) => setCustomRelationship(e.target.value)}
                          className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-base text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 pt-5 space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D]">
                {tr('2. Basic Details', '२. आवश्यक माहिती', '2. जरूरी जानकारी')}
              </h2>

              {/* Auto-filled Customer Summary */}
              {hasAutoFilledProfile && !editingProfileFields && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {tr(
                          'Filled automatically from your profile',
                          'आपल्या खात्यावरून आपोआप भरलेली माहिती',
                          'आपकी प्रोफ़ाइल से अपने-आप भरी गई जानकारी'
                        )}
                      </span>
                    </p>
                    <p className="text-base font-bold text-[#0B1E3D]">
                      {formValues.applicant_full_name || cleanProfileName}
                    </p>
                    <p className="text-sm text-slate-600 tabular-nums">
                      {formValues.mobile_number || cleanProfileMobile}
                      {profile?.city ? ` · ${profile.city}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingProfileFields(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{tr('Edit', 'बदला', 'बदलें')}</span>
                  </button>
                </div>
              )}

              {/* Only show relevant missing / service-specific fields */}
              {visibleSchemaFields.length > 0 && (
                <div className="grid grid-cols-1 gap-4">
                  {visibleSchemaFields.map((field) => {
                    const val = formValues[field.key] ?? '';
                    const isMandatoryField =
                      isApplicantNameField(field.key) || isApplicantMobileField(field.key);
                    const hasOptionalText = field.label.toLowerCase().includes('optional');
                    const fieldBadge = isMandatoryField ? (
                      <span className="text-red-500">*</span>
                    ) : hasOptionalText ? null : (
                      <span className="text-xs font-normal text-slate-400">
                        ({tr('Optional', 'ऐच्छिक')})
                      </span>
                    );

                    if ((field.type === 'radio' || field.type === 'select') && field.options) {
                      return (
                        <div key={field.key}>
                          <label
                            htmlFor={`field-${field.key}`}
                            className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                          >
                            {field.label} {fieldBadge}
                          </label>
                          <select
                            id={`field-${field.key}`}
                            value={val}
                            onChange={(e) =>
                              setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                          >
                            <option value="">
                              {tr('Select option', 'पर्याय निवडा', 'विकल्प चुनें')}
                            </option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    }

                    return (
                      <div key={field.key}>
                        <label
                          htmlFor={`field-${field.key}`}
                          className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                        >
                          {field.label} {fieldBadge}
                        </label>
                        <input
                          id={`field-${field.key}`}
                          type={field.type === 'textarea' ? 'text' : field.type}
                          placeholder={field.placeholder}
                          value={val}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Optional Staff Note (Hidden by default to keep screen uncluttered) */}
              {!showStaffNote ? (
                <button
                  type="button"
                  onClick={() => setShowStaffNote(true)}
                  className="text-sm font-semibold text-[#F97316] hover:underline cursor-pointer"
                >
                  +{' '}
                  {tr(
                    'Add a note for staff (optional)',
                    'कर्मचाऱ्यांसाठी काही सूचना असल्यास जोडा (ऐच्छिक)',
                    'स्टाफ के लिए कोई विशेष सूचना जोड़ें (वैकल्पिक)'
                  )}
                </button>
              ) : (
                <div>
                  <label
                    htmlFor="field-staff-note"
                    className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                  >
                    {tr('Note for Staff (Optional)', 'कर्मचाऱ्यांसाठी सूचना (ऐच्छिक)', 'स्टाफ के लिए सूचना (वैकल्पिक)')}
                  </label>
                  <input
                    id="field-staff-note"
                    type="text"
                    placeholder={tr(
                      'Write any extra request here',
                      'कोणतीही विशेष विनंती येथे लिहा',
                      'यदि कोई अतिरिक्त अनुरोध हो तो यहां लिखें'
                    )}
                    value={formValues.staff_note ?? ''}
                    onChange={(e) =>
                      setFormValues((prev) => ({ ...prev, staff_note: e.target.value }))
                    }
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                restoredForServiceIdRef.current = null;
                onClearPreselected();
                onClearAppliedOffer();
                setSelectedService(null);
                setError(null);
              }}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tr('Back', 'मागे', 'पीछे')}</span>
            </button>

            <button
              type="submit"
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-6 py-3 text-base font-semibold text-white hover:bg-[#EA580C] transition-colors cursor-pointer"
            >
              <span>{tr('Continue', 'पुढे जा', 'आगे बढ़ें')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* STEP 2 – DOCUMENTS */}
      {step === 2 && (() => {
        const autoAttachedCount = mergedRequiredDocs.filter(
          (d) => stagedDocs[d.key]?.reusedFromVault
        ).length;
        const missingMandatoryDocs = mergedRequiredDocs.filter(
          (d) => d.required && !stagedDocs[d.key]
        );

        return (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D]">
                    {tr('Documents', 'आपली कागदपत्रे', 'दस्तावेज')}
                  </h2>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {applyingFor === 'someone_else'
                      ? tr(
                          `Please upload clear PDF or photo copies for your ${getLocalizedRelationship(relationship || 'Other')}.`,
                          'कृपया अर्जदाराची स्पष्ट PDF किंवा फोटो कागदपत्रे अपलोड करा.',
                          'कृपया आवेदक के लिए स्पष्ट PDF या फोटो प्रतियां अपलोड करें।'
                        )
                      : tr(
                          'Your available documents will be reused automatically.',
                          'तुमची कागदपत्रे आधीच उपलब्ध असतील, तर पुन्हा अपलोड करण्याची गरज नाही.',
                          'आपके दस्तावेज पहले से उपलब्ध हैं, तो दोबारा अपलोड करने की जरूरत नहीं है।'
                        )}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{tr('Private & Safe', 'सुरक्षित', 'सुरक्षित')}</span>
                </span>
              </div>

              {missingMandatoryDocs.length > 0 ? (
                <div className="rounded-xl bg-orange-50 border border-orange-200 px-4 py-3 text-sm text-[#0B1E3D] flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#F97316] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {tr(
                        'Upload documents now or continue without uploading—you can share them later at our center or on WhatsApp.',
                        'आपण कागदपत्रे आत्ता अपलोड करू शकता किंवा अपलोड न करताही पुढे जाऊ शकता — ती नंतर केंद्रावर किंवा व्हॉट्सॲपवर देता येतील.',
                        'आप दस्तावेज अभी अपलोड कर सकते हैं या बिना अपलोड किए भी आगे बढ़ सकते हैं — आप इन्हें बाद में केंद्र पर या व्हाट्सएप पर दे सकते हैं।'
                      )}
                    </p>
                    {applyingFor === 'self' && autoAttachedCount > 0 && (
                      <p className="text-xs text-slate-600 mt-0.5">
                        {tr(
                          `${autoAttachedCount} saved document(s) already attached automatically.`,
                          `${autoAttachedCount} जतन केलेली कागदपत्रे आधीच आपोआप जोडली आहेत.`,
                          `${autoAttachedCount} सहेजे गए दस्तावेज अपने-आप जुड़ गए हैं।`
                        )}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                applyingFor === 'self' && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>
                      {tr(
                        'All required documents are ready! You can continue right away.',
                        'सर्व आवश्यक कागदपत्रे तयार आहेत! आपण थेट पुढे जाऊ शकता.',
                        'सभी जरूरी दस्तावेज तैयार हैं! आप सीधे आगे बढ़ सकते हैं।'
                      )}
                    </span>
                  </div>
                )
              )}

              <div className="space-y-3.5">
                {mergedRequiredDocs.map((doc) => {
                  const uploaded = stagedDocs[doc.key];
                  const isUploading = uploadingKey === doc.key;
                  const vaultEval = vaultEvaluations[doc.key];

                  return (
                    <div
                      key={doc.key}
                      className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-3 ${
                        uploaded
                          ? 'border-emerald-200 bg-emerald-50/35'
                          : doc.required
                          ? 'border-orange-200 bg-orange-50/20'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-[#0B1E3D]">
                            {doc.label}
                          </h3>
                          <p className="text-xs font-semibold mt-0.5">
                            {doc.required ? (
                              uploaded ? (
                                <span className="text-emerald-700">
                                  {tr('Recommended · Ready', 'आवश्यक · तयार', 'जरूरी · तैयार')}
                                </span>
                              ) : (
                                <span className="text-[#EA580C]">
                                  {tr(
                                    'Upload now or share later',
                                    'आत्ता अपलोड करा किंवा नंतर द्या',
                                    'अभी अपलोड करें या बाद में दें'
                                  )}
                                </span>
                              )
                            ) : (
                              <span className="text-slate-500">
                                {tr(
                                  'Optional (you can skip this)',
                                  'ऐच्छिक (आवश्यक नाही)',
                                  'वैकल्पिक (आप इसे छोड़ सकते हैं)'
                                )}
                              </span>
                            )}
                          </p>
                          {doc.hint && <p className="text-xs text-slate-500 mt-1">{doc.hint}</p>}
                        </div>

                        {uploaded && !uploaded.reusedFromVault && (
                          <button
                            type="button"
                            onClick={() =>
                              setStagedDocs((prev) => {
                                const next = { ...prev };
                                delete next[doc.key];
                                return next;
                              })
                            }
                            aria-label={`${tr('Remove', 'काढा', 'हटाएं')} ${doc.label}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-white cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {uploaded ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-3 rounded-xl bg-white border border-emerald-200 px-3.5 py-2.5 text-sm">
                            <span className="flex items-center gap-3 min-w-0">
                              {uploaded.localPreviewUrl && uploaded.mimeType.startsWith('image/') ? (
                                <img
                                  src={uploaded.localPreviewUrl}
                                  alt={doc.label}
                                  className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <FileCheck2 className="w-5 h-5 text-emerald-600 shrink-0" />
                              )}
                              <span className="min-w-0">
                                <span className="block font-semibold text-[#0B1E3D] truncate">
                                  {uploaded.reusedFromVault
                                    ? tr('Already Uploaded', 'आधीच अपलोड केलेले', 'पहले से अपलोड किया गया')
                                    : tr('Ready to Submit', 'सबमिटसाठी तयार', 'जमा करने के लिए तैयार')}
                                </span>
                                <span className="block text-xs text-slate-500 truncate">
                                  {uploaded.fileName}
                                </span>
                              </span>
                            </span>
                            <span className="text-xs text-slate-500 shrink-0 tabular-nums">
                              {Math.max(1, Math.round(uploaded.fileSize / 1024))} KB
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              disabled={previewingKey === doc.key}
                              onClick={() => handlePreviewStagedDoc(uploaded)}
                              className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-sm font-semibold text-[#0B1E3D] hover:border-[#F97316] hover:text-[#F97316] cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                              <span>
                                {previewingKey === doc.key
                                  ? tr('Opening...', 'उघडत आहे...', 'खुल रहा है...')
                                  : tr('Preview', 'पहा', 'प्रीव्यू')}
                              </span>
                            </button>

                            <label className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-[#F97316] cursor-pointer">
                              <Camera className="w-4 h-4 text-[#F97316]" />
                              <span>{tr('Retake', 'फोटो बदला', 'फोटो बदलें')}</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                disabled={isUploading}
                                onChange={(e) => {
                                  setDismissedVaultKeys((prev) => ({ ...prev, [doc.key]: true }));
                                  handleFileUpload(doc.key, doc.label, e.target.files?.[0]);
                                }}
                                className="sr-only"
                              />
                            </label>

                            <label className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-[#F97316] cursor-pointer">
                              <UploadCloud className="w-4 h-4 text-[#F97316]" />
                              <span>{tr('Replace File', 'फाइल बदला', 'फाइल बदलें')}</span>
                              <input
                                type="file"
                                accept=".pdf,image/jpeg,image/png"
                                disabled={isUploading}
                                onChange={(e) => {
                                  setDismissedVaultKeys((prev) => ({ ...prev, [doc.key]: true }));
                                  handleFileUpload(doc.key, doc.label, e.target.files?.[0]);
                                }}
                                className="sr-only"
                              />
                            </label>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {vaultEval &&
                            vaultEval.status !== 'missing' &&
                            vaultEval.status !== 'reusable_verified' && (
                              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900 flex items-start gap-2">
                                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                                <span>
                                  {tr(
                                    vaultEval.reasonEn || 'Please upload a valid copy.',
                                    vaultEval.reasonMr || 'कृपया वैध कागदपत्र अपलोड करा.',
                                    vaultEval.reasonHi || 'कृपया वैध दस्तावेज अपलोड करें।'
                                  )}
                                </span>
                              </div>
                            )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <label className="flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-white border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#0B1E3D] hover:border-[#F97316] hover:text-[#F97316] cursor-pointer transition-colors">
                              <Camera className="w-5 h-5 text-[#F97316]" />
                              <span>
                                {isUploading
                                  ? tr('Uploading...', 'अपलोड होत आहे...', 'अपलोड हो रहा है...')
                                  : tr('Camera', 'कॅमेरा', 'कैमरा')}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                disabled={isUploading}
                                onChange={(e) =>
                                  handleFileUpload(doc.key, doc.label, e.target.files?.[0])
                                }
                                className="sr-only"
                              />
                            </label>

                            <label className="flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-white border border-slate-300 px-4 py-2.5 text-sm font-semibold text-[#0B1E3D] hover:border-[#F97316] hover:text-[#F97316] cursor-pointer transition-colors">
                              <ImageIcon className="w-5 h-5 text-[#F97316]" />
                              <span>
                                {isUploading
                                  ? tr('Uploading...', 'अपलोड होत आहे...', 'अपलोड हो रहा है...')
                                  : tr('Gallery / PDF', 'गॅलरी / PDF', 'गैलरी / PDF')}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,image/jpeg,image/png"
                                disabled={isUploading}
                                onChange={(e) =>
                                  handleFileUpload(doc.key, doc.label, e.target.files?.[0])
                                }
                                className="sr-only"
                              />
                            </label>
                          </div>
                          <p className="text-xs text-slate-500 text-center">
                            {tr(
                              'PDF, JPG or PNG file (max 5 MB)',
                              'PDF, JPG किंवा PNG फाइल (कमाल ५ MB)',
                              'PDF, JPG या PNG फाइल (अधिकतम 5 MB)'
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{tr('Back', 'मागे', 'पीछे')}</span>
              </button>

              <button
                type="button"
                onClick={handleStep2Next}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-6 py-3 text-base font-semibold text-white hover:bg-[#EA580C] transition-colors cursor-pointer"
              >
                <span>
                  {Object.keys(stagedDocs).length === 0
                    ? tr(
                        'Skip Documents & Continue',
                        'कागदपत्रांशिवाय पुढे जा',
                        'बिना दस्तावेज आगे बढ़ें'
                      )
                    : tr('Continue to Review', 'तपासणीसाठी पुढे जा', 'समीक्षा के लिए आगे बढ़ें')}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* STEP 3 – REVIEW & SUBMIT */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-orange-50/70 border border-orange-200 px-4 py-3 text-sm font-semibold text-[#0B1E3D]">
            {tr(
              'Please review your details before submitting.',
              'एकदा माहिती तपासून घ्या, जेणेकरून पुढील प्रक्रिया सोपी होईल.',
              'एक बार अपनी जानकारी जांच लें, ताकि आगे की प्रक्रिया आसान रहे।'
            )}
          </div>

          {/* Summary of Details & Documents */}
          <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D]">
                {tr('Application Summary', 'अर्जाचा सारांश', 'आवेदन का सारांश')}
              </h2>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
              >
                {tr('Edit Details', 'माहिती बदला', 'जानकारी बदलें')}
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-xs text-slate-500">{tr('Service', 'सेवा', 'सेवा')}</dt>
                <dd className="font-bold text-[#0B1E3D] mt-0.5">
                  {isComboOffer && appliedOffer?.offer
                    ? appliedOffer.offer.title
                    : selectedService.name}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-xs text-slate-500">{tr('Applying For', 'अर्ज कोणासाठी', 'किसके लिए आवेदन')}</dt>
                <dd className="font-bold text-[#0B1E3D] mt-0.5">
                  {applyingFor === 'someone_else'
                    ? `${tr('Someone Else', 'इतर व्यक्ती', 'अन्य व्यक्ति')} (${getLocalizedRelationship(relationship || 'Other')})`
                    : tr('Myself', 'स्वतः', 'स्वयं')}
                </dd>
              </div>

              {effectiveFormSchema
                .filter((field) => field.key !== 'staff_note')
                .map((field) => (
                  <div key={field.key} className="rounded-xl bg-slate-50 p-3.5">
                    <dt className="text-xs text-slate-500">{field.label}</dt>
                    <dd className="font-semibold text-[#0B1E3D] mt-0.5 break-words">
                      {formValues[field.key] || '—'}
                    </dd>
                  </div>
                ))}

              {formValues.staff_note?.trim() && (
                <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                  <dt className="text-xs text-slate-500">{tr('Note for Staff', 'सूचना', 'स्टाफ के लिए सूचना')}</dt>
                  <dd className="font-semibold text-[#0B1E3D] mt-0.5">
                    {formValues.staff_note}
                  </dd>
                </div>
              )}
            </dl>

            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0B1E3D]">
                  {tr('Attached Documents', 'जोडलेली कागदपत्रे', 'संलग्न दस्तावेज')} ({Object.values(stagedDocs).length})
                </h3>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
                >
                  {tr('Change Docs', 'कागदपत्रे बदला', 'दस्तावेज बदलें')}
                </button>
              </div>

              {Object.values(stagedDocs).length === 0 ? (
                <p className="text-sm text-slate-600">
                  {tr(
                    'No documents uploaded yet — you can submit now and share them later at our center or on WhatsApp.',
                    'सध्या कोणतीही कागदपत्रे अपलोड केलेली नाहीत — आपण आत्ता अर्ज सादर करून कागदपत्रे नंतर केंद्रावर किंवा व्हॉट्सॲपवर देऊ शकता.',
                    'अभी कोई दस्तावेज अपलोड नहीं किया गया है — आप अभी आवेदन जमा कर सकते हैं और दस्तावेज बाद में केंद्र पर या व्हाट्सएप पर दे सकते हैं।'
                  )}
                </p>
              ) : (
                <ul className="space-y-2">
                  {Object.values(stagedDocs).map((doc) => (
                    <li
                      key={doc.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[#0B1E3D]">
                        <FileText className="w-4 h-4 text-[#F97316] shrink-0" />
                        <span>{doc.label}</span>
                        <span className="text-xs font-medium text-emerald-700">
                          ·{' '}
                          {doc.reusedFromVault
                            ? tr('Already Uploaded', 'आधीच अपलोड केलेले', 'पहले से अपलोड किया गया')
                            : tr('Uploaded', 'अपलोड झाले', 'अपलोड हो गया')}
                        </span>
                      </span>
                      <span className="text-xs text-slate-500 truncate max-w-[190px]">
                        {doc.fileName}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Fee Breakdown & Payment */}
          <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-[#0B1E3D]">
              {tr('Fee Details', 'शुल्क तपशील', 'शुल्क विवरण')}
            </h2>

            <div className="rounded-2xl bg-slate-50 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">{tr('Government Fees', 'शासकीय शुल्क', 'सरकारी शुल्क')}</span>
                <span className="font-semibold text-[#0B1E3D] tabular-nums">
                  ₹{pricingBreakdown.govt_fee.toLocaleString('en-IN')}
                </span>
              </div>

              {pricingBreakdown.third_party_fee > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">{tr('Third-Party Charges', 'इतर अधिकृत शुल्क', 'अन्य आधिकारिक शुल्क')}</span>
                  <span className="font-semibold text-[#0B1E3D] tabular-nums">
                    ₹{pricingBreakdown.third_party_fee.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              <div className="flex justify-between gap-2">
                <span className="text-slate-600">{tr('Venus Service Charges', 'व्हीनस सेवा शुल्क', 'वीनस सेवा शुल्क')}</span>
                <span className="font-semibold text-[#0B1E3D] tabular-nums">
                  ₹{pricingBreakdown.service_charge.toLocaleString('en-IN')}
                </span>
              </div>

              {pricingBreakdown.offer_discount > 0 && (
                <div className="flex justify-between gap-2 text-emerald-700">
                  <span>{tr('Offer / Coupon Discount', 'ऑफर / कूपन सवलत', 'ऑफर / कूपन छूट')}</span>
                  <span className="font-bold tabular-nums">
                    − ₹{pricingBreakdown.offer_discount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              {pricingBreakdown.membership_discount > 0 && (
                <div className="flex justify-between gap-2 text-emerald-700">
                  <span>
                    {tr(
                      `Membership Discount (${pricingBreakdown.membership_discount_percent}% off service charge)`,
                      `सदस्य सवलत (सेवा शुल्कावर ${pricingBreakdown.membership_discount_percent}% सूट)`,
                      `सदस्यता छूट (सेवा शुल्क पर ${pricingBreakdown.membership_discount_percent}% छूट)`
                    )}
                  </span>
                  <span className="font-bold tabular-nums">
                    − ₹{pricingBreakdown.membership_discount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              {pricingBreakdown.tokens_used > 0 && (
                <div className="flex justify-between gap-2 text-[#EA580C]">
                  <span>{tr('Token Wallet Used', 'वापरलेले वॉलेट टोकन्स', 'उपयोग किए गए वॉलेट टोकन')}</span>
                  <span className="font-bold tabular-nums">
                    − ₹{pricingBreakdown.tokens_used.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                <span className="text-base font-bold text-[#0B1E3D]">
                  {tr('Final Payable Amount', 'एकूण देय रक्कम', 'कुल देय राशि')}
                </span>
                <span className="text-xl font-extrabold text-[#F97316] tabular-nums">
                  ₹{finalPayable.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {!pricingBreakdown.membership_active && onOpenMembership && (
              <p className="text-xs text-slate-600">
                {tr(
                  'Save 10% on service charges with',
                  'सेवा शुल्कावर १०% वाचवा —',
                  'सेवा शुल्क पर 10% बचाएं —'
                )}{' '}
                <button
                  type="button"
                  onClick={onOpenMembership}
                  className="text-[#F97316] font-bold underline cursor-pointer"
                >
                  {tr(
                    'VENUS ONE Annual Membership (₹999)',
                    'व्हीनस वन वार्षिक सदस्यत्व (₹९९९)',
                    'वीनस वन वार्षिक सदस्यता (₹999)'
                  )}
                </button>
              </p>
            )}

            {/* Simple Token Wallet toggle if customer has usable tokens */}
            {walletBalance > 0 &&
              pricingBreakdown.token_redemption_eligible &&
              pricingBreakdown.max_tokens_usable > 0 && (
                <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 text-sm font-bold text-[#0B1E3D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useTokens}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUseTokens(checked);
                          if (checked && !requestedTokenInput) {
                            setRequestedTokenInput(String(pricingBreakdown.max_tokens_usable));
                          }
                        }}
                        className="h-5 w-5 rounded border-slate-300 text-[#F97316]"
                      />
                      <Wallet className="w-4 h-4 text-[#F97316]" />
                      <span>
                        {tr(
                          `Use Token Wallet (Balance: ₹${walletBalance.toLocaleString('en-IN')})`,
                          `वॉलेट टोकन्स वापरा (शिल्लक: ₹${walletBalance.toLocaleString('en-IN')})`,
                          `वॉलेट टोकन उपयोग करें (शेष राशि: ₹${walletBalance.toLocaleString('en-IN')})`
                        )}
                      </span>
                    </label>
                    {useTokens && (
                      <button
                        type="button"
                        onClick={() => setShowTokenAdjust((v) => !v)}
                        className="text-xs font-semibold text-[#EA580C] underline cursor-pointer"
                      >
                        {showTokenAdjust
                          ? tr('Done', 'पूर्ण', 'पूर्ण')
                          : tr('Change amount', 'रक्कम बदला', 'राशि बदलें')}
                      </button>
                    )}
                  </div>

                  {useTokens && showTokenAdjust && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={pricingBreakdown.max_tokens_usable}
                        value={requestedTokenInput}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            Math.min(
                              pricingBreakdown.max_tokens_usable,
                              Math.floor(Number(e.target.value || 0))
                            )
                          );
                          setRequestedTokenInput(e.target.value === '' ? '' : String(val));
                        }}
                        className="w-32 min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-[#0B1E3D] tabular-nums"
                      />
                      <span className="text-xs text-slate-500">
                        {tr('Max', 'कमाल', 'अधिकतम')} ₹{pricingBreakdown.max_tokens_usable.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              )}

            {/* Simple Coupon Toggle */}
            {!isComboOffer && (
              <div>
                {!showCouponBox && !couponDiscount ? (
                  <button
                    type="button"
                    onClick={() => setShowCouponBox(true)}
                    className="text-sm font-semibold text-[#F97316] hover:underline cursor-pointer"
                  >
                    + {tr('Have a coupon code?', 'कूपन कोड आहे का?', 'क्या आपके पास कूपन कोड है?')}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder={tr('Enter coupon code', 'कूपन कोड टाका', 'कूपन कोड दर्ज करें')}
                        className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono uppercase text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={validatingCoupon || !couponInput.trim()}
                        onClick={handleValidateCoupon}
                        className="min-h-[44px] rounded-xl bg-[#0B1E3D] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        {validatingCoupon
                          ? tr('Checking...', 'तपासत आहे...', 'जांच हो रही है...')
                          : tr('Apply', 'लागू करा', 'लागू करें')}
                      </button>
                    </div>
                    {couponMessage && (
                      <p
                        className={`text-xs font-semibold ${
                          couponMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {couponMessage.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Payment Preference (when payable > 0) */}
            {finalPayable === 0 && pricingBreakdown.tokens_used > 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3 text-sm text-emerald-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>
                  {tr(
                    'Total payable is ₹0 using your Token Wallet.',
                    'वॉलेट टोकन्स वापरल्याने देय रक्कम ₹० आहे.',
                    'वॉलेट टोकन का उपयोग करने के बाद देय राशि ₹0 है।'
                  )}
                </span>
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <p className="text-sm font-bold text-[#0B1E3D]">
                  {tr('How would you like to pay?', 'आपण पेमेंट कसे करणार?', 'आप भुगतान कैसे करना चाहेंगे?')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentPreference('pay_later')}
                    className={`min-h-[60px] p-4 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      paymentPreference === 'pay_later'
                        ? 'border-[#F97316] bg-orange-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Banknote
                      className={`w-5 h-5 shrink-0 ${
                        paymentPreference === 'pay_later' ? 'text-[#F97316]' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold text-[#0B1E3D]">
                        {tr('Pay Later (Cash / Counter)', 'नंतर भरा (रोख / ऑफिस)', 'बाद में भुगतान (नकद / केंद्र)')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {tr(
                          'Pay at Venus office or after review',
                          'ऑफिसमध्ये किंवा तपासणीनंतर भरा',
                          'वीनस केंद्र पर या जांच के बाद भुगतान करें'
                        )}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentPreference('pay_now')}
                    className={`min-h-[60px] p-4 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      paymentPreference === 'pay_now'
                        ? 'border-[#F97316] bg-orange-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <CreditCard
                      className={`w-5 h-5 shrink-0 ${
                        paymentPreference === 'pay_now' ? 'text-[#F97316]' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold text-[#0B1E3D]">
                        {tr('Pay Online Now', 'आता ऑनलाइन भरा', 'अभी ऑनलाइन भुगतान करें')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {tr(
                          'UPI, Card or NetBanking request',
                          'UPI, कार्ड किंवा नेटबँकिंग',
                          'UPI, कार्ड या नेटबैंकिंग अनुरोध'
                        )}
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(2);
              }}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tr('Back', 'मागे', 'पीछे')}</span>
            </button>

            <button
              type="button"
              onClick={handleFinalSubmit}
              disabled={isSubmitting}
              className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-8 py-3 text-base font-bold text-white shadow-sm hover:bg-[#EA580C] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>
                {isSubmitting
                  ? tr('Submitting...', 'सादर होत आहे...', 'जमा हो रहा है...')
                  : tr('Submit Application', 'अर्ज सादर करा', 'आवेदन जमा करें')}
              </span>
              <CheckCircle2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <DocumentViewerModal
        title={previewDoc?.title ?? ''}
        url={previewDoc?.url ?? null}
        mimeType={previewDoc?.mimeType}
        fileName={previewDoc?.fileName}
        onClose={() => {
          if (previewDoc?.isEphemeralBlob && previewDoc.url) {
            URL.revokeObjectURL(previewDoc.url);
          }
          setPreviewDoc(null);
        }}
      />
    </div>
  );
};
