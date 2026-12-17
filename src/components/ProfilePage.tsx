import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Headphones,
  History,
  KeyRound,
  LogOut,
  Mail,
  Shield,
  Smartphone,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getMembershipDaysRemaining,
  isMembershipCurrentlyActive,
} from '../services/membershipService';
import { callEdgeFunction, getSupabaseClient } from '../services/supabaseClient';
import { updateCustomerProfile } from '../services/supabaseRepository';
import type {
  ApplicationDocument,
  CustomerApplication,
  CustomerMembershipState,
  NotificationItem,
  PaymentRecord,
} from '../types/database';
import { HorizontalDragScroll } from './HorizontalDragScroll';
import { LanguageToggle } from './LanguageToggle';
import { MembershipWalletPanel } from './MembershipWalletPanel';
import { MobileAppDownload } from './MobileAppDownload';
import { MyDocumentsPage } from './MyDocumentsPage';
import { MyPaymentsPage } from './MyPaymentsPage';

export type ProfileTab =
  | 'overview'
  | 'membership'
  | 'activity'
  | 'documents'
  | 'payments'
  | 'notifications_support';

interface ProfilePageProps {
  applications: CustomerApplication[];
  documents: ApplicationDocument[];
  payments: PaymentRecord[];
  notifications: NotificationItem[];
  membershipState: CustomerMembershipState | null;
  loading: boolean;
  error: string | null;
  initialTab?: ProfileTab;
  onRetry: () => void;
  onRefreshMembership: () => void;
  onDemoMembershipRequest?: (payload: {
    payment_mode: 'online' | 'upi' | 'cash';
    upi_reference?: string;
    notes?: string;
  }) => void;
  onMarkNotificationRead: (id: string) => void;
  onOpenApplicationInTrack: (app: CustomerApplication) => void;
  onDocumentAdded?: (doc: ApplicationDocument) => void;
  onDocumentRemoved?: (docId: string) => void;
  onOpenLegal: (doc: 'terms' | 'privacy') => void;
  onOpenSupport: () => void;
  onPaymentUpdated?: (updated: PaymentRecord) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  applications,
  documents,
  payments,
  notifications,
  membershipState,
  loading,
  error,
  initialTab = 'overview',
  onRetry,
  onRefreshMembership,
  onDemoMembershipRequest,
  onMarkNotificationRead,
  onOpenApplicationInTrack,
  onDocumentAdded,
  onDocumentRemoved,
  onOpenLegal,
  onOpenSupport,
  onPaymentUpdated,
}) => {
  const { profile, session, isDemoMode, logout, updateLocalProfile } = useAuth();
  const { tr, trStatus, trStage } = useLanguage();
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [city, setCity] = useState(profile?.city || '');
  const [stateVal, setStateVal] = useState(profile?.state || '');
  const [pincode, setPincode] = useState(profile?.pincode || '');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showPinFields, setShowPinFields] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const profileTabs: Array<{
    id: ProfileTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: tr('Account & Settings', 'खाते आणि सेटिंग्ज', 'खाता और सेटिंग्स'), icon: User },
    { id: 'membership', label: tr('Membership & Wallet', 'सदस्यत्व आणि वॉलेट', 'सदस्यता और वॉलेट'), icon: Wallet },
    { id: 'activity', label: tr('Activity History', 'कार्यांचा इतिहास', 'गतिविधि इतिहास'), icon: History },
    { id: 'documents', label: tr('Uploaded Documents', 'अपलोड कागदपत्रे', 'अपलोड दस्तावेज'), icon: FileCheck2 },
    { id: 'payments', label: tr('Payments & Receipts', 'पेमेंट व पावत्या', 'भुगतान व रसीदें'), icon: CreditCard },
    { id: 'notifications_support', label: tr('Notifications & Support', 'सूचना व मदत', 'सूचनाएं व सहायता'), icon: Bell },
  ];

  const hasActiveMembership = isMembershipCurrentlyActive(membershipState?.activeMembership);
  const membershipDaysLeft = getMembershipDaysRemaining(membershipState?.activeMembership);
  const walletBalance = Number(membershipState?.wallet?.token_balance ?? 0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setEmail(profile?.email || '');
    setAddress(profile?.address || '');
    setCity(profile?.city || '');
    setStateVal(profile?.state || '');
    setPincode(profile?.pincode || '');
  }, [profile]);

  const total = applications.length;
  const completed = applications.filter((a) => a.status === 'completed').length;
  const inProgress = applications.filter((a) => a.status === 'in_progress').length;
  const actionRequired = applications.filter(
    (a) => a.status === 'action_required' || a.status === 'pending'
  ).length;
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const activityTimeline = useMemo(() => {
    type TimelineItem = {
      id: string;
      timestamp: string;
      category: string;
      title: string;
      subtitle: string;
      status: string;
      appRef?: CustomerApplication;
    };

    const items: TimelineItem[] = [];

    for (const app of applications) {
      items.push({
        id: `act-app-${app.id}`,
        timestamp: app.updated_at || app.submitted_at,
        category: tr('Application', 'अर्ज', 'आवेदन'),
        title: `${app.service_name || tr('Service Application', 'सेवा अर्ज', 'सेवा आवेदन')} (${app.application_number})`,
        subtitle:
          app.applying_for === 'someone_else'
            ? `${tr('Submitted for', 'अर्ज कोणासाठी:', 'किसके लिए:')} ${app.applicant_relationship || tr('Other', 'इतर', 'अन्य')} · ${tr('Stage:', 'टप्पा:', 'चरण:')} ${trStage(app.processing_stage)}`
            : `${tr('Submitted for Self', 'स्वतःसाठी अर्ज', 'स्वयं के लिए आवेदन')} · ${tr('Stage:', 'टप्पा:', 'चरण:')} ${trStage(app.processing_stage)}`,
        status: trStatus(app.status),
        appRef: app,
      });
    }

    for (const doc of documents) {
      items.push({
        id: `act-doc-${doc.id}`,
        timestamp: doc.uploaded_at,
        category: tr('Document', 'कागदपत्र', 'दस्तावेज'),
        title: `${tr('Uploaded', 'अपलोड केले:', 'अपलोड किया गया:')} ${doc.document_name}`,
        subtitle: doc.application_number
          ? `${tr('Linked to', 'अर्ज क्र.', 'आवेदन क्र.')} ${doc.application_number}${doc.service_name ? ` · ${doc.service_name}` : ''}`
          : tr('KYC / Application attachment', 'KYC / अर्ज कागदपत्र', 'KYC / आवेदन दस्तावेज'),
        status: trStatus(doc.verification_status),
      });
    }

    for (const pay of payments) {
      items.push({
        id: `act-pay-${pay.id}`,
        timestamp: pay.paid_at || pay.created_at,
        category: tr('Payment', 'पेमेंट', 'भुगतान'),
        title: `${pay.service_name || tr('Service Fee', 'सेवा शुल्क', 'सेवा शुल्क')} — ₹${pay.service_fee.toLocaleString('en-IN')}`,
        subtitle:
          pay.transaction_reference ||
          (pay.payment_preference === 'pay_now'
            ? tr('Pay Now (Online)', 'आता भरा (ऑनलाइन)', 'अभी भुगतान करें (ऑनलाइन)')
            : tr('Pay Later (Cash / Offline)', 'नंतर भरा (रोख / ऑफलाइन)', 'बाद में भुगतान करें (नकद / काउंटर)')),
        status: trStatus(pay.payment_status),
      });
    }

    return items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [applications, documents, payments, tr, trStage, trStatus]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);

    if (fullName.trim().length < 2) {
      setSaveError(
        tr(
          'Full name must be at least 2 characters.',
          'पूर्ण नाव किमान २ अक्षरांचे असावे.',
          'पूरा नाम कम से कम 2 अक्षरों का होना चाहिए।'
        )
      );
      return;
    }

    if (isDemoMode) {
      if (profile) {
        updateLocalProfile({
          ...profile,
          full_name: fullName.trim(),
          email: email.trim() || null,
          address: address.trim() || null,
          city: city.trim() || null,
          state: stateVal.trim() || null,
          pincode: pincode.trim() || null,
        });
      }
      setEditing(false);
      setSaveMessage(
        tr(
          'Demo profile updated locally.',
          'डेमो प्रोफाइल स्थानिक पातळीवर अद्यतनित केले.',
          'डेमो प्रोफाइल स्थानीय रूप से अपडेट हो गया।'
        )
      );
      return;
    }

    if (!profile?.id) return;
    setSaving(true);
    try {
      const res = await updateCustomerProfile(profile.id, {
        full_name: fullName,
        email: email || null,
        address: address || null,
        city: city || null,
        state: stateVal || null,
        pincode: pincode || null,
      });
      if (res.error || !res.data) {
        setSaveError(
          res.error ??
            tr(
              'Could not update profile.',
              'प्रोफाइल अद्यतनित करता आले नाही.',
              'प्रोफाइल अपडेट नहीं हो सका।'
            )
        );
        return;
      }
      updateLocalProfile(res.data);
      setEditing(false);
      setSaveMessage(
        tr(
          'Profile updated successfully.',
          'प्रोफाइल यशस्वीरित्या अद्यतनित झाले.',
          'प्रोफाइल सफलतापूर्वक अपडेट हो गया।'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setSaveMessage(null);

    if (!/^\d{6}$/.test(currentPin)) {
      setPinError(
        tr(
          'Please enter your current 6-digit PIN.',
          'कृपया आपला सध्याचा ६ अंकी पिन टाका.',
          'कृपया अपना वर्तमान 6 अंकों का पिन दर्ज करें।'
        )
      );
      return;
    }
    if (!/^\d{6}$/.test(newPin)) {
      setPinError(
        tr(
          'New PIN must be exactly 6 digits.',
          'नवीन पिन नेमका ६ अंकी असावा.',
          'नया पिन ठीक 6 अंकों का होना चाहिए।'
        )
      );
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError(
        tr(
          'New PIN and Confirm PIN do not match.',
          'नवीन पिन आणि पुष्टी पिन जुळत नाहीत.',
          'नया पिन और पुष्टि पिन मेल नहीं खाते।'
        )
      );
      return;
    }
    if (newPin === currentPin) {
      setPinError(
        tr(
          'Please choose a different PIN from your current PIN.',
          'कृपया सध्याच्या पिनपेक्षा वेगळा पिन निवडा.',
          'कृपया वर्तमान पिन से अलग नया पिन चुनें।'
        )
      );
      return;
    }

    if (isDemoMode) {
      setPinModalOpen(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setSaveMessage(
        tr(
          'Your 6-digit PIN has been updated in Demo Mode.',
          'डेमो मोडमध्ये आपला ६ अंकी पिन बदलला आहे.',
          'डेमो मोड में आपका 6 अंकों का पिन अपडेट हो गया है।'
        )
      );
      return;
    }

    setSavingPin(true);
    try {
      if (session?.accessToken) {
        const res = await callEdgeFunction<{ message?: string }>(
          'auth-change-pin',
          { current_pin: currentPin, new_pin: newPin },
          session.accessToken
        );
        if (!res.error && res.data) {
          setPinModalOpen(false);
          setCurrentPin('');
          setNewPin('');
          setConfirmNewPin('');
          setSaveMessage(
            res.data.message ||
              tr('PIN changed successfully.', 'पिन यशस्वीरित्या बदलला.', 'पिन सफलतापूर्वक बदल गया।')
          );
          return;
        }
        if (res.status !== 0 && res.status !== 404 && res.error) {
          setPinError(res.error);
          return;
        }
      }

      const supabase = getSupabaseClient();
      const digits = (profile?.mobile ?? '').replace(/\D/g, '').slice(-10);
      if (!supabase || digits.length !== 10) {
        setPinError(
          tr(
            'Unable to verify current session for PIN change.',
            'पिन बदलण्यासाठी खाते पडताळणी होऊ शकली नाही.',
            'पिन बदलने के लिए खाता सत्यापन नहीं हो सका।'
          )
        );
        return;
      }

      const encoder = new TextEncoder();
      const derive = async (p: string) => {
        const buf = await crypto.subtle.digest('SHA-256', encoder.encode(`venus-one-auth:${digits}:${p}`));
        const hex = Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return `V1#${hex.slice(0, 28)}`;
      };

      const oldPwd = await derive(currentPin);
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: `customer.${digits}@venusone.internal`,
        password: oldPwd,
      });
      if (verifyErr) {
        setPinError(
          tr(
            'Current PIN is incorrect.',
            'सध्याचा पिन चुकीचा आहे.',
            'वर्तमान पिन गलत है।'
          )
        );
        return;
      }

      const nextPwd = await derive(newPin);
      const { error: updateErr } = await supabase.auth.updateUser({ password: nextPwd });
      if (updateErr) {
        setPinError(updateErr.message);
        return;
      }

      setPinModalOpen(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      setSaveMessage(
        tr('PIN updated successfully.', 'पिन यशस्वीरित्या अद्यतनित केला.', 'पिन सफलतापूर्वक अपडेट हो गया।')
      );
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-[#0B1E3D] text-white overflow-hidden shadow-[0_10px_28px_rgba(11,30,61,0.16)]">
        <div className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[#F97316] text-white flex items-center justify-center text-2xl font-extrabold border-2 border-white/80 shrink-0">
              {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : 'V'}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold truncate">
                  {profile?.full_name || tr('Customer', 'ग्राहक', 'ग्राहक')}
                </h1>
                {profile?.customer_code && (
                  <span className="text-[11px] font-mono font-semibold text-orange-200 bg-white/10 px-2.5 py-0.5 rounded-lg">
                    {profile.customer_code}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-300 flex items-center gap-1.5 mt-1 tabular-nums">
                <Smartphone className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>{profile?.mobile}</span>
              </p>
              {profile?.email && (
                <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5 truncate">
                  <Mail className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span className="truncate">{profile.email}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>{tr('Edit Profile', 'प्रोफाइल संपादित करा', 'प्रोफाइल संपादित करें')}</span>
          </button>
        </div>

        <div className="bg-white text-[#0B1E3D] px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-100">
          <div>
            <p className="text-lg font-extrabold tabular-nums">{total}</p>
            <p className="text-xs text-slate-500">{tr('Total Applications', 'एकूण अर्ज', 'कुल आवेदन')}</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-emerald-700 tabular-nums">{completed}</p>
            <p className="text-xs text-slate-500">{tr('Completed', 'पूर्ण झाले', 'पूर्ण हुए')}</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-blue-700 tabular-nums">{inProgress}</p>
            <p className="text-xs text-slate-500">{tr('In Progress', 'प्रक्रियेत', 'प्रक्रिया में')}</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-[#F97316] tabular-nums">{actionRequired}</p>
            <p className="text-xs text-slate-500">{tr('Pending / Action', 'प्रलंबित / कृती', 'लंबित / कार्रवाई')}</p>
          </div>
        </div>
      </section>

      {/* Compact Annual Membership & Token Wallet Status Strip */}
      <button
        type="button"
        onClick={() => setActiveTab('membership')}
        className="w-full rounded-2xl bg-white border border-orange-200/80 p-4 shadow-[0_2px_12px_rgba(11,30,61,0.05)] flex flex-wrap items-center justify-between gap-3 text-left hover:border-[#F97316] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0B1E3D]">
              {hasActiveMembership
                ? tr(
                    'VENUS ONE Annual Member · 10% Extra Discount Active',
                    'व्हीनस वन वार्षिक सदस्य · १०% अतिरिक्त सवलत सक्रिय',
                    'वीनस वन वार्षिक सदस्य · 10% अतिरिक्त छूट सक्रिय'
                  )
                : tr(
                    'VENUS ONE Annual Membership (₹999 / 365 Days)',
                    'व्हीनस वन वार्षिक सदस्यत्व (₹९९९ / ३६५ दिवस)',
                    'वीनस वन वार्षिक सदस्यता (₹999 / 365 दिन)'
                  )}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {hasActiveMembership
                ? `${membershipDaysLeft} ${tr('days remaining', 'दिवस शिल्लक', 'दिन शेष')} · ${tr('Priority Support', 'प्राधान्य मदत', 'प्राथमिकता सहायता')}`
                : tr(
                    'Unlock ₹999 Token Wallet + 10% service charge discount on verified payment',
                    'पडताळलेल्या पेमेंटनंतर ₹९९९ टोकन वॉलेट + १०% सेवा शुल्क सवलत मिळवा',
                    'सत्यापित भुगतान के बाद ₹999 टोकन वॉलेट + 10% सेवा शुल्क छूट पाएं'
                  )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p className="text-[10px] uppercase font-semibold text-slate-400">
              {tr('Token Balance', 'टोकन शिल्लक', 'टोकन बैलेंस')}
            </p>
            <p className="text-base font-extrabold text-[#F97316] tabular-nums">
              ₹{walletBalance.toLocaleString('en-IN')}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>
      </button>

      {saveMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center gap-2 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      <HorizontalDragScroll role="tablist" aria-label={tr('Customer profile sections', 'ग्राहक प्रोफाइल विभाग', 'ग्राहक प्रोफाइल अनुभाग')}>
        {profileTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#F97316] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-[#0B1E3D] hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.id === 'notifications_support' && unreadCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    isActive ? 'bg-white text-[#F97316]' : 'bg-[#F97316] text-white'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </HorizontalDragScroll>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B1E3D]">
                {tr('Personal & Contact Details', 'वैयक्तिक व संपर्क तपशील', 'व्यक्तिगत और संपर्क विवरण')}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs font-semibold text-[#F97316] hover:text-[#EA580C] cursor-pointer"
              >
                {tr('Update Details', 'माहिती अद्यतनित करा', 'विवरण अपडेट करें')}
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-slate-500">{tr('Full Name', 'पूर्ण नाव', 'पूरा नाम')}</dt>
                <dd className="font-bold text-[#0B1E3D] mt-0.5">{profile?.full_name || '—'}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-slate-500">{tr('Registered Mobile', 'नोंदणीकृत मोबाईल', 'पंजीकृत मोबाइल')}</dt>
                <dd className="font-bold text-[#0B1E3D] mt-0.5 tabular-nums">
                  {profile?.mobile || '—'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-slate-500">{tr('Email Address', 'ईमेल पत्ता', 'ईमेल पता')}</dt>
                <dd className="font-bold text-[#0B1E3D] mt-0.5">
                  {profile?.email || tr('Not added yet', 'अद्याप जोडलेला नाही', 'अभी नहीं जोड़ा गया')}
                </dd>
              </div>
            </dl>
          </section>

          <button
            type="button"
            onClick={() => setActiveTab('documents')}
            className="w-full rounded-2xl bg-white p-4 sm:p-5 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] flex items-center justify-between gap-3 text-left hover:border-[#F97316] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0B1E3D]">
                  {tr('Saved Documents', 'जतन केलेली कागदपत्रे')} ({documents.length})
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'Upload, view, or remove documents stored in your profile',
                    'तुमच्या प्रोफाइलमधील कागदपत्रे अपलोड करा, पहा किंवा काढा'
                  )}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F97316] shrink-0">
              <span>{tr('Manage', 'व्यवस्थापन')}</span>
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>

          <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0B1E3D]">
                {tr('Language / भाषा', 'भाषा निवडा / Language')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Switch the app language anytime.',
                  'ॲपची भाषा कधीही बदला.'
                )}
              </p>
            </div>
            <LanguageToggle variant="cards" />
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-[#0B1E3D]">
              {tr('Security, Support & Policies', 'सुरक्षा, मदत व धोरणे', 'सुरक्षा, सहायता और नीतियां')}
            </h2>
            <div className="rounded-2xl bg-white border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => {
                  setPinError(null);
                  setPinModalOpen(true);
                }}
                className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Change 6-Digit PIN', '६-अंकी पिन बदला', '6 अंकों का पिन बदलें')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Update your login security PIN',
                        'आपला लॉगिन सुरक्षा पिन बदला',
                        'अपना लॉगिन सुरक्षा पिन अपडेट करें'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={onOpenSupport}
                className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Headphones className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Help & Support', 'मदत व सहाय्य', 'सहायता व सपोर्ट')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Call Desk, WhatsApp, office map & FAQs',
                        'कॉल डेस्क, व्हॉट्सॲप, कार्यालय नकाशा व प्रश्नोत्तरे',
                        'कॉल डेस्क, व्हाट्सएप, ऑफिस मैप और सामान्य प्रश्न'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Privacy Policy', 'गोपनीयता धोरण', 'गोपनीयता नीति')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'How your identity documents are protected',
                        'आपली कागदपत्रे कशी सुरक्षित ठेवली जातात',
                        'आपके पहचान दस्तावेज कैसे सुरक्षित रखे जाते हैं'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0B1E3D] flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Terms and Conditions', 'नियम आणि अटी', 'नियम और शर्तें')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr('Venus One service guidelines', 'व्हीनस वन सेवा मार्गदर्शक तत्त्वे', 'वीनस वन सेवा दिशानिर्देश')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </section>

          <div className="space-y-3">
            <MobileAppDownload variant="card" />
            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white text-sm font-bold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>
                {isDemoMode
                  ? tr('Exit Demo Mode', 'डेमो मोड बाहेर पडा', 'डेमो मोड से बाहर निकलें')
                  : tr('Logout', 'लॉगआउट', 'लॉगआउट')}
              </span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'membership' && (
        <MembershipWalletPanel
          membershipState={membershipState}
          loading={loading}
          onRefresh={onRefreshMembership}
          onDemoMembershipRequest={onDemoMembershipRequest}
        />
      )}

      {activeTab === 'activity' && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#0B1E3D]">
              {tr('Complete Activity History', 'संपूर्ण कार्यांचा इतिहास', 'संपूर्ण गतिविधि इतिहास')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Chronological log of all applications, uploaded documents, and payments on your account.',
                'आपल्या खात्यावरील सर्व अर्ज, अपलोड केलेली कागदपत्रे आणि पेमेंट्सची नोंद.',
                'आपके खाते के सभी आवेदनों, दस्तावेजों और भुगतानों का पूरा विवरण।'
              )}
            </p>
          </div>

          {activityTimeline.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center text-xs text-slate-500">
              {tr('No account activity recorded yet.', 'अद्याप कोणतीही नोंद नाही.', 'अभी तक कोई गतिविधि दर्ज नहीं है।')}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-slate-100 shadow-xs divide-y divide-slate-100">
              {activityTimeline.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-orange-50 text-[#F97316]">
                        {entry.category}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(entry.timestamp).toLocaleString('en-IN')}</span>
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#0B1E3D] truncate">{entry.title}</p>
                    <p className="text-xs text-slate-500">{entry.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-bold capitalize text-[#0B1E3D] bg-slate-100 px-2.5 py-1 rounded-lg">
                      {entry.status}
                    </span>
                    {entry.appRef && (
                      <button
                        type="button"
                        onClick={() => onOpenApplicationInTrack(entry.appRef!)}
                        className="text-xs font-semibold text-[#F97316] hover:text-[#EA580C] underline cursor-pointer"
                      >
                        {tr('Track', 'ट्रॅक करा', 'ट्रैक करें')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'documents' && (
        <MyDocumentsPage
          documents={documents}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onDocumentAdded={onDocumentAdded}
          onDocumentRemoved={onDocumentRemoved}
        />
      )}

      {activeTab === 'payments' && (
        <MyPaymentsPage
          payments={payments}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onPaymentUpdated={onPaymentUpdated}
        />
      )}

      {activeTab === 'notifications_support' && (
        <div className="space-y-8">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Notifications', 'सूचना', 'सूचनाएं')}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'Application status updates, document remarks, and payment alerts.',
                    'अर्ज स्थिती अद्यतने, कागदपत्र सूचना आणि पेमेंट माहिती.',
                    'आवेदन की स्थिति, दस्तावेज टिप्पणियां और भुगतान संबंधी सूचनाएं।'
                  )}
                </p>
              </div>
              {unreadCount > 0 && (
                <span className="text-xs font-bold text-[#F97316] tabular-nums">
                  {unreadCount} {tr('unread', 'न वाचलेल्या', 'अपठित')}
                </span>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 border border-slate-100 text-xs text-slate-500 flex items-center gap-2">
                <Bell className="w-4 h-4 text-slate-400" />
                <span>{tr('No notifications right now.', 'सध्या कोणत्याही सूचना नाहीत.', 'अभी कोई नई सूचना नहीं है।')}</span>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-slate-100 shadow-xs divide-y divide-slate-100">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => !notif.is_read && onMarkNotificationRead(notif.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      notif.is_read ? 'bg-white' : 'bg-orange-50/50 hover:bg-orange-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold text-[#0B1E3D]">{notif.title}</p>
                      {!notif.is_read && (
                        <span className="w-2 h-2 rounded-full bg-[#F97316] mt-1.5 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{notif.message}</p>
                    <p className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                      {new Date(notif.created_at).toLocaleString('en-IN')}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="pt-2 border-t border-slate-200/80">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0B1E3D]">
                    {tr('Help & Support Center', 'मदत व सहाय्य केंद्र', 'सहायता और सपोर्ट केंद्र')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr(
                      'Call Desk & WhatsApp (+91 93565 42082), Google Maps, and FAQs.',
                      'कॉल डेस्क व व्हॉट्सॲप (+91 93565 42082), Google Maps आणि प्रश्नोत्तरे.',
                      'कॉल डेस्क व व्हाट्सएप (+91 93565 42082), Google Maps और सामान्य प्रश्न।'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSupport}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] text-white px-4 py-2 text-xs font-semibold hover:bg-[#EA580C] shrink-0 cursor-pointer"
              >
                <Headphones className="w-4 h-4" />
                <span>{tr('Open Help & Support', 'मदत व सहाय्य उघडा', 'सहायता केंद्र खोलें')}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 id="edit-profile-title" className="text-lg font-bold text-[#0B1E3D]">
                {tr('Edit Profile', 'प्रोफाइल संपादित करा', 'प्रोफाइल संपादित करें')}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label={tr('Close edit profile', 'बंद करा', 'बंद करें')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {saveError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Full Name', 'पूर्ण नाव', 'पूरा नाम')}
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Email Address', 'ईमेल पत्ता', 'ईमेल पता')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Residential Address', 'निवासी पत्ता', 'निवासी पता')}
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                    {tr('City', 'शहर', 'शहर')}
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                    {tr('PIN Code', 'पिन कोड', 'पिन कोड')}
                  </label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('State', 'राज्य', 'राज्य')}
                </label>
                <input
                  type="text"
                  value={stateVal}
                  onChange={(e) => setStateVal(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Cancel', 'रद्द करा', 'रद्द करें')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#F97316] text-xs font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? tr('Saving...', 'जतन होत आहे...', 'सहेजा जा रहा है...')
                    : tr('Save Changes', 'बदल जतन करा', 'बदलाव सहेजें')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-pin-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="change-pin-title" className="text-lg font-bold text-[#0B1E3D]">
                {tr('Change 6-Digit PIN', '६-अंकी पिन बदला', '6 अंकों का पिन बदलें')}
              </h2>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                aria-label={tr('Close', 'बंद करा', 'बंद करें')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pinError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pinError}</span>
              </div>
            )}

            <form onSubmit={handleChangePin} className="space-y-3.5">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowPinFields((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#F97316] cursor-pointer"
                >
                  {showPinFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>
                    {showPinFields
                      ? tr('Hide PINs', 'पिन लपवा', 'पिन छिपाएं')
                      : tr('Show PINs', 'पिन पहा', 'पिन देखें')}
                  </span>
                </button>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                  {tr('Current 6-Digit PIN', 'सध्याचा ६ अंकी पिन', 'वर्तमान 6 अंकों का पिन')}
                </label>
                <input
                  type={showPinFields ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tracking-widest tabular-nums text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                  {tr('New 6-Digit PIN', 'नवीन ६ अंकी पिन', 'नया 6 अंकों का पिन')}
                </label>
                <input
                  type={showPinFields ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tracking-widest tabular-nums text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                  {tr('Confirm New PIN', 'नवीन पिनची पुष्टी करा', 'नए पिन की पुष्टि करें')}
                </label>
                <input
                  type={showPinFields ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tracking-widest tabular-nums text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                  required
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Cancel', 'रद्द करा', 'रद्द करें')}
                </button>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#F97316] text-sm font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60 cursor-pointer"
                >
                  {savingPin
                    ? tr('Updating...', 'बदलत आहे...', 'अपडेट हो रहा है...')
                    : tr('Update PIN', 'पिन बदला', 'पिन अपडेट करें')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
