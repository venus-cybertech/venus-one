import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe,
  Image as ImageIcon,
  IndianRupee,
  Megaphone,
  Plus,
  Receipt,
  RefreshCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { BarChart, DonutChart } from '../components/AnalyticsCharts';
import { StatusBadge } from '../components/StatusBadge';
import { VenusLogoImage } from '../components/VenusBrand';
import {
  normalizeSupportHours,
  normalizeSupportPhone,
  normalizeSupportWhatsapp,
} from '../config/appConfig';
import { useLanguage } from '../context/LanguageContext';
import type {
  AnnouncementItem,
  AuditLogItem,
  BusinessSettings,
  CustomerApplication,
  CustomerProfile,
  FinancialEntry,
  PaymentRecord,
  PaymentStatus,
  PaymentTransaction,
  ServiceItem,
  StaffCommission,
} from '../types/database';
import { AdminOffersManager } from './AdminOffersManager';
import { ReasonConfirmModal, downloadCsv } from './adminUtils';

/* ============================================================================
 * 4. PAYMENT MANAGEMENT (CASH, UPI VERIFY, PARTIAL BALANCES, RECEIPTS, REFUNDS)
 * ========================================================================== */
interface AdminPaymentsTabProps {
  payments: PaymentRecord[];
  transactions: PaymentTransaction[];
  applications: CustomerApplication[];
  savingId: string | null;
  onUpdatePayment: (payload: {
    payment_id: string;
    payment_status: PaymentStatus;
    amount_paid: number;
    transaction_reference?: string | null;
    payment_mode?: string;
    refund_reason?: string | null;
    transaction_id?: string;
  }) => Promise<void>;
}

export const AdminPaymentsTab: React.FC<AdminPaymentsTabProps> = ({
  payments,
  transactions,
  applications,
  savingId,
  onUpdatePayment,
}) => {
  const { tr } = useLanguage();
  const [partialInputs, setPartialInputs] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [pendingAction, setPendingAction] = useState<
    | { type: 'reject_upi'; payment: PaymentRecord; txn: PaymentTransaction }
    | { type: 'refund'; payment: PaymentRecord }
    | null
  >(null);

  const pendingUpiRequests = transactions.filter(
    (t) => t.transaction_type === 'upi_verification_request' && t.verification_status === 'pending'
  );

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.payment_status !== statusFilter) return false;
      const payDay = String(p.paid_at ?? p.created_at).slice(0, 10);
      if (fromDate && payDay < fromDate) return false;
      if (toDate && payDay > toDate) return false;
      if (!q) return true;
      return (
        (p.service_name ?? '').toLowerCase().includes(q) ||
        (p.application_number ?? '').toLowerCase().includes(q) ||
        (p.transaction_reference ?? '').toLowerCase().includes(q)
      );
    });
  }, [fromDate, payments, searchQuery, statusFilter, toDate]);

  const paymentTotals = useMemo(() => {
    const collected = filteredPayments
      .filter((p) => p.payment_status !== 'refunded')
      .reduce((s, p) => s + Number(p.amount_paid ?? 0), 0);
    const pendingBal = filteredPayments
      .filter((p) => p.payment_status === 'pending')
      .reduce((s, p) => s + Math.max(0, Number(p.service_fee ?? 0) - Number(p.amount_paid ?? 0)), 0);
    const refunded = filteredPayments
      .filter((p) => p.payment_status === 'refunded')
      .reduce((s, p) => s + Number(p.amount_paid ?? 0), 0);
    return { collected, pendingBal, refunded };
  }, [filteredPayments]);

  return (
    <div className="space-y-5">
      {/* Pending UPI Verification Requests */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
        <h2 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#F97316]" />
          <span>
            {tr('UPI Verification Requests', 'UPI पडताळणी विनंत्या', 'UPI सत्यापन अनुरोध')} ({pendingUpiRequests.length})
          </span>
        </h2>
        {pendingUpiRequests.length === 0 ? (
          <p className="text-sm text-slate-500">
            {tr('No pending UPI verification requests.', 'कोणतीही प्रलंबित UPI विनंती नाही.', 'कोई लंबित UPI अनुरोध नहीं है।')}
          </p>
        ) : (
          <div className="space-y-2">
            {pendingUpiRequests.map((txn) => {
              const pay = payments.find((p) => p.id === txn.payment_id || p.application_id === txn.application_id);
              const app = applications.find((a) => a.id === txn.application_id);
              return (
                <div
                  key={txn.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#0B1E3D]">
                      {app?.application_number || txn.application_id} · ₹{txn.amount.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-slate-600 font-mono">
                      UTR / Ref: {txn.upi_reference || 'N/A'} {txn.notes ? `· ${txn.notes}` : ''}
                    </p>
                  </div>
                  {pay && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingId === pay.id}
                        onClick={() => {
                          const newPaid = Math.min(pay.service_fee, pay.amount_paid + txn.amount);
                          onUpdatePayment({
                            payment_id: pay.id,
                            payment_status: newPaid >= pay.service_fee ? 'paid' : 'pending',
                            amount_paid: newPaid,
                            transaction_reference: txn.upi_reference,
                            payment_mode: 'upi',
                            transaction_id: txn.id,
                          });
                        }}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{tr('Verify & Credit', 'पडताळा व जमा करा', 'सत्यापित करें')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingId === pay.id}
                        onClick={() => setPendingAction({ type: 'reject_upi', payment: pay, txn })}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white text-red-600 px-4 py-2 text-sm font-bold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{tr('Reject', 'नाकारा', 'अस्वीकार करें')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filters, Totals & Export */}
      <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <p className="text-xs font-semibold text-emerald-800">{tr('Collected (Filtered)', 'जमा रक्कम', 'कुल संग्रह')}</p>
            <p className="text-xl font-extrabold text-emerald-900">₹{paymentTotals.collected.toLocaleString('en-IN')}</p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
            <p className="text-xs font-semibold text-amber-800">{tr('Pending Balance', 'येणेबाकी', 'लंबित शेष')}</p>
            <p className="text-xl font-extrabold text-amber-900">₹{paymentTotals.pendingBal.toLocaleString('en-IN')}</p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-600">{tr('Refunded / Cancelled', 'परतावा / रद्द', 'वापसी / रद्द')}</p>
            <p className="text-xl font-extrabold text-[#0B1E3D]">₹{paymentTotals.refunded.toLocaleString('en-IN')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Search app #, service or UTR...', 'अर्ज क्र., सेवा किंवा संदर्भ शोधा...', 'आवेदन #, सेवा या UTR खोजें...')}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-base"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
              className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            >
              <option value="all">{tr('All Statuses', 'सर्व स्थिती', 'सभी स्थिति')}</option>
              <option value="pending">{tr('Pending', 'प्रलंबित', 'लंबित')}</option>
              <option value="paid">{tr('Paid', 'पूर्ण', 'भुगतान पूर्ण')}</option>
              <option value="refunded">{tr('Refunded', 'परतावा', 'वापस')}</option>
              <option value="failed">{tr('Failed / Cancelled', 'नाकारलेले', 'असफल / रद्द')}</option>
            </select>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label={tr('From Date', 'पासून तारीख', 'प्रारंभ तिथि')}
              className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label={tr('To Date', 'पर्यंत तारीख', 'अंतिम तिथि')}
              className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
            <button
              type="button"
              disabled={filteredPayments.length === 0}
              onClick={() =>
                downloadCsv(
                  `venus-payments-${new Date().toISOString().slice(0, 10)}.csv`,
                  filteredPayments.map((p) => ({
                    application_number: p.application_number || '',
                    service_name: p.service_name || '',
                    service_fee: p.service_fee,
                    amount_paid: p.amount_paid,
                    balance_due: Math.max(0, p.service_fee - p.amount_paid),
                    status: p.payment_status,
                    mode: p.payment_mode || '',
                    reference: p.transaction_reference || '',
                    date: String(p.paid_at ?? p.created_at).slice(0, 10),
                  }))
                )
              }
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white px-4 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Export CSV', 'CSV एक्सपोर्ट', 'CSV निर्यात')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* All Payments, Partial Payments, Balances & Refunds */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[#F97316]" />
            <span>
              {tr('Payments, Balances & Refunds', 'पेमेंट, शिल्लक व परतावा', 'भुगतान, शेष व रिफंड')} ({filteredPayments.length})
            </span>
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredPayments.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-base text-slate-600">
                {tr('No payment records match your filter.', 'निवडलेल्या फिल्टरनुसार कोणतीही पेमेंट नोंद नाही.', 'कोई भुगतान रिकॉर्ड नहीं मिला।')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                  setFromDate('');
                  setToDate('');
                }}
                className="min-h-[44px] rounded-xl bg-[#F97316] text-white px-5 py-2 text-sm font-bold cursor-pointer"
              >
                {tr('Reset Filters', 'फिल्टर रीसेट करा', 'फ़िल्टर रीसेट करें')}
              </button>
            </div>
          ) : (
            filteredPayments.map((pay) => {
              const balance = Math.max(0, pay.service_fee - pay.amount_paid);
              return (
                <div key={pay.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-[#0B1E3D]">
                        {pay.service_name || tr('Service Payment', 'सेवा पेमेंट', 'सेवा भुगतान')}
                      </p>
                      <span className="font-mono text-xs text-slate-500">{pay.application_number}</span>
                      <StatusBadge status={pay.payment_status} size="sm" />
                    </div>
                    <p className="text-slate-600 tabular-nums">
                      Total: <strong>₹{pay.service_fee.toLocaleString('en-IN')}</strong> · Paid:{' '}
                      <strong className="text-emerald-700">₹{pay.amount_paid.toLocaleString('en-IN')}</strong> · Balance Due:{' '}
                      <strong className="text-[#EA580C]">₹{balance.toLocaleString('en-IN')}</strong>
                      {pay.transaction_reference ? ` · Ref: ${pay.transaction_reference}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {pay.payment_status !== 'refunded' && balance > 0 && (
                      <>
                        <input
                          type="number"
                          placeholder={tr('Cash ₹', 'रोख ₹', 'नकद ₹')}
                          value={partialInputs[pay.id] ?? ''}
                          onChange={(e) =>
                            setPartialInputs((p) => ({ ...p, [pay.id]: e.target.value }))
                          }
                          className="w-28 min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={savingId === pay.id}
                          onClick={() => {
                            const addAmt = Number(partialInputs[pay.id] || balance);
                            const nextPaid = Math.min(pay.service_fee, pay.amount_paid + addAmt);
                            onUpdatePayment({
                              payment_id: pay.id,
                              payment_status: nextPaid >= pay.service_fee ? 'paid' : 'pending',
                              amount_paid: nextPaid,
                              payment_mode: 'cash',
                              transaction_reference: pay.transaction_reference || `CASH-${Date.now().toString().slice(-6)}`,
                            });
                          }}
                          className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-bold cursor-pointer"
                        >
                          {tr('Record Cash / Mark Paid', 'रोख नोंदवा', 'नकद दर्ज करें')}
                        </button>
                      </>
                    )}
                    {pay.amount_paid > 0 && pay.payment_status !== 'refunded' && (
                      <button
                        type="button"
                        disabled={savingId === pay.id}
                        onClick={() => setPendingAction({ type: 'refund', payment: pay })}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 px-3.5 py-2 text-sm font-bold cursor-pointer"
                      >
                        <RefreshCcw className="w-4 h-4" />
                        <span>{tr('Refund / Cancel', 'परतावा / रद्द करा', 'रिफंड / रद्द करें')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <ReasonConfirmModal
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'reject_upi'
            ? tr('Reject UPI Verification Request?', 'UPI पडताळणी नाकारायची का?', 'UPI अनुरोध अस्वीकार करें?')
            : tr('Approve Refund / Cancel Payment?', 'परतावा / पेमेंट रद्द करायचे का?', 'रिफंड / भुगतान रद्द करें?')
        }
        description={
          pendingAction?.type === 'reject_upi'
            ? tr(
                `Reject UTR ${pendingAction.txn.upi_reference || 'N/A'} for ₹${pendingAction.txn.amount.toLocaleString('en-IN')}?`,
                `₹${pendingAction.txn.amount.toLocaleString('en-IN')} साठी UTR ${pendingAction.txn.upi_reference || 'N/A'} नाकारायचा का?`,
                `₹${pendingAction.txn.amount.toLocaleString('en-IN')} का UTR ${pendingAction.txn.upi_reference || 'N/A'} अस्वीकार करें?`
              )
            : pendingAction?.type === 'refund'
            ? tr(
                `Mark ₹${pendingAction.payment.amount_paid.toLocaleString('en-IN')} payment as refunded/cancelled for ${pendingAction.payment.application_number || 'this service'}?`,
                `₹${pendingAction.payment.amount_paid.toLocaleString('en-IN')} पेमेंट परत केले/रद्द केले म्हणून नोंदवायचे का?`,
                `क्या ₹${pendingAction.payment.amount_paid.toLocaleString('en-IN')} का भुगतान रिफंड/रद्द चिह्नित करें?`
              )
            : ''
        }
        confirmLabel={
          pendingAction?.type === 'reject_upi'
            ? tr('Confirm Reject', 'नाकारणे निश्चित करा', 'अस्वीकार करें')
            : tr('Confirm Refund', 'परतावा मंजूर करा', 'रिफंड मंजूर करें')
        }
        requireReason={true}
        busy={Boolean(pendingAction && savingId === pendingAction.payment.id)}
        onCancel={() => setPendingAction(null)}
        onConfirm={async (reason) => {
          if (!pendingAction) return;
          if (pendingAction.type === 'reject_upi') {
            await onUpdatePayment({
              payment_id: pendingAction.payment.id,
              payment_status: 'failed',
              amount_paid: pendingAction.payment.amount_paid,
              transaction_id: pendingAction.txn.id,
              refund_reason: reason,
            });
          } else {
            await onUpdatePayment({
              payment_id: pendingAction.payment.id,
              payment_status: 'refunded',
              amount_paid: pendingAction.payment.amount_paid,
              refund_reason: reason,
            });
          }
          setPendingAction(null);
        }}
      />
    </div>
  );
};

/* ============================================================================
 * 5. INCOME & EXPENSE MANAGEMENT (SUPER ADMIN ONLY)
 * ========================================================================== */
interface AdminFinanceTabProps {
  entries: FinancialEntry[];
  serviceRevenue: number;
  saving: boolean;
  onSaveEntry: (entry: Partial<FinancialEntry>) => Promise<void>;
  onDeleteEntry: (id: string, reason?: string) => Promise<void>;
}

export const AdminFinanceTab: React.FC<AdminFinanceTabProps> = ({
  entries,
  serviceRevenue,
  saving,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const { tr } = useLanguage();
  const [entryType, setEntryType] = useState<'income' | 'expense'>('income');
  const [category, setCategory] = useState('Walk-in Desk Services');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank_transfer' | 'online'>('cash');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  // List filter state
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<FinancialEntry | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (typeFilter !== 'all' && e.entry_type !== typeFilter) return false;
      if (fromDate && e.entry_date < fromDate) return false;
      if (toDate && e.entry_date > toDate) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [entries, fromDate, searchQuery, toDate, typeFilter]);

  const manualIncome = filteredEntries
    .filter((e) => e.entry_type === 'income')
    .reduce((s, e) => s + Number(e.amount), 0);
  const totalExpenses = filteredEntries
    .filter((e) => e.entry_type === 'expense')
    .reduce((s, e) => s + Number(e.amount), 0);
  const totalRevenue = serviceRevenue + manualIncome;
  const netProfit = totalRevenue - totalExpenses;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-white p-4 border border-slate-200">
          <p className="text-xs text-slate-500">{tr('Total Income (Apps + Counter)', 'एकूण उत्पन्न', 'कुल आय')}</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-slate-200">
          <p className="text-xs text-slate-500">{tr('Total Expenses', 'एकूण खर्च', 'कुल खर्च')}</p>
          <p className="mt-1 text-2xl font-extrabold text-red-600 tabular-nums">
            ₹{totalExpenses.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0B1E3D] text-white p-4">
          <p className="text-xs text-slate-300">{tr('Net Income / Profit', 'निव्वळ नफा', 'शुद्ध आय / लाभ')}</p>
          <p className="mt-1 text-2xl font-extrabold text-[#F97316] tabular-nums">
            ₹{netProfit.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSaveEntry({
            entry_type: entryType,
            category,
            title,
            amount: Number(amount || 0),
            payment_mode: mode,
            entry_date: entryDate,
            notes,
          });
          setTitle('');
          setAmount('');
          setNotes('');
        }}
        className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3 text-sm"
      >
        <h3 className="text-base font-bold text-[#0B1E3D] flex items-center gap-1.5">
          <IndianRupee className="w-4 h-4 text-[#F97316]" />
          <span>{tr('Add Daily Income / Expense Entry', 'दैनिक उत्पन्न / खर्च नोंदवा', 'दैनिक आय / व्यय जोड़ें')}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as 'income' | 'expense')}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 font-semibold text-base"
          >
            <option value="income">{tr('Income (+)', 'उत्पन्न (+)', 'आय (+)')}</option>
            <option value="expense">{tr('Expense (-)', 'खर्च (-)', 'व्यय (-)')}</option>
          </select>
          <input
            type="text"
            placeholder={tr('Category (e.g. Govt Fees, Rent)', 'श्रेणी', 'श्रेणी')}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            required
          />
          <input
            type="text"
            placeholder={tr('Entry Title', 'नोंद शीर्षक', 'शीर्षक')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            required
          />
          <input
            type="number"
            placeholder={tr('Amount (₹)', 'रक्कम (₹)', 'राशि (₹)')}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base tabular-nums"
            required
          />
          <select
            value={mode}
            onChange={(e) =>
              setMode(e.target.value as 'cash' | 'upi' | 'bank_transfer' | 'online')
            }
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
          >
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="online">Online</option>
          </select>
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            required
          />
        </div>
        <div className="flex flex-wrap gap-2 justify-between items-center">
          <input
            type="text"
            placeholder={tr('Notes / Receipt #', 'टीप / पावती क्र.', 'नोट्स / रसीद नंबर')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="flex-1 min-w-[200px] min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
          />
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2 text-base font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{tr('Save Entry', 'नोंद जतन करा', 'सहेजें')}</span>
          </button>
        </div>
      </form>

      {/* Date Filter, Search & CSV Export */}
      <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('Search ledger entries...', 'नोंदी शोधा...', 'प्रविष्टियाँ खोजें...')}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-base"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'income' | 'expense')}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
          >
            <option value="all">{tr('All Types', 'सर्व प्रकार', 'सभी प्रकार')}</option>
            <option value="income">{tr('Income Only', 'फक्त उत्पन्न', 'केवल आय')}</option>
            <option value="expense">{tr('Expenses Only', 'फक्त खर्च', 'केवल खर्च')}</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
          />
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() =>
              downloadCsv(
                `venus-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
                filteredEntries.map((f) => ({
                  date: f.entry_date,
                  type: f.entry_type,
                  category: f.category,
                  title: f.title,
                  amount: f.amount,
                  mode: f.payment_mode,
                  notes: f.notes || '',
                }))
              )
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white px-4 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Export CSV', 'CSV एक्सपोर्ट', 'CSV निर्यात')}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
        {filteredEntries.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-base text-slate-600">
              {tr('No income or expense entries match your filter.', 'या तारखेत कोणतीही नोंद नाही.', 'कोई प्रविष्टि नहीं मिली।')}
            </p>
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setSearchQuery('');
                setFromDate('');
                setToDate('');
              }}
              className="min-h-[44px] rounded-xl bg-[#F97316] text-white px-5 py-2 text-sm font-bold cursor-pointer"
            >
              {tr('Reset Filters', 'फिल्टर रीसेट करा', 'फ़िल्टर रीसेट करें')}
            </button>
          </div>
        ) : (
          filteredEntries.map((e) => (
            <div key={e.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-lg px-2.5 py-0.5 text-xs font-bold uppercase ${
                      e.entry_type === 'income'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {e.entry_type}
                  </span>
                  <p className="font-bold text-[#0B1E3D]">{e.title}</p>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {e.category} · {e.entry_date} · {e.payment_mode}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`text-base font-extrabold tabular-nums ${
                    e.entry_type === 'income' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {e.entry_type === 'income' ? '+' : '-'}₹{e.amount.toLocaleString('en-IN')}
                </span>
                <button
                  type="button"
                  onClick={() => setPendingDeleteEntry(e)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  aria-label={tr('Delete entry', 'नोंद हटवा', 'प्रविष्टि हटाएं')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ReasonConfirmModal
        open={Boolean(pendingDeleteEntry)}
        title={tr('Delete Ledger Entry?', 'ही नोंद हटवायची का?', 'क्या यह प्रविष्टि हटाएं?')}
        description={
          pendingDeleteEntry
            ? tr(
                `Permanently remove "${pendingDeleteEntry.title}" (₹${pendingDeleteEntry.amount.toLocaleString('en-IN')})?`,
                `"${pendingDeleteEntry.title}" (₹${pendingDeleteEntry.amount.toLocaleString('en-IN')}) ही नोंद हटवायची का?`,
                `"${pendingDeleteEntry.title}" (₹${pendingDeleteEntry.amount.toLocaleString('en-IN')}) को स्थायी रूप से हटाएं?`
              )
            : ''
        }
        confirmLabel={tr('Delete Entry', 'नोंद हटवा', 'हटाएं')}
        onCancel={() => setPendingDeleteEntry(null)}
        onConfirm={async (reason) => {
          if (!pendingDeleteEntry) return;
          await onDeleteEntry(pendingDeleteEntry.id, reason);
          setPendingDeleteEntry(null);
        }}
      />
    </div>
  );
};

/* ============================================================================
 * 6. COMMISSION MANAGEMENT (TOTAL CALCULATION + DAILY & MONTHLY BULK PAYOUT)
 * ========================================================================== */
interface AdminCommissionsTabProps {
  commissions: StaffCommission[];
  staff: CustomerProfile[];
  savingId: string | null;
  bulkPaying: boolean;
  onUpdatePayout: (id: string, status: 'approved' | 'paid', ref?: string) => Promise<void>;
  onBulkPay: (payload: {
    staffId: string | 'all';
    periodType: 'daily' | 'monthly' | 'all';
    periodValue?: string;
    payoutReference?: string;
  }) => Promise<void>;
}

export const AdminCommissionsTab: React.FC<AdminCommissionsTabProps> = ({
  commissions,
  staff,
  savingId,
  bulkPaying,
  onUpdatePayout,
  onBulkPay,
}) => {
  const { tr } = useLanguage();
  const [payoutRefMap, setPayoutRefMap] = useState<Record<string, string>>({});
  const [selectedStaffId, setSelectedStaffId] = useState<string>('all');
  const [periodType, setPeriodType] = useState<'daily' | 'monthly' | 'all'>('daily');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [bulkRef, setBulkRef] = useState('');

  const periodValue =
    periodType === 'daily' ? selectedDate : periodType === 'monthly' ? selectedMonth : undefined;

  const totalCommission = commissions.reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
  const totalPending = commissions
    .filter((c) => c.payout_status !== 'paid')
    .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
  const dailyPaidTotal = commissions
    .filter(
      (c) =>
        c.payout_status === 'paid' &&
        String(c.paid_at ?? c.created_at).slice(0, 10) === selectedDate
    )
    .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
  const monthlyPaidTotal = commissions
    .filter(
      (c) =>
        c.payout_status === 'paid' &&
        String(c.paid_at ?? c.created_at).slice(0, 7) === selectedMonth
    )
    .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);

  const bulkCandidates = commissions.filter((c) => {
    if (c.payout_status === 'paid') return false;
    if (selectedStaffId !== 'all' && c.staff_id !== selectedStaffId) return false;
    const createdDay = String(c.created_at ?? '').slice(0, 10);
    if (periodType === 'daily') return createdDay === selectedDate;
    if (periodType === 'monthly') return createdDay.slice(0, 7) === selectedMonth;
    return true;
  });

  const bulkCandidateTotal = bulkCandidates.reduce(
    (s, c) => s + Number(c.commission_amount ?? 0),
    0
  );

  return (
    <div className="space-y-5">
      {/* KPI Strip: Total, Pending, Daily Payout, Monthly Payout */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="rounded-2xl bg-white p-4 border border-slate-200">
          <p className="text-xs text-slate-500">{tr('Total Staff Commission', 'एकूण स्टाफ कमिशन')}</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0B1E3D]">
            ₹{totalCommission.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{commissions.length} entries</p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-slate-200">
          <p className="text-xs text-slate-500">{tr('Pending Commission Due', 'प्रलंबित कमिशन')}</p>
          <p className="mt-1 text-2xl font-extrabold text-[#F97316]">
            ₹{totalPending.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {commissions.filter((c) => c.payout_status !== 'paid').length} unpaid
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 border border-slate-200">
          <p className="text-xs text-slate-500">
            {tr('Daily Payout', 'दैनिक पेआउट')} ({selectedDate})
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            ₹{dailyPaidTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{tr('Paid on selected day', 'निवडलेल्या दिवशी दिलेले')}</p>
        </div>
        <div className="rounded-2xl bg-[#0B1E3D] text-white p-4">
          <p className="text-xs text-slate-300">
            {tr('Monthly Payout', 'मासिक पेआउट')} ({selectedMonth})
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#F97316]">
            ₹{monthlyPaidTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5">{tr('Paid in selected month', 'निवडलेल्या महिन्यात दिलेले')}</p>
        </div>
      </div>

      {/* Bulk Pay Together Panel (Daily / Monthly / All Pending) */}
      <div className="rounded-2xl bg-white p-5 border border-orange-200 space-y-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0B1E3D]">
              {tr('Bulk Commission Payout (Pay Together — Daily / Monthly)', 'एकत्र कमिशन पेमेंट (दैनिक / मासिक)')}
            </h2>
            <p className="text-slate-500">
              {tr(
                'Calculate and settle all pending commissions for a staff member or entire team in one click.',
                'स्टाफचे सर्व प्रलंबित कमिशन दैनिक किंवा मासिक स्वरूपात एकाच क्लिकवर भरा.'
              )}
            </p>
          </div>
          <div className="flex rounded-xl bg-slate-100 p-1">
            {(['daily', 'monthly', 'all'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPeriodType(mode)}
                className={`rounded-lg px-3 py-1.5 font-bold capitalize cursor-pointer ${
                  periodType === mode ? 'bg-[#F97316] text-white' : 'text-[#0B1E3D]'
                }`}
              >
                {mode === 'daily'
                  ? tr('Daily', 'दैनिक')
                  : mode === 'monthly'
                  ? tr('Monthly', 'मासिक')
                  : tr('All Pending', 'सर्व थकीत')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={selectedStaffId}
            onChange={(e) => setSelectedStaffId(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 font-semibold"
          >
            <option value="all">{tr('All Staff Members', 'सर्व स्टाफ सदस्य')}</option>
            {staff
              .filter((st) => st.role !== 'lead_manager')
              .map((st) => (
                <option key={st.id} value={st.id}>
                  {st.full_name} ({st.staff_code})
                </option>
              ))}
          </select>

          {periodType === 'daily' ? (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
            />
          ) : periodType === 'monthly' ? (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
            />
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center text-slate-600 font-semibold">
              {tr('All Unpaid Dates Included', 'सर्व प्रलंबित तारखा समाविष्ट')}
            </div>
          )}

          <input
            type="text"
            value={bulkRef}
            onChange={(e) => setBulkRef(e.target.value)}
            placeholder={tr('Batch Payout Ref (Optional)', 'बॅच पेआउट संदर्भ (ऐच्छिक)')}
            className="rounded-xl border border-slate-200 px-3 py-2"
          />

          <button
            type="button"
            disabled={bulkPaying || bulkCandidates.length === 0}
            onClick={() =>
              onBulkPay({
                staffId: selectedStaffId,
                periodType,
                periodValue,
                payoutReference:
                  bulkRef.trim() ||
                  `BULK-${periodType.toUpperCase()}-${periodValue || new Date().toISOString().slice(0, 10)}`,
              })
            }
            className="rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white px-4 py-2 font-bold cursor-pointer tabular-nums"
          >
            {bulkPaying
              ? tr('Processing...', 'प्रक्रिया सुरू...')
              : `${tr('Pay Together', 'एकत्र भरा')} (${bulkCandidates.length}) · ₹${bulkCandidateTotal.toLocaleString('en-IN')}`}
          </button>
        </div>
      </div>

      {/* Per-Staff Calculated Totals + Daily/Monthly Payout Breakdown */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-[#0B1E3D]">
            {tr('Staff-wise Total Commission, Daily & Monthly Payouts', 'स्टाफनुसार एकूण कमिशन, दैनिक व मासिक पेआउट')}
          </h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3 font-bold">{tr('Staff Member', 'स्टाफ')}</th>
              <th className="p-3 font-bold text-right">{tr('Total Earned', 'एकूण')}</th>
              <th className="p-3 font-bold text-right">{tr('Daily Payout', 'दैनिक पेआउट')}</th>
              <th className="p-3 font-bold text-right">{tr('Monthly Payout', 'मासिक पेआउट')}</th>
              <th className="p-3 font-bold text-right">{tr('Pending Due', 'थकीत')}</th>
              <th className="p-3 font-bold text-right">{tr('Quick Settle', 'त्वरित पेमेंट')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {staff
              .filter((st) => st.role !== 'lead_manager')
              .map((st) => {
              const stComms = commissions.filter((c) => c.staff_id === st.id);
              const earned = stComms.reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
              const pending = stComms
                .filter((c) => c.payout_status !== 'paid')
                .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
              const dailyPaid = stComms
                .filter(
                  (c) =>
                    c.payout_status === 'paid' &&
                    String(c.paid_at ?? c.created_at).slice(0, 10) === selectedDate
                )
                .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
              const monthlyPaid = stComms
                .filter(
                  (c) =>
                    c.payout_status === 'paid' &&
                    String(c.paid_at ?? c.created_at).slice(0, 7) === selectedMonth
                )
                .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);

              return (
                <tr key={st.id} className="hover:bg-slate-50/70">
                  <td className="p-3 font-bold text-[#0B1E3D]">
                    {st.full_name} <span className="font-mono text-slate-500">({st.staff_code})</span>
                  </td>
                  <td className="p-3 text-right font-semibold">₹{earned.toLocaleString('en-IN')}</td>
                  <td className="p-3 text-right text-emerald-700 font-semibold">₹{dailyPaid.toLocaleString('en-IN')}</td>
                  <td className="p-3 text-right text-emerald-700 font-semibold">₹{monthlyPaid.toLocaleString('en-IN')}</td>
                  <td className="p-3 text-right font-bold text-[#F97316]">₹{pending.toLocaleString('en-IN')}</td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      disabled={bulkPaying || pending <= 0}
                      onClick={() =>
                        onBulkPay({
                          staffId: st.id,
                          periodType: 'all',
                          payoutReference: `PAYALL-${st.staff_code || 'STF'}-${new Date().toISOString().slice(0, 10)}`,
                        })
                      }
                      className="rounded-lg bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white px-3 py-1 font-semibold cursor-pointer"
                    >
                      {pending > 0 ? `${tr('Pay All', 'सर्व भरा')} (₹${pending.toLocaleString('en-IN')})` : tr('Settled', 'पूर्ण')}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Individual Commission Entries */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-[#0B1E3D]">
            {tr('Commission Ledger Entries', 'कमिशन नोंदी')} ({commissions.length})
          </h3>
        </div>

        <div className="divide-y divide-slate-100">
          {commissions.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              {tr('No commission records yet.', 'अद्याप कोणतीही कमिशन नोंद नाही.')}
            </p>
          ) : (
            commissions.map((c) => {
              const st = staff.find((s) => s.id === c.staff_id);
              return (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-[#0B1E3D]">
                      {st?.full_name || c.staff_id} ({st?.staff_code || 'STAFF'}) · {c.service_name || 'Service'}
                    </p>
                    <p className="text-slate-500 tabular-nums">
                      Amount: <strong className="text-[#0B1E3D]">₹{c.commission_amount}</strong> · Date:{' '}
                      {String(c.created_at).slice(0, 10)} · Rule: {c.rule_snapshot || 'standard'} · Status:{' '}
                      <strong>{c.payout_status}</strong>
                    </p>
                  </div>
                  {c.payout_status !== 'paid' ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={tr('Payout Ref', 'पेआउट संदर्भ')}
                        value={payoutRefMap[c.id] ?? ''}
                        onChange={(e) =>
                          setPayoutRefMap((p) => ({ ...p, [c.id]: e.target.value }))
                        }
                        className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        disabled={savingId === c.id}
                        onClick={() =>
                          onUpdatePayout(c.id, 'paid', payoutRefMap[c.id] || `PAY-${Date.now().toString().slice(-5)}`)
                        }
                        className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 font-semibold cursor-pointer"
                      >
                        {tr('Mark Paid', 'पेड करा')}
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-1 font-bold">
                      Paid {c.payout_reference ? `(${c.payout_reference})` : ''}
                      {c.payout_period_type ? ` · ${c.payout_period_type}` : ''}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. WEBSITE & APP MANAGEMENT (OFFERS, BANNERS, ANNOUNCEMENTS, BUSINESS PROFILE)
 * ========================================================================== */
interface AdminWebsiteAppTabProps {
  accessToken: string;
  services: ServiceItem[];
  isDemoMode: boolean;
  settings: BusinessSettings | null;
  saving: boolean;
  onSaveSettings: (s: BusinessSettings) => Promise<void>;
  onOpenStaff?: () => void;
}

export const AdminWebsiteAppTab: React.FC<AdminWebsiteAppTabProps> = ({
  accessToken,
  services,
  isDemoMode,
  settings,
  saving,
  onSaveSettings,
  onOpenStaff,
}) => {
  const { tr } = useLanguage();
  const [businessName, setBusinessName] = useState(settings?.business_name || 'Venus Group');
  const [tagline, setTagline] = useState(settings?.tagline || 'ONE PLATFORM. EVERY SERVICE.');
  const [logoUrl, setLogoUrl] = useState(settings?.logo_url || '');
  const [bannerText, setBannerText] = useState(settings?.banner_text || '');
  const [officeAddress, setOfficeAddress] = useState(settings?.office_address || '');
  const [officeMapUrl, setOfficeMapUrl] = useState(settings?.office_map_url || '');
  const [phone, setPhone] = useState(normalizeSupportPhone(settings?.support_phone));
  const [whatsapp, setWhatsapp] = useState(
    normalizeSupportWhatsapp(settings?.support_whatsapp || settings?.support_phone)
  );
  const [supportHours, setSupportHours] = useState(normalizeSupportHours(settings?.support_hours));
  const [androidApkUrl, setAndroidApkUrl] = useState(settings?.android_apk_url || '');
  const [androidApkVersion, setAndroidApkVersion] = useState(settings?.android_apk_version || '1.0.0');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(
    settings?.announcements ?? []
  );
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnMsg, setNewAnnMsg] = useState('');

  const handleLogoFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPhone = normalizeSupportPhone(phone);
    const normalizedWa = normalizeSupportWhatsapp(whatsapp || normalizedPhone);
    const normalizedHours = normalizeSupportHours(supportHours);
    setPhone(normalizedPhone);
    setWhatsapp(normalizedWa);
    setSupportHours(normalizedHours);
    await onSaveSettings({
      business_name: businessName,
      tagline,
      logo_url: logoUrl || undefined,
      android_apk_url: androidApkUrl.trim() || undefined,
      android_apk_version: androidApkVersion.trim() || '1.0.0',
      banner_text: bannerText,
      office_address: officeAddress,
      office_map_url: officeMapUrl,
      support_phone: normalizedPhone,
      support_whatsapp: normalizedWa,
      support_hours: normalizedHours,
      announcements,
    });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Business Contact, Logo, WhatsApp & Banners', 'व्यवसाय तपशील, लोगो, व्हॉट्सअॅप व बॅनर', 'व्यवसाय विवरण, लोगो, व्हाट्सएप और बैनर')}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenStaff && (
              <button
                type="button"
                onClick={onOpenStaff}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-[#0B1E3D] cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[#F97316]" />
                <span>{tr('Staff & Roles', 'स्टाफ व भूमिका', 'स्टाफ व भूमिकाएं')}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-sm font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? tr('Saving...', 'जतन होत आहे...', 'सहेजा जा रहा है...') : tr('Save Settings', 'सेटिंग्ज जतन करा', 'सेटिंग्स सहेजें')}</span>
            </button>
          </div>
        </div>

        {/* Logo Preview & Upload */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center p-2 overflow-hidden">
              {logoUrl ? (
                <img src={logoUrl} alt="Business Logo" className="max-h-full max-w-full object-contain" />
              ) : (
                <VenusLogoImage className="h-12 w-auto" />
              )}
            </div>
            <div>
              <p className="font-bold text-[#0B1E3D] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#F97316]" />
                <span>{tr('Brand Logo', 'ब्रँड लोगो', 'ब्रांड लोगो')}</span>
              </p>
              <p className="text-xs text-slate-500">
                {tr('PNG or JPG logo shown on portal & receipts.', 'पोर्टल आणि पावतीवर दिसणारा लोगो.')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0B1E3D] cursor-pointer hover:bg-orange-50">
              <UploadCloud className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Upload Logo', 'लोगो अपलोड करा', 'लोगो अपलोड करें')}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleLogoFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl('')}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {tr('Use Default Logo', 'मूळ लोगो वापरा', 'डिफ़ॉल्ट लोगो')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Business Name', 'व्यवसायाचे नाव', 'व्यवसाय का नाम')}</label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Tagline', 'टॅगलाइन', 'टैगलाइन')}</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Support Phone Number', 'सपोर्ट फोन क्रमांक', 'सपोर्ट फ़ोन नंबर')}</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('WhatsApp Support Number', 'व्हॉट्सअॅप क्रमांक', 'व्हाट्सएप नंबर')}</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Office Address', 'कार्यालय पत्ता', 'कार्यालय का पता')}</label>
            <input
              type="text"
              value={officeAddress}
              onChange={(e) => setOfficeAddress(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Support Hours', 'सपोर्ट वेळ', 'सपोर्ट समय')}</label>
            <input
              type="text"
              value={supportHours}
              onChange={(e) => setSupportHours(e.target.value)}
              placeholder="9 AM – 7 PM"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-semibold text-[#0B1E3D] mb-1">Google Maps URL</label>
            <input
              type="url"
              value={officeMapUrl}
              onChange={(e) => setOfficeMapUrl(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">
              Customer Mobile APK Download URL (venus-one.apk)
            </label>
            <input
              type="url"
              value={androidApkUrl}
              onChange={(e) => setAndroidApkUrl(e.target.value)}
              placeholder="https://.../venus-one.apk"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0B1E3D] mb-1">
              Mobile APK Version
            </label>
            <input
              type="text"
              value={androidApkVersion}
              onChange={(e) => setAndroidApkVersion(e.target.value)}
              placeholder="1.0.0"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#0B1E3D] mb-1">
            Home Screen Top Banner Notice
          </label>
          <input
            type="text"
            value={bannerText}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder="e.g. Admissions open for CCC & Tally Prime New Batch!"
            className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
          />
        </div>

        {/* Announcements Builder */}
        <div className="rounded-xl bg-slate-50 p-3.5 space-y-2.5">
          <p className="font-bold text-[#0B1E3D] flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Announcements', 'घोषणा', 'घोषणाएँ')} ({announcements.length})</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder={tr('Announcement Title', 'घोषणा शीर्षक', 'शीर्षक')}
              value={newAnnTitle}
              onChange={(e) => setNewAnnTitle(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 flex-1 min-w-[160px] text-base"
            />
            <input
              type="text"
              placeholder={tr('Announcement Message', 'संदेश', 'संदेश')}
              value={newAnnMsg}
              onChange={(e) => setNewAnnMsg(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 flex-[2] min-w-[200px] text-base"
            />
            <button
              type="button"
              onClick={() => {
                if (!newAnnTitle.trim()) return;
                setAnnouncements((prev) => [
                  {
                    id: `ann-${Date.now()}`,
                    title: newAnnTitle.trim(),
                    message: newAnnMsg.trim(),
                    active: true,
                    created_at: new Date().toISOString(),
                  },
                  ...prev,
                ]);
                setNewAnnTitle('');
                setNewAnnMsg('');
              }}
              className="min-h-[44px] rounded-xl bg-[#0B1E3D] text-white px-4 py-2 text-sm font-bold cursor-pointer"
            >
              {tr('Add', 'जोडा', 'जोड़ें')}
            </button>
          </div>
          {announcements.map((a) => (
            <div key={a.id} className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#0B1E3D]">{a.title}</p>
                <p className="text-slate-500">{a.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setAnnouncements((prev) => prev.filter((x) => x.id !== a.id))}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </form>

      {/* Embedded Offers Manager */}
      <AdminOffersManager accessToken={accessToken} services={services} isDemoMode={isDemoMode} />
    </div>
  );
};

/* ============================================================================
 * 8. REPORTS & ANALYTICS (4 SPEC REPORTS WITH DATE RANGE + CSV EXPORT)
 * ========================================================================== */
type ReportKind = 'daily_collection' | 'pending_applications' | 'staff_workload' | 'commission_due';

interface AdminReportsTabProps {
  applications: CustomerApplication[];
  payments: PaymentRecord[];
  financialEntries: FinancialEntry[];
  staff: CustomerProfile[];
  commissions?: StaffCommission[];
}

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({
  applications,
  payments,
  financialEntries,
  staff,
  commissions = [],
}) => {
  const { tr } = useLanguage();
  const [reportKind, setReportKind] = useState<ReportKind>('daily_collection');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const inRange = (isoDate: string | undefined | null) => {
    if (!isoDate) return true;
    const day = String(isoDate).slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  };

  // Report 1: Daily Collection
  const dailyCollectionRows = useMemo(() => {
    const map = new Map<
      string,
      { date: string; paymentsCount: number; appCollection: number; manualIncome: number; total: number }
    >();
    payments.forEach((p) => {
      if (p.payment_status === 'refunded' || Number(p.amount_paid ?? 0) <= 0) return;
      const day = String(p.paid_at ?? p.created_at).slice(0, 10);
      if (!inRange(day)) return;
      const curr = map.get(day) ?? { date: day, paymentsCount: 0, appCollection: 0, manualIncome: 0, total: 0 };
      curr.paymentsCount += 1;
      curr.appCollection += Number(p.amount_paid ?? 0);
      curr.total = curr.appCollection + curr.manualIncome;
      map.set(day, curr);
    });
    financialEntries.forEach((f) => {
      if (f.entry_type !== 'income') return;
      const day = f.entry_date;
      if (!inRange(day)) return;
      const curr = map.get(day) ?? { date: day, paymentsCount: 0, appCollection: 0, manualIncome: 0, total: 0 };
      curr.manualIncome += Number(f.amount ?? 0);
      curr.total = curr.appCollection + curr.manualIncome;
      map.set(day, curr);
    });
    return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [financialEntries, fromDate, payments, toDate]);

  // Report 2: Pending Applications
  const pendingAppRows = useMemo(() => {
    return applications
      .filter((a) => a.status !== 'completed' && a.status !== 'rejected' && inRange(a.submitted_at))
      .map((a) => {
        const assigned = staff.find((s) => s.id === a.assigned_staff_id);
        return {
          application_number: a.application_number,
          service: a.service_name || 'Service',
          applicant: String(a.form_data?.applicant_full_name || 'Customer'),
          status: a.status,
          assigned_staff: assigned ? `${assigned.full_name} (${assigned.staff_code})` : 'Unassigned',
          fee: Number(a.final_payable_amount ?? a.service_fee ?? 0),
          submitted_date: String(a.submitted_at).slice(0, 10),
        };
      });
  }, [applications, fromDate, staff, toDate]);

  // Report 3: Staff Workload
  const staffWorkloadRows = useMemo(() => {
    return staff
      .filter((st) => st.role !== 'lead_manager')
      .map((st) => {
        const assigned = applications.filter(
          (a) => a.assigned_staff_id === st.id && inRange(a.submitted_at)
        );
        const completedCount = assigned.filter((a) => a.status === 'completed').length;
        const pendingCount = assigned.filter(
          (a) => a.status !== 'completed' && a.status !== 'rejected'
        ).length;
        const rejectedCount = assigned.filter((a) => a.status === 'rejected').length;
        return {
          staff_name: st.full_name,
          staff_code: st.staff_code || 'STF',
          department: st.department || 'Operations',
          total_assigned: assigned.length,
          pending: pendingCount,
          completed: completedCount,
          rejected: rejectedCount,
        };
      });
  }, [applications, fromDate, staff, toDate]);

  // Report 4: Commission Due
  const commissionDueRows = useMemo(() => {
    return commissions
      .filter((c) => inRange(c.created_at))
      .map((c) => {
        const st = staff.find((s) => s.id === c.staff_id);
        return {
          staff_name: st?.full_name || c.staff_id,
          staff_code: st?.staff_code || 'STF',
          service: c.service_name || 'Service',
          amount: Number(c.commission_amount ?? 0),
          payout_status: c.payout_status,
          date: String(c.created_at).slice(0, 10),
          payout_reference: c.payout_reference || '—',
        };
      });
  }, [commissions, fromDate, staff, toDate]);

  const serviceRevenue = payments
    .filter((p) => p.payment_status !== 'refunded' && inRange(p.paid_at ?? p.created_at))
    .reduce((s, p) => s + Number(p.amount_paid ?? 0), 0);
  const manualIncome = financialEntries
    .filter((e) => e.entry_type === 'income' && inRange(e.entry_date))
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);
  const totalRevenue = serviceRevenue + manualIncome;
  const totalExpenses = financialEntries
    .filter((e) => e.entry_type === 'expense' && inRange(e.entry_date))
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);
  const totalProfit = Math.max(0, totalRevenue - totalExpenses);

  const completed = applications.filter((a) => a.status === 'completed').length;
  const incomplete = applications.filter((a) => a.status !== 'completed' && a.status !== 'rejected').length;
  const pendingPayCount = payments.filter((p) => p.payment_status === 'pending').length;

  const handleExportActiveReport = () => {
    if (reportKind === 'daily_collection') {
      downloadCsv(`report-daily-collection.csv`, dailyCollectionRows);
    } else if (reportKind === 'pending_applications') {
      downloadCsv(`report-pending-applications.csv`, pendingAppRows);
    } else if (reportKind === 'staff_workload') {
      downloadCsv(`report-staff-workload.csv`, staffWorkloadRows);
    } else {
      downloadCsv(`report-commission-due.csv`, commissionDueRows);
    }
  };

  const activeRowsCount =
    reportKind === 'daily_collection'
      ? dailyCollectionRows.length
      : reportKind === 'pending_applications'
      ? pendingAppRows.length
      : reportKind === 'staff_workload'
      ? staffWorkloadRows.length
      : commissionDueRows.length;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0B1E3D]">
              {tr('Business Reports & CSV Exports', 'व्यवसाय अहवाल व CSV एक्सपोर्ट', 'व्यवसाय रिपोर्ट और CSV निर्यात')}
            </h2>
            <p className="text-sm text-slate-500">
              {tr('Choose a report, pick a date range, and export CSV.', 'अहवाल निवडा, तारीख निवडा आणि CSV डाउनलोड करा.')}
            </p>
          </div>
          <button
            type="button"
            disabled={activeRowsCount === 0}
            onClick={handleExportActiveReport}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{tr('Export Report CSV', 'अहवाल CSV डाउनलोड', 'रिपोर्ट CSV निर्यात')}</span>
          </button>
        </div>

        {/* 4 Required Report Selector Buttons */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {(
            [
              { id: 'daily_collection', label: tr('1. Daily Collection', '१. दैनिक जमा', '1. दैनिक संग्रह') },
              { id: 'pending_applications', label: tr('2. Pending Applications', '२. प्रलंबित अर्ज', '2. लंबित आवेदन') },
              { id: 'staff_workload', label: tr('3. Staff Workload', '३. स्टाफ कामकाज', '3. स्टाफ कार्यभार') },
              { id: 'commission_due', label: tr('4. Commission Due', '४. कमिशन येणे', '4. कमीशन बकाया') },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReportKind(r.id)}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-bold text-left cursor-pointer border ${
                reportKind === r.id
                  ? 'bg-[#0B1E3D] text-white border-[#0B1E3D]'
                  : 'bg-slate-50 text-[#0B1E3D] border-slate-200 hover:bg-orange-50'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Date Range Filter */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <label className="text-sm font-semibold text-[#0B1E3D] flex items-center gap-2">
            <span>{tr('From:', 'पासून:', 'से:')}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </label>
          <label className="text-sm font-semibold text-[#0B1E3D] flex items-center gap-2">
            <span>{tr('To:', 'पर्यंत:', 'तक:')}</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </label>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 cursor-pointer"
            >
              {tr('All Dates', 'सर्व तारखा', 'सभी तिथियां')}
            </button>
          )}
        </div>
      </div>

      {/* Selected Report Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        {reportKind === 'daily_collection' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="p-3.5 font-bold">{tr('Date', 'तारीख', 'तिथि')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Payments', 'पेमेंट संख्या', 'भुगतान')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Service Fees', 'सेवा शुल्क', 'सेवा शुल्क')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Counter Income', 'इतर उत्पन्न', 'अन्य आय')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Total Collected', 'एकूण जमा', 'कुल संग्रह')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {dailyCollectionRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500">
                    {tr('No collection records in this date range.', 'या तारखेत कोणतीही जमा नोंद नाही.')}
                  </td>
                </tr>
              ) : (
                dailyCollectionRows.map((r) => (
                  <tr key={r.date}>
                    <td className="p-3.5 font-bold text-[#0B1E3D]">{r.date}</td>
                    <td className="p-3.5 text-right">{r.paymentsCount}</td>
                    <td className="p-3.5 text-right">₹{r.appCollection.toLocaleString('en-IN')}</td>
                    <td className="p-3.5 text-right">₹{r.manualIncome.toLocaleString('en-IN')}</td>
                    <td className="p-3.5 text-right font-extrabold text-emerald-700">₹{r.total.toLocaleString('en-IN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {reportKind === 'pending_applications' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="p-3.5 font-bold">{tr('App #', 'अर्ज क्र.', 'आवेदन #')}</th>
                <th className="p-3.5 font-bold">{tr('Service & Applicant', 'सेवा व अर्जदार', 'सेवा व आवेदक')}</th>
                <th className="p-3.5 font-bold">{tr('Assigned Staff', 'स्टाफ', 'स्टाफ')}</th>
                <th className="p-3.5 font-bold">{tr('Status', 'स्थिती', 'स्थिति')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Fee', 'शुल्क', 'शुल्क')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {pendingAppRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500">
                    {tr('No pending applications in this date range.', 'या तारखेत कोणतेही प्रलंबित अर्ज नाहीत.')}
                  </td>
                </tr>
              ) : (
                pendingAppRows.map((r) => (
                  <tr key={r.application_number}>
                    <td className="p-3.5 font-mono font-bold text-[#0B1E3D]">{r.application_number}</td>
                    <td className="p-3.5">
                      <p className="font-bold text-[#0B1E3D]">{r.service}</p>
                      <p className="text-xs text-slate-500">{r.applicant} · {r.submitted_date}</p>
                    </td>
                    <td className="p-3.5 text-slate-700">{r.assigned_staff}</td>
                    <td className="p-3.5">
                      <StatusBadge status={r.status} size="sm" />
                    </td>
                    <td className="p-3.5 text-right font-bold">₹{r.fee.toLocaleString('en-IN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {reportKind === 'staff_workload' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="p-3.5 font-bold">{tr('Staff Member', 'स्टाफ सदस्य', 'स्टाफ सदस्य')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Assigned', 'नेमलेले', 'सौंपा गया')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Pending', 'प्रलंबित', 'लंबित')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Completed', 'पूर्ण', 'पूर्ण')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Rejected', 'नाकारलेले', 'अस्वीकृत')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {staffWorkloadRows.map((r) => (
                <tr key={r.staff_code}>
                  <td className="p-3.5 font-bold text-[#0B1E3D]">
                    {r.staff_name} <span className="font-mono text-xs text-slate-500">({r.staff_code})</span>
                  </td>
                  <td className="p-3.5 text-right font-semibold">{r.total_assigned}</td>
                  <td className="p-3.5 text-right font-semibold text-amber-700">{r.pending}</td>
                  <td className="p-3.5 text-right font-bold text-emerald-700">{r.completed}</td>
                  <td className="p-3.5 text-right text-red-600">{r.rejected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {reportKind === 'commission_due' && (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="p-3.5 font-bold">{tr('Staff', 'स्टाफ', 'स्टाफ')}</th>
                <th className="p-3.5 font-bold">{tr('Service', 'सेवा', 'सेवा')}</th>
                <th className="p-3.5 font-bold">{tr('Date', 'तारीख', 'तिथि')}</th>
                <th className="p-3.5 font-bold">{tr('Status', 'स्थिती', 'स्थिति')}</th>
                <th className="p-3.5 font-bold text-right">{tr('Amount', 'रक्कम', 'राशि')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {commissionDueRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500">
                    {tr('No commission records in this date range.', 'या तारखेत कोणतेही कमिशन रेकॉर्ड नाहीत.')}
                  </td>
                </tr>
              ) : (
                commissionDueRows.map((r, i) => (
                  <tr key={`${r.staff_code}-${i}`}>
                    <td className="p-3.5 font-bold text-[#0B1E3D]">
                      {r.staff_name} ({r.staff_code})
                    </td>
                    <td className="p-3.5">{r.service}</td>
                    <td className="p-3.5 text-slate-600">{r.date}</td>
                    <td className="p-3.5">
                      <StatusBadge status={r.payout_status === 'paid' ? 'paid' : 'pending'} size="sm" />
                    </td>
                    <td className="p-3.5 text-right font-extrabold text-[#0B1E3D]">₹{r.amount.toLocaleString('en-IN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BarChart
          title={tr('Financial Profit & Loss Summary', 'आर्थिक नफा-तोटा सारांश')}
          subtitle={tr('Revenue vs Expenses vs Net Profit (₹)', 'उत्पन्न विरुद्ध खर्च आणि निव्वळ नफा')}
          valuePrefix="₹"
          data={[
            { label: tr('Revenue', 'उत्पन्न'), value: totalRevenue, color: '#0B1E3D' },
            { label: tr('Expenses', 'खर्च'), value: totalExpenses, color: '#EF4444' },
            { label: tr('Net Income', 'निव्वळ नफा'), value: totalProfit, color: '#10B981' },
          ]}
        />
        <DonutChart
          title={tr('Applications & Payment Health', 'अर्ज व पेमेंट स्थिती')}
          subtitle={tr('Completed, Incomplete, and Pending Payments', 'पूर्ण, अपूर्ण आणि प्रलंबित पेमेंट')}
          centerLabel={tr('Total Apps', 'एकूण अर्ज')}
          centerValue={String(applications.length)}
          segments={[
            { label: tr('Completed', 'पूर्ण'), value: completed, color: '#10B981' },
            { label: tr('Incomplete / Active', 'अपूर्ण / सुरू'), value: incomplete, color: '#F97316' },
            { label: tr('Pending Payments', 'प्रलंबित पेमेंट'), value: pendingPayCount, color: '#F59E0B' },
          ]}
        />
      </div>
    </div>
  );
};

/* ============================================================================
 * 9. SETTINGS, BACKUP & AUDIT LOGS
 * ========================================================================== */
interface AdminSettingsLogsTabProps {
  auditLogs: AuditLogItem[];
  exportPayload: Record<string, unknown>;
  staff?: CustomerProfile[];
  settings?: BusinessSettings | null;
  savingSettings?: boolean;
  onSaveSettings?: (s: BusinessSettings) => Promise<void>;
  onOpenStaff?: () => void;
}

export const AdminSettingsLogsTab: React.FC<AdminSettingsLogsTabProps> = ({
  auditLogs,
  exportPayload,
  staff = [],
  settings,
  savingSettings = false,
  onSaveSettings,
  onOpenStaff,
}) => {
  const { tr } = useLanguage();
  const [logQuery, setLogQuery] = useState('');

  // Quick editable contact & logo settings right in Settings screen
  const [phone, setPhone] = useState(normalizeSupportPhone(settings?.support_phone));
  const [whatsapp, setWhatsapp] = useState(
    normalizeSupportWhatsapp(settings?.support_whatsapp || settings?.support_phone)
  );
  const [address, setAddress] = useState(settings?.office_address || '');
  const [logoUrl, setLogoUrl] = useState(settings?.logo_url || '');
  const [androidApkUrl, setAndroidApkUrl] = useState(settings?.android_apk_url || '');
  const [androidApkVersion, setAndroidApkVersion] = useState(settings?.android_apk_version || '1.0.0');

  const resolveActorName = (actorId?: string | null) => {
    if (!actorId) return tr('System', 'प्रणाली', 'सिस्टम');
    if (actorId === 'demo-admin-001' || actorId.includes('admin')) return tr('Super Admin', 'सुपर अॅडमिन', 'सुपर एडमिन');
    const st = staff.find((s) => s.id === actorId);
    if (st) return `${st.full_name} (${st.staff_code || 'STF'})`;
    return actorId;
  };

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (!q) return true;
      const actor = resolveActorName(log.actor_id).toLowerCase();
      const reason = String(log.metadata?.reason ?? '').toLowerCase();
      return (
        log.action.toLowerCase().includes(q) ||
        (log.entity_type ?? '').toLowerCase().includes(q) ||
        (log.entity_id ?? '').toLowerCase().includes(q) ||
        actor.includes(q) ||
        reason.includes(q)
      );
    });
  }, [auditLogs, logQuery, staff]);

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `venus-one-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Business Contact, WhatsApp, Address & Logo Quick Settings */}
      {onSaveSettings && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const normalizedPhone = normalizeSupportPhone(phone);
            const normalizedWa = normalizeSupportWhatsapp(whatsapp || normalizedPhone);
            await onSaveSettings({
              ...(settings ?? {}),
              support_phone: normalizedPhone,
              support_whatsapp: normalizedWa,
              office_address: address,
              logo_url: logoUrl || undefined,
              android_apk_url: androidApkUrl.trim() || undefined,
              android_apk_version: androidApkVersion.trim() || '1.0.0',
            });
          }}
          className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1E3D]">
                {tr('Business Settings & Staff Access', 'व्यवसाय सेटिंग्ज व स्टाफ खाती', 'व्यवसाय सेटिंग्स और स्टाफ')}
              </h2>
              <p className="text-xs text-slate-500">
                {tr('Manage contact number, WhatsApp, address, logo, and staff roles.', 'संपर्क क्रमांक, व्हॉट्सअॅप, पत्ता, लोगो व स्टाफ व्यवस्थापित करा.')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {onOpenStaff && (
                <button
                  type="button"
                  onClick={onOpenStaff}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-[#0B1E3D] cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-[#F97316]" />
                  <span>{tr('Staff Accounts & Roles', 'स्टाफ खाती व भूमिका', 'स्टाफ खाते व भूमिकाएं')} ({staff.length})</span>
                </button>
              )}
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-sm font-bold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? tr('Saving...', 'जतन होत आहे...') : tr('Save Contact & Logo', 'सेटिंग्ज जतन करा', 'सेटिंग्स सहेजें')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('Business Phone', 'फोन क्रमांक', 'फ़ोन नंबर')}</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">{tr('WhatsApp Number', 'व्हॉट्सअॅप क्रमांक', 'व्हाट्सएप नंबर')}</label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">Office Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                Customer Mobile APK Link (venus-one.apk)
              </label>
              <input
                type="url"
                value={androidApkUrl}
                onChange={(e) => setAndroidApkUrl(e.target.value)}
                placeholder="https://.../venus-one.apk"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1E3D] mb-1">
                Mobile APK Version
              </label>
              <input
                type="text"
                value={androidApkVersion}
                onChange={(e) => setAndroidApkVersion(e.target.value)}
                placeholder="1.0.0"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-1 overflow-hidden">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo preview" className="max-h-full max-w-full object-contain" />
              ) : (
                <VenusLogoImage className="h-9 w-auto" />
              )}
            </div>
            <label className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-[#0B1E3D] cursor-pointer hover:bg-orange-50">
              <UploadCloud className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Change Business Logo', 'लोगो बदला', 'व्यवसाय लोगो बदलें')}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') setLogoUrl(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
                className="sr-only"
              />
            </label>
          </div>
        </form>
      )}

      <div className="rounded-2xl bg-white p-5 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Security Policy & Data Backup', 'सुरक्षा धोरण व डेटा बॅकअप', 'सुरक्षा नीति व डेटा बैकअप')}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'All sensitive mutations (suspensions, refunds, rejections, deletions, settings) are logged below.',
              'सर्व महत्त्वाचे बदल (निलंबन, परतावा, नाकारणे, हटवणे, सेटिंग्ज) खाली नोंदवले आहेत.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadBackup}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white px-4 py-2 text-sm font-bold cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#F97316]" />
          <span>{tr('Download JSON Backup', 'JSON बॅकअप डाउनलोड करा', 'JSON बैकअप डाउनलोड')}</span>
        </button>
      </div>

      {/* Audit Log Viewer */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#0B1E3D]">
            {tr('Audit Log (Who Changed What & When)', 'ऑडिट लॉग (कोणी काय व केव्हा बदलले)', 'ऑडिट लॉग (किसने क्या और कब बदला)')} ({filteredLogs.length})
          </h3>
          <div className="relative min-w-[220px] max-w-xs flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={logQuery}
              onChange={(e) => setLogQuery(e.target.value)}
              placeholder={tr('Search action, actor, reason...', 'कृती, व्यक्ती किंवा कारण शोधा...', 'कार्रवाई, व्यक्ति या कारण खोजें...')}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-base"
            />
          </div>
        </div>
        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 sticky top-0">
              <tr>
                <th className="p-3.5 font-bold">{tr('Who', 'कोणी', 'किसने')}</th>
                <th className="p-3.5 font-bold">{tr('What Changed', 'काय बदलले', 'क्या बदला')}</th>
                <th className="p-3.5 font-bold">{tr('Target', 'नोंद', 'लक्ष्य')}</th>
                <th className="p-3.5 font-bold text-right">{tr('When', 'केव्हा', 'कब')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-500">
                    {tr('No matching audit log entries found.', 'कोणत्याही ऑडिट नोंदी सापडल्या नाहीत.')}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 font-semibold text-[#0B1E3D]">
                      {resolveActorName(log.actor_id)}
                    </td>
                    <td className="p-3.5">
                      <p className="font-mono text-xs font-bold text-[#0B1E3D]">{log.action}</p>
                      {typeof log.metadata?.reason === 'string' && log.metadata.reason && (
                        <p className="text-xs text-slate-600 mt-0.5">
                          {tr('Reason:', 'कारण:', 'कारण:')} {log.metadata.reason}
                        </p>
                      )}
                    </td>
                    <td className="p-3.5 text-xs text-slate-600">
                      {log.entity_type || 'system'} · {log.entity_id || '—'}
                    </td>
                    <td className="p-3.5 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
