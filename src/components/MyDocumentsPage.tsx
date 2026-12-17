import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  normalizeUploadMimeType,
  registerLocalDocumentPreview,
  resolveDemoDocumentPreview,
  resolveEffectiveMimeType,
  resolveStorageObjectPath,
} from '../services/documentPreviewService';
import {
  evaluateVaultDocumentForRequirement,
  resolvePreferredFilename,
} from '../services/documentVaultService';
import {
  createCustomerVaultDocument,
  deleteCustomerDocument,
  requestDocumentSignedUrl,
  validateDocumentFile,
} from '../services/supabaseRepository';
import type { ApplicationDocument, RequiredDocumentSpec } from '../types/database';
import { DocumentViewerModal } from './DocumentViewerModal';

interface MyDocumentsPageProps {
  documents: ApplicationDocument[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onDocumentAdded?: (doc: ApplicationDocument) => void;
  onDocumentRemoved?: (docId: string) => void;
}

const UPLOAD_DOC_PRESETS = [
  { key: 'aadhaar_card', en: 'Aadhaar Card', mr: 'आधार कार्ड' },
  { key: 'pan_card', en: 'PAN Card', mr: 'पॅन कार्ड' },
  { key: 'passport_photo', en: 'Passport Photo', mr: 'पासपोर्ट फोटो' },
  { key: 'signature', en: 'Signature', mr: 'सही' },
  { key: 'bank_passbook', en: 'Bank Passbook', mr: 'बँक पासबुक' },
  { key: 'address_proof', en: 'Address Proof', mr: 'पत्ता पुरावा' },
  { key: 'ration_card', en: 'Ration Card', mr: 'रेशन कार्ड' },
  { key: 'income_certificate', en: 'Income Certificate', mr: 'उत्पन्नाचा दाखला' },
  { key: 'other', en: 'Other Document', mr: 'इतर कागदपत्र' },
] as const;

export const MyDocumentsPage: React.FC<MyDocumentsPageProps> = ({
  documents,
  loading,
  error,
  onRetry,
  onDocumentAdded,
  onDocumentRemoved,
}) => {
  const { session, isDemoMode, profile } = useAuth();
  const { tr, trStatus } = useLanguage();
  const [filterTab, setFilterTab] = useState<'all' | 'verified' | 'completed_output' | 'attention'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingAction, setPendingAction] = useState<{
    id: string;
    mode: 'view' | 'download';
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Upload state
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('aadhaar_card');
  const [customDocName, setCustomDocName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete confirmation & progress state
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [viewerDoc, setViewerDoc] = useState<{
    doc: ApplicationDocument;
    title: string;
    url: string;
    mimeType?: string;
    fileName: string;
    isEphemeralBlob: boolean;
  } | null>(null);

  const coreKycChecklist = useMemo<Array<{ spec: RequiredDocumentSpec; title: string; ready: boolean }>>(() => {
    const specs: Array<{ spec: RequiredDocumentSpec; title: string }> = [
      {
        spec: { key: 'aadhaar_card', label: 'Aadhaar Card', required: true },
        title: tr('Aadhaar Card', 'आधार कार्ड'),
      },
      {
        spec: { key: 'pan_card', label: 'PAN Card', required: true },
        title: tr('PAN Card', 'पॅन कार्ड'),
      },
      {
        spec: { key: 'passport_photo', label: 'Passport Photo', required: true },
        title: tr('Passport Photo', 'पासपोर्ट फोटो'),
      },
      {
        spec: { key: 'signature', label: 'Signature', required: true },
        title: tr('Signature', 'सही'),
      },
      {
        spec: { key: 'bank_passbook', label: 'Bank Passbook', required: false },
        title: tr('Bank Passbook', 'बँक पासबुक'),
      },
    ];
    return specs.map((item) => ({
      spec: item.spec,
      title: item.title,
      ready: Boolean(
        profile?.id &&
          evaluateVaultDocumentForRequirement(item.spec, documents, profile.id).status ===
            'reusable_verified'
      ),
    }));
  }, [documents, profile?.id, tr]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchesTab =
        filterTab === 'all' ||
        (filterTab === 'verified' && doc.verification_status === 'verified') ||
        (filterTab === 'completed_output' && doc.document_category === 'completed_output') ||
        (filterTab === 'attention' &&
          (doc.verification_status === 'rejected' || Boolean(doc.replacement_requested)));
      const matchesSearch =
        !q ||
        doc.document_name.toLowerCase().includes(q) ||
        (doc.service_name || '').toLowerCase().includes(q) ||
        (doc.application_number || '').toLowerCase().includes(q);
      return matchesTab && matchesSearch;
    });
  }, [documents, filterTab, searchQuery]);

  useEffect(() => {
    return () => {
      if (viewerDoc?.isEphemeralBlob && viewerDoc.url.startsWith('blob:')) {
        URL.revokeObjectURL(viewerDoc.url);
      }
    };
  }, [viewerDoc]);

  const closeViewer = () => {
    if (viewerDoc?.isEphemeralBlob && viewerDoc.url.startsWith('blob:')) {
      URL.revokeObjectURL(viewerDoc.url);
    }
    setViewerDoc(null);
  };

  const openUploadForKey = (presetKey: string) => {
    setActionError(null);
    setActionMessage(null);
    setSelectedPresetKey(presetKey);
    if (presetKey !== 'other') {
      setCustomDocName('');
    }
    setShowUploadPanel(true);
  };

  const handleFilePicked = (file: File | undefined) => {
    setActionError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationErr = validateDocumentFile(file);
    if (validationErr) {
      setActionError(validationErr);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionMessage(null);

    if (!selectedFile) {
      setActionError(
        tr('Please select a PDF, JPG, or PNG file to upload.', 'कृपया अपलोड करण्यासाठी PDF, JPG किंवा PNG फाइल निवडा.')
      );
      return;
    }

    const preset = UPLOAD_DOC_PRESETS.find((p) => p.key === selectedPresetKey);
    const resolvedDocName =
      selectedPresetKey === 'other'
        ? customDocName.trim()
        : preset?.en ?? 'Document';

    if (!resolvedDocName) {
      setActionError(
        tr('Please enter a name for this document.', 'कृपया या कागदपत्राचे नाव टाका.')
      );
      return;
    }

    const resolvedDocKey =
      selectedPresetKey === 'other'
        ? resolvedDocName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'other_document'
        : selectedPresetKey;

    if (isDemoMode) {
      const demoPath = `demo/vault-${Date.now()}-${resolvedDocKey}-${selectedFile.name}`;
      registerLocalDocumentPreview(demoPath, selectedFile);
      const normalizedMime =
        normalizeUploadMimeType(selectedFile) || selectedFile.type || 'application/pdf';
      const nowIso = new Date().toISOString();
      const newDoc: ApplicationDocument = {
        id: `doc-demo-${Date.now()}`,
        application_id: null,
        customer_id: profile?.id || 'demo-customer-001',
        document_name: resolvedDocName,
        doc_key: resolvedDocKey,
        original_filename: selectedFile.name,
        storage_path: demoPath,
        mime_type: normalizedMime,
        file_size: selectedFile.size,
        verification_status: 'verified',
        document_category: 'kyc_vault',
        uploaded_by: profile?.id || 'demo-customer-001',
        verified_at: nowIso,
        is_reusable: true,
        uploaded_at: nowIso,
      };
      onDocumentAdded?.(newDoc);
      setSelectedFile(null);
      setCustomDocName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowUploadPanel(false);
      setActionMessage(
        tr(
          `${resolvedDocName} uploaded to your profile.`,
          `${resolvedDocName} आपल्या प्रोफाइलमध्ये अपलोड झाले.`
        )
      );
      return;
    }

    if (!profile?.id) {
      setActionError(tr('Please log in again to upload documents.', 'कागदपत्रे अपलोड करण्यासाठी कृपया पुन्हा लॉगिन करा.'));
      return;
    }

    setUploading(true);
    try {
      const res = await createCustomerVaultDocument({
        customerId: profile.id,
        docKey: resolvedDocKey,
        documentName: resolvedDocName,
        file: selectedFile,
      });
      if (res.error || !res.data) {
        setActionError(
          res.error ??
            tr('Could not upload document. Please try again.', 'कागदपत्र अपलोड करता आले नाही. कृपया पुन्हा प्रयत्न करा.')
        );
        return;
      }
      onDocumentAdded?.(res.data);
      setSelectedFile(null);
      setCustomDocName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowUploadPanel(false);
      setActionMessage(
        tr(
          `${resolvedDocName} uploaded to your profile.`,
          `${resolvedDocName} आपल्या प्रोफाइलमध्ये अपलोड झाले.`
        )
      );
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmRemove = async (doc: ApplicationDocument) => {
    setActionError(null);
    setActionMessage(null);

    if (isDemoMode) {
      onDocumentRemoved?.(doc.id);
      setConfirmRemoveId(null);
      setActionMessage(
        tr(
          `${doc.document_name} removed from your profile.`,
          `${doc.document_name} आपल्या प्रोफाइलमधून काढले.`
        )
      );
      return;
    }

    if (!profile?.id) {
      setActionError(tr('Please log in again to remove documents.', 'कागदपत्र काढण्यासाठी कृपया पुन्हा लॉगिन करा.'));
      return;
    }

    setRemovingId(doc.id);
    try {
      const res = await deleteCustomerDocument({
        documentId: doc.id,
        customerId: profile.id,
        storagePath: doc.storage_path,
      });
      if (res.error || !res.data) {
        setActionError(
          res.error ??
            tr('Could not remove document.', 'कागदपत्र काढता आले नाही.')
        );
        return;
      }
      onDocumentRemoved?.(doc.id);
      setConfirmRemoveId(null);
      setActionMessage(
        tr(
          `${doc.document_name} removed from your profile.`,
          `${doc.document_name} आपल्या प्रोफाइलमधून काढले.`
        )
      );
    } finally {
      setRemovingId(null);
    }
  };

  const handleDocumentAction = async (
    doc: ApplicationDocument,
    mode: 'view' | 'download'
  ) => {
    setActionError(null);
    const preferredFileName = resolvePreferredFilename(doc);
    const resolvedPath = resolveStorageObjectPath(doc);

    if (isDemoMode) {
      const preview = resolveDemoDocumentPreview(
        {
          document_name: doc.document_name,
          storage_path: resolvedPath,
          mime_type: doc.mime_type,
          verification_status: doc.verification_status,
          doc_key: doc.doc_key,
        },
        preferredFileName
      );

      if (mode === 'download') {
        const downloadName =
          preview.mimeType === 'image/svg+xml'
            ? preferredFileName.replace(/\.(jpg|jpeg|png)$/i, '.svg')
            : preferredFileName;
        const link = document.createElement('a');
        link.href = preview.url;
        link.download = downloadName;
        link.click();
        if (preview.isEphemeralBlob) {
          window.setTimeout(() => URL.revokeObjectURL(preview.url), 4000);
        }
        return;
      }

      setViewerDoc({
        doc,
        title: doc.document_name,
        url: preview.url,
        mimeType: preview.mimeType,
        fileName: preferredFileName,
        isEphemeralBlob: preview.isEphemeralBlob,
      });
      return;
    }

    if (!session?.accessToken) {
      setActionError(
        tr(
          'Active session required to generate a private viewing link.',
          'खाजगी दस्तऐवज पाहण्यासाठी सक्रिय लॉगिन आवश्यक आहे.'
        )
      );
      return;
    }

    setPendingAction({ id: doc.id, mode });
    try {
      const res = await requestDocumentSignedUrl(
        doc.id,
        session.accessToken,
        mode === 'download',
        resolvedPath,
        preferredFileName
      );
      if (res.error || !res.data) {
        setActionError(
          res.error ??
            tr(
              'Could not authorize private document link.',
              'खाजगी दस्तऐवज लिंक तयार करता आली नाही.'
            )
        );
        return;
      }

      if (mode === 'download') {
        const link = document.createElement('a');
        link.href = res.data;
        link.download = preferredFileName;
        link.rel = 'noopener noreferrer';
        link.click();
      } else {
        setViewerDoc({
          doc,
          title: doc.document_name,
          url: res.data,
          mimeType: resolveEffectiveMimeType(
            doc.mime_type,
            preferredFileName,
            resolvedPath,
            res.data
          ),
          fileName: preferredFileName,
          isEphemeralBlob: false,
        });
      }
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#0B1E3D]">
            {tr('Uploaded Documents', 'अपलोड केलेली कागदपत्रे')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {tr(
              'Upload or remove your documents here. Valid documents are reused automatically when you apply.',
              'तुमची कागदपत्रे येथे अपलोड करा किंवा काढा. वैध कागदपत्रे अर्ज करताना आपोआप जोडली जातात.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <Lock className="w-4 h-4" />
            <span>{tr('Private Vault', 'खाजगी व्हॉल्ट')}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setActionMessage(null);
              setShowUploadPanel((prev) => !prev);
            }}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            {showUploadPanel ? <X className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
            <span>
              {showUploadPanel
                ? tr('Close Upload', 'बंद करा')
                : tr('Upload Document', 'कागदपत्र अपलोड करा')}
            </span>
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center justify-between gap-2 text-xs sm:text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            aria-label={tr('Dismiss message', 'संदेश बंद करा')}
            className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {(error || actionError) && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800"
        >
          <span>{actionError || error}</span>
          {error && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{tr('Retry', 'पुन्हा प्रयत्न करा')}</span>
            </button>
          )}
        </div>
      )}

      {showUploadPanel && (
        <form
          onSubmit={handleUploadSubmit}
          className="rounded-2xl bg-white border border-orange-200 p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-[#0B1E3D]">
              {tr('Upload New Document to Profile', 'प्रोफाइलमध्ये नवीन कागदपत्र अपलोड करा')}
            </h3>
            <button
              type="button"
              onClick={() => setShowUploadPanel(false)}
              className="text-xs font-semibold text-slate-500 hover:text-[#0B1E3D] cursor-pointer"
            >
              {tr('Cancel', 'रद्द करा')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="profile-doc-type"
                className="block text-xs font-semibold text-[#0B1E3D] mb-1.5"
              >
                {tr('Document Type', 'कागदपत्राचा प्रकार')}
              </label>
              <select
                id="profile-doc-type"
                value={selectedPresetKey}
                onChange={(e) => setSelectedPresetKey(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
              >
                {UPLOAD_DOC_PRESETS.map((preset) => (
                  <option key={preset.key} value={preset.key}>
                    {tr(preset.en, preset.mr)}
                  </option>
                ))}
              </select>
            </div>

            {selectedPresetKey === 'other' && (
              <div>
                <label
                  htmlFor="profile-custom-doc-name"
                  className="block text-xs font-semibold text-[#0B1E3D] mb-1.5"
                >
                  {tr('Document Name', 'कागदपत्राचे नाव')} <span className="text-red-500">*</span>
                </label>
                <input
                  id="profile-custom-doc-name"
                  type="text"
                  value={customDocName}
                  onChange={(e) => setCustomDocName(e.target.value)}
                  placeholder={tr('e.g. Driving Licence, Rent Agreement', 'उदा. ड्रायव्हिंग लायसन्स, भाडे करार')}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0B1E3D] focus:border-[#F97316] focus:outline-none"
                />
              </div>
            )}

            <div className={selectedPresetKey === 'other' ? 'sm:col-span-2' : ''}>
              <label
                htmlFor="profile-doc-file"
                className="block text-xs font-semibold text-[#0B1E3D] mb-1.5"
              >
                {tr('Choose File (PDF, JPG or PNG, max 5 MB)', 'फाइल निवडा (PDF, JPG किंवा PNG, कमाल ५ MB)')}
              </label>
              <label
                htmlFor="profile-doc-file"
                className="flex items-center justify-between gap-2 min-h-[44px] rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:border-[#F97316] px-3.5 py-2 text-xs sm:text-sm text-[#0B1E3D] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <UploadCloud className="w-4 h-4 text-[#F97316] shrink-0" />
                  <span className="truncate font-medium">
                    {selectedFile
                      ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                      : tr('Tap to choose PDF or photo', 'PDF किंवा फोटो निवडण्यासाठी टॅप करा')}
                  </span>
                </span>
                {selectedFile && (
                  <span className="text-xs font-semibold text-emerald-700 shrink-0">
                    {tr('Ready', 'तयार')}
                  </span>
                )}
              </label>
              <input
                ref={fileInputRef}
                id="profile-doc-file"
                type="file"
                accept=".pdf,image/jpeg,image/png"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
                className="sr-only"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowUploadPanel(false);
                setSelectedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {tr('Cancel', 'रद्द करा')}
            </button>
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0B1E3D] hover:bg-[#132C56] text-white px-5 py-2 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              <span>
                {uploading
                  ? tr('Uploading...', 'अपलोड होत आहे...')
                  : tr('Save Document', 'कागदपत्र जतन करा')}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Quick KYC Vault Readiness Strip */}
      {!loading && (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#0B1E3D]">
              {tr(
                'Auto-Reuse KYC Readiness',
                'आपोआप जोडल्या जाणाऱ्या KYC कागदपत्रांची स्थिती'
              )}
            </p>
            <span className="text-xs font-semibold text-emerald-700 tabular-nums">
              {coreKycChecklist.filter((c) => c.ready).length}/{coreKycChecklist.length}{' '}
              {tr('Verified & Ready', 'तपासलेले व तयार')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {coreKycChecklist.map((item) =>
              item.ready ? (
                <div
                  key={item.spec.key}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium bg-emerald-50 border-emerald-200 text-emerald-800"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{item.title}</span>
                </div>
              ) : (
                <button
                  key={item.spec.key}
                  type="button"
                  onClick={() => openUploadForKey(item.spec.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:border-[#F97316] hover:bg-orange-50/60 hover:text-[#0B1E3D] px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span>{item.title}</span>
                </button>
              )
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-slate-100 animate-pulse" />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0B1E3D]">
            {tr(
              'No documents uploaded yet',
              'अद्याप कोणतीही कागदपत्रे अपलोड केलेली नाहीत'
            )}
          </p>
          <p className="text-xs text-slate-500">
            {tr(
              'Upload your Aadhaar, PAN, Photo or any document here so it is ready whenever you apply.',
              'तुमचे आधार, पॅन, फोटो किंवा इतर कागदपत्रे येथे अपलोड करा म्हणजे अर्ज करताना लगेच वापरता येतील.'
            )}
          </p>
          <button
            type="button"
            onClick={() => setShowUploadPanel(true)}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{tr('Upload Document', 'कागदपत्र अपलोड करा')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: tr('All', 'सर्व') },
                  { id: 'verified', label: tr('Verified', 'तपासलेले') },
                  {
                    id: 'completed_output',
                    label: tr('Ready Outputs', 'तयार प्रमाणपत्रे'),
                  },
                  { id: 'attention', label: tr('Needs Update', 'सुधारणा हवी') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    filterTab === tab.id
                      ? 'bg-[#F97316] text-white'
                      : 'bg-white border border-slate-200 text-[#0B1E3D] hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-64 flex items-center rounded-xl bg-white border border-slate-200 px-3">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Search documents...', 'कागदपत्रे शोधा...')}
                aria-label={tr('Search documents', 'कागदपत्रे शोधा')}
                className="w-full min-h-[36px] px-2 py-1.5 text-xs text-[#0B1E3D] placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 border border-slate-100 text-center text-xs text-slate-500">
              {tr(
                'No documents match your filter.',
                'या निवडीत कोणतेही कागदपत्र आढळले नाही.'
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredDocuments.map((doc) => {
                const preferredFileName = resolvePreferredFilename(doc);
                const isViewing =
                  pendingAction?.id === doc.id && pendingAction.mode === 'view';
                const isDownloading =
                  pendingAction?.id === doc.id && pendingAction.mode === 'download';
                const isBusy = pendingAction?.id === doc.id || removingId === doc.id;
                const isConfirmingRemove = confirmRemoveId === doc.id;

                const statusIcon =
                  doc.verification_status === 'verified' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : doc.verification_status === 'rejected' ? (
                    <XCircle className="w-4 h-4 text-red-600" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-600" />
                  );

                const isCompletedOutput = doc.document_category === 'completed_output';
                const isStaffIssued =
                  doc.document_category === 'staff_upload' ||
                  doc.document_category === 'admin_upload';

                return (
                  <div
                    key={doc.id}
                    className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-sm font-bold text-[#0B1E3D] truncate">
                            {doc.document_name}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {doc.application_number || tr('Profile Vault', 'प्रोफाइल व्हॉल्ट')} ·{' '}
                            {doc.service_name || tr('Saved Document', 'जतन केलेले कागदपत्र')}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate tabular-nums">
                            {preferredFileName} · {Math.max(1, Math.round(doc.file_size / 1024))} KB ·{' '}
                            {new Date(doc.uploaded_at).toLocaleDateString('en-IN')}
                          </p>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1 text-xs font-bold capitalize shrink-0">
                        {statusIcon}
                        <span
                          className={
                            doc.verification_status === 'verified'
                              ? 'text-emerald-700'
                              : doc.verification_status === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {trStatus(doc.verification_status)}
                        </span>
                      </div>
                    </div>

                    {(isCompletedOutput || isStaffIssued || doc.source_document_id) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {isCompletedOutput && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 font-semibold">
                            <ShieldCheck className="w-3 h-3" />
                            {tr('Completed Service Output', 'पूर्ण झालेले कागदपत्र')}
                          </span>
                        )}
                        {isStaffIssued && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 text-[#0B1E3D] px-2 py-0.5 font-semibold">
                            {tr('Added by Venus Team', 'व्हीनस टीमने जोडलेले')}
                          </span>
                        )}
                        {doc.source_document_id && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 text-[#EA580C] px-2 py-0.5 font-semibold">
                            {tr('Reused from Vault', 'व्हॉल्टमधून वापरलेले')}
                          </span>
                        )}
                      </div>
                    )}

                    {(doc.rejection_reason || doc.replacement_requested) && (
                      <p className="text-xs text-red-700 bg-red-50 rounded-xl px-3 py-2 flex items-start gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {doc.rejection_reason ||
                            tr(
                              'Replacement requested by verification staff. You can remove this and upload a fresh copy.',
                              'पडताळणी कर्मचाऱ्यांनी नवीन प्रत मागवली आहे. आपण हे काढून नवीन प्रत अपलोड करू शकता.'
                            )}
                        </span>
                      </p>
                    )}

                    {isConfirmingRemove ? (
                      <div className="pt-2.5 border-t border-red-100 bg-red-50/70 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-red-800">
                          {tr('Remove this document?', 'हे कागदपत्र काढायचे का?')}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={removingId === doc.id}
                            onClick={() => setConfirmRemoveId(null)}
                            className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {tr('Cancel', 'रद्द')}
                          </button>
                          <button
                            type="button"
                            disabled={removingId === doc.id}
                            onClick={() => handleConfirmRemove(doc)}
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {removingId === doc.id
                                ? tr('Removing...', 'काढत आहे...')
                                : tr('Yes, Remove', 'हो, काढा')}
                            </span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDocumentAction(doc, 'view')}
                          className="flex-1 sm:flex-none min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:border-[#F97316] hover:text-[#F97316] disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isViewing
                              ? tr('Opening...', 'उघडत आहे...')
                              : tr('View', 'पहा')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDocumentAction(doc, 'download')}
                          className="flex-1 sm:flex-none min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1E3D] hover:bg-[#132C56] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {isDownloading
                              ? tr('Preparing...', 'तयार होत आहे...')
                              : tr('Download', 'डाउनलोड')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmRemoveId(doc.id)}
                          aria-label={`${tr('Remove', 'काढा')} ${doc.document_name}`}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{tr('Remove', 'काढा')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <DocumentViewerModal
        title={viewerDoc?.title ?? ''}
        url={viewerDoc?.url ?? null}
        mimeType={viewerDoc?.mimeType}
        fileName={viewerDoc?.fileName}
        onDownload={
          viewerDoc
            ? () => handleDocumentAction(viewerDoc.doc, 'download')
            : undefined
        }
        onClose={closeViewer}
      />
    </div>
  );
};
