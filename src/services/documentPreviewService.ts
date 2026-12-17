import type { ApplicationDocument } from '../types/database';

const localPreviewRegistry = new Map<string, string>();

const EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
};

export function registerLocalDocumentPreview(
  storagePath: string,
  fileOrBlob: Blob | File,
  existingUrl?: string
): string {
  const key = storagePath.trim();
  const prev = localPreviewRegistry.get(key);
  if (prev && prev !== existingUrl && prev.startsWith('blob:')) {
    // Keep existing if same, otherwise replace safely
    URL.revokeObjectURL(prev);
  }
  const url = existingUrl || URL.createObjectURL(fileOrBlob);
  localPreviewRegistry.set(key, url);
  return url;
}

export function getLocalDocumentPreviewUrl(storagePath?: string | null): string | null {
  if (!storagePath) return null;
  return localPreviewRegistry.get(storagePath.trim()) ?? null;
}

export function isSafePreviewUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveStorageObjectPath(
  doc: Partial<ApplicationDocument> & { file_path?: string | null }
): string {
  return String(doc.storage_path || doc.file_path || '').trim();
}

export function normalizeBucketObjectPath(rawPath: string, bucketName: string): string {
  let clean = rawPath.trim().replace(/^\/+/, '');
  if (clean.startsWith(`${bucketName}/`)) {
    clean = clean.slice(bucketName.length + 1);
  } else if (clean.startsWith('customer-documents/')) {
    clean = clean.slice('customer-documents/'.length);
  } else if (clean.startsWith('application-documents/')) {
    clean = clean.slice('application-documents/'.length);
  }
  return clean;
}

export function normalizeUploadMimeType(file: File): string {
  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType === 'image/jpg' || rawType === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (rawType && rawType !== 'application/octet-stream') {
    return rawType;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME_MAP[ext] ?? '';
}

export function resolveEffectiveMimeType(
  mimeType?: string | null,
  fileName?: string | null,
  storagePath?: string | null,
  url?: string | null
): string {
  const rawMime = (mimeType || '').toLowerCase().trim();
  const candidates = [fileName || '', storagePath || '', url || ''];

  for (const candidate of candidates) {
    const clean = candidate.split('?')[0].split('#')[0].trim().toLowerCase();
    const match = clean.match(/\.([a-z0-9]{2,5})$/);
    if (match && EXTENSION_MIME_MAP[match[1]]) {
      const extMime = EXTENSION_MIME_MAP[match[1]];
      // Prefer explicit extension when DB mime_type is missing, generic, or incorrectly defaulted to PDF for an image
      if (
        !rawMime ||
        rawMime === 'application/octet-stream' ||
        (rawMime === 'application/pdf' && extMime.startsWith('image/'))
      ) {
        return extMime;
      }
    }
  }

  if (rawMime === 'image/jpg' || rawMime === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (rawMime) return rawMime;

  return 'application/octet-stream';
}

function escapeSvg(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildDemoPdfBlob(title: string, fileName: string, status: string): Blob {
  const safeTitle = title.replace(/[()\\]/g, ' ').slice(0, 60);
  const safeFile = fileName.replace(/[()\\]/g, ' ').slice(0, 60);
  const safeStatus = status.toUpperCase().replace(/[()\\]/g, ' ');
  const streamContent = [
    'BT',
    '/F1 16 Tf',
    '48 740 Td',
    '(VENUS ONE - Secure Vault Document) Tj',
    '/F1 12 Tf',
    '0 -28 Td',
    `(Document: ${safeTitle}) Tj`,
    '0 -20 Td',
    `(File: ${safeFile}) Tj`,
    '0 -20 Td',
    `(Verification Status: ${safeStatus}) Tj`,
    '0 -26 Td',
    '(Sample PDF document rendered for preview verification.) Tj',
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${streamContent.length} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function resolveDemoDocumentPreview(
  doc: Pick<
    ApplicationDocument,
    'document_name' | 'storage_path' | 'mime_type' | 'verification_status' | 'doc_key'
  >,
  preferredFileName: string
): { url: string; mimeType: string; isEphemeralBlob: boolean } {
  const existingLocalUrl = getLocalDocumentPreviewUrl(doc.storage_path);
  const effectiveMime = resolveEffectiveMimeType(
    doc.mime_type,
    preferredFileName,
    doc.storage_path
  );

  if (existingLocalUrl) {
    return {
      url: existingLocalUrl,
      mimeType: effectiveMime,
      isEphemeralBlob: false,
    };
  }

  if (effectiveMime === 'application/pdf') {
    const pdfBlob = buildDemoPdfBlob(
      doc.document_name,
      preferredFileName,
      doc.verification_status
    );
    return {
      url: URL.createObjectURL(pdfBlob),
      mimeType: 'application/pdf',
      isEphemeralBlob: true,
    };
  }

  const isSignature =
    doc.doc_key === 'signature' ||
    /signature|\bsign\b/i.test(`${doc.document_name} ${preferredFileName}`);
  const isPhoto =
    doc.doc_key === 'passport_photo' ||
    doc.doc_key === 'shop_photo' ||
    /photo/i.test(`${doc.document_name} ${preferredFileName}`);

  const visualGraphic = isSignature
    ? `<rect x="48" y="160" width="624" height="160" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-dasharray="6 4"/><path d="M130 258 C170 205, 195 290, 245 235 C280 198, 310 265, 360 228 C410 192, 445 256, 520 232 C550 224, 575 245, 595 238" fill="none" stroke="#0B1E3D" stroke-width="5" stroke-linecap="round"/><text x="48" y="352" font-family="sans-serif" font-size="12" fill="#64748B">Sample Signature Copy · ${escapeSvg(preferredFileName)}</text>`
    : isPhoto
    ? `<rect x="48" y="150" width="150" height="175" rx="14" fill="#EFF6FF" stroke="#BFDBFE"/><circle cx="123" cy="208" r="28" fill="#93C5FD"/><path d="M78 292 C78 256, 168 256, 168 292" fill="#60A5FA"/><text x="224" y="196" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0B1E3D">${escapeSvg(doc.document_name)}</text><text x="224" y="226" font-family="sans-serif" font-size="13" fill="#475569">File: ${escapeSvg(preferredFileName)}</text><text x="224" y="256" font-family="sans-serif" font-size="13" fill="#475569">Status: ${escapeSvg(doc.verification_status.toUpperCase())}</text>`
    : `<text x="48" y="172" font-family="sans-serif" font-size="13" fill="#334155">File: ${escapeSvg(preferredFileName)}</text><text x="48" y="204" font-family="sans-serif" font-size="13" fill="#475569">Status: ${escapeSvg(doc.verification_status.toUpperCase())}</text>`;

  const svgText = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420"><rect width="100%" height="100%" fill="#F8FAFC"/><rect x="24" y="24" width="672" height="372" rx="18" fill="#FFFFFF" stroke="#E2E8F0"/><text x="48" y="76" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0B1E3D">VENUS ONE · Document Preview</text><text x="48" y="116" font-family="sans-serif" font-size="16" font-weight="bold" fill="#F97316">${escapeSvg(doc.document_name)}</text>${visualGraphic}</svg>`;

  return {
    url: URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' })),
    mimeType: 'image/svg+xml',
    isEphemeralBlob: true,
  };
}
