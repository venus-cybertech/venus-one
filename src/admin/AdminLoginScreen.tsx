import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Shield,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { VenusLogoImage, VenusOneWordmark } from '../components/VenusBrand';
import { SUPABASE_PROJECT_REF } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

interface AdminLoginScreenProps {
  onBackToCustomer: () => void;
  onGoToStaffLogin: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  onBackToCustomer,
  onGoToStaffLogin,
}) => {
  const {
    loginWithPin,
    enterAdminDemoMode,
    isSupabaseReady,
    authError,
    clearAuthError,
  } = useAuth();
  const { tr } = useLanguage();

  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const digits = mobile.replace(/\D/g, '').slice(-10);

    if (!/^[6-9]\d{9}$/.test(digits)) {
      setLocalError(
        tr(
          'Enter a valid 10-digit Super Admin mobile number.',
          'वैध १० अंकी सुपर अॅडमिन मोबाइल क्रमांक टाका.',
          'मान्य 10 अंकों का सुपर एडमिन मोबाइल नंबर दर्ज करें।'
        )
      );
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setLocalError(
        tr(
          'Enter your 6-digit Super Admin PIN.',
          '६ अंकी सुपर अॅडमिन पिन टाका.',
          'अपना 6 अंकों का सुपर एडमिन पिन दर्ज करें।'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithPin(digits, pin, 'admin');
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen w-full bg-[#0B1E3D] flex flex-col justify-between">
      <div className="h-1.5 w-full bg-[#F97316]" />

      <div className="w-full max-w-5xl mx-auto px-4 pt-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToCustomer}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-sm font-semibold text-white whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{tr('Customer App Login', 'ग्राहक अॅप लॉगिन', 'ग्राहक ऐप लॉगिन')}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoToStaffLogin}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-sm font-semibold text-orange-200 whitespace-nowrap cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>{tr('Staff Login', 'स्टाफ लॉगिन', 'स्टाफ लॉगिन')}</span>
          </button>
        </div>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200">
          <div className="flex flex-col items-center text-center mb-6">
            <VenusLogoImage className="h-14 w-auto mb-2" />
            <VenusOneWordmark size="sm" showTagline={false} centered />
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B1E3D] text-white px-3 py-1 text-xs font-bold">
              <Shield className="w-3.5 h-3.5 text-[#F97316]" />
              <span>{tr('Super Admin Control Portal', 'सुपर अॅडमिन नियंत्रण पोर्टल', 'सुपर एडमिन कंट्रोल पोर्टल')}</span>
            </span>
            <h1 className="mt-3 text-xl font-bold text-[#0B1E3D]">
              {tr('Super Admin Sign In', 'सुपर अॅडमिन लॉगिन', 'सुपर एडमिन साइन इन')}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {tr(
                'Restricted to authorized Venus Group Super Admin accounts.',
                'फक्त अधिकृत व्हीनस ग्रुप सुपर अॅडमिन खात्यांसाठी मर्यादित.',
                'केवल अधिकृत वीनस ग्रुप सुपर एडमिन खातों के लिए।'
              )}
            </p>
          </div>

          {!isSupabaseReady && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                {tr('Preview Mode Available', 'प्रीव्ह्यू मोड उपलब्ध', 'प्रीव्यू मोड उपलब्ध')}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {tr('Project', 'प्रकल्प', 'प्रोजेक्ट')} <code className="font-mono font-semibold">{SUPABASE_PROJECT_REF}</code>{' '}
                {tr(
                  'requires VITE_SUPABASE_ANON_KEY for live Admin login. Use Preview Mode below to test all modules.',
                  'लाइव्ह लॉगिनसाठी VITE_SUPABASE_ANON_KEY आवश्यक आहे.',
                  'लाइव लॉगिन के लिए VITE_SUPABASE_ANON_KEY आवश्यक है।'
                )}
              </p>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-800"
            >
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="admin-mobile" className="block text-sm font-semibold text-[#0B1E3D] mb-1.5">
                {tr('Admin Mobile Number', 'अॅडमिन मोबाइल क्रमांक', 'एडमिन मोबाइल नंबर')}
              </label>
              <div className="flex items-center rounded-xl border border-slate-300 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100 overflow-hidden">
                <div className="flex items-center gap-1.5 px-3 py-3 bg-slate-50 border-r border-slate-200">
                  <Smartphone className="w-4 h-4 text-[#F97316]" />
                  <span className="text-base font-semibold text-[#0B1E3D] tabular-nums">+91</span>
                </div>
                <input
                  id="admin-mobile"
                  type="tel"
                  inputMode="numeric"
                  placeholder="9359169551"
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-base text-[#0B1E3D] focus:outline-none tabular-nums"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-pin" className="block text-sm font-semibold text-[#0B1E3D] mb-1.5">
                {tr('6-Digit Security PIN', '६ अंकी सुरक्षा पिन', '6 अंकों का सुरक्षा पिन')}
              </label>
              <div className="flex items-center rounded-xl border border-slate-300 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100">
                <div className="pl-3.5 pr-2 text-[#F97316]">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="admin-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder={tr('Enter 6-digit Admin PIN', '६ अंकी अॅडमिन पिन टाका', '6 अंकों का एडमिन पिन डालें')}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setLocalError(null);
                    clearAuthError();
                  }}
                  className="w-full min-h-[48px] px-2 py-2.5 text-base text-[#0B1E3D] tracking-widest focus:outline-none tabular-nums"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="min-h-[44px] px-3 inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-[#0B1E3D] cursor-pointer shrink-0"
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{showPin ? tr('Hide', 'लपवा', 'छिपाएं') : tr('Show', 'दाखवा', 'दिखाएं')}</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white font-bold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Shield className="w-4 h-4 text-[#F97316]" />
              <span>
                {isSubmitting
                  ? tr('Verifying Admin Credentials...', 'अॅडमिन पडताळणी सुरू आहे...', 'एडमिन सत्यापन जारी...')
                  : tr('Sign in to Super Admin Panel', 'सुपर अॅडमिन पॅनेलमध्ये लॉगिन करा', 'सुपर एडमिन पैनल में साइन इन करें')}
              </span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={enterAdminDemoMode}
              className="w-full min-h-[44px] rounded-xl bg-orange-50 hover:bg-orange-100 text-[#EA580C] border border-orange-200 px-4 py-2 text-sm font-bold cursor-pointer"
            >
              {tr(
                'Open Super Admin Preview (Sample Data)',
                'सुपर अॅडमिन प्रीव्ह्यू उघडा (नमुना डेटा)',
                'सुपर एडमिन प्रीव्यू खोलें (नमूना डेटा)'
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
