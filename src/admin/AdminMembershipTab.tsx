import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Coins,
  CreditCard,
  History,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getEffectiveMembershipStatus } from '../services/membershipService';
import type {
  CustomerMembership,
  CustomerProfile,
  MembershipPayment,
  MembershipPlanConfig,
  MembershipStatus,
  MembershipWallet,
  ServiceItem,
  WalletTransaction,
} from '../types/database';

interface AdminMembershipTabProps {
  plan: MembershipPlanConfig;
  memberships: CustomerMembership[];
  membershipPayments: MembershipPayment[];
  wallets: MembershipWallet[];
  walletTransactions: WalletTransaction[];
  customers: CustomerProfile[];
  services: ServiceItem[];
  savingId: string | null;
  onVerifyPayment: (paymentId: string, transactionReference?: string) => Promise<void>;
  onRejectPayment: (paymentId: string, reason?: string) => Promise<void>;
  onUpdateMembershipStatus: (
    membershipId: string,
    status: Exclude<MembershipStatus, 'active' | 'pending_payment'>
  ) => Promise<void>;
  onUpdatePlan: (partialPlan: Partial<MembershipPlanConfig>) => Promise<void>;
  onToggleServiceEligibility: (
    serviceId: string,
    membershipDiscountEligible: boolean,
    tokenRedemptionEligible: boolean
  ) => Promise<void>;
}

type MembershipSubTab = 'memberships' | 'payments' | 'wallets' | 'rules';

export const AdminMembershipTab: React.FC<AdminMembershipTabProps> = ({
  plan,
  memberships,
  membershipPayments,
  wallets,
  walletTransactions,
  customers,
  services,
  savingId,
  onVerifyPayment,
  onRejectPayment,
  onUpdateMembershipStatus,
  onUpdatePlan,
  onToggleServiceEligibility,
}) => {
  const { tr } = useLanguage();
  const [subTab, setSubTab] = useState<MembershipSubTab>('memberships');

  // Search & filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | MembershipStatus>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'pending' | 'verified' | 'failed'>('all');
  const [walletSearch, setWalletSearch] = useState('');

  // Inline transaction ref / reject note per pending payment
  const [txnRefByPayId, setTxnRefByPayId] = useState<Record<string, string>>({});
  const [rejectReasonByPayId, setRejectReasonByPayId] = useState<Record<string, string>>({});

  // Single-plan editable form state
  const [planName, setPlanName] = useState(plan.plan_name);
  const [tagline, setTagline] = useState(plan.tagline ?? '');
  const [price, setPrice] = useState(String(plan.price));
  const [validityDays, setValidityDays] = useState(String(plan.validity_days));
  const [tokenCreditAmount, setTokenCreditAmount] = useState(String(plan.token_credit_amount));
  const [discountPercent, setDiscountPercent] = useState(String(plan.service_discount_percent));
  const [priorityNote, setPriorityNote] = useState(plan.priority_support_note ?? '');
  const [benefitsText, setBenefitsText] = useState((plan.benefits ?? []).join('\n'));
  const [termsText, setTermsText] = useState(plan.terms_conditions ?? '');
  const [planActive, setPlanActive] = useState(plan.is_active !== false);

  useEffect(() => {
    setPlanName(plan.plan_name);
    setTagline(plan.tagline ?? '');
    setPrice(String(plan.price));
    setValidityDays(String(plan.validity_days));
    setTokenCreditAmount(String(plan.token_credit_amount));
    setDiscountPercent(String(plan.service_discount_percent));
    setPriorityNote(plan.priority_support_note ?? '');
    setBenefitsText((plan.benefits ?? []).join('\n'));
    setTermsText(plan.terms_conditions ?? '');
    setPlanActive(plan.is_active !== false);
  }, [plan]);

  const customerMap = useMemo(() => {
    const map = new Map<string, CustomerProfile>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  const kpis = useMemo(() => {
    let activeCount = 0;
    let expiredCount = 0;
    for (const m of memberships) {
      const eff = getEffectiveMembershipStatus(m);
      if (eff === 'active') activeCount += 1;
      else if (eff === 'expired') expiredCount += 1;
    }
    const pendingPayments = membershipPayments.filter((p) => p.payment_status === 'pending').length;
    const totalTokenLiability = wallets.reduce((sum, w) => sum + Number(w.token_balance ?? 0), 0);
    return { activeCount, expiredCount, pendingPayments, totalTokenLiability };
  }, [memberships, membershipPayments, wallets]);

  const filteredMemberships = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return memberships.filter((m) => {
      const effStatus = getEffectiveMembershipStatus(m);
      if (memberStatusFilter !== 'all' && effStatus !== memberStatusFilter) return false;
      if (!q) return true;
      const cust = customerMap.get(m.customer_id);
      return (
        m.membership_number.toLowerCase().includes(q) ||
        (cust?.full_name ?? '').toLowerCase().includes(q) ||
        (cust?.mobile ?? '').toLowerCase().includes(q)
      );
    });
  }, [customerMap, memberSearch, memberStatusFilter, memberships]);

  const filteredPayments = useMemo(() => {
    return membershipPayments.filter((p) =>
      paymentStatusFilter === 'all' ? true : p.payment_status === paymentStatusFilter
    );
  }, [membershipPayments, paymentStatusFilter]);

  const filteredWallets = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    return wallets.filter((w) => {
      if (!q) return true;
      const cust = customerMap.get(w.customer_id);
      return (
        (cust?.full_name ?? '').toLowerCase().includes(q) ||
        (cust?.mobile ?? '').toLowerCase().includes(q) ||
        w.customer_id.toLowerCase().includes(q)
      );
    });
  }, [customerMap, walletSearch, wallets]);

  const filteredTransactions = useMemo(() => {
    const q = walletSearch.trim().toLowerCase();
    return walletTransactions.filter((tx) => {
      if (!q) return true;
      const cust = customerMap.get(tx.customer_id);
      return (
        (cust?.full_name ?? '').toLowerCase().includes(q) ||
        (cust?.mobile ?? '').toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q) ||
        (tx.reference_code ?? '').toLowerCase().includes(q)
      );
    });
  }, [customerMap, walletSearch, walletTransactions]);

  const handlePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Math.max(1, Number(price || 999));
    const parsedDays = Math.max(1, Number(validityDays || 365));
    const parsedTokens = Math.max(0, Number(tokenCreditAmount || parsedPrice));
    const parsedDiscount = Math.min(100, Math.max(0, Number(discountPercent || 10)));
    const parsedBenefits = benefitsText
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);

    await onUpdatePlan({
      id: 1,
      plan_name: planName.trim() || 'VENUS ONE Annual Membership',
      tagline: tagline.trim() || undefined,
      price: parsedPrice,
      validity_days: parsedDays,
      token_credit_amount: parsedTokens,
      service_discount_percent: parsedDiscount,
      priority_support_note: priorityNote.trim() || undefined,
      benefits: parsedBenefits,
      terms_conditions: termsText.trim() || undefined,
      is_active: planActive,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B1E3D] via-[#132C57] to-[#1E3A6D] p-5 text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F97316]/20 border border-[#F97316]/40 px-2.5 py-0.5 text-[11px] font-bold text-orange-200 mb-1.5">
            <Award className="w-3.5 h-3.5 text-[#F97316]" />
            <span>{tr('Single Annual Membership System', 'एकमेव वार्षिक सदस्यत्व प्रणाली')}</span>
          </span>
          <h2 className="text-lg font-extrabold">
            {plan.plan_name} — ₹{Number(plan.price).toLocaleString('en-IN')} / {plan.validity_days}{' '}
            {tr('Days', 'दिवस')}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {tr(
              'Tokens are credited strictly after verified payment. Government fees & third-party charges remain excluded from 10% member discounts.',
              'पडताळणी पूर्ण झालेल्या पेमेंटनंतरच ₹999 टोकन जमा होतात. शासकीय फी सवलतीतून वगळलेली आहे.'
            )}
          </p>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{tr('Active Members', 'सक्रिय सदस्य')}</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0B1E3D] tabular-nums">{kpis.activeCount}</p>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{tr('Expired Members', 'कालबाह्य सदस्य')}</span>
            <AlertCircle className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-700 tabular-nums">{kpis.expiredCount}</p>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{tr('Pending Verifications', 'प्रलंबित पडताळणी')}</span>
            <CreditCard className="w-4 h-4 text-[#F97316]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#F97316] tabular-nums">{kpis.pendingPayments}</p>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{tr('Wallet Token Liability', 'एकूण टोकन शिल्लक')}</span>
            <Coins className="w-4 h-4 text-[#0B1E3D]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#0B1E3D] tabular-nums">
            ₹{kpis.totalTokenLiability.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'memberships', label: tr('Memberships', 'सदस्य यादी'), icon: Users },
            {
              id: 'payments',
              label: tr('Payments & Renewals', 'पेमेंट व नूतनीकरण'),
              icon: CreditCard,
              badge: kpis.pendingPayments || undefined,
            },
            { id: 'wallets', label: tr('Token Wallets & Ledger', 'टोकन वॉलेट व खातेवही'), icon: Wallet },
            { id: 'rules', label: tr('Plan & Discount Rules', 'योजना व सवलत नियम'), icon: Sliders },
          ] as Array<{
            id: MembershipSubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
            badge?: number;
          }>
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B1E3D] text-white'
                  : 'bg-white border border-slate-200 text-[#0B1E3D] hover:bg-orange-50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#F97316]' : 'text-slate-500'}`} />
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="rounded-full bg-[#F97316] text-white px-1.5 py-0.5 text-[10px] tabular-nums">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: MEMBERSHIPS */}
      {subTab === 'memberships' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={tr('Search customer, mobile, or VNS-MEM number...', 'ग्राहक, मोबाईल किंवा पास क्रमांक शोधा...')}
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={memberStatusFilter}
              onChange={(e) => setMemberStatusFilter(e.target.value as 'all' | MembershipStatus)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1E3D]"
            >
              <option value="all">{tr('All Statuses', 'सर्व स्थिती')}</option>
              <option value="active">{tr('Active Members', 'सक्रिय')}</option>
              <option value="pending_payment">{tr('Pending Payment', 'पेमेंट प्रलंबित')}</option>
              <option value="expired">{tr('Expired', 'कालबाह्य')}</option>
              <option value="cancelled">{tr('Cancelled', 'रद्द')}</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3.5 font-bold">{tr('Customer', 'ग्राहक')}</th>
                  <th className="p-3.5 font-bold">{tr('Membership #', 'सदस्यत्व क्र.')}</th>
                  <th className="p-3.5 font-bold">{tr('Status', 'स्थिती')}</th>
                  <th className="p-3.5 font-bold">{tr('Start Date', 'सुरुवात')}</th>
                  <th className="p-3.5 font-bold">{tr('Expiry Date', 'अंतिम तारीख')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Discount', 'सवलत')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Actions', 'कृती')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMemberships.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      {tr('No membership records match your filter.', 'कोणतीही सदस्यत्व नोंद आढळली नाही.')}
                    </td>
                  </tr>
                ) : (
                  filteredMemberships.map((m) => {
                    const cust = customerMap.get(m.customer_id);
                    const eff = getEffectiveMembershipStatus(m);
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="p-3.5">
                          <p className="font-bold text-[#0B1E3D]">
                            {cust?.full_name || m.customer_id.slice(0, 8)}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">{cust?.mobile || '—'}</p>
                        </td>
                        <td className="p-3.5 font-mono font-semibold text-[#0B1E3D]">
                          {m.membership_number}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              eff === 'active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : eff === 'pending_payment'
                                ? 'bg-amber-50 text-amber-700'
                                : eff === 'expired'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {eff === 'active'
                              ? tr('Active', 'सक्रिय')
                              : eff === 'pending_payment'
                              ? tr('Pending Verification', 'पडताळणी प्रलंबित')
                              : eff === 'expired'
                              ? tr('Expired', 'कालबाह्य')
                              : tr('Cancelled', 'रद्द')}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-600 tabular-nums">
                          {m.starts_at ? new Date(m.starts_at).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="p-3.5 text-slate-600 tabular-nums">
                          {m.expires_at ? new Date(m.expires_at).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-[#0B1E3D] tabular-nums">
                          {eff === 'active' ? `${m.discount_percent}%` : '0%'}
                        </td>
                        <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {eff === 'active' && (
                            <>
                              <button
                                type="button"
                                disabled={savingId === m.id}
                                onClick={() => onUpdateMembershipStatus(m.id, 'expired')}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                {tr('Mark Expired', 'कालबाह्य करा')}
                              </button>
                              <button
                                type="button"
                                disabled={savingId === m.id}
                                onClick={() => onUpdateMembershipStatus(m.id, 'cancelled')}
                                className="rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                {tr('Cancel', 'रद्द करा')}
                              </button>
                            </>
                          )}
                          {eff === 'pending_payment' && (
                            <button
                              type="button"
                              onClick={() => setSubTab('payments')}
                              className="rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1 text-[11px] font-bold text-[#EA580C] cursor-pointer"
                            >
                              {tr('Verify Payment →', 'पेमेंट तपासा →')}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: PAYMENTS & RENEWALS */}
      {subTab === 'payments' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              {tr(
                'Verifying a pending payment activates the 365-day pass and atomically credits tokens into the customer wallet.',
                'प्रलंबित पेमेंट पडताळल्यानंतर ३६५ दिवसांचा पास सक्रिय होतो आणि वॉलेटमध्ये टोकन जमा होतात.'
              )}
            </p>
            <select
              value={paymentStatusFilter}
              onChange={(e) =>
                setPaymentStatusFilter(e.target.value as 'all' | 'pending' | 'verified' | 'failed')
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#0B1E3D]"
            >
              <option value="all">{tr('All Payments', 'सर्व पेमेंट्स')}</option>
              <option value="pending">{tr('Pending Verification', 'पडताळणी बाकी')}</option>
              <option value="verified">{tr('Verified', 'पडताळलेले')}</option>
              <option value="failed">{tr('Rejected / Failed', 'नाकारलेले')}</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredPayments.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 border border-slate-200 text-center text-xs text-slate-500">
                {tr('No membership payment records found.', 'सदस्यत्व पेमेंट नोंदी आढळल्या नाहीत.')}
              </div>
            ) : (
              filteredPayments.map((pay) => {
                const cust = customerMap.get(pay.customer_id);
                const isPending = pay.payment_status === 'pending';
                return (
                  <div
                    key={pay.id}
                    className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[#0B1E3D]">
                            {cust?.full_name || pay.customer_id.slice(0, 8)}
                          </span>
                          <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold uppercase">
                            {pay.payment_type} · {pay.payment_mode}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              pay.payment_status === 'verified'
                                ? 'bg-emerald-50 text-emerald-700'
                                : pay.payment_status === 'pending'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {pay.payment_status}
                          </span>
                        </div>
                        <p className="text-slate-500 mt-1 tabular-nums">
                          {cust?.mobile || '—'} ·{' '}
                          {new Date(pay.created_at).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                          {pay.upi_reference && ` · UTR/Ref: ${pay.upi_reference}`}
                          {pay.transaction_reference && ` · Receipt: ${pay.transaction_reference}`}
                        </p>
                        {pay.notes && <p className="text-slate-600 mt-1">{pay.notes}</p>}
                      </div>

                      <div className="text-right tabular-nums">
                        <p className="text-base font-extrabold text-[#0B1E3D]">
                          ₹{Number(pay.amount).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] font-semibold text-emerald-700">
                          {tr('Tokens Credited:', 'जमा टोकन:')} ₹{Number(pay.tokens_credited).toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>

                    {isPending && (
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={txnRefByPayId[pay.id] ?? pay.upi_reference ?? ''}
                          onChange={(e) =>
                            setTxnRefByPayId((prev) => ({ ...prev, [pay.id]: e.target.value }))
                          }
                          placeholder={tr('Verified UTR / Receipt No.', 'पडताळलेला UTR / पावती क्र.')}
                          className="flex-1 min-w-[180px] rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={savingId === pay.id}
                          onClick={() =>
                            onVerifyPayment(pay.id, txnRefByPayId[pay.id] ?? pay.upi_reference ?? undefined)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 font-bold cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {savingId === pay.id
                              ? tr('Verifying...', 'पडताळणी सुरू...')
                              : tr(
                                  `Verify & Credit ₹${plan.token_credit_amount} Tokens`,
                                  `पडताळा आणि ₹${plan.token_credit_amount} टोकन जमा करा`
                                )}
                          </span>
                        </button>
                        <input
                          type="text"
                          value={rejectReasonByPayId[pay.id] ?? ''}
                          onChange={(e) =>
                            setRejectReasonByPayId((prev) => ({ ...prev, [pay.id]: e.target.value }))
                          }
                          placeholder={tr('Rejection note (if invalid)', 'नाकारण्याचे कारण')}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs min-w-[160px]"
                        />
                        <button
                          type="button"
                          disabled={savingId === pay.id}
                          onClick={() => onRejectPayment(pay.id, rejectReasonByPayId[pay.id])}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3.5 py-2 font-bold cursor-pointer disabled:opacity-60"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>{tr('Reject', 'नाकारा')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: TOKEN WALLETS & LEDGER */}
      {subTab === 'wallets' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white p-4 border border-slate-200 flex items-center gap-3">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={walletSearch}
              onChange={(e) => setWalletSearch(e.target.value)}
              placeholder={tr('Filter wallets & ledger by customer, mobile, or reference...', 'ग्राहक, मोबाईल किंवा संदर्भानुसार शोधा...')}
              className="flex-1 text-xs outline-none"
            />
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#F97316]" />
                <span>{tr('Customer Token Wallet Balances', 'ग्राहक टोकन वॉलेट शिल्लक')}</span>
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredWallets.length} {tr('wallets', 'वॉलेट्स')}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3.5 font-bold">{tr('Customer', 'ग्राहक')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Available Tokens', 'उपलब्ध टोकन')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Total Credited', 'एकूण जमा')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Total Used', 'एकूण वापर')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Last Updated', 'अखेरचे अद्यतन')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWallets.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      {tr('No customer token wallets found.', 'कोणतेही टोकन वॉलेट आढळले नाही.')}
                    </td>
                  </tr>
                ) : (
                  filteredWallets.map((w) => {
                    const cust = customerMap.get(w.customer_id);
                    return (
                      <tr key={w.customer_id} className="hover:bg-slate-50/70">
                        <td className="p-3.5">
                          <p className="font-bold text-[#0B1E3D]">{cust?.full_name || w.customer_id.slice(0, 8)}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">{cust?.mobile || '—'}</p>
                        </td>
                        <td className="p-3.5 text-right font-extrabold text-[#F97316] tabular-nums">
                          ₹{Number(w.token_balance).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3.5 text-right text-emerald-700 font-semibold tabular-nums">
                          +₹{Number(w.total_credited).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3.5 text-right text-slate-700 font-semibold tabular-nums">
                          -₹{Number(w.total_debited).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3.5 text-right text-slate-500 tabular-nums">
                          {new Date(w.updated_at).toLocaleDateString('en-IN')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-2">
                <History className="w-4 h-4 text-[#0B1E3D]" />
                <span>{tr('Token Credit & Debit Ledger', 'टोकन जमा व खर्च खातेवही')}</span>
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredTransactions.length} {tr('entries', 'नोंदी')}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3.5 font-bold">{tr('Date', 'दिनांक')}</th>
                  <th className="p-3.5 font-bold">{tr('Customer', 'ग्राहक')}</th>
                  <th className="p-3.5 font-bold">{tr('Type', 'प्रकार')}</th>
                  <th className="p-3.5 font-bold">{tr('Description', 'तपशील')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Amount', 'रक्कम')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Balance After', 'शिल्लक')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      {tr('No wallet transactions recorded yet.', 'अद्याप कोणताही टोकन व्यवहार नाही.')}
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => {
                    const cust = customerMap.get(tx.customer_id);
                    const isCredit = tx.transaction_type === 'credit';
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="p-3.5 text-slate-500 tabular-nums whitespace-nowrap">
                          {new Date(tx.created_at).toLocaleDateString('en-IN')}
                        </td>
                        <td className="p-3.5">
                          <p className="font-semibold text-[#0B1E3D]">{cust?.full_name || tx.customer_id.slice(0, 8)}</p>
                          <p className="text-[11px] text-slate-400 font-mono">{tx.reference_code || '—'}</p>
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-[#EA580C]'
                            }`}
                          >
                            {isCredit ? tr('Credit', 'जमा') : tr('Debit', 'वापर')}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-700">{tx.description}</td>
                        <td
                          className={`p-3.5 text-right font-bold tabular-nums ${
                            isCredit ? 'text-emerald-700' : 'text-[#EA580C]'
                          }`}
                        >
                          {isCredit ? '+' : '-'}₹{Number(tx.amount).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-[#0B1E3D] tabular-nums">
                          ₹{Number(tx.balance_after).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: SINGLE PLAN & ELIGIBILITY RULES */}
      {subTab === 'rules' && (
        <div className="space-y-5">
          {/* Singleton Plan Form */}
          <form
            onSubmit={handlePlanSubmit}
            className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1E3D]">
                  {tr('Manage Single Annual Membership Plan', 'एकमेव वार्षिक सदस्यत्व योजना व्यवस्थापित करा')}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {tr(
                    'VENUS ONE supports a single unified annual membership plan. No Silver/Gold/Platinum tiers exist.',
                    'व्हीनस वनमध्ये फक्त एकच वार्षिक सदस्यत्व योजना आहे.'
                  )}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-[#0B1E3D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={planActive}
                  onChange={(e) => setPlanActive(e.target.checked)}
                />
                <span>{tr('Plan Active for Purchase', 'खरेदीसाठी योजना सक्रिय')}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Plan Name', 'योजनेचे नाव')}</label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Tagline', 'टॅगलाइन')}</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Membership Price (₹)', 'किंमत (₹)')}</label>
                <input
                  type="number"
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Validity (Days)', 'वैधता (दिवस)')}</label>
                <input
                  type="number"
                  min={1}
                  value={validityDays}
                  onChange={(e) => setValidityDays(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Verified Token Credit (₹)', 'जमा होणारे टोकन (₹)')}</label>
                <input
                  type="number"
                  min={0}
                  value={tokenCreditAmount}
                  onChange={(e) => setTokenCreditAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Service Charge Discount (%)', 'सेवा शुल्क सवलत (%)')}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Priority Support Note', 'प्राधान्य मदत टीप')}</label>
                <input
                  type="text"
                  value={priorityNote}
                  onChange={(e) => setPriorityNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Benefits (one per line)', 'फायदे (प्रत्येक ओळीत एक)')}
                </label>
                <textarea
                  rows={4}
                  value={benefitsText}
                  onChange={(e) => setBenefitsText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  {tr('Terms & Conditions', 'अटी व शर्ती')}
                </label>
                <textarea
                  rows={4}
                  value={termsText}
                  onChange={(e) => setTermsText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingId === 'membership-plan'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2.5 font-bold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingId === 'membership-plan'
                    ? tr('Saving Plan...', 'जतन होत आहे...')
                    : tr('Save Annual Plan Settings', 'वार्षिक योजना जतन करा')}
                </span>
              </button>
            </div>
          </form>

          {/* Service Eligibility Rules */}
          <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <div className="px-4 py-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Eligible Services & Discount Rules', 'पात्र सेवा व सवलत नियम')}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {tr(
                  'Control which services receive the 10% Venus service charge discount and allow Token Wallet redemption. Government fees are always excluded.',
                  'कोणत्या सेवांना १०% सवलत व टोकन वापर लागू होईल ते ठरवा. शासकीय शुल्क नेहमी वगळलेले राहील.'
                )}
              </p>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3.5 font-bold">{tr('Service', 'सेवा')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Govt Fee (Excluded)', 'शासकीय फी')}</th>
                  <th className="p-3.5 font-bold text-right">{tr('Venus Charge', 'व्हीनस शुल्क')}</th>
                  <th className="p-3.5 font-bold text-center">{tr('10% Member Discount', '१०% सदस्य सवलत')}</th>
                  <th className="p-3.5 font-bold text-center">{tr('Token Redemption', 'टोकन वापर')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {services.map((svc) => {
                  const discEligible = svc.membership_discount_eligible !== false;
                  const tokenEligible = svc.token_redemption_eligible !== false;
                  return (
                    <tr key={svc.id} className="hover:bg-slate-50/70">
                      <td className="p-3.5">
                        <p className="font-bold text-[#0B1E3D]">{svc.name}</p>
                        <p className="text-[11px] text-slate-500">{svc.category_name || 'General'}</p>
                      </td>
                      <td className="p-3.5 text-right text-slate-500 tabular-nums">
                        ₹{Number(svc.govt_fee ?? 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-3.5 text-right font-semibold text-[#0B1E3D] tabular-nums">
                        ₹{Number(svc.service_charge ?? svc.service_fee ?? 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          disabled={savingId === `svc-rule-${svc.id}`}
                          onClick={() => onToggleServiceEligibility(svc.id, !discEligible, tokenEligible)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                            discEligible
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {discEligible ? tr('Eligible', 'पात्र') : tr('Excluded', 'वगळलेले')}
                        </button>
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          disabled={savingId === `svc-rule-${svc.id}`}
                          onClick={() => onToggleServiceEligibility(svc.id, discEligible, !tokenEligible)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                            tokenEligible
                              ? 'bg-orange-50 text-[#EA580C] border border-orange-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {tokenEligible ? tr('Allowed', 'सुरू') : tr('Disabled', 'बंद')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
