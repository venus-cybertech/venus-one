import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Download,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { callEdgeFunction, getSupabaseClient } from '../services/supabaseClient';
import type { PaymentRecord } from '../types/database';
import { StatusBadge } from './StatusBadge';

interface MyPaymentsPageProps {
  payments: PaymentRecord[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onPaymentUpdated?: (updated: PaymentRecord) => void;
}

export const MyPaymentsPage: React.FC<MyPaymentsPageProps> = ({
  payments,
  loading,
  error,
  onRetry,
  onPaymentUpdated,
}) => {
  const { isDemoMode, session, profile } = useAuth();
  const { tr, trStatus } = useLanguage();

  const [payingRecord, setPayingRecord] = useState<PaymentRecord | null>(null);
  const [upiRefInput, setUpiRefInput] = useState('');
  const [paymentMode, setPaymentMode] = useState<'upi' | 'online'>('upi');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [paySuccess, setPaySuccess] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<PaymentRecord | null>(null);

  const getBalanceDue = (pay: PaymentRecord): number => {
    if (typeof pay.balance_due === 'number') {
      return Math.max(0, pay.balance_due);
    }
    return Math.max(0, (pay.service_fee || 0) - (pay.amount_paid || 0));
  };

  const totalDue = useMemo(
    () =>
      payments.reduce((sum, p) => {
        if (p.payment_status === 'paid' || p.payment_status === 'refunded') return sum;
        return sum + getBalanceDue(p);
      }, 0),
    [payments]
  );

  const handleOpenPayModal = (pay: PaymentRecord) => {
    setPayingRecord(pay);
    setUpiRefInput('');
    setPaymentMode('upi');
    setPayError(null);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;
    setPayError(null);

    const ref = upiRefInput.trim();
    if (ref.length < 6) {
      setPayError(
        tr(
          'Please enter a valid UPI / transaction reference (at least 6 characters).',
          'कृपया वैध UPI / व्यवहार संदर्भ क्रमांक टाका (किमान ६ अक्षरे).',
          'कृपया वैध UPI / लेनदेन संदर्भ संख्या दर्ज करें (कम से कम 6 अक्षर)।'
        )
      );
      return;
    }

    const dueAmount = getBalanceDue(payingRecord);

    if (isDemoMode) {
      const updated: PaymentRecord = {
        ...payingRecord,
        amount_paid: payingRecord.service_fee,
        balance_due: 0,
        payment_status: 'paid',
        transaction_reference: ref,
        payment_method: paymentMode === 'upi' ? 'UPI Payment' : 'Online Payment',
        paid_at: new Date().toISOString(),
      };
      onPaymentUpdated?.(updated);
      setPayingRecord(null);
      setPaySuccess(
        tr(
          `Payment confirmed for ${payingRecord.service_name || 'your request'}. Receipt is ready below.`,
          `${payingRecord.service_name || 'अर्जासाठी'} पेमेंट नोंदवले गेले. खाली पावती पहा.`,
          `${payingRecord.service_name || 'आवेदन'} का भुगतान दर्ज हो गया। नीचे रसीद देखें।`
        )
      );
      return;
    }

    setSubmittingPayment(true);
    try {
      let updatedRecord: PaymentRecord | null = null;
      if (session?.accessToken) {
        const res = await callEdgeFunction<{ payment?: PaymentRecord }>(
          'customer-submit-payment',
          {
            payment_id: payingRecord.id,
            application_id: payingRecord.application_id,
            transaction_reference: ref,
            payment_method: paymentMode === 'upi' ? 'UPI Payment' : 'Online Payment',
            amount_paid: payingRecord.service_fee,
          },
          session.accessToken
        );
        if (!res.error && res.data?.payment) {
          updatedRecord = res.data.payment;
        } else if (res.status !== 0 && res.status !== 404 && res.error) {
          setPayError(res.error);
          return;
        }
      }

      if (!updatedRecord) {
        const supabase = getSupabaseClient();
        if (!supabase) {
          setPayError(
            tr(
              'Unable to connect to payment service.',
              'पेमेंट सेवेशी संपर्क होऊ शकला नाही.',
              'भुगतान सेवा से संपर्क नहीं हो सका।'
            )
          );
          return;
        }

        const { data, error: dbErr } = await supabase
          .from('payment_transactions')
          .update({
            transaction_reference: ref,
            payment_method: paymentMode === 'upi' ? 'UPI Payment' : 'Online Payment',
            amount_paid: (payingRecord.amount_paid || 0) + dueAmount,
            balance_due: 0,
            payment_status: 'paid',
            paid_at: new Date().toISOString(),
          })
          .eq('id', payingRecord.id)
          .select('*')
          .maybeSingle();

        if (dbErr || !data) {
          setPayError(
            dbErr?.message ||
              tr(
                'Could not record payment right now. Please try at center or WhatsApp the reference.',
                'पेमेंट नोंदवता आले नाही. कृपया संदर्भ क्रमांक व्हॉट्सॲप करा किंवा केंद्रावर भरा.',
                'अभी भुगतान दर्ज नहीं हो सका। कृपया केंद्र पर जमा करें या संदर्भ व्हाट्सएप करें।'
              )
          );
          return;
        }
        updatedRecord = {
          ...payingRecord,
          ...(data as Partial<PaymentRecord>),
        };
      }

      onPaymentUpdated?.(updatedRecord);
      setPayingRecord(null);
      setPaySuccess(
        tr(
          'Payment details submitted! You can download your receipt below.',
          'पेमेंट तपशील नोंदवले! आपण खालील पावती डाउनलोड करू शकता.',
          'भुगतान विवरण सहेजे गए! आप नीचे अपनी रसीद डाउनलोड कर सकते हैं।'
        )
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleDownloadReceipt = (pay: PaymentRecord) => {
    const due = getBalanceDue(pay);
    const lines = [
      'VENUS PUBLIC SERVISES — PAYMENT RECEIPT',
      '=======================================',
      `Receipt Ref        : ${pay.transaction_reference || pay.id}`,
      `Application No.    : ${pay.application_number || pay.application_id}`,
      `Service Name       : ${pay.service_name || 'Venus Service'}`,
      `Customer           : ${profile?.full_name || 'Customer'}`,
      `Date               : ${new Date(pay.paid_at || pay.created_at).toLocaleString('en-IN')}`,
      `Service Fee        : Rs. ${(pay.service_fee || 0).toLocaleString('en-IN')}`,
      `Amount Paid        : Rs. ${(pay.amount_paid || 0).toLocaleString('en-IN')}`,
      `Balance Due        : Rs. ${due.toLocaleString('en-IN')}`,
      `Status             : ${pay.payment_status.toUpperCase()}`,
      pay.payment_method ? `Payment Mode       : ${pay.payment_method}` : '',
      '',
      `Support Phone: ${APP_CONFIG.support.phone}`,
      `Office: ${APP_CONFIG.office.addressLine}`,
    ].filter(Boolean);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${pay.application_number || pay.id}-receipt.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#0B1E3D]">
          {tr('Payments & Receipts', 'पेमेंट आणि पावत्या', 'भुगतान और रसीदें')}
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          {tr(
            'View amount due, pay service fees, and download receipts.',
            'बाकी रक्कम पहा, सेवा शुल्क भरा आणि पावत्या डाउनलोड करा.',
            'बकाया राशि देखें, सेवा शुल्क भरें और रसीदें डाउनलोड करें।'
          )}
        </p>
      </div>

      {/* Total Amount Due Summary */}
      <div className="rounded-2xl bg-white border border-orange-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
            {tr('Total Amount Due', 'एकूण देय रक्कम', 'कुल बकाया राशि')}
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-[#0B1E3D] tabular-nums mt-0.5">
            ₹{totalDue.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="text-xs sm:text-sm text-slate-600 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0" />
          <span>
            {tr(
              'Instant receipt available after every payment.',
              'प्रत्येक पेमेंटनंतर लगेच पावती उपलब्ध होते.',
              'हर भुगतान के बाद तुरंत रसीद उपलब्ध होती है।'
            )}
          </span>
        </div>
      </div>

      {paySuccess && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{paySuccess}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{tr('Retry', 'पुन्हा प्रयत्न करा', 'पुनः प्रयास करें')}</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-100 animate-pulse" />
          ))}
        </div>
      ) : payments.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center">
          <p className="text-base font-semibold text-[#0B1E3D]">
            {tr('No payment records found', 'कोणतीही पेमेंट नोंद आढळली नाही', 'कोई भुगतान रिकॉर्ड नहीं मिला')}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Your service fees and receipts will appear here.',
              'आपल्या सेवा शुल्काची माहिती आणि पावत्या येथे दिसतील.',
              'आपके सेवा शुल्क और रसीदें यहाँ दिखाई देंगी।'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {payments.map((pay) => {
            const due = getBalanceDue(pay);
            const canPay = pay.payment_status !== 'paid' && pay.payment_status !== 'refunded' && due > 0;

            return (
              <div
                key={pay.id}
                className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-semibold text-[#0B1E3D]">
                        {pay.application_number || pay.application_id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(pay.created_at).toLocaleDateString('en-IN')}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0B1E3D] truncate">
                      {pay.service_name || tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')}
                    </h3>
                    <div className="pt-0.5 flex flex-wrap items-center gap-2">
                      <StatusBadge status={pay.payment_status} size="sm" />
                      {pay.transaction_reference && (
                        <span className="text-xs text-slate-500 font-mono">
                          {pay.transaction_reference}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:items-end justify-between gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                  <div className="flex items-baseline sm:flex-col sm:items-end justify-between gap-2">
                    <p className="text-xs text-slate-500 tabular-nums">
                      {tr('Total Fee:', 'एकूण शुल्क:', 'कुल शुल्क:')}{' '}
                      <strong>₹{pay.service_fee.toLocaleString('en-IN')}</strong> ·{' '}
                      {tr('Paid:', 'भरले:', 'भुगतान:')} ₹{pay.amount_paid.toLocaleString('en-IN')}
                    </p>
                    {due > 0 && (
                      <p className="text-base font-extrabold text-[#F97316] tabular-nums">
                        {tr('Due:', 'बाकी:', 'बकाया:')} ₹{due.toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canPay && (
                      <button
                        type="button"
                        onClick={() => handleOpenPayModal(pay)}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>{tr('Pay Now', 'आता भरा', 'अभी भरें')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setReceiptModal(pay)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#0B1E3D] hover:border-[#F97316] cursor-pointer"
                    >
                      <Receipt className="w-4 h-4 text-[#F97316]" />
                      <span>{tr('Receipt', 'पावती', 'रसीद')}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pay Due Balance Modal */}
      {payingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
                  {payingRecord.application_number || payingRecord.application_id}
                </p>
                <h3 id="pay-modal-title" className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Pay Amount Due', 'बाकी रक्कम भरा', 'बकाया राशि भरें')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayingRecord(null)}
                aria-label={tr('Close', 'बंद करा', 'बंद करें')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-[#0B1E3D]">
                {payingRecord.service_name || tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')}
              </span>
              <span className="text-xl font-extrabold text-[#F97316] tabular-nums">
                ₹{getBalanceDue(payingRecord).toLocaleString('en-IN')}
              </span>
            </div>

            {payError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{payError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPayment} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode('upi')}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer ${
                    paymentMode === 'upi'
                      ? 'border-[#F97316] bg-orange-50 text-[#EA580C]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {tr('UPI Transfer', 'UPI पेमेंट', 'UPI भुगतान')}
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('online')}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer ${
                    paymentMode === 'online'
                      ? 'border-[#F97316] bg-orange-50 text-[#EA580C]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {tr('Card / Online', 'कार्ड / ऑनलाइन', 'कार्ड / ऑनलाइन')}
                </button>
              </div>

              <div>
                <label
                  htmlFor="pay-upi-ref"
                  className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                >
                  {tr(
                    'Transaction / UPI Reference No.',
                    'व्यवहार / UPI संदर्भ क्रमांक',
                    'लेनदेन / UPI संदर्भ संख्या'
                  )}
                </label>
                <input
                  id="pay-upi-ref"
                  type="text"
                  value={upiRefInput}
                  onChange={(e) => {
                    setUpiRefInput(e.target.value);
                    setPayError(null);
                  }}
                  placeholder={tr('e.g. UPI4289103847', 'उदा. UPI4289103847', 'जैसे UPI4289103847')}
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2 text-base font-mono text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                  required
                />
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPayingRecord(null)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Cancel', 'रद्द करा', 'रद्द करें')}
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {submittingPayment
                    ? tr('Confirming...', 'पुष्टी होत आहे...', 'पुष्टि हो रही है...')
                    : tr('Confirm Payment', 'पेमेंट पूर्ण करा', 'भुगतान की पुष्टि करें')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable / Downloadable Receipt Modal */}
      {receiptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-receipt-title"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
                  Venus Public Servises
                </p>
                <h3 id="payment-receipt-title" className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Payment Receipt', 'पेमेंट पावती', 'भुगतान रसीद')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                aria-label={tr('Close receipt', 'पावती बंद करा', 'रसीद बंद करें')}
                className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-sm">
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Application No.', 'अर्ज क्र.', 'आवेदन संख्या')}</span>
                  <span className="font-mono font-bold text-[#0B1E3D]">
                    {receiptModal.application_number || receiptModal.application_id}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Service', 'सेवा', 'सेवा')}</span>
                  <span className="font-bold text-[#0B1E3D] text-right">
                    {receiptModal.service_name || tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Date', 'दिनांक', 'तिथि')}</span>
                  <span className="font-semibold text-[#0B1E3D] tabular-nums">
                    {new Date(receiptModal.paid_at || receiptModal.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')}</span>
                  <span className="font-bold text-[#0B1E3D] tabular-nums">
                    ₹{receiptModal.service_fee.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Amount Paid', 'भरलेली रक्कम', 'भुगतान राशि')}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    ₹{receiptModal.amount_paid.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Status', 'स्थिती', 'स्थिति')}</span>
                  <span className="font-bold text-[#0B1E3D]">{trStatus(receiptModal.payment_status)}</span>
                </div>
                {receiptModal.transaction_reference && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{tr('Ref No.', 'संदर्भ क्र.', 'संदर्भ क्र.')}</span>
                    <span className="font-mono font-bold text-[#0B1E3D]">
                      {receiptModal.transaction_reference}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                {APP_CONFIG.office.centerName} · {APP_CONFIG.support.phone}
              </p>
            </div>

            <div className="p-4 sm:px-5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadReceipt(receiptModal)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{tr('Download Receipt', 'पावती डाउनलोड करा', 'रसीद डाउनलोड करें')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{tr('Print', 'प्रिंट करा', 'प्रिंट करें')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
