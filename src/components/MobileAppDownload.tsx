import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../context/LanguageContext';
import { fetchSupportConfig } from '../services/supabaseRepository';
import { usePWAInstall } from './PWAInstallButton';

interface MobileAppDownloadProps {
  variant?: 'compact' | 'card' | 'link';
  apkUrl?: string | null;
  apkVersion?: string | null;
}

export function sanitizeApkDownloadUrl(rawUrl?: string | null): string | null {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return null;
  }
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const MobileAppDownload: React.FC<MobileAppDownloadProps> = ({
  variant = 'compact',
  apkUrl: propApkUrl,
  apkVersion: propApkVersion,
}) => {
  const { tr } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [resolvedApkUrl, setResolvedApkUrl] = useState<string | null>(() =>
    sanitizeApkDownloadUrl(propApkUrl || APP_CONFIG.mobileApp.apkUrl)
  );
  const [resolvedVersion, setResolvedVersion] = useState<string>(
    propApkVersion || APP_CONFIG.mobileApp.apkVersion
  );
  const [installSuccess, setInstallSuccess] = useState(false);

  useEffect(() => {
    const direct = sanitizeApkDownloadUrl(propApkUrl);
    if (direct) {
      setResolvedApkUrl(direct);
      if (propApkVersion) setResolvedVersion(propApkVersion);
      return;
    }

    let cancelled = false;
    fetchSupportConfig()
      .then((cfg) => {
        if (cancelled) return;
        const fromBackend = sanitizeApkDownloadUrl(cfg.androidApkUrl || APP_CONFIG.mobileApp.apkUrl);
        setResolvedApkUrl(fromBackend);
        if (cfg.androidApkVersion) {
          setResolvedVersion(cfg.androidApkVersion);
        }
      })
      .catch(() => {
        // Keep config fallback
      });
    return () => {
      cancelled = true;
    };
  }, [propApkUrl, propApkVersion]);

  const handleInstallAppClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) setInstallSuccess(true);
      return;
    }
    setModalOpen(true);
  };

  const triggerButton =
    variant === 'card' ? (
      <div className="rounded-2xl bg-white p-5 border border-orange-200/80 shadow-[0_2px_12px_rgba(11,30,61,0.05)] space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#0B1E3D]">
                {tr('Download Venus One Mobile App', 'व्हीनस वन मोबाईल ॲप डाउनलोड करा')}
              </h3>
              <span className="rounded-lg bg-orange-50 border border-orange-200 px-2 py-0.5 text-[11px] font-bold text-[#EA580C]">
                APK · v{resolvedVersion}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-0.5">
              {tr(
                'Use Venus One on your Android phone with your same account, requests & payments synced to one backend.',
                'तुमच्याच खात्यासह Android मोबाईलवर व्हीनस वन वापरा — सर्व अर्ज आणि पेमेंट्स एकाच सर्व्हरशी जोडलेले राहतात.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          {resolvedApkUrl ? (
            <a
              href={resolvedApkUrl}
              download={APP_CONFIG.mobileApp.apkFileName}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{tr('Download venus-one.apk', 'venus-one.apk डाउनलोड करा')}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleInstallAppClick}
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{tr('Download Mobile App (APK / Install)', 'मोबाईल ॲप डाउनलोड करा')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-[#0B1E3D] transition-colors cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#F97316]" />
            <span>{tr('Install Guide', 'इंस्टॉल माहिती')}</span>
          </button>
        </div>
      </div>
    ) : variant === 'link' ? (
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50/80 hover:bg-orange-100 px-4 py-2.5 text-sm font-bold text-[#EA580C] transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{tr('Download Venus One Mobile App (APK)', 'व्हीनस वन मोबाईल ॲप (APK) डाउनलोड करा')}</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-orange-50 border border-orange-200 px-3 py-2 text-xs font-bold text-[#EA580C] hover:bg-orange-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">{tr('Get Mobile App', 'मोबाईल ॲप')}</span>
        <span className="sm:hidden">{tr('App', 'ॲप')}</span>
      </button>
    );

  return (
    <>
      {triggerButton}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-app-download-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-[#F97316] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </span>
                <div>
                  <h2 id="mobile-app-download-title" className="text-lg font-bold text-[#0B1E3D]">
                    {tr('Venus One Mobile App', 'व्हीनस वन मोबाईल ॲप')}
                  </h2>
                  <p className="text-xs font-semibold text-[#EA580C]">
                    {tr('Same Account · Single Backend', 'एकच खाते · थेट सिंक')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={tr('Close', 'बंद करा')}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5 text-sm text-emerald-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <p>
                {tr(
                  'Log in with your same 10-digit mobile number and 6-digit PIN. All requests, documents, and payments use the same live Venus One backend.',
                  'तुमच्याच १०-अंकी मोबाईल नंबर आणि ६-अंकी पिनने लॉगिन करा. सर्व अर्ज, कागदपत्रे आणि पेमेंट्स एकाच थेट सर्व्हरवर जतन राहतात.'
                )}
              </p>
            </div>

            {/* Option 1: Direct Android APK Download */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/70">
              <div className="flex items-center justify-between gap-2">
                <p className="text-base font-bold text-[#0B1E3D]">
                  {tr('1. Android APK Download', '१. Android APK डाउनलोड')}
                </p>
                <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">
                  v{resolvedVersion}
                </span>
              </div>

              {resolvedApkUrl ? (
                <>
                  <a
                    href={resolvedApkUrl}
                    download={APP_CONFIG.mobileApp.apkFileName}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{tr('Download venus-one.apk', 'venus-one.apk डाउनलोड करा')}</span>
                    <ExternalLink className="w-4 h-4 shrink-0 opacity-80" />
                  </a>
                  <ol className="text-xs sm:text-sm text-slate-600 space-y-1 list-decimal pl-5">
                    <li>{tr('Tap Download venus-one.apk above.', 'वरील venus-one.apk डाउनलोड बटणावर टॅप करा.')}</li>
                    <li>{tr('Open the downloaded file on your Android phone.', 'डाउनलोड झालेली फाईल तुमच्या Android फोनवर उघडा.')}</li>
                    <li>{tr('Tap Install (allow browser if prompted) and sign in.', 'Install वर टॅप करा आणि तुमच्या पिनने लॉगिन करा.')}</li>
                  </ol>
                </>
              ) : (
                <div className="rounded-xl bg-white border border-amber-200 p-3 text-xs sm:text-sm text-amber-900 space-y-1">
                  <p className="font-bold">
                    {tr('APK file link not added yet by Admin', 'अॅडमिनने अद्याप APK लिंक जोडलेली नाही')}
                  </p>
                  <p>
                    {tr(
                      'Admin can paste or upload venus-one.apk in Admin → Settings / Website & App. Meanwhile, use Option 2 below to install the Venus One mobile app immediately.',
                      'अॅडमिन Settings मध्ये venus-one.apk लिंक जोडू शकतात. तोपर्यंत खालील पर्याय २ वापरून लगेच मोबाईल ॲप इंस्टॉल करा.'
                    )}
                  </p>
                </div>
              )}
            </div>

            {/* Option 2: Instant Install App (PWA on Android / iPhone) */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <p className="text-base font-bold text-[#0B1E3D]">
                {tr('2. Instant Install App (Android & iPhone)', '२. त्वरित मोबाईल ॲप इंस्टॉल (Android व iPhone)')}
              </p>

              {isInstalled || installSuccess ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center gap-2 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{tr('Venus One is already installed on this device.', 'व्हीनस वन ॲप या डिव्हाइसवर आधीच इंस्टॉल आहे.')}</span>
                </div>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setInstallSuccess(true);
                  }}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-slate-800 px-4 py-3 text-sm font-bold text-white transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#F97316]" />
                  <span>{tr('Install Venus One App Now', 'व्हीनस वन ॲप आता इंस्टॉल करा')}</span>
                </button>
              ) : isIOS ? (
                <ol className="text-xs sm:text-sm text-slate-600 space-y-1.5 list-decimal pl-5">
                  <li className="flex items-start gap-1">
                    <span>
                      {tr(
                        'Tap the Share icon in Safari at the bottom.',
                        'Safari मधील खालील Share बटणावर टॅप करा.'
                      )}
                    </span>
                    <Share className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                  </li>
                  <li>{tr('Tap "Add to Home Screen".', '"Add to Home Screen" निवडा.')}</li>
                  <li>{tr('Tap "Add" — Venus One app icon will appear on your phone.', '"Add" वर टॅप करा — होम स्क्रीनवर ॲप येईल.')}</li>
                </ol>
              ) : (
                <ol className="text-xs sm:text-sm text-slate-600 space-y-1.5 list-decimal pl-5">
                  <li>{tr('Open Chrome menu (⋮ top-right corner).', 'Chrome मधील वरच्या उजव्या कोपऱ्यातील (⋮) मेनूवर टॅप करा.')}</li>
                  <li>{tr('Tap "Install app" or "Add to Home screen".', '"Install app" किंवा "Add to Home screen" वर टॅप करा.')}</li>
                  <li>{tr('Confirm Install to launch Venus One like an Android app.', 'Install वर टॅप करून व्हीनस वन ॲप सुरू करा.')}</li>
                </ol>
              )}
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-bold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
            >
              {tr('Close', 'बंद करा')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
