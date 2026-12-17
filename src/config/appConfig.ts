export const SUPABASE_PROJECT_REF = 'bufogcathoyabdpoghbm';

export function normalizeSupportPhone(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits || digits.includes('7028749192')) {
    return '+91 93565 42082';
  }
  return trimmed;
}

export function normalizeSupportWhatsapp(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits || digits.includes('7028749192')) {
    return '919356542082';
  }
  return digits;
}

export function normalizeSupportHours(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (
    !trimmed ||
    /24\/7\s*[-–—·]?\s*available\s*anytime/i.test(trimmed) ||
    /^(available|avelebal)\s*anytime$/i.test(trimmed)
  ) {
    return 'Available Anytime';
  }
  return trimmed;
}

export const APP_CONFIG = {
  appName: 'Venus One',
  brandName: 'Venus Group',
  tagline: 'ONE PLATFORM. EVERY SERVICE.',
  logoPath: '/assets/aistudio/ChatGPT_Image_Sep_26__2026__12_39_38_PM__2__988f3f3f.png',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || `https://${SUPABASE_PROJECT_REF}.supabase.co`,
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '',
  documentsBucket: (import.meta.env.VITE_SUPABASE_DOCUMENTS_BUCKET as string | undefined)?.trim() || 'customer-documents',
  office: {
    centerName:
      (import.meta.env.VITE_OFFICE_NAME as string | undefined)?.trim() ||
      'Venus Public Services & Venus Cybertech Institute',
    addressLine:
      (import.meta.env.VITE_OFFICE_ADDRESS as string | undefined)?.trim() ||
      'Venus Digital Complex, Citizen Facilitation Desk & Institute',
    mapUrl:
      (import.meta.env.VITE_OFFICE_MAP_URL as string | undefined)?.trim() ||
      'https://www.google.com/maps/search/?api=1&query=Venus+Public+Services',
  },
  support: {
    phone: normalizeSupportPhone(import.meta.env.VITE_SUPPORT_PHONE as string | undefined),
    whatsapp: normalizeSupportWhatsapp(import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined),
    email: (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim() || '',
    hours: normalizeSupportHours(import.meta.env.VITE_SUPPORT_HOURS as string | undefined),
  },
  mobileApp: {
    apkUrl: (import.meta.env.VITE_ANDROID_APK_URL as string | undefined)?.trim() || '',
    apkFileName: 'venus-one.apk',
    apkVersion: (import.meta.env.VITE_ANDROID_APK_VERSION as string | undefined)?.trim() || '1.0.0',
  },
};

export const isSupabaseConfigured = Boolean(
  APP_CONFIG.supabaseUrl && APP_CONFIG.supabaseAnonKey
);

export const SERVICE_TABS = [
  'All Services',
  'Government',
  'Education',
  'Certificates',
  'Business',
  'Transport',
  'Other Services',
] as const;

export type ServiceTabLabel = (typeof SERVICE_TABS)[number];

export const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
] as const;

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB
