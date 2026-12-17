import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Delete,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  LogIn,
  Shield,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { SUPABASE_PROJECT_REF } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { MobileAppDownload } from './MobileAppDownload';
import { VenusLogoImage, VenusOneWordmark } from './VenusBrand';

interface LoginScreenProps {
  onNavigateRegister: () => void;
  onNavigateAdminLogin: () => void;
  onNavigateStaffLogin: () => void;
  onOpenSupport: () => void;
  onOpenLegal: (doc: 'terms' | 'privacy') => void;
  onOpenLanding?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onNavigateRegister,
  onNavigateAdminLogin,
  onNavigateStaffLogin,
  onOpenSupport,
  onOpenLegal,
  onOpenLanding,
}) => {
  const {
    loginWithPin,
    enterDemoMode,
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

  const handleMobileChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 10);
    setMobile(digits);
    setLocalError(null);
    clearAuthError();
  };

  const handlePinChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 6);
    setPin(digits);
    setLocalError(null);
    clearAuthError();
  };

  const handleKeypadDigit = (digit: string) => {
    if (pin.length >= 6) return;
    handlePinChange(pin + digit);
  };

  const handleKeypadBackspace = () => {
    if (!pin.length) return;
    handlePinChange(pin.slice(0, -1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setLocalError(
        tr(
          'Please enter a valid 10-digit Indian mobile number.',
          'कृपया वैध १० अंकी भारतीय मोबाइल क्रमांक प्रविष्ट करा.',
          'कृपया वैध 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।'
        )
      );
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setLocalError(
        tr(
          'Wrong or incomplete PIN. Please enter all 6 digits.',
          'चुकीचा किंवा अपूर्ण पिन. कृपया सर्व ६ अंक प्रविष्ट करा.',
          'गलत या अधूरा पिन। कृपया पूरे 6 अंक दर्ज करें।'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await loginWithPin(mobile, pin, 'customer');
      if (!ok) {
        setLocalError(
          tr(
            'Mobile number or 6-digit PIN did not match. Check Show PIN or tap Forgot PIN for help.',
            'मोबाईल नंबर किंवा ६-अंकी पिन जुळला नाही. "पिन पहा" तपासा किंवा मदतीसाठी संपर्क साधा.',
            'मोबाइल नंबर या 6 अंकों का पिन गलत है। "पिन देखें" से जांचें या मदद के लिए संपर्क करें।'
          )
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = authError || localError;
  const keypadKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-screen w-full bg-slate-50 flex flex-col justify-between relative overflow-x-hidden">
      <div className="h-2 w-full bg-[#F97316]" />

      <div className="w-full max-w-5xl mx-auto px-4 pt-4 flex items-center justify-between gap-2">
        {onOpenLanding ? (
          <button
            type="button"
            onClick={onOpenLanding}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1E3D] hover:text-[#F97316] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{tr('Venus Home', 'व्हीनस मुख्यपृष्ठ', 'व्हीनस होम')}</span>
          </button>
        ) : (
          <span />
        )}
        <LanguageToggle compact />
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-6 lg:py-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-center pr-6">
            <div className="mb-6">
              <VenusLogoImage className="h-20 w-auto" />
            </div>
            <div className="mb-5">
              <VenusOneWordmark size="lg" showTagline centered={false} />
            </div>
            <h1 className="text-3xl font-bold text-[#0B1E3D] tracking-tight leading-tight text-balance">
              {tr(
                'Manage all your Venus Group services from one simple portal.',
                'आपल्या सर्व व्हीनस ग्रुप सेवा एकाच सोप्या पोर्टलवरून व्यवस्थापित करा.',
                'अपनी सभी वीनस ग्रुप सेवाएं एक ही आसान पोर्टल से संभालें।'
              )}
            </h1>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              {tr(
                'Apply for Public Services, Cybertech Courses, Health Sciences, E-Store Hardware, and Digital Services — upload documents once and track every step.',
                'पब्लिक सर्व्हिसेस, सायबरटेक कोर्सेस, हेल्थ सायन्सेस, ई-स्टोअर हार्डवेअर आणि डिजिटल सेवांसाठी अर्ज करा आणि प्रत्येक टप्पा पहा.',
                'पब्लिक सर्विसेज, साइबरटेक कोर्स, हेल्थ साइंसेज, ई-स्टोर और डिजिटल सेवाओं के लिए आवेदन करें और हर चरण ट्रैक करें।'
              )}
            </p>
            <div className="mt-8 grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-xs">
                <p className="text-base font-bold text-[#0B1E3D]">
                  {tr('Instant Activation', 'त्वरित खाते सक्रियण', 'तुरंत खाता सक्रियण')}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {tr(
                    'Sign up with mobile & 6-digit PIN and apply immediately.',
                    'मोबाईल आणि ६-अंकी पिनसह नोंदणी करा आणि लगेच अर्ज करा.',
                    'मोबाइल और 6-अंकीय पिन से पंजीकरण करें और तुरंत आवेदन करें।'
                  )}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-xs">
                <p className="text-base font-bold text-[#0B1E3D]">
                  {tr('Private Document Vault', 'सुरक्षित कागदपत्र वॉल्ट', 'सुरक्षित दस्तावेज वॉल्ट')}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {tr(
                    'Documents stay saved privately so you never upload twice.',
                    'कागदपत्रे सुरक्षित जतन राहतात, पुन्हा अपलोड करण्याची गरज नाही.',
                    'दस्तावेज सुरक्षित रहते हैं ताकि दोबारा अपलोड न करना पड़े।'
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="flex flex-col items-center text-center mb-5 lg:hidden">
              <VenusLogoImage className="h-16 w-auto mb-2" />
              <VenusOneWordmark size="md" showTagline centered />
            </div>

            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgba(11,30,61,0.08)] border border-slate-100">
              <div className="text-center mb-5">
                <h2 className="text-2xl font-bold text-[#0B1E3D]">
                  {tr('Welcome to', 'स्वागत आहे', 'स्वागत है')}{' '}
                  <span className="text-[#F97316]">Venus One</span>
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {tr(
                    'Mobile Number & 6-Digit PIN',
                    'मोबाईल नंबर आणि ६ अंकी पिन',
                    'मोबाइल नंबर और 6 अंकों का पिन'
                  )}
                </p>
              </div>

              {!isSupabaseReady && (
                <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-sm text-amber-900">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    {tr('Preview Setup Mode', 'प्रिव्ह्यू सेटअप मोड', 'प्रीव्यू सेटअप मोड')}
                  </p>
                  <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                    {tr('Project', 'प्रकल्प', 'प्रोजेक्ट')}{' '}
                    <code className="font-mono font-semibold">{SUPABASE_PROJECT_REF}</code>{' '}
                    {tr(
                      'uses Demo Mode below until live auth keys are added.',
                      'लाइव्ह लॉगिन कीज जोडल्याशिवाय खालील डेमो मोड वापरा.',
                      'लाइव लॉगिन कुंजी जुड़ने तक नीचे डेमो मोड का उपयोग करें।'
                    )}
                  </p>
                </div>
              )}

              {displayError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-mobile"
                    className="block text-sm font-semibold text-[#0B1E3D] mb-1.5"
                  >
                    {tr('Mobile Number', 'मोबाइल क्रमांक', 'मोबाइल नंबर')}
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 bg-white focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100 transition-all overflow-hidden">
                    <div className="flex items-center gap-1.5 pl-3.5 pr-3 py-3 border-r border-slate-200 bg-slate-50/60 shrink-0">
                      <Smartphone className="w-4 h-4 text-[#F97316]" />
                      <span className="text-base font-semibold text-[#0B1E3D] tabular-nums">+91</span>
                    </div>
                    <input
                      id="login-mobile"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder={tr(
                        '10-digit mobile number',
                        '१० अंकी मोबाइल क्रमांक टाका',
                        '10 अंकों का मोबाइल नंबर दर्ज करें'
                      )}
                      value={mobile}
                      onChange={(e) => handleMobileChange(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 py-3 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-pin"
                      className="block text-sm font-semibold text-[#0B1E3D]"
                    >
                      {tr('6-Digit PIN', '६ अंकी पिन', '6 अंकों का पिन')}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#F97316] hover:text-[#EA580C] cursor-pointer"
                    >
                      {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>
                        {showPin
                          ? tr('Hide PIN', 'पिन लपवा', 'पिन छिपाएं')
                          : tr('Show PIN', 'पिन पहा', 'पिन दिखाएं')}
                      </span>
                    </button>
                  </div>
                  <div className="flex items-center rounded-xl border border-slate-200 bg-white focus-within:border-[#F97316] focus-within:ring-2 focus-within:ring-orange-100 transition-all">
                    <div className="pl-3.5 pr-2 text-[#F97316]">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="login-pin"
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      autoComplete="current-password"
                      placeholder={tr('Tap keypad or type 6 digits', 'खालील कीपॅड किंवा ६ अंक टाका', 'नीचे कीपैड या 6 अंक दबाएं')}
                      value={pin}
                      onChange={(e) => handlePinChange(e.target.value)}
                      maxLength={6}
                      className="w-full min-h-[48px] px-2 py-3 text-base text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none tracking-[0.25em] font-bold tabular-nums"
                      required
                    />
                  </div>

                  {/* Large Touch-Friendly Numeric Keypad */}
                  <div
                    className="mt-3 grid grid-cols-3 gap-2"
                    role="group"
                    aria-label={tr('PIN Number Keypad', 'पिन नंबर कीपॅड', 'पिन नंबर कीपैड')}
                  >
                    {keypadKeys.map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        onClick={() => handleKeypadDigit(digit)}
                        className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-[#F97316] active:scale-95 text-lg font-bold text-[#0B1E3D] tabular-nums transition-all cursor-pointer"
                      >
                        {digit}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handlePinChange('')}
                      className="min-h-[48px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-600 transition-colors cursor-pointer"
                    >
                      {tr('Clear', 'पुसा', 'साफ करें')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleKeypadDigit('0')}
                      className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-[#F97316] active:scale-95 text-lg font-bold text-[#0B1E3D] tabular-nums transition-all cursor-pointer"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={handleKeypadBackspace}
                      aria-label={tr('Backspace', 'मागील अंक काढा', 'पिछला अंक हटाएं')}
                      className="min-h-[48px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-[#0B1E3D] transition-colors cursor-pointer"
                    >
                      <Delete className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onOpenSupport}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#F97316] hover:text-[#EA580C] underline underline-offset-2 min-h-[36px] cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>
                      {tr(
                        'Forgot PIN? Contact Support',
                        'पिन विसरलात? मदतीशी संपर्क साधा',
                        'पिन भूल गए? सहायता से संपर्क करें'
                      )}
                    </span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-5 py-3 text-base font-semibold text-white shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? tr('Checking...', 'पडताळणी सुरू आहे...', 'जांच हो रही है...')
                      : tr('Customer Login', 'ग्राहक लॉगिन', 'ग्राहक लॉगिन')}
                  </span>
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-slate-200" />
                <span className="text-xs font-medium text-slate-400">
                  {tr('New to Venus One?', 'व्हीनस वनवर नवीन आहात?', 'व्हीनस वन पर नए हैं?')}
                </span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={onNavigateRegister}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#F97316] bg-white px-5 py-2.5 text-base font-semibold text-[#F97316] hover:bg-orange-50 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {tr(
                    'Register / Create Account',
                    'नवीन नोंदणी / खाते तयार करा',
                    'नया रजिस्ट्रेशन / खाता बनाएं'
                  )}
                </span>
              </button>

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200/80 px-4 py-2 text-sm font-semibold text-[#0B1E3D] transition-colors cursor-pointer"
                >
                  {tr(
                    'Try Demo Mode',
                    'डेमो मोड उघडा',
                    'डेमो मोड खोलें'
                  )}
                </button>

                <MobileAppDownload variant="link" />

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onNavigateStaffLogin}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-orange-50 hover:border-orange-200 px-3 py-1.5 text-xs font-semibold text-[#0B1E3D] whitespace-nowrap cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>{tr('Staff Login', 'स्टाफ लॉगिन')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateAdminLogin}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>{tr('Admin Login', 'अॅडमिन लॉगिन')}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-2 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <p>
                  {tr(
                    'By continuing, you agree to our',
                    'पुढे सुरू ठेवून, आपण आमच्या',
                    'आगे बढ़कर, आप हमारी'
                  )}{' '}
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="font-semibold text-[#F97316] underline cursor-pointer"
                  >
                    {tr('Terms & Conditions', 'अटी व शर्ती', 'नियम व शर्तें')}
                  </button>{' '}
                  {tr('and', 'आणि', 'और')}{' '}
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="font-semibold text-[#F97316] underline cursor-pointer"
                  >
                    {tr('Privacy Policy', 'गोपनीयता धोरण', 'गोपनीयता नीति')}
                  </button>
                  {tr('.', ' यांना सहमती देता.', ' से सहमत होते हैं।')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
