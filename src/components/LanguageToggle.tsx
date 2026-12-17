import React from 'react';
import { Check, Globe } from 'lucide-react';
import { useLanguage, type AppLanguage } from '../context/LanguageContext';

interface LanguageToggleProps {
  compact?: boolean;
  variant?: 'segmented' | 'cards';
}

const LANGUAGE_OPTIONS: Array<{
  code: AppLanguage;
  nativeLabel: string;
  compactLabel: string;
  englishName: string;
}> = [
  { code: 'en', nativeLabel: 'English', compactLabel: 'EN', englishName: 'English' },
  { code: 'mr', nativeLabel: 'मराठी', compactLabel: 'मराठी', englishName: 'Marathi' },
];

export const LanguageToggle: React.FC<LanguageToggleProps> = ({
  compact = false,
  variant = 'segmented',
}) => {
  const { language, setLanguage, tr } = useLanguage();

  if (variant === 'cards') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Globe className="w-4 h-4 text-[#F97316]" />
          <span>{tr('Choose your preferred language', 'आपली पसंतीची भाषा निवडा')}</span>
        </div>
        <div
          className="grid grid-cols-2 gap-2.5"
          role="radiogroup"
          aria-label="Language selection"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setLanguage(opt.code)}
                className={`min-h-[52px] rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? 'border-[#F97316] bg-orange-50 text-[#0B1E3D] ring-1 ring-[#F97316]/30'
                    : 'border-slate-200 bg-white text-[#0B1E3D] hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-base font-bold leading-tight truncate">{opt.nativeLabel}</p>
                  <p className="text-xs text-slate-500 leading-tight mt-0.5 truncate">
                    {opt.englishName}
                  </p>
                </div>
                {active && <Check className="w-4 h-4 text-[#F97316] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={tr('Select language', 'भाषा निवडा')}
      className={`inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/90 shrink-0 select-none ${
        compact ? 'p-0.5 gap-0.5' : 'p-1 gap-1'
      }`}
    >
      {LANGUAGE_OPTIONS.map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-pressed={active}
            onClick={() => setLanguage(opt.code)}
            aria-label={opt.englishName}
            title={opt.englishName}
            className={`font-bold leading-none rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              compact
                ? 'px-2.5 py-2 text-xs min-h-[36px]'
                : 'px-3.5 py-2 text-xs sm:text-sm min-h-[40px]'
            } ${
              active
                ? 'bg-[#F97316] text-white shadow-xs'
                : 'text-[#0B1E3D] hover:bg-white/80 hover:text-[#EA580C]'
            }`}
          >
            {compact ? opt.compactLabel : opt.nativeLabel}
          </button>
        );
      })}
    </div>
  );
};
