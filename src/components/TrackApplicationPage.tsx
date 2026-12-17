import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  Info,
  MessageCircle,
  MessageSquare,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { DEMO_DOCUMENTS, DEMO_HISTORY } from '../services/demoStore';
import {
  resolveDemoDocumentPreview,
  resolveEffectiveMimeType,
  resolveStorageObjectPath,
} from '../services/documentPreviewService';
import { resolvePreferredFilename } from '../services/documentVaultService';
import { fetchApplicationDetail, requestDocumentSignedUrl } from '../services/supabaseRepository';
import type {
  ApplicationDocument,
  ApplicationStatus,
  ApplicationStatusHistoryItem,
  CustomerApplication,
  PaymentRecord,
  ProcessingStage,
  ServiceItem,
} from '../types/database';
import { DocumentViewerModal } from './DocumentViewerModal';
import { HorizontalDragScroll } from './HorizontalDragScroll';
import { StatusBadge } from './StatusBadge';

interface TrackApplicationPageProps {
  applications: CustomerApplication[];
  payments?: PaymentRecord[];
  services?: ServiceItem[];
  initialSelected?: CustomerApplication | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onApplyNew?: () => void;
  onReapplyService?: (service: ServiceItem) => void;
}

function getStageIndex(stage: ProcessingStage): number {
  const order: ProcessingStage[] = [
    'submitted',
    'document_verification',
    'processing',
    'govt_portal_submission',
    'completed',
  ];
  const idx = order.indexOf(stage);
  return idx >= 0 ? idx : 0;
}

export const TrackApplicationPage: React.FC<TrackApplicationPageProps> = ({
  applications,
  payments = [],
  services = [],
  initialSelected = null,
  loading = false,
  error = null,
  onRetry,
  onApplyNew,
  onReapplyService,
}) => {
  const { isDemoMode, session, profile } = useAuth();
  const { tr, trStatus, trStage } = useLanguage();
  const [statusTab, setStatusTab] = useState<'all' | ApplicationStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(initialSelected?.id || null);

  const [detailHistory, setDetailHistory] = useState<ApplicationStatusHistoryItem[]>([]);
  const [detailDocs, setDetailDocs] = useState<ApplicationDocument[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [viewerDoc, setViewerDoc] = useState<{
    title: string;
    url: string;
    mimeType: string;
    fileName?: string;
    isEphemeralBlob?: boolean;
  } | null>(null);
  const [signingDocId, setSigningDocId] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<{
    app: CustomerApplication;
    payment: PaymentRecord | null;
  } | null>(null);

  useEffect(() => {
    if (initialSelected?.id) {
      setExpandedId(initialSelected.id);
    }
  }, [initialSelected]);

  const stages = useMemo(
    () => [
      {
        key: 'submitted' as ProcessingStage,
        title: tr('1. Application Submitted', '१. अर्ज सादर केला', '1. आवेदन जमा हुआ'),
        subtitle: tr(
          'Application logged in Venus One and queued for review.',
          'व्हीनस वन मध्ये आपला अर्ज नोंदवला असून तपासणीसाठी पुढे पाठवला आहे.',
          'वीनस वन में आपका आवेदन दर्ज हो गया है और जांच के लिए आगे भेजा गया है।'
        ),
      },
      {
        key: 'document_verification' as ProcessingStage,
        title: tr('2. Document Verification', '२. कागदपत्र तपासणी', '2. दस्तावेज जांच'),
        subtitle: tr(
          'Uploaded KYC and supporting files checked by Venus staff.',
          'अपलोड केलेली KYC व पूरक कागदपत्रे व्हीनस कर्मचारी तपासतात.',
          'अपलोड किए गए KYC और सहायक दस्तावेजों की जांच वीनस टीम द्वारा की जाती है।'
        ),
      },
      {
        key: 'processing' as ProcessingStage,
        title: tr('3. Processing', '३. प्रक्रिया सुरू', '3. प्रक्रिया जारी'),
        subtitle: tr(
          'Application data prepared and validated for submission.',
          'अर्जाची माहिती तयार करून सादरीकरणासाठी तपासली जात आहे.',
          'आवेदन का विवरण तैयार कर आगे जमा करने के लिए जांचा जा रहा है।'
        ),
      },
      {
        key: 'govt_portal_submission' as ProcessingStage,
        title: tr(
          '4. Government Portal Submission',
          '४. शासकीय पोर्टलवर सादर',
          '4. सरकारी पोर्टल पर जमा'
        ),
        subtitle: tr(
          'Submitted to relevant authority portal (reference recorded when issued).',
          'संबंधित अधिकृत पोर्टलवर अर्ज सादर केला आहे (संदर्भ क्रमांक प्राप्त होताच येथे दिसेल).',
          'संबंधित पोर्टल पर आवेदन जमा किया गया है (रेफरेंस नंबर मिलते ही यहाँ दिखेगा)।'
        ),
      },
      {
        key: 'completed' as ProcessingStage,
        title: tr('5. Completed', '५. पूर्ण झाले', '5. पूर्ण हुआ'),
        subtitle: tr(
          'Service request fulfilled and ready for delivery/download.',
          'आपली सेवा विनंती पूर्ण झाली असून डाउनलोड/प्राप्तीसाठी तयार आहे.',
          'आपकी सेवा पूर्ण हो चुकी है और डाउनलोड या प्राप्ति के लिए तैयार है।'
        ),
      },
    ],
    [tr]
  );

  const trackTabs: Array<{ id: 'all' | ApplicationStatus; label: string }> = [
    { id: 'all', label: tr('All', 'सर्व', 'सभी') },
    { id: 'pending', label: tr('Pending', 'प्रलंबित', 'लंबित') },
    { id: 'in_progress', label: tr('In Progress', 'प्रक्रियेत', 'प्रक्रिया में') },
    { id: 'action_required', label: tr('Action Required', 'कृती आवश्यक', 'कार्रवाई आवश्यक') },
    { id: 'completed', label: tr('Completed', 'पूर्ण झाले', 'पूर्ण') },
    { id: 'rejected', label: tr('Rejected', 'नाकारले', 'अस्वीकृत') },
  ];

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: applications.length };
    for (const app of applications) {
      counts[app.status] = (counts[app.status] ?? 0) + 1;
    }
    return counts;
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...applications]
      .sort(
        (a, b) =>
          new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
      )
      .filter((a) => {
        const matchesTab = statusTab === 'all' || a.status === statusTab;
        const matchesSearch =
          !q ||
          a.application_number.toLowerCase().includes(q) ||
          (a.service_name || '').toLowerCase().includes(q);
        return matchesTab && matchesSearch;
      });
  }, [applications, statusTab, searchQuery]);

  const activeApp = useMemo(
    () => filteredApps.find((a) => a.id === expandedId) || null,
    [filteredApps, expandedId]
  );

  useEffect(() => {
    if (!activeApp) {
      setDetailHistory([]);
      setDetailDocs([]);
      return;
    }
    let active = true;

    const loadDetail = async () => {
      setDetailError(null);
      if (isDemoMode) {
        setDetailHistory(DEMO_HISTORY[activeApp.id] ?? []);
        setDetailDocs(DEMO_DOCUMENTS.filter((d) => d.application_id === activeApp.id));
        return;
      }

      setDetailLoading(true);
      const res = await fetchApplicationDetail(activeApp.id);
      if (!active) return;
      setDetailLoading(false);

      if (res.error || !res.data) {
        setDetailError(
          res.error ??
            tr(
              'Failed to load application details.',
              'अर्जाचा तपशील लोड करण्यात अडचण आली.',
              'आवेदन विवरण लोड करने में समस्या आई।'
            )
        );
        return;
      }
      setDetailHistory(res.data.history);
      setDetailDocs(res.data.documents);
    };

    loadDetail();
    return () => {
      active = false;
    };
  }, [activeApp, isDemoMode, tr]);

  const toggleExpand = (appId: string) => {
    setExpandedId((prev) => (prev === appId ? null : appId));
  };

  const sortedDetailDocs = useMemo(() => {
    const rank = (cat?: string) => {
      if (cat === 'completed_output') return 0;
      if (cat === 'admin_upload' || cat === 'staff_upload') return 1;
      return 2;
    };
    return [...detailDocs].sort((a, b) => rank(a.document_category) - rank(b.document_category));
  }, [detailDocs]);

  const handleDownloadTextReceipt = (app: CustomerApplication, payment: PaymentRecord | null) => {
    const payable = payment?.service_fee ?? app.final_payable_amount ?? app.service_fee ?? 0;
    const paid = payment?.amount_paid ?? 0;
    const lines = [
      'VENUS PUBLIC SERVISES — APPLICATION RECEIPT',
      '===========================================',
      `Application Number : ${app.application_number}`,
      `Service Name       : ${app.service_name}`,
      `Status             : ${app.status.toUpperCase()} (${app.processing_stage})`,
      `Submitted On       : ${new Date(app.submitted_at).toLocaleString('en-IN')}`,
      `Customer           : ${profile?.full_name || 'Customer'}`,
      `Applying For       : ${
        app.applying_for === 'someone_else'
          ? `Someone Else (${app.applicant_relationship || 'Other'})`
          : 'Self'
      }`,
      app.government_reference_number
        ? `Govt Reference No. : ${app.government_reference_number}`
        : '',
      `Payable Amount     : Rs. ${payable.toLocaleString('en-IN')}`,
      `Amount Paid        : Rs. ${paid.toLocaleString('en-IN')}`,
      `Payment Status     : ${(payment?.payment_status || 'pending').toUpperCase()}`,
      payment?.transaction_reference
        ? `Transaction Ref.   : ${payment.transaction_reference}`
        : '',
      '',
      `Support Phone: ${APP_CONFIG.support.phone}`,
      `Office: ${APP_CONFIG.office.addressLine}`,
    ].filter(Boolean);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${app.application_number}-receipt.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleDocumentAction = async (doc: ApplicationDocument, download = false) => {
    setDetailError(null);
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
      if (download) {
        const a = document.createElement('a');
        a.href = preview.url;
        a.download =
          preview.mimeType === 'image/svg+xml'
            ? preferredFileName.replace(/\.(jpg|jpeg|png)$/i, '.svg')
            : preferredFileName;
        a.click();
        if (preview.isEphemeralBlob) {
          window.setTimeout(() => URL.revokeObjectURL(preview.url), 4000);
        }
      } else {
        setViewerDoc({
          title: doc.document_name,
          url: preview.url,
          mimeType: preview.mimeType,
          fileName: preferredFileName,
          isEphemeralBlob: preview.isEphemeralBlob,
        });
      }
      return;
    }

    if (!session?.accessToken) {
      setDetailError(
        tr(
          'Active session required to view this document.',
          'कागदपत्र पाहण्यासाठी कृपया लॉगिन करा.',
          'दस्तावेज देखने के लिए कृपया लॉगिन करें।'
        )
      );
      return;
    }

    setSigningDocId(doc.id);
    try {
      const res = await requestDocumentSignedUrl(
        doc.id,
        session.accessToken,
        download,
        resolvedPath,
        preferredFileName
      );
      if (res.error || !res.data) {
        setDetailError(
          res.error ??
            tr('Could not open document.', 'कागदपत्र उघडता आले नाही.', 'दस्तावेज खोला नहीं जा सका।')
        );
        return;
      }
      if (download) {
        const a = document.createElement('a');
        a.href = res.data;
        a.download = preferredFileName;
        a.rel = 'noopener noreferrer';
        a.click();
      } else {
        setViewerDoc({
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
      setSigningDocId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#0B1E3D]">
          {tr('My Requests', 'माझे अर्ज', 'मेरे आवेदन')}
        </h1>
        <p className="text-sm font-medium text-[#EA580C] mt-0.5">
          {tr(
            'All your submitted requests, newest first.',
            'तुमचे सर्व अर्ज व त्यांची ताजी स्थिती येथे पहा.',
            'आपके सभी आवेदन और उनकी ताजा स्थिति यहाँ देखें।'
          )}
        </p>
        <p className="text-sm text-slate-500 mt-1">
          {tr(
            'Tap any request to view the full timeline, staff remarks, payment status, and documents.',
            'कोणत्याही अर्जावर टॅप करून टप्पे, कर्मचारी टिप्पणी, पेमेंट आणि कागदपत्रे पहा.',
            'किसी भी आवेदन पर टैप करके पूरा समयक्रम, स्टाफ की टिप्पणी, भुगतान और दस्तावेज देखें।'
          )}
        </p>
      </div>

      {/* Horizontal Drag-Scroll Status Filter Tabs */}
      <HorizontalDragScroll
        role="tablist"
        aria-label={tr(
          'Filter applications by status',
          'स्थितीनुसार अर्ज निवडा',
          'स्थिति के अनुसार आवेदन चुनें'
        )}
      >
        {trackTabs.map((tab) => {
          const count = statusCounts[tab.id] ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusTab === tab.id}
              onClick={() => setStatusTab(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusTab === tab.id
                  ? 'bg-[#F97316] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-[#0B1E3D] hover:bg-slate-50'
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </HorizontalDragScroll>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-3 text-sm text-red-800"
        >
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{tr('Retry', 'पुन्हा प्रयत्न करा', 'फिर से प्रयास करें')}</span>
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-100 animate-pulse" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 border border-slate-100 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0B1E3D]">
            {tr(
              'You have no submitted applications yet.',
              'आपण अद्याप कोणताही अर्ज सादर केलेला नाही.',
              'आपने अभी तक कोई आवेदन जमा नहीं किया है।'
            )}
          </p>
          <p className="text-xs text-slate-500">
            {tr(
              'Browse available services in the Apply tab to start a request.',
              'नवीन अर्ज सुरू करण्यासाठी "अर्ज करा" विभागातील सेवा पहा.',
              'नया आवेदन शुरू करने के लिए "आवेदन" अनुभाग में उपलब्ध सेवाएं देखें।'
            )}
          </p>
          {onApplyNew && (
            <button
              type="button"
              onClick={onApplyNew}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#F97316] px-5 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
            >
              {tr('Go to Apply', 'अर्ज करा कडे जा', 'आवेदन पेज पर जाएं')}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Search Bar */}
          <div className="flex items-center rounded-xl bg-white border border-slate-200 px-3 py-1">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(
                'Search by application no. or service...',
                'अर्ज क्रमांक किंवा सेवेच्या नावाने शोधा...',
                'आवेदन नंबर या सेवा के नाम से खोजें...'
              )}
              aria-label={tr('Search applications', 'अर्ज शोधा', 'आवेदन खोजें')}
              className="w-full px-2.5 py-2 text-xs text-[#0B1E3D] focus:outline-none"
            />
          </div>

          {filteredApps.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 border border-slate-100 text-center text-xs text-slate-500">
              {tr(
                'No applications found in this section.',
                'या विभागात कोणतेही अर्ज सापडले नाहीत.',
                'इस अनुभाग में कोई आवेदन नहीं मिला।'
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredApps.map((app) => {
                const isExpanded = expandedId === app.id;
                const appPayment = payments.find((p) => p.application_id === app.id) || null;
                const stageIndex = getStageIndex(app.processing_stage);

                return (
                  <article
                    key={app.id}
                    className={`rounded-3xl border bg-white transition-all overflow-hidden ${
                      isExpanded
                        ? 'border-[#F97316] shadow-[0_6px_24px_rgba(249,115,22,0.12)]'
                        : 'border-slate-100 shadow-[0_2px_12px_rgba(11,30,61,0.05)] hover:border-slate-200'
                    }`}
                  >
                    {/* Clickable Card Summary Header */}
                    <button
                      type="button"
                      onClick={() => toggleExpand(app.id)}
                      aria-expanded={isExpanded}
                      className={`w-full text-left p-4 sm:p-5 transition-colors cursor-pointer ${
                        isExpanded ? 'bg-orange-50/40 border-b border-orange-100' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-mono font-bold text-[#F97316]">
                              {app.application_number}
                            </p>
                            <StatusBadge status={app.status} size="sm" />
                          </div>
                          <h2 className="text-base font-bold text-[#0B1E3D] mt-1">
                            {app.service_name}
                          </h2>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1 tabular-nums">
                            <span>{new Date(app.submitted_at).toLocaleDateString('en-IN')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{trStage(app.processing_stage)}</span>
                            {app.applying_for === 'someone_else' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#F97316] font-medium">
                                  {tr('For', 'करिता', 'के लिए')}{' '}
                                  {app.applicant_relationship || tr('Other', 'इतर', 'अन्य')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F97316] shrink-0 pt-0.5">
                          <span className="hidden sm:inline">
                            {isExpanded
                              ? tr('Hide Details', 'माहिती बंद करा', 'विवरण बंद करें')
                              : tr('View Details', 'तपशील पहा', 'विवरण देखें')}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-5 h-5" />
                          ) : (
                            <ChevronDown className="w-5 h-5" />
                          )}
                        </div>
                      </div>
                    </button>

                    {/* INLINE DETAILS INSIDE THE CLICKED CARD */}
                    {isExpanded && (
                      <div className="p-4 sm:p-6 space-y-6 bg-white">
                        {/* Key Metadata Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 text-xs text-slate-500">
                          <p className="tabular-nums">
                            {tr('Submitted on', 'सादर केल्याची तारीख', 'जमा करने की तिथि')}{' '}
                            {new Date(app.submitted_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                            {' · '}
                            {tr('Applicant:', 'अर्जदार:', 'आवेदक:')}{' '}
                            <strong className="text-[#0B1E3D]">
                              {app.applying_for === 'someone_else'
                                ? `${tr('Someone Else', 'इतर व्यक्ती', 'किसी और के लिए')} (${
                                    app.applicant_relationship || tr('Other', 'इतर', 'अन्य')
                                  })`
                                : tr('Self', 'स्वतः', 'स्वयं')}
                            </strong>
                          </p>
                          {app.government_reference_number && (
                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-1.5">
                              <span className="text-[10px] text-slate-400 mr-1.5">
                                {tr('Govt Reference:', 'शासकीय संदर्भ क्र.:', 'सरकारी संदर्भ क्र.:')}
                              </span>
                              <span className="font-mono font-bold text-[#0B1E3D]">
                                {app.government_reference_number}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Plain-Language Next-Step Guidance Banner */}
                        {(() => {
                          const hasReadyOutput = sortedDetailDocs.some(
                            (d) => d.document_category === 'completed_output'
                          );
                          const guidanceTone =
                            app.status === 'action_required'
                              ? 'bg-amber-50 border-amber-200 text-amber-900'
                              : app.status === 'completed'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : app.status === 'rejected'
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : 'bg-slate-50 border-slate-200 text-[#0B1E3D]';

                          const guidanceMessage =
                            app.status === 'action_required'
                              ? tr(
                                  'Next step: Our verification team needs an update from you. Please check the remarks below or message us on WhatsApp with your application number.',
                                  'पुढील पाऊल: तपासणी टीमला तुमच्याकडून माहिती/कागदपत्र हवे आहे. कृपया खालील सूचना पहा किंवा व्हॉट्सॲपवर मेसेज करा.',
                                  'अगला कदम: हमारी टीम को आपसे एक अपडेट चाहिए। कृपया नीचे दी गई टिप्पणी देखें या अपने आवेदन नंबर के साथ व्हाट्सएप करें।'
                                )
                              : app.status === 'completed'
                              ? hasReadyOutput
                                ? tr(
                                    'Good news! Your service is complete and your document is ready to view or download below.',
                                    'अभिनंदन! आपली सेवा पूर्ण झाली असून तयार कागदपत्र खाली डाउनलोडसाठी उपलब्ध आहे.',
                                    'बधाई हो! आपकी सेवा पूरी हो चुकी है और आपका दस्तावेज नीचे देखने व डाउनलोड करने के लिए तैयार है।'
                                  )
                                : tr(
                                    'Your application is completed. You can collect printed copies or contact our center anytime.',
                                    'आपला अर्ज पूर्ण झाला आहे. आपण केंद्रावरून प्रत घेऊ शकता किंवा कधीही संपर्क साधू शकता.',
                                    'आपका आवेदन पूरा हो चुका है। आप केंद्र से प्रिंट कॉपी ले सकते हैं या कभी भी संपर्क कर सकते हैं।'
                                  )
                              : app.status === 'rejected'
                              ? tr(
                                  'This application could not be processed. Check the staff remarks below or apply again with updated details.',
                                  'हा अर्ज पूर्ण होऊ शकला नाही. कृपया खालील कारण पहा किंवा सुधारित माहितीसह पुन्हा अर्ज करा.',
                                  'यह आवेदन पूरा नहीं हो सका। कृपया नीचे कारण देखें या सही जानकारी के साथ दोबारा आवेदन करें।'
                                )
                              : tr(
                                  'Your application is being handled by Venus team. No visit needed—we will update you right here.',
                                  'आपला अर्ज व्हीनस टीमकडे प्रक्रियेत आहे. कार्यालयात येण्याची गरज नाही—येथेच प्रत्येक अपडेट दिसेल.',
                                  'आपका आवेदन वीनस टीम के पास प्रक्रिया में है। कार्यालय आने की जरूरत नहीं—हर अपडेट यहीं मिलेगा।'
                                );

                          return (
                            <div className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${guidanceTone}`}>
                              {guidanceMessage}
                            </div>
                          );
                        })()}

                        {/* Quick Customer Actions (WhatsApp Help, Receipt Slip, Apply Again) */}
                        {(() => {
                          const matchingService = services.find(
                            (s) => s.id === app.service_id || s.name === app.service_name
                          );
                          const whatsappMessage = encodeURIComponent(
                            `Hello Venus Team, please share an update on my application ${app.application_number} (${app.service_name}).`
                          );
                          const whatsappHref = `https://wa.me/${APP_CONFIG.support.whatsapp.replace(
                            /\D/g,
                            ''
                          )}?text=${whatsappMessage}`;

                          return (
                            <div className="flex flex-wrap items-center gap-2.5">
                              <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                              >
                                <MessageCircle className="w-4 h-4 text-emerald-700" />
                                <span>
                                  {tr(
                                    'Ask Status on WhatsApp',
                                    'व्हॉट्सॲपवर स्थिती विचारा',
                                    'व्हाट्सएप पर स्थिति पूछें'
                                  )}
                                </span>
                              </a>

                              <button
                                type="button"
                                onClick={() => setReceiptModal({ app, payment: appPayment })}
                                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1E3D] hover:border-[#F97316] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Printer className="w-4 h-4 text-[#F97316]" />
                                <span>
                                  {tr('Receipt / Summary', 'अर्ज पावती पहा', 'आवेदन रसीद देखें')}
                                </span>
                              </button>

                              {onReapplyService &&
                                matchingService &&
                                (app.status === 'completed' || app.status === 'rejected') && (
                                  <button
                                    type="button"
                                    onClick={() => onReapplyService(matchingService)}
                                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-orange-50 border border-orange-200 px-3.5 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-100 whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>{tr('Apply Again', 'पुन्हा अर्ज करा', 'फिर से आवेदन करें')}</span>
                                  </button>
                                )}
                            </div>
                          );
                        })()}

                        {/* Staff Remarks */}
                        {app.customer_remarks && (
                          <div className="rounded-2xl bg-orange-50/80 border border-orange-100 p-4 flex items-start gap-3">
                            <MessageSquare className="w-5 h-5 text-[#F97316] shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-bold text-[#0B1E3D]">
                                {tr('Staff Remarks', 'कर्मचारी टिप्पणी', 'कर्मचारी टिप्पणी')}
                              </p>
                              <p className="text-xs sm:text-sm text-slate-700 mt-0.5 leading-relaxed">
                                {app.customer_remarks}
                              </p>
                            </div>
                          </div>
                        )}

                        {/* 5-Stage Progress Timeline */}
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-bold text-[#0B1E3D]">
                              {tr('Processing Progress', 'प्रक्रियेची प्रगती', 'प्रक्रिया की प्रगति')}
                            </h3>
                            <span className="text-[11px] text-slate-400 flex items-center gap-1">
                              <Info className="w-3.5 h-3.5" />
                              <span>{tr('Verified milestones', 'तपासलेले टप्पे', 'सत्यापित चरण')}</span>
                            </span>
                          </div>
                          <ol className="space-y-4">
                            {stages.map((stage, index) => {
                              const isDone = app.status === 'completed' || index < stageIndex;
                              const isCurrent =
                                app.status !== 'completed' && index === stageIndex;

                              return (
                                <li key={stage.key} className="flex items-start gap-3">
                                  <div className="mt-0.5 shrink-0">
                                    {isDone ? (
                                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                    ) : isCurrent ? (
                                      <Clock className="w-5 h-5 text-[#F97316]" />
                                    ) : (
                                      <Circle className="w-5 h-5 text-slate-300" />
                                    )}
                                  </div>
                                  <div>
                                    <p
                                      className={`text-xs sm:text-sm font-bold ${
                                        isDone
                                          ? 'text-emerald-800'
                                          : isCurrent
                                          ? 'text-[#F97316]'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {stage.title}
                                    </p>
                                    <p className="text-xs text-slate-500 mt-0.5">{stage.subtitle}</p>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </div>

                        {/* Application Payment Status */}
                        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <CreditCard className="w-4 h-4 text-[#F97316]" />
                              <h3 className="text-sm font-bold text-[#0B1E3D]">
                                {tr(
                                  'Application Payment Status',
                                  'अर्ज पेमेंट स्थिती',
                                  'आवेदन भुगतान स्थिति'
                                )}
                              </h3>
                            </div>
                            <span
                              className={`text-xs font-bold capitalize px-2.5 py-0.5 rounded-lg ${
                                appPayment?.payment_status === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : appPayment?.payment_status === 'failed'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {trStatus(appPayment?.payment_status || 'pending')}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-1">
                            <div>
                              <p className="text-slate-400">
                                {tr('Payment Mode', 'पेमेंट पद्धत', 'भुगतान का तरीका')}
                              </p>
                              <p className="font-semibold text-[#0B1E3D]">
                                {(appPayment?.payment_preference || app.payment_preference) === 'pay_now'
                                  ? tr(
                                      'Pay Now (Online)',
                                      'आता भरा (ऑनलाइन)',
                                      'अभी भुगतान करें (ऑनलाइन)'
                                    )
                                  : tr(
                                      'Pay Later (Cash / Offline)',
                                      'नंतर भरा (रोख / ऑफलाइन)',
                                      'बाद में भुगतान करें (नकद / काउंटर)'
                                    )}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-400">
                                {tr('Payable / Fee', 'देय शुल्क', 'देय शुल्क')}
                              </p>
                              <p className="font-bold text-[#0B1E3D] tabular-nums">
                                ₹
                                {(
                                  appPayment?.service_fee ??
                                  app.final_payable_amount ??
                                  app.service_fee ??
                                  0
                                ).toLocaleString('en-IN')}
                                {(app.discount_amount ?? 0) > 0 && (
                                  <span className="text-emerald-700 font-medium ml-1">
                                    ({tr('Saved', 'बचत', 'बचत')} ₹
                                    {app.discount_amount?.toLocaleString('en-IN')})
                                  </span>
                                )}
                              </p>
                            </div>
                            <div>
                              <p className="text-slate-400">
                                {tr('Amount Paid', 'भरलेली रक्कम', 'भुगतान की गई राशि')}
                              </p>
                              <p className="font-bold text-emerald-700 tabular-nums">
                                ₹{(appPayment?.amount_paid ?? 0).toLocaleString('en-IN')}
                              </p>
                            </div>
                          </div>

                          {appPayment?.transaction_reference && (
                            <p className="text-[11px] text-slate-500 font-mono">
                              {tr('Transaction Ref:', 'व्यवहार संदर्भ क्र.:', 'लेनदेन संदर्भ क्र.:')}{' '}
                              {appPayment.transaction_reference}
                            </p>
                          )}
                        </div>

                        {detailError && (
                          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                            {detailError}
                          </div>
                        )}

                        {/* Document Verification Status */}
                        <div>
                          <h3 className="text-sm font-bold text-[#0B1E3D] mb-2.5">
                            {tr(
                              'Document Verification Status',
                              'कागदपत्र तपासणी स्थिती',
                              'दस्तावेज सत्यापन स्थिति'
                            )}
                          </h3>
                          {detailLoading ? (
                            <p className="text-xs text-slate-500">
                              {tr(
                                'Loading verification status...',
                                'तपासणी स्थिती लोड होत आहे...',
                                'जांच की स्थिति लोड हो रही है...'
                              )}
                            </p>
                          ) : sortedDetailDocs.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              {tr(
                                'No documents recorded for this application yet.',
                                'या अर्जासाठी अद्याप कोणतीही कागदपत्रे नोंदवलेली नाहीत.',
                                'इस आवेदन के लिए अभी कोई दस्तावेज दर्ज नहीं है।'
                              )}
                            </p>
                          ) : (
                            <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl">
                              {sortedDetailDocs.map((doc) => (
                                <div
                                  key={doc.id}
                                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <FileCheck2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="text-xs font-semibold text-[#0B1E3D] truncate">
                                          {doc.document_name}
                                        </p>
                                        {doc.document_category === 'completed_output' && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                            {tr(
                                              'Ready to Download',
                                              'डाउनलोडसाठी तयार',
                                              'डाउनलोड के लिए तैयार'
                                            )}
                                          </span>
                                        )}
                                        {doc.document_category === 'admin_upload' && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold">
                                            {tr('Office Upload', 'कार्यालय अपलोड', 'ऑफिस अपलोड')}
                                          </span>
                                        )}
                                      </div>
                                      {doc.rejection_reason && (
                                        <p className="text-[11px] text-red-600 mt-0.5">
                                          {doc.rejection_reason}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                    <span
                                      className={`text-xs font-bold capitalize mr-1 ${
                                        doc.verification_status === 'verified'
                                          ? 'text-emerald-700'
                                          : doc.verification_status === 'rejected'
                                          ? 'text-red-700'
                                          : 'text-amber-700'
                                      }`}
                                    >
                                      {trStatus(doc.verification_status)}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={signingDocId === doc.id}
                                      onClick={() => handleDocumentAction(doc, false)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{tr('View', 'पहा', 'देखें')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={signingDocId === doc.id}
                                      onClick={() => handleDocumentAction(doc, true)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B1E3D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>{tr('Download', 'डाउनलोड', 'डाउनलोड')}</span>
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Submitted Particulars */}
                        {Object.keys(app.form_data || {}).length > 0 && (
                          <div>
                            <h3 className="text-sm font-bold text-[#0B1E3D] mb-2.5">
                              {tr('Submitted Particulars', 'सादर केलेला तपशील', 'जमा किया गया विवरण')}
                            </h3>
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                              {Object.entries(app.form_data).map(([k, v]) => (
                                <div key={k} className="rounded-xl bg-slate-50 p-3">
                                  <dt className="text-slate-500 capitalize">
                                    {k.replace(/_/g, ' ')}
                                  </dt>
                                  <dd className="font-semibold text-[#0B1E3D] mt-0.5 break-words">
                                    {v || '—'}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        )}

                        {/* Application History & Updates */}
                        <div>
                          <h3 className="text-sm font-bold text-[#0B1E3D] mb-2.5">
                            {tr(
                              'Application History & Updates',
                              'अर्ज इतिहास आणि अद्यतने',
                              'आवेदन इतिहास और अपडेट'
                            )}
                          </h3>
                          {detailLoading ? (
                            <p className="text-xs text-slate-500">
                              {tr('Loading history...', 'इतिहास लोड होत आहे...', 'इतिहास लोड हो रहा है...')}
                            </p>
                          ) : detailHistory.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              {tr(
                                'No status history entries yet.',
                                'अद्याप कोणतीही स्थिती नोंद नाही.',
                                'अभी तक स्थिति का कोई रिकॉर्ड नहीं है।'
                              )}
                            </p>
                          ) : (
                            <ol className="space-y-3">
                              {detailHistory.map((item) => (
                                <li key={item.id} className="flex items-start gap-3 text-xs">
                                  <span className="mt-1.5 w-2 h-2 rounded-full bg-[#F97316] shrink-0" />
                                  <div>
                                    <p className="font-bold text-[#0B1E3D] capitalize">
                                      {item.stage ? trStage(item.stage) : trStatus(item.status)}
                                    </p>
                                    {item.customer_remarks && (
                                      <p className="text-slate-600 mt-0.5">{item.customer_remarks}</p>
                                    )}
                                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                      {new Date(item.created_at).toLocaleString('en-IN')}
                                    </p>
                                  </div>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {viewerDoc && (
        <DocumentViewerModal
          title={viewerDoc.title}
          url={viewerDoc.url}
          mimeType={viewerDoc.mimeType}
          fileName={viewerDoc.fileName}
          onClose={() => {
            if (viewerDoc.isEphemeralBlob && viewerDoc.url?.startsWith('blob:')) {
              URL.revokeObjectURL(viewerDoc.url);
            }
            setViewerDoc(null);
          }}
        />
      )}

      {/* Printable Application Receipt / Summary Modal */}
      {receiptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F97316]">
                  Venus Public Servises
                </p>
                <h3 id="receipt-modal-title" className="text-base font-bold text-[#0B1E3D]">
                  {tr('Application Receipt & Summary', 'अर्ज पावती व सारांश', 'आवेदन रसीद और सारांश')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                aria-label={tr('Close receipt', 'पावती बंद करा', 'रसीद बंद करें')}
                className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs sm:text-sm">
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Application No.', 'अर्ज क्रमांक', 'आवेदन संख्या')}</span>
                  <span className="font-mono font-bold text-[#0B1E3D]">
                    {receiptModal.app.application_number}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Service', 'सेवा', 'सेवा')}</span>
                  <span className="font-bold text-[#0B1E3D] text-right">
                    {receiptModal.app.service_name}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Submitted Date', 'सादर दिनांक', 'जमा करने की तिथि')}</span>
                  <span className="font-semibold text-[#0B1E3D] tabular-nums">
                    {new Date(receiptModal.app.submitted_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Status', 'स्थिती', 'स्थिति')}</span>
                  <span className="font-bold text-[#F97316]">
                    {trStatus(receiptModal.app.status)}
                  </span>
                </div>
                {receiptModal.app.government_reference_number && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{tr('Govt Reference', 'शासकीय संदर्भ', 'सरकारी संदर्भ')}</span>
                    <span className="font-mono font-bold text-[#0B1E3D]">
                      {receiptModal.app.government_reference_number}
                    </span>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Payable Amount', 'देय रक्कम', 'देय राशि')}</span>
                  <span className="font-bold text-[#0B1E3D] tabular-nums">
                    ₹
                    {(
                      receiptModal.payment?.service_fee ??
                      receiptModal.app.final_payable_amount ??
                      receiptModal.app.service_fee ??
                      0
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Amount Paid', 'भरलेली रक्कम', 'भुगतान की गई राशि')}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    ₹{(receiptModal.payment?.amount_paid ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{tr('Payment Status', 'पेमेंट स्थिती', 'भुगतान स्थिति')}</span>
                  <span className="font-semibold text-[#0B1E3D]">
                    {trStatus(receiptModal.payment?.payment_status || 'pending')}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                {APP_CONFIG.office.centerName} · {APP_CONFIG.support.phone}
              </p>
            </div>

            <div className="p-4 sm:px-5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadTextReceipt(receiptModal.app, receiptModal.payment)}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{tr('Download Slip', 'पावती डाउनलोड करा', 'रसीद डाउनलोड करें')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{tr('Print / Save PDF', 'प्रिंट / PDF सेव्ह करा', 'प्रिंट / PDF सहेजें')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
