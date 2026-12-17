import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { tr } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors cursor-pointer'
            : 'min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-orange-50 border border-orange-200 px-3.5 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{tr('Install Venus One App', 'व्हीनस वन ॲप इंस्टॉल करा', 'व्हीनस वन ऐप इंस्टॉल करें')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-[#EA580C] hover:bg-orange-100 transition-colors cursor-pointer'
              : 'min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Share className="w-4 h-4 shrink-0 text-[#F97316]" />
          <span>{tr('Install on iOS', 'iOS वर इंस्टॉल करा', 'iOS पर इंस्टॉल करें')}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-100">
              <div className="flex items-start justify-between gap-3">
                <h3 id="ios-install-title" className="text-lg font-bold text-[#0B1E3D]">
                  {tr('Install Venus One on iPhone', 'iPhone वर व्हीनस वन इंस्टॉल करा', 'iPhone पर व्हीनस वन इंस्टॉल करें')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={tr('Close instructions', 'सूचना बंद करा', 'निर्देश बंद करें')}
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal pl-5">
                <li>{tr('Tap the Share button in your Safari toolbar.', 'Safari मधील Share बटणावर टॅप करा.', 'Safari टूलबार में Share बटन पर टैप करें।')}</li>
                <li>{tr('Scroll down and tap Add to Home Screen.', 'खाली स्क्रोल करून Add to Home Screen वर टॅप करा.', 'नीचे स्क्रॉल करें और Add to Home Screen पर टैप करें।')}</li>
                <li>{tr('Tap Add to install Venus One.', 'व्हीनस वन इंस्टॉल करण्यासाठी Add वर टॅप करा.', 'व्हीनस वन इंस्टॉल करने के लिए Add पर टैप करें।')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#F97316] py-2.5 text-sm font-semibold text-white hover:bg-[#EA580C] transition-colors"
              >
                {tr('Got it', 'समजले', 'समझ गया')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
