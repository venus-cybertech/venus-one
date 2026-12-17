import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  generateLeadIdAction,
  lookupCustomerForLeadConversionAction,
  prepareLeadConversionAction,
} from '../services/leadService';
import type { CustomerProfile, LeadRecord } from '../types/database';

interface LeadConvertModalProps {
  open: boolean;
  lead: LeadRecord | null;
  staffList: CustomerProfile[];
  customers: CustomerProfile[];
  actor: CustomerProfile | null;
  accessToken: string | null;
  isDemoMode: boolean;
  onClose: () => void;
  onLeadUpdated: (lead: LeadRecord) => void;
  onProceedToApplication: (lead: LeadRecord) => void;
}

export const LeadConvertModal: React.FC<LeadConvertModalProps> = ({
  open,
  lead,
  staffList,
  customers,
  actor,
  accessToken,
  isDemoMode,
  onClose,
  onLeadUpdated,
  onProceedToApplication,
}) => {
  const { tr } = useLanguage();
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [matchedCustomer, setMatchedCustomer] = useState<CustomerProfile | null>(null);
  const [createNewCustomer, setCreateNewCustomer] = useState(false);
  const [customerNameOverride, setCustomerNameOverride] = useState('');
  const [executiveId, setExecutiveId] = useState('');
  const [generatingId, setGeneratingId] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generatedPinNotice, setGeneratedPinNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const executives = staffList.filter((s) => s.role === 'staff' && s.is_active !== false);
  const canGenerateLeadId =
    actor?.role === 'admin' ||
    actor?.role === 'super_admin' ||
    (actor?.role === 'staff' && actor.permissions?.create_lead_id !== false);

  useEffect(() => {
    if (!open || !lead) return;
    setErrorMsg(null);
    setGeneratedPinNotice(null);
    setMatchedCustomer(null);
    setCreateNewCustomer(false);
    setCustomerNameOverride(lead.customer_name || '');
    setExecutiveId(
      lead.assigned_executive_id ||
        lead.assigned_staff_id ||
        (actor?.role === 'staff' ? actor.id : executives[0]?.id ?? '')
    );

    if (lead.lead_code) {
      setLoadingLookup(true);
      lookupCustomerForLeadConversionAction(accessToken, isDemoMode, lead.id, customers)
        .then((res) => {
          setLoadingLookup(false);
          if (res.data) {
            setMatchedCustomer(res.data.customer ?? null);
            if (!res.data.customer) {
              setCreateNewCustomer(true);
            }
          }
        })
        .catch(() => setLoadingLookup(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id, lead?.lead_code]);

  if (!open || !lead) return null;

  const handleGenerateId = async () => {
    setGeneratingId(true);
    setErrorMsg(null);
    const res = await generateLeadIdAction(accessToken, isDemoMode, actor, lead.id);
    setGeneratingId(false);
    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not generate Lead ID.');
      return;
    }
    onLeadUpdated(res.data.lead);
  };

  const handleProceed = async () => {
    if (!lead.lead_code) {
      setErrorMsg(tr('A unique Lead ID is required before conversion.', 'अर्जात रूपांतरणापूर्वी Lead ID आवश्यक आहे.'));
      return;
    }
    if (!executiveId) {
      setErrorMsg(tr('Select an Application Executive.', 'कृपया अर्ज अधिकारी निवडा.'));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const res = await prepareLeadConversionAction(
      accessToken,
      isDemoMode,
      actor,
      {
        lead_id: lead.id,
        executive_id: executiveId,
        create_customer_if_missing: !matchedCustomer && createNewCustomer,
        customer_name: customerNameOverride.trim() || undefined,
      },
      customers,
      staffList
    );
    setSubmitting(false);

    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not prepare conversion.');
      return;
    }

    onLeadUpdated(res.data.lead);
    if (res.data.generated_pin) {
      setGeneratedPinNotice(
        `Customer ID ${res.data.customer?.customer_code ?? ''} created (Temp PIN: ${res.data.generated_pin}).`
      );
    }
    onProceedToApplication(res.data.lead);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="convert-lead-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="bg-[#0B1E3D] text-white px-5 py-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
              {tr('Application Conversion Workflow', 'अर्ज रूपांतरण प्रक्रिया')}
            </p>
            <h2 id="convert-lead-title" className="text-base font-bold">
              {lead.service_name || lead.category_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Verify Permanent Lead ID */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
            <p className="text-xs font-bold text-[#0B1E3D] flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4 text-[#F97316]" />
              <span>{tr('1. Permanent Lead ID Check', '१. कायमस्वरूपी Lead ID तपासणी')}</span>
            </p>
            {lead.lead_code ? (
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                <span className="font-mono font-extrabold text-emerald-800">{lead.lead_code}</span>
                <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {tr('Verified & Linked', 'पडताळणी पूर्ण')}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {tr(
                    'A unique Lead ID must exist before converting to an application.',
                    'अर्जात रूपांतरणापूर्वी अद्वितीय Lead ID असणे आवश्यक आहे.'
                  )}
                </p>
                {canGenerateLeadId ? (
                  <button
                    type="button"
                    disabled={generatingId}
                    onClick={handleGenerateId}
                    className="min-h-[38px] rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-4 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {generatingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BadgeCheck className="w-3.5 h-3.5 text-[#F97316]" />}
                    <span>{tr('Create Unique Lead ID Now', 'आता Lead ID तयार करा')}</span>
                  </button>
                ) : (
                  <p className="text-xs font-semibold text-red-700 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    {tr(
                      'Only authorized Staff can create Lead IDs. Ask an authorized Staff member first.',
                      'फक्त अधिकृत स्टाफ सदस्य Lead ID तयार करू शकतात.'
                    )}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Existing Customer Mobile Lookup (No Duplicate Customers) */}
          {lead.lead_code && (
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-[#0B1E3D] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#F97316]" />
                <span>
                  {tr('2. Existing Customer Check (Mobile:', '२. नोंदणीकृत ग्राहक तपासणी (मोबाइल:')} {lead.normalized_mobile})
                </span>
              </p>

              {loadingLookup ? (
                <p className="text-xs text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
                  <span>{tr('Searching existing customer database...', 'ग्राहक डेटाबेस तपासत आहे...')}</span>
                </p>
              ) : matchedCustomer ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs space-y-1">
                  <p className="font-bold text-emerald-900">
                    {tr('Existing Customer Found — Linking Automatically', 'नोंदणीकृत ग्राहक आढळला — आपोआप जोडला जाईल')}
                  </p>
                  <p className="text-emerald-800">
                    <strong>{matchedCustomer.full_name}</strong> ·{' '}
                    <span className="font-mono font-bold">
                      {matchedCustomer.customer_code || matchedCustomer.id}
                    </span>
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-[#F97316]" />
                      {tr('No existing customer record for this number.', 'या क्रमांकासाठी ग्राहक खाते आढळले नाही.')}
                    </span>
                    <label className="inline-flex items-center gap-1.5 font-bold text-[#0B1E3D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createNewCustomer}
                        onChange={(e) => setCreateNewCustomer(e.target.checked)}
                      />
                      <span>{tr('Create Customer ID', 'नवीन Customer ID तयार करा')}</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {tr('Customer Full Name', 'ग्राहकाचे पूर्ण नाव')}
                    </label>
                    <input
                      type="text"
                      value={customerNameOverride}
                      onChange={(e) => setCustomerNameOverride(e.target.value)}
                      placeholder={tr('Enter full name for Customer ID', 'ग्राहकाचे पूर्ण नाव टाका')}
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-[#0B1E3D]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Assign Application Executive */}
          {lead.lead_code && (
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <label className="block text-xs font-bold text-[#0B1E3D]">
                {tr('3. Assign Application Executive', '३. अर्ज अधिकारी (Application Executive) निवडा')}
              </label>
              <select
                value={executiveId}
                onChange={(e) => setExecutiveId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1E3D]"
              >
                <option value="">{tr('-- Select Staff Executive --', '-- स्टाफ निवडा --')}</option>
                {executives.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name} ({st.staff_code || 'STAFF'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {generatedPinNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
              {generatedPinNotice}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-[#0B1E3D] px-4 text-xs font-bold cursor-pointer"
          >
            {tr('Cancel', 'रद्द करा')}
          </button>
          <button
            type="button"
            disabled={submitting || !lead.lead_code || !executiveId}
            onClick={handleProceed}
            className="h-[40px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            <span>{tr('Proceed to Venus One Application', 'Venus One अर्ज सुरू करा')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
