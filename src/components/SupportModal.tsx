import React from 'react';
import { Headphones, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SupportPage } from './SupportPage';

interface SupportModalProps {
  open: boolean;
  onClose: () => void;
  hasActiveMembership?: boolean;
}

export const SupportModal: React.FC<SupportModalProps> = ({
  open,
  onClose,
  hasActiveMembership = false,
}) => {
  const { tr } = useLanguage();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-100 max-h-[88vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0 mt-0.5">
              <Headphones className="w-4 h-4" />
            </span>
            <div>
              <h2 id="support-modal-title" className="text-base sm:text-lg font-bold text-[#0B1E3D]">
                {tr(
                  'Help & Support — Venus One',
                  'मदत व सहाय्य — व्हीनस वन',
                  'मदद और सहायता — वीनस वन'
                )}
              </h2>
              <p className="text-xs text-[#EA580C] font-medium mt-0.5">
                {tr(
                  "Need help? We're always here to assist you.",
                  'काही अडचण आहे? आम्हाला सांगा, आम्ही मदतीसाठी आहोत.',
                  'कोई परेशानी है? हमें बताइए, हम आपकी मदद के लिए हैं।'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close Help & Support', 'बंद करा', 'बंद करें')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 overflow-y-auto">
          <SupportPage isModal hasActiveMembership={hasActiveMembership} />
        </div>

        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#F97316] text-white text-xs font-semibold hover:bg-[#EA580C] cursor-pointer"
          >
            {tr('Close', 'बंद करा', 'बंद करें')}
          </button>
        </div>
      </div>
    </div>
  );
};
