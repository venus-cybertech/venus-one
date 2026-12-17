import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Smartphone,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { VenusLogoImage, VenusOneWordmark } from './VenusBrand';

interface RegisterScreenProps {
  onBackToLogin: () => void;
  onOpenLegal: (doc: 'terms' | 'privacy') => void;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onBackToLogin,
  onOpenLegal,
}) => {
  const { registerCustomer, authError, clearAuthError } = useAuth();
  const { tr } = useLanguage();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [consent, setConsent] = useState(false);
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingResult, setPendingResult] = useState<{
    message: string;
    customer_code?: string;
  } | null>(null);

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (fullName.trim().length < 2) {
      setLocalError(
        tr(
          'Please enter your full name (at least 2 letters).',
          'कृपया आपले पूर्ण नाव प्रविष्ट करा (किमान २ अक्षरे).',
          'कृपया अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।'
        )
      );
      return;
    }
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setLocalError(
        tr(
          'Please enter a valid 10-digit Indian mobile number.',
          'कृपया वैध १०-अंकी भारतीय मोबाईल नंबर प्रविष्ट करा.',
          'कृपया वैध 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।'
        )
      );
      return;
    }
    setStep(2);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!/^\d{6}$/.test(pin)) {
      setLocalError(
        tr(
          'Your security PIN must be exactly 6 digits.',
          'आपला सुरक्षा पिन नेमका ६ अंकी असावा.',
          'आपका सुरक्षा पिन ठीक 6 अंकों का होना चाहिए।'
        )
      );
      return;
    }
    if (pin !== confirmPin) {
      setLocalError(
        tr(
          'PIN and Confirm PIN do not match.',
          'पिन आणि पुष्टी पिन जुळत नाहीत.',
          'पिन और पुष्टि पिन मेल नहीं खाते।'
        )
      );
      return;
    }
    if (!consent) {
      setLocalError(
        tr(
          'Please agree to the Terms & Conditions and Privacy Policy.',
          'कृपया नियम व अटी आणि गोपनीयता धोरण मान्य करा.',
          'कृपया नियम व शर्तें और गोपनीयता नीति से सहमत हों।'
        )
      );
      return;
    }
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError(
        tr(
          'Please enter a valid email address or leave it blank.',
          'कृपया वैध ईमेल पत्ता टाका किंवा रिकामा ठेवा.',
          'कृपया वैध ईमेल पता दर्ज करें या खाली छोड़ दें।'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await registerCustomer({
        full_name: fullName.trim(),
        mobile,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        pin,
        consent_accepted: consent,
      });
      if (result) {
        setPendingResult({
          message: result.message,
          customer_code: result.customer_code,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = localError || authError;

  const stepLabels = [
    { num: 1 as const, label: tr('Your Details', 'तुमची माहिती', 'आपकी जानकारी') },
    { num: 2 as const, label: tr('Create PIN', 'पिन तयार करा', 'पिन बनाएं') },
    { num: 3 as const, label: tr('Optional Info', 'ऐच्छिक माहिती', 'वैकल्पिक जानकारी') },
  ];

  return (
    <div className="min-h-screen w-full bg-slate-50 flex flex-col">
      <div className="h-2 w-full bg-[#F97316]" />

      <div className="max-w-lg w-full mx-auto px-4 py-6 flex-1 flex flex-col justify-center">
        <div className="flex items-center justify-between gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              if (!pendingResult && step > 1) {
                setLocalError(null);
                setStep((s) => (s === 3 ? 2 : 1));
              } else {
                onBackToLogin();
              }
            }}
            aria-label={tr('Back', 'मागे', 'पीछे')}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 text-[#0B1E3D] hover:bg-slate-50 shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex flex-col items-center">
            <VenusLogoImage className="h-12 w-auto mb-1" />
            <VenusOneWordmark size="sm" showTagline centered />
          </div>
          <LanguageToggle compact />
        </div>

        <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgba(11,30,61,0.08)] border border-slate-100">
          {pendingResult ? (
            <div className="text-center py-4 space-y-4">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h2 className="text-2xl font-bold text-[#0B1E3D]">
                {tr('Account Active!', 'खाते तयार व सक्रिय झाले!', 'खाता सक्रिय हो गया!')}
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">{pendingResult.message}</p>

              {pendingResult.customer_code && (
                <div className="rounded-2xl bg-orange-50 border border-orange-200 px-5 py-4 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                    {tr('Your Customer ID', 'आपला ग्राहक क्रमांक', 'आपकी ग्राहक आईडी')}
                  </p>
                  <p className="text-2xl sm:text-3xl font-mono font-extrabold text-[#0B1E3D] tracking-wider tabular-nums">
                    {pendingResult.customer_code}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onBackToLogin}
                className="w-full min-h-[48px] rounded-xl bg-[#F97316] text-white text-base font-semibold hover:bg-[#EA580C] transition-colors cursor-pointer"
              >
                {tr('Sign In Now', 'आता लॉगिन करा', 'अभी लॉगिन करें')}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3.5 mb-5">
                <div className="w-12 h-12 rounded-full bg-[#F97316] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <UserPlus className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-[#0B1E3D]">
                    {tr('Create Your Account', 'आपले खाते तयार करा', 'अपना खाता बनाएं')}
                  </h1>
                  <p className="text-sm text-slate-500">
                    {tr(
                      'ONE PLATFORM. EVERY SERVICE.',
                      'एक प्लॅटफॉर्म. प्रत्येक सेवा.',
                      'एक प्लेटफॉर्म. हर सेवा.'
                    )}
                  </p>
                </div>
              </div>

              {/* 3-Step Visual Indicator */}
              <div className="mb-5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#F97316]">
                  <span>
                    {tr(`Step ${step} of 3`, `पायरी ${step} पैकी ३`, `चरण ${step} / 3`)}
                  </span>
                  <span className="text-slate-500 font-medium tabular-nums">
                    {Math.round((step / 3) * 100)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#F97316] transition-all duration-300"
                    style={{ width: `${(step / 3) * 100}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {stepLabels.map((s) => {
                    const done = step > s.num;
                    const active = step === s.num;
                    return (
                      <div
                        key={s.num}
                        className={`rounded-xl px-2 py-2 flex items-center justify-center gap-1.5 text-xs font-semibold ${
                          active
                            ? 'bg-orange-50 text-[#EA580C]'
                            : done
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-50 text-slate-400'
                        }`}
                      >
                        {done ? (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <span className="tabular-nums">{s.num}.</span>
                        )}
                        <span className="truncate">{s.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {displayError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              {/* STEP 1: Name & Mobile */}
              {step === 1 && (
                <form onSubmit={handleStep1Next} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                    >
                      {tr('Full Name', 'पूर्ण नाव', 'पूरा नाम')} <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100">
                      <User className="w-4 h-4 text-[#F97316] ml-3.5 shrink-0" />
                      <input
                        id="reg-name"
                        type="text"
                        placeholder={tr(
                          'Enter your full name',
                          'आपले पूर्ण नाव लिहा',
                          'अपना पूरा नाम लिखें'
                        )}
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setLocalError(null);
                        }}
                        className="w-full min-h-[48px] px-3 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-mobile"
                      className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                    >
                      {tr('Mobile Number', 'मोबाईल नंबर', 'मोबाइल नंबर')}{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100 overflow-hidden">
                      <div className="flex items-center gap-1.5 pl-3.5 pr-3 py-3 border-r border-slate-200 bg-slate-50/70 shrink-0">
                        <Smartphone className="w-4 h-4 text-[#F97316]" />
                        <span className="text-base font-semibold text-[#0B1E3D] tabular-nums">+91</span>
                      </div>
                      <input
                        id="reg-mobile"
                        type="tel"
                        inputMode="numeric"
                        placeholder={tr(
                          '10-digit mobile number',
                          '१०-अंकी मोबाईल नंबर टाका',
                          '10 अंकों का मोबाइल नंबर दर्ज करें'
                        )}
                        value={mobile}
                        onChange={(e) => {
                          setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setLocalError(null);
                        }}
                        className="w-full min-h-[48px] px-3 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none tabular-nums"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-[#EA580C] transition-colors cursor-pointer"
                  >
                    <span>{tr('Continue', 'पुढे जा', 'आगे बढ़ें')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* STEP 2: 6-digit PIN + Confirm + Terms */}
              {step === 2 && (
                <form onSubmit={handleStep2Next} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="reg-pin"
                      className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                    >
                      {tr('Create 6-Digit PIN', '६-अंकी पिन तयार करा', '6 अंकों का पिन बनाएं')}{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100">
                      <Lock className="w-4 h-4 text-[#F97316] ml-3.5 shrink-0" />
                      <input
                        id="reg-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        placeholder={tr('Enter 6-digit PIN', '६-अंकी पिन टाका', '6 अंकों का पिन दर्ज करें')}
                        value={pin}
                        onChange={(e) => {
                          setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                          setLocalError(null);
                        }}
                        maxLength={6}
                        className="w-full min-h-[48px] px-3 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none tracking-widest tabular-nums"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((v) => !v)}
                        aria-label={
                          showPin
                            ? tr('Hide PIN', 'पिन लपवा', 'पिन छिपाएं')
                            : tr('Show PIN', 'पिन पहा', 'पिन देखें')
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-[#0B1E3D] cursor-pointer"
                      >
                        {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-confirm-pin"
                      className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                    >
                      {tr(
                        'Confirm 6-Digit PIN',
                        '६-अंकी पिनची पुष्टी करा',
                        '6 अंकों के पिन की पुष्टि करें'
                      )}{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100">
                      <Lock className="w-4 h-4 text-[#F97316] ml-3.5 shrink-0" />
                      <input
                        id="reg-confirm-pin"
                        type={showConfirmPin ? 'text' : 'password'}
                        inputMode="numeric"
                        placeholder={tr(
                          'Re-enter your 6-digit PIN',
                          'आपला ६-अंकी पिन पुन्हा टाका',
                          'अपना 6 अंकों का पिन पुनः दर्ज करें'
                        )}
                        value={confirmPin}
                        onChange={(e) => {
                          setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                          setLocalError(null);
                        }}
                        maxLength={6}
                        className="w-full min-h-[48px] px-3 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none tracking-widest tabular-nums"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPin((v) => !v)}
                        aria-label={
                          showConfirmPin
                            ? tr('Hide confirm PIN', 'पुष्टी पिन लपवा', 'पुष्टि पिन छिपाएं')
                            : tr('Show confirm PIN', 'पुष्टी पिन पहा', 'पुष्टि पिन देखें')
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-[#0B1E3D] cursor-pointer"
                      >
                        {showConfirmPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => {
                        setConsent(e.target.checked);
                        setLocalError(null);
                      }}
                      className="mt-1 h-5 w-5 rounded border-slate-300 text-[#F97316] focus:ring-[#F97316]"
                    />
                    <span className="text-sm text-slate-600 leading-relaxed">
                      {tr('I agree to the', 'मला', 'मैं')}{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('terms')}
                        className="font-semibold text-[#F97316] underline cursor-pointer"
                      >
                        {tr('Terms & Conditions', 'नियम व अटी', 'नियम व शर्तों')}
                      </button>{' '}
                      {tr('and', 'आणि', 'और')}{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('privacy')}
                        className="font-semibold text-[#F97316] underline cursor-pointer"
                      >
                        {tr('Privacy Policy', 'गोपनीयता धोरण', 'गोपनीयता नीति')}
                      </button>
                      {tr('.', ' मान्य आहेत.', ' से सहमत हूँ।')}
                    </span>
                  </label>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        setStep(1);
                      }}
                      className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
                    >
                      {tr('Back', 'मागे', 'पीछे')}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-[#EA580C] transition-colors cursor-pointer"
                    >
                      <span>{tr('Continue', 'पुढे जा', 'आगे बढ़ें')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: Optional Email & Address + Activate Immediately */}
              {step === 3 && (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                    >
                      {tr('Email Address', 'ईमेल पत्ता', 'ईमेल पता')}{' '}
                      <span className="text-slate-400 font-normal">
                        ({tr('Optional', 'ऐच्छिक', 'वैकल्पिक')})
                      </span>
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100">
                      <Mail className="w-4 h-4 text-[#F97316] ml-3.5 shrink-0" />
                      <input
                        id="reg-email"
                        type="email"
                        placeholder={tr('Enter email address', 'ईमेल पत्ता टाका', 'ईमेल पता दर्ज करें')}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full min-h-[48px] px-3 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-address"
                      className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                    >
                      {tr('Address', 'पत्ता', 'पता')}{' '}
                      <span className="text-slate-400 font-normal">
                        ({tr('Optional', 'ऐच्छिक', 'वैकल्पिक')})
                      </span>
                    </label>
                    <div className="flex items-start rounded-xl border border-slate-200 focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100">
                      <MapPin className="w-4 h-4 text-[#F97316] ml-3.5 mt-3.5 shrink-0" />
                      <textarea
                        id="reg-address"
                        rows={2}
                        placeholder={tr(
                          'Area, city or village',
                          'परिसर, शहर किंवा गाव',
                          'क्षेत्र, शहर या गांव'
                        )}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full px-3 py-2.5 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-50/90 border border-emerald-200 p-3.5 flex items-start gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <p className="text-sm text-[#0B1E3D] leading-relaxed">
                      {tr(
                        'Your account activates immediately so you can apply right away.',
                        'आपले खाते लगेच सक्रिय होईल आणि आपण त्वरित अर्ज करू शकता.',
                        'आपका खाता तुरंत सक्रिय हो जाएगा और आप अभी आवेदन कर सकेंगे।'
                      )}
                    </p>
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        setStep(2);
                      }}
                      className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
                    >
                      {tr('Back', 'मागे', 'पीछे')}
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-[#EA580C] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {isSubmitting
                          ? tr('Activating...', 'सक्रिय होत आहे...', 'सक्रिय हो रहा है...')
                          : tr('Activate Account', 'खाते सक्रिय करा', 'खाता सक्रिय करें')}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              <p className="mt-5 text-center text-sm text-slate-600">
                {tr('Already have an account?', 'आधीच खाते आहे का?', 'क्या आपका पहले से खाता है?')}{' '}
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="font-bold text-[#F97316] underline cursor-pointer"
                >
                  {tr('Login', 'लॉगिन', 'लॉगिन')}
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
