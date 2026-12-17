import heroCenterImg from '../assets/images/hero_venus_center_1796371932745.jpg';
import citizenDeskImg from '../assets/images/desk_citizen_services_1796371932947.jpg';
import businessDeskImg from '../assets/images/desk_business_compliance_1796371934005.jpg';
import instituteDeskImg from '../assets/images/desk_computer_institute_1796371933697.jpg';
import lifeCertImg from '../assets/images/service_life_certificates_1796386027131.jpg';
import businessEstoreImg from '../assets/images/business_venus_estore_1796386333370.jpg';
import businessHealthcareImg from '../assets/images/business_venus_healthcare_1796386333836.jpg';
import businessDigitalImg from '../assets/images/business_venus_digital_1796386335049.jpg';
import type { ServiceItem } from '../types/database';

export const SERVICE_MEDIA_ASSETS = {
  heroCenterImg,
  citizenDeskImg,
  businessDeskImg,
  instituteDeskImg,
  lifeCertImg,
  businessEstoreImg,
  businessHealthcareImg,
  businessDigitalImg,
} as const;

export const BUSINESS_IMAGE_PRESETS = [
  { key: 'public-services', label: 'Venus Public Services', src: citizenDeskImg },
  { key: 'cybertech-institute', label: 'Venus Cybertech Institute', src: instituteDeskImg },
  { key: 'college-health-sciences', label: 'Venus College of Health Sciences', src: businessHealthcareImg },
  { key: 'estore', label: 'Venus E-Store', src: businessEstoreImg },
  { key: 'digital-services', label: 'Venus Digital Services', src: businessDigitalImg },
  { key: 'business-compliance', label: 'Business Compliance', src: businessDeskImg },
] as const;

export function sanitizeImageUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Reject executable or inline HTML/SVG payloads
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return null;
  }

  if (trimmed.startsWith('/')) {
    return trimmed;
  }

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

export function resolveFallbackServiceImage(service?: Pick<ServiceItem, 'name' | 'slug' | 'category_name'> | null): string {
  const haystack = `${service?.name ?? ''} ${service?.slug ?? ''} ${service?.category_name ?? ''}`.toLowerCase();

  if (
    haystack.includes('life') ||
    haystack.includes('jeevan') ||
    haystack.includes('pramaan') ||
    haystack.includes('pension') ||
    haystack.includes('income') ||
    haystack.includes('domicile') ||
    haystack.includes('certificate')
  ) {
    return lifeCertImg;
  }

  if (
    haystack.includes('ccc') ||
    haystack.includes('tally') ||
    haystack.includes('education') ||
    haystack.includes('institute') ||
    haystack.includes('cybertech') ||
    haystack.includes('course')
  ) {
    return instituteDeskImg;
  }

  if (
    haystack.includes('health') ||
    haystack.includes('paramed') ||
    haystack.includes('medical')
  ) {
    return businessHealthcareImg;
  }

  if (
    haystack.includes('estore') ||
    haystack.includes('laptop') ||
    haystack.includes('cctv')
  ) {
    return businessEstoreImg;
  }

  if (
    haystack.includes('business') ||
    haystack.includes('shop') ||
    haystack.includes('udyam') ||
    haystack.includes('gst') ||
    haystack.includes('msme') ||
    haystack.includes('dsc') ||
    haystack.includes('signature')
  ) {
    return businessDeskImg;
  }

  if (
    haystack.includes('passport') ||
    haystack.includes('pan') ||
    haystack.includes('driving') ||
    haystack.includes('transport') ||
    haystack.includes('government')
  ) {
    return citizenDeskImg;
  }

  return heroCenterImg;
}

export function resolveCategoryImage(categoryName?: string | null): string {
  const cat = (categoryName ?? '').toLowerCase();
  if (cat.includes('cert') || cat.includes('life')) return lifeCertImg;
  if (cat.includes('edu')) return instituteDeskImg;
  if (cat.includes('health')) return businessHealthcareImg;
  if (cat.includes('biz') || cat.includes('business')) return businessDeskImg;
  if (cat.includes('gov') || cat.includes('trans')) return citizenDeskImg;
  return heroCenterImg;
}

export function resolveServiceImage(
  service?: Pick<ServiceItem, 'name' | 'slug' | 'category_name' | 'image_url'> | null
): { primary: string; fallback: string } {
  const fallback = resolveFallbackServiceImage(service);
  const custom = sanitizeImageUrl(service?.image_url);
  return {
    primary: custom || fallback,
    fallback,
  };
}
