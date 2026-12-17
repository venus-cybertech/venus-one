import React from 'react';
import {
  Briefcase,
  Building2,
  Cctv,
  Compass,
  Cpu,
  CreditCard,
  FileCheck2,
  Globe,
  GraduationCap,
  Headphones,
  HeartPulse,
  Home,
  Landmark,
  Megaphone,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import type {
  BusinessDivision,
  BusinessDivisionIconKey,
  BusinessDivisionListedService,
  ServiceItem,
} from '../types/database';
import { SERVICE_MEDIA_ASSETS, sanitizeImageUrl } from './serviceMedia';

export const DEFAULT_BUSINESS_DIVISIONS: BusinessDivision[] = [
  {
    id: 'venus-public-services',
    slug: 'venus-public-services',
    name: 'Venus Public Services',
    name_mr: 'व्हीनस पब्लिक सर्व्हिसेस',
    name_hi: 'वीनस पब्लिक सर्विसेज',
    short_description:
      'PAN & Passport services, Government certificates, Business & Tax compliance, Jeevan Pramaan and Insurance support.',
    short_description_mr:
      'पॅन व पासपोर्ट सेवा, शासकीय प्रमाणपत्रे, व्यवसाय व कर नोंदणी, जीवन प्रमाण आणि विमा सहाय्य.',
    short_description_hi:
      'पैन व पासपोर्ट सेवाएं, सरकारी प्रमाणपत्र, व्यवसाय व टैक्स पंजीकरण, जीवन प्रमाण और बीमा सहायता।',
    full_description:
      'Authorized citizen facilitation desk providing verified filing across PAN & Passport applications, revenue certificates, Jeevan Pramaan life certificates, business licensing, GST filings, and insurance & loan documentation support.',
    image_url: null,
    icon_key: 'landmark',
    sort_order: 1,
    is_visible: true,
    listed_services: [
      {
        id: 'vps-life-cert',
        title: 'Jeevan Pramaan Life Certificates',
        description:
          'Same-day biometric life certificate submission and PPO verification for pensioners.',
        icon_key: 'file_check',
        linked_service_id: 'svc-jeevan-pramaan',
        linked_service_keywords: ['jeevan pramaan', 'life certificate', 'pension'],
        is_active: true,
      },
      {
        id: 'vps-pan-passport',
        title: 'Passport Services',
        description: 'New, renewal and Tatkal passport appointment assistance with KYC review.',
        icon_key: 'shield_check',
        linked_service_id: 'svc-passport',
        linked_service_keywords: ['passport'],
        is_active: true,
      },
      {
        id: 'vps-pan-card',
        title: 'PAN Card Services',
        description: 'New PAN issuance, name/DOB correction and reprint assistance.',
        icon_key: 'credit_card',
        linked_service_id: 'svc-pan',
        linked_service_keywords: ['pan card', 'pan'],
        is_active: true,
      },
      {
        id: 'vps-govt-docs',
        title: 'Government Documentation',
        description: 'Income, Domicile, Driving Licence and citizen e-Governance certificates.',
        icon_key: 'building_2',
        linked_service_id: 'svc-life-cert',
        linked_service_keywords: ['income', 'domicile', 'driving', 'certificate'],
        is_active: true,
      },
      {
        id: 'vps-biz-tax',
        title: 'Business & Tax Compliance',
        description: 'Shop Act Licence, Udyam MSME, GST registration and Class 3 DSC tokens.',
        icon_key: 'briefcase',
        linked_service_id: 'svc-shop-act',
        linked_service_keywords: ['shop act', 'udyam', 'gst', 'business', 'dsc'],
        is_active: true,
      },
    ],
  },
  {
    id: 'venus-cybertech-institute',
    slug: 'venus-cybertech-institute',
    name: 'Venus Cybertech Institute',
    name_mr: 'व्हीनस सायबरटेक इन्स्टिट्यूट',
    name_hi: 'वीनस साइबरटेक इंस्टीट्यूट',
    short_description:
      'Computer Courses, CCC, Cyber Security, Ethical Hacking, Tally Prime, Data Science & AI, Hardware & Networking.',
    short_description_mr:
      'संगणक अभ्यासक्रम, CCC, सायबर सुरक्षा, एथिकल हॅकिंग, Tally, डेटा सायन्स व AI, हार्डवेअर व नेटवर्किंग.',
    short_description_hi:
      'कंप्यूटर कोर्स, CCC, साइबर सुरक्षा, एथिकल हैकिंग, Tally, डेटा साइंस व AI, हार्डवेयर व नेटवर्किंग।',
    full_description:
      'Practical desktop computer lab and career training center offering government-recognized CCC literacy, Tally Prime accounting with GST, Cyber Security & Ethical Hacking fundamentals, Data Science & AI, and Hardware & Networking batches.',
    image_url: null,
    icon_key: 'graduation',
    sort_order: 2,
    is_visible: true,
    listed_services: [
      {
        id: 'vci-ccc',
        title: 'Computer Courses & CCC',
        description:
          'Government-recognized CCC certification, MS Office and bilingual office automation.',
        icon_key: 'graduation',
        linked_service_id: 'svc-ccc',
        linked_service_keywords: ['ccc', 'computer', 'course'],
        is_active: true,
      },
      {
        id: 'vci-tally',
        title: 'Tally Prime with GST',
        description: 'Hands-on accounting, GST billing, TDS returns and inventory lab practice.',
        icon_key: 'briefcase',
        linked_service_id: 'svc-ccc',
        linked_service_keywords: ['tally', 'accounting'],
        is_active: true,
      },
      {
        id: 'vci-cyber',
        title: 'Cyber Security & Ethical Hacking',
        description: 'Network defense, security fundamentals and practical lab training.',
        icon_key: 'shield_check',
        linked_service_keywords: ['cyber', 'hacking', 'security'],
        is_active: true,
      },
      {
        id: 'vci-data-ai',
        title: 'Data Science & AI',
        description: 'Python analytics, data visualization and practical AI workflow tools.',
        icon_key: 'cpu',
        linked_service_keywords: ['data science', 'ai'],
        is_active: true,
      },
      {
        id: 'vci-hw-net',
        title: 'Hardware & Networking',
        description: 'PC assembly, OS setup, LAN cabling, routers and troubleshooting.',
        icon_key: 'cctv',
        linked_service_keywords: ['hardware', 'networking'],
        is_active: true,
      },
    ],
  },
  {
    id: 'venus-college-health-sciences',
    slug: 'venus-college-health-sciences',
    name: 'Venus College of Health Sciences',
    name_mr: 'व्हीनस कॉलेज ऑफ हेल्थ सायन्सेस',
    name_hi: 'वीनस कॉलेज ऑफ हेल्थ साइंसेज',
    short_description:
      'Paramedical Education, Allied Health Courses, Medical Lab Training and Career Guidance.',
    short_description_mr:
      'पॅरामेडिकल शिक्षण, आरोग्य विज्ञान अभ्यासक्रम, लॅब प्रशिक्षण आणि करिअर मार्गदर्शन.',
    short_description_hi:
      'पैरामेडिकल शिक्षा, स्वास्थ्य विज्ञान पाठ्यक्रम, लैब प्रशिक्षण और करियर मार्गदर्शन।',
    full_description:
      'Dedicated healthcare education and paramedical training institute guiding students into allied healthcare courses, medical laboratory practice, and patient care skill programs.',
    image_url: null,
    icon_key: 'heart_pulse',
    sort_order: 3,
    is_visible: true,
    listed_services: [
      {
        id: 'vchs-paramed',
        title: 'Paramedical Education',
        description: 'Guided admission and career skill training for allied healthcare roles.',
        icon_key: 'graduation',
        linked_service_keywords: ['paramedical'],
        is_active: true,
      },
      {
        id: 'vchs-services',
        title: 'Allied Health Courses',
        description: 'Medical lab technology, nursing assistant and clinical training programs.',
        icon_key: 'heart_pulse',
        linked_service_keywords: ['healthcare', 'health'],
        is_active: true,
      },
      {
        id: 'vchs-equipment',
        title: 'Clinical Lab & Diagnostic Training',
        description: 'Practical hands-on laboratory equipment and diagnostic procedures training.',
        icon_key: 'shield_check',
        linked_service_keywords: ['equipment', 'medical'],
        is_active: true,
      },
    ],
  },
  {
    id: 'venus-estore',
    slug: 'venus-estore',
    name: 'Venus E-Store',
    name_mr: 'व्हीनस ई-स्टोअर',
    name_hi: 'वीनस ई-स्टोर',
    short_description:
      'Computers, Laptops, CCTV, Networking Products, Electronics, Accessories and Installation Services.',
    short_description_mr:
      'संगणक, लॅपटॉप, CCTV, नेटवर्किंग उत्पादने, इलेक्ट्रॉनिक्स, अ‍ॅक्सेसरीज आणि इन्स्टॉलेशन सेवा.',
    short_description_hi:
      'कंप्यूटर, लैपटॉप, CCTV, नेटवर्किंग उत्पाद, इलेक्ट्रॉनिक्स, एक्सेसरीज़ और इंस्टॉलेशन सेवाएं।',
    full_description:
      'Complete IT hardware, surveillance and electronics supply desk for homes, offices, schools and shops—offering branded desktops, business laptops, HD/IP CCTV camera systems, Wi-Fi routers, genuine accessories, and on-site installation support.',
    image_url: null,
    icon_key: 'shopping_bag',
    sort_order: 4,
    is_visible: true,
    listed_services: [
      {
        id: 'ves-computers',
        title: 'Computers & Laptops',
        description: 'Business laptops, custom office desktops, SSD & RAM upgrades.',
        icon_key: 'cpu',
        linked_service_keywords: ['computer', 'laptop'],
        is_active: true,
      },
      {
        id: 'ves-cctv',
        title: 'CCTV & Surveillance Products',
        description: 'HD & IP security cameras, DVR/NVR setup and mobile view configuration.',
        icon_key: 'cctv',
        linked_service_keywords: ['cctv', 'camera'],
        is_active: true,
      },
      {
        id: 'ves-networking',
        title: 'Networking Products',
        description: 'Routers, gigabit switches, Cat6 cabling and office Wi-Fi coverage.',
        icon_key: 'globe',
        linked_service_keywords: ['networking', 'router'],
        is_active: true,
      },
      {
        id: 'ves-electronics',
        title: 'Electronics & Accessories',
        description: 'Printers, biometric scanners, UPS backups, monitors and accessories.',
        icon_key: 'shopping_bag',
        linked_service_keywords: ['electronics', 'accessories'],
        is_active: true,
      },
      {
        id: 'ves-install',
        title: 'Installation Services',
        description: 'On-site CCTV mounting, workstation networking and printer installation.',
        icon_key: 'briefcase',
        linked_service_keywords: ['installation'],
        is_active: true,
      },
    ],
  },
  {
    id: 'venus-digital-services',
    slug: 'venus-digital-services',
    name: 'Venus Digital Services',
    name_mr: 'व्हीनस डिजिटल सर्व्हिसेस',
    name_hi: 'वीनस डिजिटल सर्विसेज',
    short_description:
      'Digital Marketing, Social Media Management, Website Development, Graphic Design and Branding.',
    short_description_mr:
      'डिजिटल मार्केटिंग, सोशल मीडिया मॅनेजमेंट, वेबसाइट डेव्हलपमेंट, ग्राफिक डिझाइन आणि ब्रँडिंग.',
    short_description_hi:
      'डिजिटल मार्केटिंग, सोशल मीडिया मैनेजमेंट, वेबसाइट डेवलपमेंट, ग्राफिक डिज़ाइन और ब्रांडिंग।',
    full_description:
      'Creative technology and growth studio helping local businesses build strong online presence with responsive websites, social media management, performance marketing campaigns, cohesive brand identities, and print/digital graphics.',
    image_url: null,
    icon_key: 'megaphone',
    sort_order: 5,
    is_visible: true,
    listed_services: [
      {
        id: 'vds-marketing',
        title: 'Digital Marketing',
        description: 'Google Business Profile growth, local SEO and targeted ad campaigns.',
        icon_key: 'megaphone',
        linked_service_keywords: ['digital marketing'],
        is_active: true,
      },
      {
        id: 'vds-social',
        title: 'Social Media Management',
        description: 'Content calendars, reels, creatives and consistent brand presence.',
        icon_key: 'globe',
        linked_service_keywords: ['social media'],
        is_active: true,
      },
      {
        id: 'vds-web',
        title: 'Website Development',
        description: 'Responsive mobile-friendly business websites and inquiry workflows.',
        icon_key: 'cpu',
        linked_service_keywords: ['website', 'web'],
        is_active: true,
      },
      {
        id: 'vds-branding',
        title: 'Graphic Design & Branding',
        description: 'Logos, brochures, social creatives, visiting cards and brand identity.',
        icon_key: 'file_check',
        linked_service_keywords: ['graphic', 'branding'],
        is_active: true,
      },
    ],
  },
];

const ICON_MAP: Record<BusinessDivisionIconKey, React.ComponentType<{ className?: string }>> = {
  landmark: Landmark,
  file_check: FileCheck2,
  briefcase: Briefcase,
  shield_check: ShieldCheck,
  megaphone: Megaphone,
  building_2: Building2,
  graduation: GraduationCap,
  cctv: Cctv,
  heart_pulse: HeartPulse,
  headphones: Headphones,
  compass: Compass,
  credit_card: CreditCard,
  shopping_bag: ShoppingBag,
  home: Home,
  cpu: Cpu,
  globe: Globe,
};

export function resolveDivisionLucideIcon(
  iconKey?: string | null
): React.ComponentType<{ className?: string }> {
  if (iconKey && iconKey in ICON_MAP) {
    return ICON_MAP[iconKey as BusinessDivisionIconKey];
  }
  return Building2;
}

export function resolveFallbackBusinessImage(
  division?: Pick<BusinessDivision, 'id' | 'slug' | 'icon_key' | 'name'> | null
): string {
  const key = `${division?.id ?? ''} ${division?.slug ?? ''} ${division?.name ?? ''}`.toLowerCase();
  if (key.includes('estore') || key.includes('e-store') || key.includes('cctv')) {
    return SERVICE_MEDIA_ASSETS.businessEstoreImg;
  }
  if (key.includes('health') || key.includes('medical') || key.includes('paramed')) {
    return SERVICE_MEDIA_ASSETS.businessHealthcareImg;
  }
  if (key.includes('digital') || key.includes('marketing') || key.includes('website')) {
    return SERVICE_MEDIA_ASSETS.businessDigitalImg;
  }
  if (key.includes('institute') || key.includes('computer') || key.includes('cybertech') || key.includes('skill')) {
    return SERVICE_MEDIA_ASSETS.instituteDeskImg;
  }
  if (key.includes('public') || key.includes('citizen')) {
    return SERVICE_MEDIA_ASSETS.citizenDeskImg;
  }

  switch (division?.icon_key) {
    case 'graduation':
      return SERVICE_MEDIA_ASSETS.instituteDeskImg;
    case 'shopping_bag':
    case 'cctv':
    case 'cpu':
      return SERVICE_MEDIA_ASSETS.businessEstoreImg;
    case 'heart_pulse':
      return SERVICE_MEDIA_ASSETS.businessHealthcareImg;
    case 'megaphone':
    case 'globe':
      return SERVICE_MEDIA_ASSETS.businessDigitalImg;
    default:
      return SERVICE_MEDIA_ASSETS.citizenDeskImg;
  }
}

export function resolveBusinessImage(
  division?: Pick<BusinessDivision, 'id' | 'slug' | 'icon_key' | 'name' | 'image_url'> | null
): { primary: string; fallback: string } {
  const fallback = resolveFallbackBusinessImage(division);
  const custom = sanitizeImageUrl(division?.image_url);
  return {
    primary: custom || fallback,
    fallback,
  };
}

export interface ResolvedDivisionServiceItem {
  listed: BusinessDivisionListedService;
  catalogService: ServiceItem | null;
}

export function resolveActiveDivisionServices(
  division: BusinessDivision,
  catalogServices: ServiceItem[]
): ResolvedDivisionServiceItem[] {
  const byId = new Map(catalogServices.map((s) => [s.id, s]));

  const results: ResolvedDivisionServiceItem[] = [];
  for (const item of division.listed_services ?? []) {
    if (item.is_active === false) continue;

    let matched: ServiceItem | null = null;
    if (item.linked_service_id) {
      const candidate = byId.get(item.linked_service_id);
      if (candidate) {
        if (candidate.is_active === false) {
          continue;
        }
        matched = candidate;
      }
    }

    if (!matched && Array.isArray(item.linked_service_keywords) && item.linked_service_keywords.length > 0) {
      const kws = item.linked_service_keywords.map((k) => k.toLowerCase());
      const found = catalogServices.find((svc) => {
        if (svc.is_active === false) return false;
        const hay = `${svc.name} ${svc.slug ?? ''} ${svc.description ?? ''} ${svc.category_name ?? ''}`.toLowerCase();
        return kws.some((kw) => hay.includes(kw));
      });
      if (found) matched = found;
    }

    results.push({ listed: item, catalogService: matched });
  }

  return results;
}
