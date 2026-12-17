import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  Headphones,
  History,
  Info,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getEffectiveMembershipStatus,
  getMembershipDaysRemaining,
  initiateMembershipPurchase,
  isMembershipCurrentlyActive,
} from '../services/membershipService';
import type {
  CustomerMembershipState,
  MembershipPaymentStatus,
} from '../types/database';

interface MembershipWalletPanelProps {
  membershipState: CustomerMembershipState | null;
  loading?: boolean;
  onRefresh: () => void;
  onDemoMembershipRequest?: (payload: {
    payment_mode: 'online' | 'upi' | 'cash';
    upi_reference?: string;
    notes?: string;
  }) => void;
}

export const MembershipWalletPanel: React.FC<MembershipWalletPanelProps> = ({
  membershipState,
  loading = false,
  onRefresh,
  onDemoMembershipRequest,
}) => {
  const { session, isDemoMode } = useAuth();
  const { tr } = useLanguage();

  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'upi' | 'online' | 'cash'>('upi');
  const [upiReference, setUpiReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const plan = membershipState?.plan;
  const latestMembership = membershipState?.memberships?.[0] ?? null;
  const activeMembership = membershipState?.activeMembership ?? null;
  const isActive = isMembershipCurrentlyActive(activeMembership);
  const effectiveStatus = getEffectiveMembershipStatus(activeMembership ?? latestMembership);
  const daysLeft = getMembershipDaysRemaining(activeMembership);
  const wallet = membershipState?.wallet;
  const walletTxns = membershipState?.walletTransactions ?? [];
  const membershipPayments = membershipState?.membershipPayments ?? [];

  const hasPendingPayment = useMemo(
    () => membershipPayments.some((p) => p.payment_status === 'pending'),
    [membershipPayments]
  );

  const formatDate = (iso: string | null | undefined) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if ((paymentMode === 'upi' || paymentMode === 'online') && upiReference.trim().length < 4) {
      setFormError(
        tr(
          'Please enter a valid UPI / transaction reference number for payment verification.',
          'पेमेंट पडताळणीसाठी कृपया वैध UPI / व्यवहार संदर्भ क्रमांक प्रविष्ट करा.',
          'भुगतान सत्यापन के लिए कृपया सही UPI / लेनदेन संदर्भ संख्या दर्ज करें।'
        )
      );
      return;
    }

    if (isDemoMode) {
      onDemoMembershipRequest?.({
        payment_mode: paymentMode,
        upi_reference: upiReference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setShowPurchaseForm(false);
      setUpiReference('');
      setNotes('');
      setFormSuccess(
        tr(
          'Membership payment request submitted (Pending Verification). ₹999 tokens will be credited only after admin verifies payment.',
          'सदस्यत्व पेमेंट विनंती सादर झाली (पडताळणी प्रलंबित). पेमेंट तपासल्यानंतरच ₹९९९ टोकन्स जमा होतील.',
          'सदस्यता भुगतान अनुरोध जमा हो गया है (सत्यापन लंबित)। भुगतान सत्यापन के बाद ही ₹999 टोकन क्रेडिट होंगे।'
        )
      );
      return;
    }

    if (!session?.accessToken) {
      setFormError(
        tr(
          'Please sign in again to continue.',
          'पुढे जाण्यासाठी कृपया पुन्हा लॉगिन करा.',
          'आगे बढ़ने के लिए कृपया फिर से लॉगिन करें।'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await initiateMembershipPurchase(session.accessToken, {
        payment_mode: paymentMode,
        upi_reference: upiReference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      if (res.error || !res.data) {
        setFormError(
          res.error ??
            tr(
              'Could not submit membership purchase request.',
              'सदस्यत्व खरेदी विनंती सादर करता आली नाही.',
              'सदस्यता अनुरोध जमा नहीं हो सका।'
            )
        );
        return;
      }
      setShowPurchaseForm(false);
      setUpiReference('');
      setNotes('');
      setFormSuccess(res.data.message);
      onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const renderPaymentBadge = (status: MembershipPaymentStatus) => {
    if (status === 'verified') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
          {tr('Verified', 'पडताळलेले', 'सत्यापित')}
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
          {tr('Pending Verification', 'पडताळणी प्रलंबित', 'सत्यापन लंबित')}
        </span>
      );
    }
    if (status === 'refunded') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700">
          {tr('Refunded', 'परतावा', 'रिफंड किया गया')}
        </span>
      );
    }
    return (
      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-red-50 text-red-700 border border-red-200">
        {tr('Failed', 'अयशस्वी', 'असफल')}
      </span>
    );
  };

  if (loading && !membershipState) {
    return (
      <div className="space-y-4">
        <div className="h-44 rounded-3xl bg-white border border-slate-100 animate-pulse" />
        <div className="h-44 rounded-3xl bg-white border border-slate-100 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {formSuccess && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{formSuccess}</span>
        </div>
      )}

      {formError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {/* SINGLE ANNUAL MEMBERSHIP HERO CARD */}
      <section className="rounded-3xl bg-[#0B1E3D] text-white overflow-hidden shadow-[0_10px_28px_rgba(11,30,61,0.16)]">
        <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F97316]">
                <Award className="w-4 h-4" />
                <span>{tr('SINGLE ANNUAL PASS', 'एकच वार्षिक सदस्यत्व पास', 'एकल वार्षिक सदस्यता पास')}</span>
              </span>
              {isActive ? (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  {tr('Active Member', 'सक्रिय सदस्य', 'सक्रिय सदस्य')}
                </span>
              ) : effectiveStatus === 'pending_payment' || hasPendingPayment ? (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/30">
                  {tr('Payment Verification Pending', 'पेमेंट पडताळणी प्रलंबित', 'भुगतान सत्यापन लंबित')}
                </span>
              ) : effectiveStatus === 'expired' ? (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-red-500/20 text-red-200 border border-red-400/30">
                  {tr('Membership Expired', 'सदस्यत्व कालबाह्य', 'सदस्यता समाप्त')}
                </span>
              ) : (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-white/10 text-slate-200">
                  {tr('Not Enrolled', 'अद्याप सक्रिय नाही', 'सदस्यता सक्रिय नहीं')}
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold">
              {plan?.plan_name || 'VENUS ONE Annual Membership'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              {plan?.tagline ||
                tr(
                  'Pay ₹999 once for 365 days — get ₹999 in your Token Wallet + 10% extra discount on Venus service charges.',
                  '३६५ दिवसांसाठी फक्त ₹९९९ भरा — आपल्या टोकन वॉलेटमध्ये ₹९९९ जमा + व्हीनस सेवा शुल्कावर अतिरिक्त १०% सवलत.',
                  '365 दिनों के लिए एक बार ₹999 भुगतान करें — अपने टोकन वॉलेट में ₹999 और वीनस सेवा शुल्क पर 10% अतिरिक्त छूट पाएं।'
                )}
            </p>

            {isActive && activeMembership && (
              <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-slate-200 tabular-nums">
                <span>
                  {tr('Pass ID:', 'पास क्र.:', 'पास आईडी:')}{' '}
                  <strong className="font-mono text-white">
                    {activeMembership.membership_number}
                  </strong>
                </span>
                <span>
                  {tr('Valid Until:', 'वैधता दिनांक:', 'वैधता तिथि:')}{' '}
                  <strong className="text-orange-300">
                    {formatDate(activeMembership.expires_at)}
                  </strong>{' '}
                  ({daysLeft} {tr('days left', 'दिवस शिल्लक', 'दिन शेष')})
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <Headphones className="w-3.5 h-3.5" />
                  <span>{tr('Priority Support Active', 'प्राधान्य मदत सक्रिय', 'प्राथमिकता सहायता सक्रिय')}</span>
                </span>
              </div>
            )}

            {effectiveStatus === 'expired' && latestMembership?.expires_at && (
              <p className="text-xs text-red-200 tabular-nums">
                {tr('Expired on', 'संपले दिनांक:', 'समाप्ति तिथि:')} {formatDate(latestMembership.expires_at)} ·{' '}
                {tr(
                  '10% discount and exclusive offers are paused until renewal.',
                  'नूतनीकरण होईपर्यंत १०% सवलत व खास ऑफर्स बंद आहेत.',
                  'नवीनीकरण होने तक 10% छूट और विशेष ऑफर रुके हुए हैं।'
                )}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 sm:p-5 shrink-0 min-w-[220px] space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-[11px] text-slate-300">{tr('Annual Fee', 'वार्षिक शुल्क', 'वार्षिक शुल्क')}</p>
                <p className="text-2xl font-extrabold text-white tabular-nums">
                  ₹{(plan?.price ?? 999).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-300">{tr('Validity', 'कालावधी', 'वैधता')}</p>
                <p className="text-sm font-bold text-orange-300 tabular-nums">
                  {plan?.validity_days ?? 365} {tr('Days', 'दिवस', 'दिन')}
                </p>
              </div>
            </div>

            {plan?.is_active !== false && (
              <button
                type="button"
                disabled={hasPendingPayment}
                onClick={() => setShowPurchaseForm((v) => !v)}
                className="w-full min-h-[44px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-bold px-4 py-2.5 transition-colors cursor-pointer"
              >
                {hasPendingPayment
                  ? tr('Verification Pending...', 'पडताळणी प्रलंबित आहे...', 'सत्यापन लंबित है...')
                  : isActive
                  ? tr('Renew for +365 Days (₹999)', 'पुढील ३६५ दिवसांसाठी नूतनीकरण (₹९९९)', 'अगले 365 दिनों के लिए नवीनीकरण (₹999)')
                  : effectiveStatus === 'expired'
                  ? tr('Renew Annual Membership (₹999)', 'वार्षिक सदस्यत्व नूतनीकरण (₹९९९)', 'वार्षिक सदस्यता नवीनीकरण (₹999)')
                  : tr('Activate Annual Membership (₹999)', 'वार्षिक सदस्यत्व सक्रिय करा (₹९९९)', 'वार्षिक सदस्यता सक्रिय करें (₹999)')}
              </button>
            )}
          </div>
        </div>

        {/* Single-plan Benefits */}
        <div className="bg-slate-50 text-[#0B1E3D] px-5 sm:px-7 py-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {(plan?.benefits ?? []).map((b, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span className="font-medium text-slate-700 leading-snug">{b}</span>
            </div>
          ))}
        </div>
      </section>

      {/* PURCHASE / RENEW FORM */}
      {showPurchaseForm && (
        <form
          onSubmit={handleSubmitPurchase}
          className="rounded-3xl bg-white p-5 sm:p-6 border border-orange-200 shadow-sm space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {isActive
                  ? tr('Renew VENUS ONE Annual Membership', 'व्हीनस वन वार्षिक सदस्यत्व नूतनीकरण', 'वीनस वन वार्षिक सदस्यता नवीनीकरण')
                  : tr('Activate VENUS ONE Annual Membership', 'व्हीनस वन वार्षिक सदस्यत्व सुरू करा', 'वीनस वन वार्षिक सदस्यता शुरू करें')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  `Pay ₹${(plan?.price ?? 999).toLocaleString('en-IN')}. Tokens (₹${(
                    plan?.token_credit_amount ?? 999
                  ).toLocaleString('en-IN')}) are credited strictly after payment verification.`,
                  `₹${(plan?.price ?? 999).toLocaleString('en-IN')} भरा. पेमेंट पडताळणीनंतरच ₹${(
                    plan?.token_credit_amount ?? 999
                  ).toLocaleString('en-IN')} टोकन्स वॉलेटमध्ये जमा होतील.`,
                  `₹${(plan?.price ?? 999).toLocaleString('en-IN')} का भुगतान करें। भुगतान सत्यापन के बाद ही ₹${(
                    plan?.token_credit_amount ?? 999
                  ).toLocaleString('en-IN')} टोकन वॉलेट में क्रेडिट होंगे।`
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPurchaseForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              {tr('Close', 'बंद करा', 'बंद करें')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {[
              { id: 'upi' as const, label: tr('UPI / QR Payment', 'UPI / QR पेमेंट', 'UPI / QR भुगतान') },
              { id: 'online' as const, label: tr('Online Transfer', 'ऑनलाइन ट्रान्सफर', 'ऑनलाइन ट्रांसफर') },
              { id: 'cash' as const, label: tr('Pay Cash at Venus Desk', 'व्हीनस ऑफिसमध्ये रोख भरा', 'वीनस काउंटर पर नकद भुगतान') },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPaymentMode(mode.id)}
                className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 font-semibold text-left transition-colors cursor-pointer ${
                  paymentMode === mode.id
                    ? 'border-[#F97316] bg-orange-50 text-[#EA580C]'
                    : 'border-slate-200 bg-white text-[#0B1E3D] hover:bg-slate-50'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {(paymentMode === 'upi' || paymentMode === 'online') && (
            <div>
              <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                {tr(
                  'UPI / Bank Transaction Reference (UTR)',
                  'UPI / बँक व्यवहार संदर्भ क्रमांक (UTR)',
                  'UPI / बैंक लेनदेन संदर्भ संख्या (UTR)'
                )}{' '}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={upiReference}
                onChange={(e) => setUpiReference(e.target.value)}
                placeholder={tr('e.g. UTR609911420', 'उदा. UTR609911420', 'उदा. UTR609911420')}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
              {tr('Remarks (Optional)', 'टीप (ऐच्छिक)', 'टिप्पणी (वैकल्पिक)')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr('Any payment note for Venus desk', 'पेमेंटबाबत काही सूचना असल्यास', 'भुगतान के संबंध में कोई टिप्पणी')}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-[11px] text-amber-900">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              {tr(
                'No dummy or instant fake token credits: your membership becomes Active and ₹999 wallet tokens unlock as soon as Venus verifies this payment.',
                'पेमेंटची पडताळणी होईपर्यंत टोकन्स जमा केले जात नाहीत. व्हीनसकडून पडताळणीनंतर लगेच पास सक्रिय होईल आणि ₹९९९ टोकन्स जमा होतील.',
                'भुगतान सत्यापित हुए बिना टोकन जमा नहीं किए जाते। वीनस द्वारा भुगतान जांच के तुरंत बाद पास सक्रिय होगा और ₹999 टोकन जुड़ेंगे।'
              )}
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white px-5 py-2 text-xs font-bold cursor-pointer"
            >
              {submitting
                ? tr('Submitting Request...', 'विनंती पाठवत आहे...', 'अनुरोध भेजा जा रहा है...')
                : tr('Submit Membership Payment Request', 'सदस्यत्व पेमेंट विनंती सादर करा', 'सदस्यता भुगतान अनुरोध जमा करें')}
            </button>
          </div>
        </form>
      )}

      {/* TOKEN WALLET BALANCE CARD */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {tr('Membership Token Wallet', 'सदस्यत्व टोकन वॉलेट', 'सदस्यता टोकन वॉलेट')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  'Use wallet tokens toward eligible Venus service payments.',
                  'पात्र व्हीनस सेवा पेमेंटसाठी वॉलेट टोकन्स वापरा.',
                  'पात्र वीनस सेवा भुगतानों में वॉलेट टोकन का उपयोग करें।'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{tr('Refresh', 'ताजे करा', 'रिफ्रेश करें')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-orange-50/70 border border-orange-200 p-4">
            <p className="text-xs font-semibold text-[#EA580C]">
              {tr('Available Token Balance', 'उपलब्ध टोकन शिल्लक', 'उपलब्ध टोकन बैलेंस')}
            </p>
            <p className="text-2xl font-extrabold text-[#0B1E3D] mt-1 tabular-nums">
              ₹{Number(wallet?.token_balance ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">{tr('Total Tokens Credited', 'एकूण जमा टोकन्स', 'कुल जमा टोकन')}</p>
            <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
              ₹{Number(wallet?.total_credited ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <p className="text-xs text-slate-500">{tr('Total Tokens Redeemed', 'वापरलेले टोकन्स', 'कुल उपयोग किए गए टोकन')}</p>
            <p className="text-xl font-bold text-[#0B1E3D] mt-1 tabular-nums">
              ₹{Number(wallet?.total_debited ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3 flex items-start gap-2 text-[11px] text-[#0B1E3D]">
          <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <span>
            {tr(
              '10% Annual Membership discount applies exclusively to eligible Venus service charges (government fees & third-party charges excluded). Token wallet balances are non-withdrawable as cash and never go negative.',
              '१०% वार्षिक सदस्यत्व सवलत फक्त पात्र व्हीनस सेवा शुल्कावर लागू होते (शासकीय व तृतीय-पक्ष शुल्क वगळून). टोकन शिल्लक रोख स्वरूपात काढता येत नाही आणि कधीही उणे होत नाही.',
              '10% वार्षिक सदस्यता छूट केवल पात्र वीनस सेवा शुल्क पर लागू होती है (सरकारी और तृतीय-पक्ष शुल्क छोड़कर)। टोकन बैलेंस नकद नहीं निकाला जा सकता और कभी ऋणात्मक नहीं होता।'
            )}
          </span>
        </div>
      </section>

      {/* WALLET TRANSACTION HISTORY */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-4">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#F97316]" />
          <h3 className="text-base font-bold text-[#0B1E3D]">
            {tr('Wallet Transaction History', 'वॉलेट व्यवहारांचा इतिहास', 'वॉलेट लेनदेन इतिहास')}
          </h3>
        </div>

        {walletTxns.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 p-6 text-center text-xs text-slate-500">
            {tr(
              'No wallet credits or debits yet. Verified membership payment credits ₹999 tokens here.',
              'अद्याप कोणतेही वॉलेट व्यवहार नाहीत. सदस्यत्व पेमेंट पडताळणीनंतर येथे ₹९९९ टोकन्स दिसतील.',
              'अभी तक कोई वॉलेट लेनदेन नहीं हुआ है। सदस्यता भुगतान सत्यापित होते ही ₹999 टोकन यहाँ जुड़ेंगे।'
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {walletTxns.map((txn) => {
              const isCredit = txn.transaction_type === 'credit';
              return (
                <div
                  key={txn.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-[#F97316]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#0B1E3D] truncate">
                        {txn.description}
                      </p>
                      <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(txn.created_at).toLocaleString('en-IN')}
                        </span>
                        {txn.reference_code && (
                          <span className="font-mono text-slate-600">{txn.reference_code}</span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0 tabular-nums">
                    <p
                      className={`text-sm font-extrabold ${
                        isCredit ? 'text-emerald-700' : 'text-[#0B1E3D]'
                      }`}
                    >
                      {isCredit ? '+' : '−'} ₹{Number(txn.amount).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {tr('Balance:', 'शिल्लक:', 'शेष:')} ₹{Number(txn.balance_after).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* MEMBERSHIP PAYMENT & RENEWAL HISTORY */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-4">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#F97316]" />
          <h3 className="text-base font-bold text-[#0B1E3D]">
            {tr('Membership Payment & Renewal History', 'सदस्यत्व पेमेंट व नूतनीकरण इतिहास', 'सदस्यता भुगतान और नवीनीकरण इतिहास')}
          </h3>
        </div>

        {membershipPayments.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 p-6 text-center text-xs text-slate-500">
            {tr('No membership payments recorded yet.', 'अद्याप कोणतेही सदस्यत्व पेमेंट नोंदवलेले नाही.', 'अभी तक कोई सदस्यता भुगतान दर्ज नहीं हुआ है।')}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {membershipPayments.map((mp) => (
              <div
                key={mp.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0B1E3D] capitalize">
                      {mp.payment_type === 'renewal'
                        ? tr('Annual Renewal', 'वार्षिक नूतनीकरण', 'वार्षिक नवीनीकरण')
                        : tr('Membership Purchase', 'सदस्यत्व खरेदी', 'सदस्यता खरीद')}
                    </span>
                    {renderPaymentBadge(mp.payment_status)}
                  </div>
                  <p className="text-slate-500 tabular-nums">
                    {mp.payment_mode.toUpperCase()}
                    {mp.upi_reference ? ` · Ref: ${mp.upi_reference}` : ''}
                    {mp.transaction_reference ? ` · Receipt: ${mp.transaction_reference}` : ''} ·{' '}
                    {new Date(mp.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="text-left sm:text-right tabular-nums shrink-0">
                  <p className="text-sm font-extrabold text-[#0B1E3D]">
                    ₹{Number(mp.amount).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    {mp.tokens_credited > 0
                      ? `+₹${mp.tokens_credited.toLocaleString('en-IN')} ${tr('tokens credited', 'टोकन्स जमा', 'टोकन क्रेडिट')}`
                      : tr('0 tokens credited yet', 'अद्याप टोकन्स जमा नाहीत', 'अभी तक टोकन जमा नहीं')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {plan?.terms_conditions && (
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-[11px] text-slate-600 leading-relaxed flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
          <span>{plan.terms_conditions}</span>
        </div>
      )}
    </div>
  );
};
