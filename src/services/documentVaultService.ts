import type { ApplicationDocument, RequiredDocumentSpec } from '../types/database';

export type VaultMatchStatus =
  | 'reusable_verified'
  | 'needs_verification'
  | 'rejected_or_replacement'
  | 'expired'
  | 'format_mismatch'
  | 'too_old'
  | 'missing';

export interface VaultMatchResult {
  status: VaultMatchStatus;
  matchedDoc: ApplicationDocument | null;
  canonicalType: string;
  reasonEn?: string;
  reasonMr?: string;
  reasonHi?: string;
}

/**
 * Normalizes a document key or display label into a canonical document type.
 * Explicitly separates service-specific photos (e.g. shop front photo) from
 * standard KYC Passport Photos to prevent erroneous cross-matching.
 */
export function resolveCanonicalDocType(docKey?: string | null, docLabel?: string | null): string {
  const combined = `${docKey ?? ''} ${docLabel ?? ''}`.toLowerCase();
  const normalizedKey = (docKey ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (/shop.*photo|establishment.*photo|storefront|nameplate|shop_photo/.test(combined)) {
    return 'shop_photo';
  }
  if (/aadhaar|aadhar|uidai/.test(combined)) {
    return 'aadhaar';
  }
  if (/\bpan\b|pan_card|pancard|e-pan/.test(combined)) {
    return 'pan';
  }
  if (/signature|\bsign\b/.test(combined)) {
    return 'signature';
  }
  if (/passport_photo|passport\s*photo|white\s*background|photo/.test(combined)) {
    return 'passport_photo';
  }
  if (/passbook|bank_passbook|bank_account|cancelled_cheque/.test(combined)) {
    return 'bank_passbook';
  }
  if (/electricity.*bill|rent.*agreement|business_proof|noc/.test(combined)) {
    return 'business_proof';
  }
  if (/ration_card|ration\s*card/.test(combined)) {
    return 'ration_card';
  }
  if (/address_proof|address\s*proof|utility\s*bill|domicile/.test(combined)) {
    return 'address_proof';
  }
  if (/marksheet|10th|12th|ssc|hsc/.test(combined)) {
    return 'marksheet';
  }
  if (/declaration|self_declaration/.test(combined)) {
    return 'declaration';
  }
  if (/ppo|pension/.test(combined)) {
    return 'ppo_copy';
  }

  return normalizedKey || 'other_document';
}

export function inferRequiredMimeTypes(reqDoc: RequiredDocumentSpec): string[] | null {
  if (reqDoc.accepted_mime_types && reqDoc.accepted_mime_types.length > 0) {
    return reqDoc.accepted_mime_types;
  }
  const text = `${reqDoc.key} ${reqDoc.label} ${reqDoc.hint ?? ''}`.toLowerCase();
  if (/pdf only|only pdf|\b\.pdf\b/.test(text)) {
    return ['application/pdf'];
  }
  if (/jpg|jpeg|png|image only/.test(text) && !/pdf/.test(text)) {
    return ['image/jpeg', 'image/png'];
  }
  const canon = resolveCanonicalDocType(reqDoc.key, reqDoc.label);
  if (canon === 'passport_photo' || canon === 'signature' || canon === 'shop_photo') {
    return ['image/jpeg', 'image/png'];
  }
  return null;
}

export function inferMaxAgeDays(reqDoc: RequiredDocumentSpec): number | null {
  if (typeof reqDoc.max_age_days === 'number' && reqDoc.max_age_days > 0) {
    return reqDoc.max_age_days;
  }
  const text = `${reqDoc.label} ${reqDoc.hint ?? ''}`.toLowerCase();
  if (reqDoc.requires_recent || /recent|latest|current month/.test(text)) {
    return 90;
  }
  if (/last\s*3\s*months|3\s*months/.test(text)) {
    return 90;
  }
  if (/last\s*6\s*months|6\s*months/.test(text)) {
    return 180;
  }
  if (/electricity\s*bill|utility\s*bill/.test(text)) {
    return 90;
  }
  return null;
}

export function isDocumentExpired(doc: Pick<ApplicationDocument, 'expires_at'>): boolean {
  if (!doc.expires_at) return false;
  const expiryMs = new Date(doc.expires_at).getTime();
  return Number.isFinite(expiryMs) && expiryMs <= Date.now();
}

export function resolvePreferredFilename(
  doc: Pick<ApplicationDocument, 'original_filename' | 'document_name' | 'storage_path' | 'mime_type'>
): string {
  const mime = (doc.mime_type || '').toLowerCase();
  const extFromMime = mime.includes('pdf')
    ? 'pdf'
    : mime.includes('png')
    ? 'png'
    : mime.includes('jpeg') || mime.includes('jpg')
    ? 'jpg'
    : '';

  const pathLeaf = (doc.storage_path || '').split('/').pop() || '';
  const pathExtMatch = pathLeaf.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = (pathExtMatch?.[1] || extFromMime || 'pdf').toLowerCase();

  const rawOrig = (doc.original_filename || '').trim();
  if (rawOrig) {
    const cleanOrig = rawOrig.replace(/[\\/:*?"<>|]+/g, '_');
    return /\.[a-zA-Z0-9]{2,5}$/.test(cleanOrig) ? cleanOrig : `${cleanOrig}.${ext}`;
  }

  const cleanBase = (doc.document_name || 'document')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72) || 'document';

  return /\.[a-zA-Z0-9]{2,5}$/.test(cleanBase) ? cleanBase : `${cleanBase}.${ext}`;
}

export function evaluateVaultDocumentForRequirement(
  reqDoc: RequiredDocumentSpec,
  vaultDocs: ApplicationDocument[],
  customerId?: string | null
): VaultMatchResult {
  const canonicalType = resolveCanonicalDocType(reqDoc.key, reqDoc.label);
  if (!customerId || !vaultDocs.length) {
    return { status: 'missing', matchedDoc: null, canonicalType };
  }

  // Strictly enforce ownership: ONLY consider documents belonging to this customer_id
  const matchingDocs = vaultDocs
    .filter((doc) => {
      if (doc.customer_id !== customerId) return false;
      if (!doc.storage_path || doc.storage_path.includes('..')) return false;
      const docCanon = resolveCanonicalDocType(doc.doc_key, doc.document_name);
      return docCanon === canonicalType;
    })
    .sort((a, b) => {
      // Prioritize reusable verified docs, then newest timestamp
      const aScore = a.verification_status === 'verified' ? 2 : a.verification_status === 'pending' ? 1 : 0;
      const bScore = b.verification_status === 'verified' ? 2 : b.verification_status === 'pending' ? 1 : 0;
      if (aScore !== bScore) return bScore - aScore;
      const aTime = new Date(a.verified_at || a.uploaded_at).getTime();
      const bTime = new Date(b.verified_at || b.uploaded_at).getTime();
      return bTime - aTime;
    });

  if (matchingDocs.length === 0) {
    return { status: 'missing', matchedDoc: null, canonicalType };
  }

  const requiredMimes = inferRequiredMimeTypes(reqDoc);
  const maxAgeDays = inferMaxAgeDays(reqDoc);

  // First search for any fully eligible verified vault doc
  for (const doc of matchingDocs) {
    if (doc.verification_status !== 'verified') continue;
    if (doc.is_reusable === false) continue;
    if (doc.replacement_requested) continue;
    if (isDocumentExpired(doc)) continue;

    if (requiredMimes && !requiredMimes.includes((doc.mime_type || '').toLowerCase())) {
      continue;
    }

    if (maxAgeDays !== null) {
      const uploadedMs = new Date(doc.uploaded_at).getTime();
      const ageDays = (Date.now() - uploadedMs) / (1000 * 60 * 60 * 24);
      if (Number.isFinite(ageDays) && ageDays > maxAgeDays) {
        continue;
      }
    }

    return {
      status: 'reusable_verified',
      matchedDoc: doc,
      canonicalType,
    };
  }

  // No fully eligible doc; inspect the best candidate to give an actionable reason
  const candidate = matchingDocs[0];

  if (candidate.verification_status === 'rejected' || candidate.replacement_requested) {
    return {
      status: 'rejected_or_replacement',
      matchedDoc: candidate,
      canonicalType,
      reasonEn:
        candidate.rejection_reason ||
        'Previous copy was rejected or replacement was requested. Please upload a fresh copy.',
      reasonMr:
        candidate.rejection_reason ||
        'मागील कागदपत्र नाकारले गेले किंवा नवीन प्रत मागवली आहे. कृपया नवीन प्रत अपलोड करा.',
      reasonHi:
        candidate.rejection_reason ||
        'पिछला दस्तावेज अस्वीकृत हो गया था या नई कॉपी मांगी गई है। कृपया नया दस्तावेज अपलोड करें।',
    };
  }

  if (isDocumentExpired(candidate)) {
    return {
      status: 'expired',
      matchedDoc: candidate,
      canonicalType,
      reasonEn: 'Your saved document has expired. Please upload a valid renewed copy.',
      reasonMr: 'आपले जतन केलेले कागदपत्र कालबाह्य झाले आहे. कृपया नवीन वैध प्रत अपलोड करा.',
      reasonHi: 'आपका सहेजा गया दस्तावेज समाप्त हो चुका है। कृपया नई वैध कॉपी अपलोड करें।',
    };
  }

  if (candidate.verification_status !== 'verified') {
    return {
      status: 'needs_verification',
      matchedDoc: candidate,
      canonicalType,
      reasonEn: 'Saved document is pending verification. Upload a new copy or wait for staff review.',
      reasonMr: 'जतन केलेल्या कागदपत्राची पडताळणी प्रलंबित आहे. कृपया नवीन प्रत अपलोड करा किंवा प्रतीक्षा करा.',
      reasonHi: 'सहेजे गए दस्तावेज की जांच लंबित है। नई कॉपी अपलोड करें या सत्यापन की प्रतीक्षा करें।',
    };
  }

  if (requiredMimes && !requiredMimes.includes((candidate.mime_type || '').toLowerCase())) {
    const allowedText = requiredMimes.map((m) => m.split('/')[1]?.toUpperCase() || m).join(' / ');
    return {
      status: 'format_mismatch',
      matchedDoc: candidate,
      canonicalType,
      reasonEn: `This service requires ${allowedText} format. Please upload a matching file.`,
      reasonMr: `या सेवेसाठी ${allowedText} फॉरमॅट आवश्यक आहे. कृपया योग्य फाइल अपलोड करा.`,
      reasonHi: `इस सेवा के लिए ${allowedText} फॉर्मेट जरूरी है। कृपया सही फाइल अपलोड करें।`,
    };
  }

  if (maxAgeDays !== null) {
    return {
      status: 'too_old',
      matchedDoc: candidate,
      canonicalType,
      reasonEn: `A recent copy (within ${maxAgeDays} days) is required. Please upload an updated copy.`,
      reasonMr: `अलीकडील (${maxAgeDays} दिवसांतील) प्रत आवश्यक आहे. कृपया नवीन प्रत अपलोड करा.`,
      reasonHi: `हाल ही की (${maxAgeDays} दिनों के भीतर की) कॉपी जरूरी है। कृपया नई कॉपी अपलोड करें।`,
    };
  }

  return {
    status: 'rejected_or_replacement',
    matchedDoc: candidate,
    canonicalType,
    reasonEn: 'Please upload a fresh copy for this service.',
    reasonMr: 'कृपया या सेवेसाठी नवीन प्रत अपलोड करा.',
    reasonHi: 'कृपया इस सेवा के लिए नई कॉपी अपलोड करें।',
  };
}
