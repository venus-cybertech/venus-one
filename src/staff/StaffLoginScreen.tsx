import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Eye,
  EyeOff,
  Lock,
  Shield,
  UserCheck,
} from 'lucide-react';
import { VenusLogoImage, VenusOneWordmark } from '../components/VenusBrand';
import { SUPABASE_PROJECT_REF } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

interface StaffLoginScreenProps {
  onBackToCustomer: () => void;
  onGoToAdminLogin: () => void;
}

export const StaffLoginScreen: React.FC<StaffLoginScreenProps> = ({
  onBackToCustomer,
  onGoToAdminLogin,
}) => {
  const {
    loginWithPin,
    enterStaffDemoMode,
    enterLeadManagerDemoMode,
    isSupabaseReady,
    authError,
    clearAuthError,
  } = useAuth();
  const { tr } = useLanguage();

  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmed = identifier.trim();

    if (trimmed.length < 3) {
      setLocalError(
        tr(
          'Enter your Staff ID (e.g. STF-1001) or 10-digit mobile number.',
          'तुमचा स्टाफ आयडी (उदा. STF-1001) किंवा १० अंकी मोबाइल क्रमांक टाका.',
          'अपना स्टाफ आईडी (जैसे STF-1001) या 10-अंकीय मोबाइल नंबर दर्ज करें।'
        )
      );
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setLocalError(
        tr(
          'Enter your 6-digit Staff PIN.',
          '६ अंकी स्टाफ पिन टाका.',
          'अपना 6-अंकीय स्टाफ पिन दर्ज करें।'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithPin(trimmed, pin, 'staff');
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen w-full bg-slate-50 flex flex-col justify-between">
      <div className="h-1.5 w-full bg-[#F97316]" />

      <div className="w-full max-w-5xl mx-auto px-4 pt-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToCustomer}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{tr('Customer Login', 'ग्राहक लॉगिन', 'ग्राहक लॉगिन')}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoToAdminLogin}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Shield className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Admin Login', 'अॅडमिन लॉगिन', 'एडमिन लॉगिन')}</span>
          </button>
        </div>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-lg border border-slate-200">
          <div className="flex flex-col items-center text-center mb-6">
            <VenusLogoImage className="h-14 w-auto mb-2" />
            <VenusOneWordmark size="sm" showTagline={false} centered />
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-orange-50 border border-orange-200 text-[#EA580C] px-3 py-1 text-xs font-bold">
              <UserCheck className="w-3.5 h-3.5" />
              <span>{tr('Staff Portal', 'स्टाफ पोर्टल', 'स्टाफ पोर्टल')}</span>
            </span>
            <h1 className="mt-3 text-xl font-bold text-[#0B1E3D]">
              {tr('Staff Sign In', 'स्टाफ लॉगिन', 'स्टाफ लॉगिन')}
            </h1>
            <p className="mt-1 text-base text-slate-600">
              {tr(
                'Enter your Staff ID (e.g. STF-1001) and 6-digit PIN.',
                'तुमचा स्टाफ आयडी आणि ६ अंकी पिन टाका.',
                'अपना स्टाफ आईडी और 6-अंकीय पिन दर्ज करें।'
              )}
            </p>
          </div>

          {!isSupabaseReady && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                {tr('Preview Mode Available', 'प्रीव्ह्यू मोड उपलब्ध', 'प्रीव्यू मोड उपलब्ध')}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {tr('Project', 'प्रकल्प', 'प्रोजेक्ट')} <code className="font-mono font-semibold">{SUPABASE_PROJECT_REF}</code>{' '}
                {tr(
                  'requires live keys for Staff sign in. Use the preview button below to explore.',
                  'लाइव्ह लॉगिनसाठी कीज आवश्यक आहेत. खालील प्रीव्ह्यू बटण वापरा.',
                  'लाइव लॉगिन के लिए कुंजियां आवश्यक हैं। नीचे दिए गए प्रीव्यू बटन का उपयोग करें।'
                )}
              </p>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="staff-id" className="block text-sm font-semibold text-[#0B1E3D] mb-1.5">
                {tr('Staff ID or Mobile Number', 'स्टाफ आयडी किंवा मोबाइल क्रमांक', 'स्टाफ आईडी या मोबाइल नंबर')}
              </label>
              <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316]">
                <div className="pl-3.5 pr-2 text-[#F97316]">
                  <BadgeCheck className="w-5 h-5" />
                </div>
                <input
                  id="staff-id"
                  type="text"
                  placeholder="STF-1001 or 9811122334"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="w-full min-h-[48px] px-2 py-3 text-base text-[#0B1E3D] focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="staff-pin" className="block text-sm font-semibold text-[#0B1E3D] mb-1.5">
                {tr('6-Digit PIN', '६ अंकी पिन', '6-अंकीय पिन')}
              </label>
              <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316]">
                <div className="pl-3.5 pr-2 text-[#F97316]">
                  <Lock className="w-5 h-5" />
                </div>
                <input
                  id="staff-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder={tr('Enter 6-digit PIN', '६ अंकी पिन टाका', '6-अंकीय पिन दर्ज करें')}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="w-full min-h-[48px] px-2 py-3 text-base text-[#0B1E3D] tracking-widest focus:outline-none tabular-nums"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="min-h-[48px] px-3 flex items-center justify-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#0B1E3D] cursor-pointer whitespace-nowrap"
                  aria-label={showPin ? tr('Hide PIN', 'पिन लपवा', 'पिन छुपाएं') : tr('Show PIN', 'पिन पहा', 'पिन दिखाएं')}
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{showPin ? tr('Hide', 'लपवा', 'छुपाएं') : tr('Show', 'पहा', 'दिखाएं')}</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <UserCheck className="w-5 h-5" />
              <span>
                {isSubmitting
                  ? tr('Signing in...', 'लॉगिन सुरू आहे...', 'लॉगिन हो रहा है...')
                  : tr('Sign In', 'लॉगिन करा', 'लॉगिन करें')}
              </span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
            <button
              type="button"
              onClick={enterStaffDemoMode}
              className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B1E3D] px-4 py-2.5 text-sm font-bold cursor-pointer"
            >
              {tr(
                'Open Staff Preview (Demo)',
                'स्टाफ प्रीव्ह्यू उघडा (डेमो)',
                'स्टाफ प्रीव्यू खोलें (डेमो)'
              )}
            </button>
            <button
              type="button"
              onClick={enterLeadManagerDemoMode}
              className="w-full min-h-[44px] rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#EA580C] px-4 py-2.5 text-sm font-bold cursor-pointer"
            >
              {tr(
                'Open Lead Manager Preview (Demo)',
                'लीड मॅनेजर प्रीव्ह्यू उघडा (डेमो)',
                'लीड मैनेजर प्रीव्यू खोलें (डेमो)'
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
