import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'en' | 'mr';

interface LanguageContextValue {
  language: AppLanguage;
  isMarathi: boolean;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  tr: (en: string, mr: string, _unused?: string) => string;
  trStatus: (status: string) => string;
  trStage: (stage: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const STORAGE_KEY = 'venus_one_ui_lang';

const STATUS_MARATHI_MAP: Record<string, string> = {
  pending: 'प्रलंबित',
  unpaid: 'बाकी',
  in_progress: 'प्रक्रियेत',
  processing: 'प्रक्रियेत',
  action_required: 'कृती आवश्यक',
  completed: 'पूर्ण झाले',
  rejected: 'नाकारले',
  approved: 'मंजूर',
  active: 'सक्रिय',
  suspended: 'निलंबित',
  paid: 'भरणा पूर्ण',
  failed: 'अयशस्वी',
  refunded: 'परतावा',
  verified: 'तपासलेले',
  available: 'उपलब्ध',
  used: 'वापरलेले',
  expired: 'मुदत संपली',
  credited: 'जमा झाले',
  eligible: 'पात्र',
  pay_now: 'आता भरा (ऑनलाइन)',
  pay_later: 'नंतर भरा (रोख / ऑफलाइन)',
};

const STAGE_MARATHI_MAP: Record<string, string> = {
  submitted: 'अर्ज सादर केला',
  document_verification: 'कागदपत्र तपासणी',
  processing: 'प्रक्रियेत',
  govt_portal_submission: 'शासकीय पोर्टलवर सादर',
  completed: 'पूर्ण झाले',
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'mr' || saved === 'en') {
        return saved;
      }
      return 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage restrictions in private contexts
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang === 'mr' ? 'mr' : 'en');
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => (prev === 'en' ? 'mr' : 'en'));
  }, []);

  const tr = useCallback(
    (en: string, mr: string, _unused?: string) => (language === 'mr' ? mr : en),
    [language]
  );

  const trStatus = useCallback(
    (status: string) => {
      const normalized = status.toLowerCase().replace(/\s+/g, '_');
      if (language === 'mr') {
        return STATUS_MARATHI_MAP[normalized] ?? status.replace(/_/g, ' ');
      }
      return status.replace(/_/g, ' ');
    },
    [language]
  );

  const trStage = useCallback(
    (stage: string) => {
      const normalized = stage.toLowerCase().replace(/\s+/g, '_');
      if (language === 'mr') {
        return STAGE_MARATHI_MAP[normalized] ?? stage.replace(/_/g, ' ');
      }
      return stage.replace(/_/g, ' ');
    },
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        isMarathi: language === 'mr',
        setLanguage,
        toggleLanguage,
        tr,
        trStatus,
        trStage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

/**
 * Wraps non-customer portals (Staff, Lead Manager, Admin) so they always stay in English
 * without overwriting the customer's saved Marathi/English preference in localStorage.
 */
export const ForceEnglishScope: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const parent = useContext(LanguageContext);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = 'en';
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language: 'en',
      isMarathi: false,
      setLanguage: parent?.setLanguage ?? (() => {}),
      toggleLanguage: parent?.toggleLanguage ?? (() => {}),
      tr: (en: string) => en,
      trStatus: (status: string) => status.replace(/_/g, ' '),
      trStage: (stage: string) => stage.replace(/_/g, ' '),
    }),
    [parent]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
