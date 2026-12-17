import React, { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useLanguage } from '../context/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { VenusLogoImage, VenusOneWordmark } from './VenusBrand';

export const SplashScreen: React.FC<{ onContinue: () => void }> = ({ onContinue }) => {
  const { tr } = useLanguage();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onContinue();
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [onContinue]);

  return (
    <div className="min-h-screen w-full bg-white flex flex-col items-center justify-between px-6 py-8 relative overflow-hidden">
      <div className="w-full max-w-md flex items-center justify-between pt-2">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          {APP_CONFIG.brandName}
        </span>
        <LanguageToggle compact />
      </div>

      <div className="flex flex-col items-center text-center max-w-sm">
        <div className="p-5 rounded-3xl bg-white shadow-[0_8px_30px_rgba(249,115,22,0.12)] border border-orange-100 mb-6">
          <VenusLogoImage className="h-24 w-auto" />
        </div>
        <VenusOneWordmark size="lg" showTagline centered />
        <p className="mt-4 text-sm text-slate-500">
          {tr(
            'Customer portal for government, business, banking & digital services.',
            'शासकीय, व्यवसाय, बँकिंग आणि डिजिटल सेवांसाठी ग्राहक पोर्टल.',
            'सरकारी, व्यवसाय, बैंकिंग और डिजिटल सेवाओं के लिए ग्राहक पोर्टल।'
          )}
        </p>
      </div>

      <div className="w-full max-w-xs flex flex-col items-center gap-4">
        <button
          type="button"
          onClick={onContinue}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#EA580C] transition-colors cursor-pointer"
        >
          <span>{tr('Continue', 'पुढे जा', 'आगे बढ़ें')}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <div className="h-1 w-28 rounded-full bg-orange-100 overflow-hidden" aria-hidden="true">
          <div className="h-full w-2/3 bg-[#F97316] rounded-full" />
        </div>
      </div>
    </div>
  );
};
