import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  LogIn,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Target,
  UploadCloud,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { StaffAttendanceCalendar } from '../components/StaffAttendanceCalendar';
import { StatusBadge } from '../components/StatusBadge';
import { VenusHeaderLockup } from '../components/VenusBrand';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  DEMO_ADMIN_CUSTOMERS,
  DEMO_APPLICATIONS,
  DEMO_BUSINESS_DIVISIONS,
  DEMO_CATEGORIES,
  DEMO_COMMISSIONS,
  DEMO_DOCUMENTS,
  DEMO_FOLLOWUPS,
  DEMO_PAYMENT_TRANSACTIONS,
  DEMO_PAYMENTS,
  DEMO_SERVICES,
  recordDemoStaffCheckIn,
  recordDemoStaffCheckOut,
} from '../services/demoStore';
import {
  fetchStaffDashboardData,
  staffAttendanceAction,
  staffChangeOwnPin,
  staffRecordCollection,
  staffSubmitDailyReport,
  staffUpdateAssignedApplication,
  staffUploadCompletedDocument,
  staffUpsertFollowup,
  staffVerifyAssignedDocument,
  uploadStaffOrAdminDocument,
} from '../services/portalService';
import {
  normalizeUploadMimeType,
  registerLocalDocumentPreview,
  resolveDemoDocumentPreview,
  resolveEffectiveMimeType,
  resolveStorageObjectPath,
} from '../services/documentPreviewService';
import {
  resolveCanonicalDocType,
  resolvePreferredFilename,
} from '../services/documentVaultService';
import { requestDocumentSignedUrl } from '../services/supabaseRepository';
import { fetchLeadWorkspace, type LeadWorkspaceBundle } from '../services/leadService';
import { LeadManagementWorkspace } from '../leads/LeadManagementWorkspace';
import { StaffServicesDesk } from './StaffServicesDesk';
import type {
  ApplicationDocument,
  ApplicationStatus,
  BusinessDivision,
  CustomerApplication,
  CustomerProfile,
  LeadRecord,
  PaymentRecord,
  PaymentTransaction,
  ProcessingStage,
  ServiceCategory,
  ServiceItem,
  StaffAttendance,
  StaffCommission,
  StaffFollowup,
} from '../types/database';

type StaffTab =
  | 'today'
  | 'assigned'
  | 'services'
  | 'leads'
  | 'daily_report'
  | 'followups'
  | 'collections'
  | 'profile';
type StaffPeriodFilter = 'today' | 'month' | 'all';

interface SubmittedDailyReport {
  id: string;
  report_date: string;
  apps_processed: number;
  docs_verified: number;
  completed_today: number;
  amount_collected: number;
  notes: string;
  submitted_at: string;
}

export const StaffDashboard: React.FC = () => {
  const { profile, session, isDemoMode, logout } = useAuth();
  const { tr, trStatus, trStage } = useLanguage();

  const [activeTab, setActiveTab] = useState<StaffTab>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [periodFilter, setPeriodFilter] = useState<StaffPeriodFilter>('today');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [applications, setApplications] = useState<CustomerApplication[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [followups, setFollowups] = useState<StaffFollowup[]>([]);
  const [attendance, setAttendance] = useState<StaffAttendance[]>([]);
  const [commissions, setCommissions] = useState<StaffCommission[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [businessDivisions, setBusinessDivisions] = useState<BusinessDivision[]>([]);
  const [leadBundle, setLeadBundle] = useState<LeadWorkspaceBundle | null>(null);
  const [conversionLead, setConversionLead] = useState<LeadRecord | null>(null);

  // Application filters & expansion
  const [appFilter, setAppFilter] = useState<'all' | ApplicationStatus>('all');
  const [appQuery, setAppQuery] = useState('');
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<ApplicationStatus>('in_progress');
  const [draftStage, setDraftStage] = useState<ProcessingStage>('document_verification');
  const [draftGovtRef, setDraftGovtRef] = useState('');
  const [draftRemarks, setDraftRemarks] = useState('');
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  // Staff confirmation modal for Verify / Ask for Correction / Reject
  const [decisionModal, setDecisionModal] = useState<{
    app: CustomerApplication;
    action: 'verify' | 'correction' | 'reject';
    reason: string;
    error: string | null;
  } | null>(null);

  // Daily report state (pre-filled from today's metrics)
  const [reportAppsProcessed, setReportAppsProcessed] = useState('0');
  const [reportDocsVerified, setReportDocsVerified] = useState('0');
  const [reportCompletedToday, setReportCompletedToday] = useState('0');
  const [reportAmountCollected, setReportAmountCollected] = useState('0');
  const [reportNotes, setReportNotes] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [submittedReports, setSubmittedReports] = useState<SubmittedDailyReport[]>([]);

  // Staff completed / vault doc upload
  const [completedDocTitle, setCompletedDocTitle] = useState('Completed Certificate');
  const [completedDocCategory, setCompletedDocCategory] = useState<'completed_output' | 'staff_upload'>(
    'completed_output'
  );

  // Cash / UPI collection form inside expanded app
  const [colMode, setColMode] = useState<'cash' | 'upi'>('cash');
  const [colAmount, setColAmount] = useState('');
  const [colUpiRef, setColUpiRef] = useState('');
  const [colNotes, setColNotes] = useState('');

  // Follow-up form
  const [fupTitle, setFupTitle] = useState('');
  const [fupNotes, setFupNotes] = useState('');
  const [fupDueDate, setFupDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [fupPriority, setFupPriority] = useState<'low' | 'medium' | 'high'>('medium');

  // Change Own PIN
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');

  // Document Preview Modal
  const [viewerDoc, setViewerDoc] = useState<{
    title: string;
    url: string | null;
    mimeType?: string;
    fileName?: string;
    isEphemeralBlob?: boolean;
  } | null>(null);

  const autoCheckedInRef = useRef<string | null>(null);
  const todayDate = new Date().toISOString().slice(0, 10);

  const loadStaffData = useCallback(async () => {
    setError(null);
    const staffId = profile?.id ?? 'demo-staff-001';
    if (isDemoMode) {
      const demoAtt = recordDemoStaffCheckIn(staffId, 'Auto login attendance').filter(
        (a) => a.staff_id === staffId
      );
      setApplications(DEMO_APPLICATIONS);
      setCustomers(DEMO_ADMIN_CUSTOMERS);
      setDocuments(DEMO_DOCUMENTS);
      setPayments(DEMO_PAYMENTS);
      setTransactions(DEMO_PAYMENT_TRANSACTIONS);
      setFollowups(DEMO_FOLLOWUPS);
      setAttendance(demoAtt);
      setCommissions(DEMO_COMMISSIONS);
      setCategories(DEMO_CATEGORIES);
      setServices(DEMO_SERVICES);
      setBusinessDivisions(DEMO_BUSINESS_DIVISIONS);
      return;
    }

    if (!session?.accessToken || !profile?.id) return;
    setLoading(true);
    const res = await fetchStaffDashboardData(session.accessToken, profile.id);
    setLoading(false);

    if (res.error || !res.data) {
      setError(res.error ?? tr('Failed to load Staff portal data.', 'स्टाफ पोर्टल डेटा लोड झाला नाही.'));
      return;
    }

    let loadedAttendance = res.data.attendance;
    const autoKey = `${profile.id}:${todayDate}`;
    const hasTodayRecord = loadedAttendance.some((a) => a.work_date === todayDate);
    if (!hasTodayRecord && autoCheckedInRef.current !== autoKey) {
      autoCheckedInRef.current = autoKey;
      const checkInRes = await staffAttendanceAction(
        session.accessToken,
        'check_in',
        'Auto login attendance'
      ).catch(() => null);
      const created = checkInRes?.data?.attendance;
      if (created) {
        loadedAttendance = [created, ...loadedAttendance.filter((a) => a.work_date !== created.work_date)];
      }
    }

    setApplications(res.data.applications);
    setCustomers(res.data.customers);
    setDocuments(res.data.documents);
    setPayments(res.data.payments);
    setTransactions(res.data.payment_transactions);
    setFollowups(res.data.followups);
    setAttendance(loadedAttendance);
    setCommissions(res.data.commissions);
    setCategories(res.data.categories ?? []);
    setServices(res.data.services ?? []);
    setBusinessDivisions(res.data.business_divisions ?? []);
  }, [isDemoMode, profile?.id, session?.accessToken, todayDate, tr]);

  const loadLeadData = useCallback(async () => {
    const res = await fetchLeadWorkspace(session?.accessToken ?? null, isDemoMode);
    if (res.data && !res.error) {
      setLeadBundle(res.data);
    }
  }, [session?.accessToken, isDemoMode]);

  useEffect(() => {
    loadStaffData();
    void loadLeadData();
  }, [loadStaffData, loadLeadData]);

  const todayAttendance = attendance.find((a) => a.work_date === todayDate);

  const todayMonth = todayDate.slice(0, 7);

  const matchesPeriod = useCallback(
    (isoDate?: string | null, period: StaffPeriodFilter = periodFilter): boolean => {
      if (period === 'all') return true;
      const day = String(isoDate ?? '').slice(0, 10);
      if (!day) return false;
      if (period === 'today') return day === todayDate;
      return day.slice(0, 7) === todayMonth;
    },
    [periodFilter, todayDate, todayMonth]
  );

  const summary = useMemo(() => {
    const active = applications.filter((a) => a.status !== 'completed' && a.status !== 'rejected').length;
    const completed = applications.filter((a) => a.status === 'completed').length;
    const pendingFollowups = followups.filter((f) => f.status === 'pending').length;
    const earnedCommissions = commissions.reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
    const pendingCommissions = commissions
      .filter((c) => c.payout_status !== 'paid')
      .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
    const dailyPayout = commissions
      .filter(
        (c) =>
          c.payout_status === 'paid' &&
          String(c.paid_at ?? c.created_at).slice(0, 10) === todayDate
      )
      .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
    const monthlyPayout = commissions
      .filter(
        (c) =>
          c.payout_status === 'paid' &&
          String(c.paid_at ?? c.created_at).slice(0, 7) === todayMonth
      )
      .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
    return {
      total: applications.length,
      active,
      completed,
      pendingFollowups,
      earnedCommissions,
      pendingCommissions,
      dailyPayout,
      monthlyPayout,
    };
  }, [applications, commissions, followups, todayDate, todayMonth]);

  const computeSnapshotForPeriod = useCallback(
    (period: StaffPeriodFilter) => {
      const pApps = applications.filter((a) => matchesPeriod(a.submitted_at, period));
      const pTxns = transactions.filter((t) => matchesPeriod(t.created_at, period));
      const pDocs = documents.filter((d) => matchesPeriod(d.uploaded_at ?? d.verified_at, period));
      const pComms = commissions.filter((c) => matchesPeriod(c.created_at, period));

      const cashTotal = pTxns
        .filter((t) => t.payment_mode === 'cash' && t.verification_status !== 'rejected')
        .reduce((s, t) => s + Number(t.amount ?? 0), 0);
      const upiTotal = pTxns
        .filter((t) => t.payment_mode === 'upi' && t.verification_status !== 'rejected')
        .reduce((s, t) => s + Number(t.amount ?? 0), 0);
      const collectedTotal = cashTotal + upiTotal;
      const earnedCommission = pComms.reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);
      const paidCommission = pComms
        .filter((c) => c.payout_status === 'paid')
        .reduce((s, c) => s + Number(c.commission_amount ?? 0), 0);

      return {
        applications: pApps,
        transactions: pTxns,
        documents: pDocs,
        commissions: pComms,
        appsCount: pApps.length,
        completedCount: pApps.filter((a) => a.status === 'completed').length,
        activeCount: pApps.filter((a) => a.status !== 'completed' && a.status !== 'rejected').length,
        docsCount: pDocs.length,
        cashTotal,
        upiTotal,
        collectedTotal,
        earnedCommission,
        paidCommission,
      };
    },
    [applications, commissions, documents, matchesPeriod, transactions]
  );

  const dailyTotals = useMemo(() => computeSnapshotForPeriod('today'), [computeSnapshotForPeriod]);
  const monthlyTotals = useMemo(() => computeSnapshotForPeriod('month'), [computeSnapshotForPeriod]);
  const allTimeTotals = useMemo(() => computeSnapshotForPeriod('all'), [computeSnapshotForPeriod]);

  const activePeriodStats =
    periodFilter === 'today'
      ? dailyTotals
      : periodFilter === 'month'
      ? monthlyTotals
      : allTimeTotals;

  const dailyRecordLedger = useMemo(() => {
    type DailyRow = {
      date: string;
      appsCount: number;
      completedCount: number;
      docsCount: number;
      cashTotal: number;
      upiTotal: number;
      collectedTotal: number;
      commissionTotal: number;
    };

    const map = new Map<string, DailyRow>();
    const ensureRow = (dateKey: string): DailyRow => {
      const existing = map.get(dateKey);
      if (existing) return existing;
      const fresh: DailyRow = {
        date: dateKey,
        appsCount: 0,
        completedCount: 0,
        docsCount: 0,
        cashTotal: 0,
        upiTotal: 0,
        collectedTotal: 0,
        commissionTotal: 0,
      };
      map.set(dateKey, fresh);
      return fresh;
    };

    // Always include today's row so daily running uploads appear immediately
    ensureRow(todayDate);

    for (const app of applications) {
      const d = String(app.submitted_at ?? '').slice(0, 10);
      if (!d || !matchesPeriod(d, periodFilter)) continue;
      const row = ensureRow(d);
      row.appsCount += 1;
      if (app.status === 'completed') row.completedCount += 1;
    }

    for (const doc of documents) {
      const d = String(doc.uploaded_at ?? doc.verified_at ?? '').slice(0, 10);
      if (!d || !matchesPeriod(d, periodFilter)) continue;
      const row = ensureRow(d);
      row.docsCount += 1;
    }

    for (const txn of transactions) {
      const d = String(txn.created_at ?? '').slice(0, 10);
      if (!d || !matchesPeriod(d, periodFilter) || txn.verification_status === 'rejected') continue;
      const row = ensureRow(d);
      const amt = Number(txn.amount ?? 0);
      if (txn.payment_mode === 'cash') row.cashTotal += amt;
      else row.upiTotal += amt;
      row.collectedTotal += amt;
    }

    for (const comm of commissions) {
      const d = String(comm.created_at ?? '').slice(0, 10);
      if (!d || !matchesPeriod(d, periodFilter)) continue;
      const row = ensureRow(d);
      row.commissionTotal += Number(comm.commission_amount ?? 0);
    }

    return Array.from(map.values())
      .filter(
        (r) =>
          r.date === todayDate ||
          r.appsCount > 0 ||
          r.docsCount > 0 ||
          r.collectedTotal > 0 ||
          r.commissionTotal > 0
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [applications, commissions, documents, matchesPeriod, periodFilter, todayDate, transactions]);

  const verifiedTodayCount = useMemo(
    () =>
      documents.filter(
        (d) =>
          d.verification_status === 'verified' &&
          String(d.verified_at ?? d.uploaded_at ?? '').slice(0, 10) === todayDate
      ).length,
    [documents, todayDate]
  );

  const pendingVerificationCount = useMemo(
    () =>
      applications.filter(
        (a) => a.status === 'pending' || a.processing_stage === 'document_verification'
      ).length,
    [applications]
  );

  useEffect(() => {
    setReportAppsProcessed(String(dailyTotals.appsCount));
    setReportDocsVerified(String(verifiedTodayCount));
    setReportCompletedToday(String(dailyTotals.completedCount));
    setReportAmountCollected(String(dailyTotals.collectedTotal));
  }, [
    dailyTotals.appsCount,
    dailyTotals.completedCount,
    dailyTotals.collectedTotal,
    verifiedTodayCount,
  ]);

  const filteredApps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    return [...applications]
      .filter((a) => {
        if (appFilter !== 'all' && a.status !== appFilter) return false;
        if (!q) return true;
        const cust = customers.find((c) => c.id === a.customer_id);
        const applicant = String(a.form_data?.applicant_full_name ?? '').toLowerCase();
        const custName = String(cust?.full_name ?? '').toLowerCase();
        const custMobile = String(cust?.mobile ?? a.form_data?.mobile ?? '').toLowerCase();
        const custCode = String(cust?.customer_code ?? '').toLowerCase();
        return (
          a.application_number.toLowerCase().includes(q) ||
          (a.service_name ?? '').toLowerCase().includes(q) ||
          applicant.includes(q) ||
          custName.includes(q) ||
          custMobile.includes(q) ||
          custCode.includes(q)
        );
      })
      .sort(
        (a, b) =>
          new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime()
      );
  }, [appFilter, appQuery, applications, customers]);

  const handleViewDoc = async (doc: ApplicationDocument, download = false) => {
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

    if (!session?.accessToken) return;
    const res = await requestDocumentSignedUrl(
      doc.id,
      session.accessToken,
      download,
      resolvedPath,
      preferredFileName
    );
    if (res.error || !res.data) {
      setError(res.error ?? tr('Could not open document.', 'कागदपत्र उघडता आले नाही.'));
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
  };

  const handleToggleExpand = (app: CustomerApplication) => {
    if (expandedAppId === app.id) {
      setExpandedAppId(null);
      return;
    }
    setExpandedAppId(app.id);
    setDraftStatus(app.status);
    setDraftStage(app.processing_stage);
    setDraftGovtRef(app.government_reference_number ?? '');
    setDraftRemarks(app.customer_remarks ?? '');
  };

  const applyAppUpdate = async (
    app: CustomerApplication,
    nextStatus: ApplicationStatus,
    nextStage: ProcessingStage,
    nextRemarks: string,
    nextGovtRef?: string
  ) => {
    setError(null);
    setNotice(null);
    setSavingId(app.id);
    if (isDemoMode) {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === app.id
            ? {
                ...a,
                status: nextStatus,
                processing_stage: nextStage,
                government_reference_number: (nextGovtRef ?? draftGovtRef) || null,
                customer_remarks: nextRemarks || null,
                updated_at: new Date().toISOString(),
              }
            : a
        )
      );
      setSavingId(null);
      setNotice(tr('Application updated.', 'अर्ज अद्ययावत केला.', 'आवेदन अपडेट किया गया।'));
      return true;
    }
    if (!session?.accessToken) {
      setSavingId(null);
      return false;
    }
    const res = await staffUpdateAssignedApplication(session.accessToken, {
      application_id: app.id,
      status: nextStatus,
      processing_stage: nextStage,
      government_reference_number: (nextGovtRef ?? draftGovtRef).trim() || null,
      customer_remarks: nextRemarks.trim() || null,
    });
    setSavingId(null);
    if (res.error) {
      setError(res.error);
      return false;
    }
    setNotice(tr('Application updated & customer notified.', 'अर्ज अद्ययावत केला व ग्राहकाला कळवले.', 'आवेदन अपडेट हुआ और ग्राहक को सूचित किया गया।'));
    loadStaffData();
    return true;
  };

  const handleSaveApp = async (app: CustomerApplication) => {
    await applyAppUpdate(app, draftStatus, draftStage, draftRemarks, draftGovtRef);
  };

  const handleConfirmDecision = async () => {
    if (!decisionModal) return;
    const trimmedReason = decisionModal.reason.trim();
    if (decisionModal.action !== 'verify' && trimmedReason.length < 3) {
      setDecisionModal({
        ...decisionModal,
        error: tr(
          'Please enter a short reason or instruction for the customer.',
          'कृपया ग्राहकासाठी कारण किंवा सूचना लिहा.',
          'कृपया ग्राहक के लिए कारण या निर्देश दर्ज करें।'
        ),
      });
      return;
    }

    const targetStatus: ApplicationStatus =
      decisionModal.action === 'verify'
        ? 'completed'
        : decisionModal.action === 'correction'
        ? 'action_required'
        : 'rejected';
    const targetStage: ProcessingStage =
      decisionModal.action === 'verify'
        ? 'completed'
        : decisionModal.action === 'correction'
        ? 'document_verification'
        : decisionModal.app.processing_stage;
    const finalRemarks =
      trimmedReason ||
      (decisionModal.action === 'verify'
        ? tr('All documents verified and application approved.', 'सर्व कागदपत्रे तपासून अर्ज मंजूर केला.', 'सभी दस्तावेज सत्यापित और आवेदन स्वीकृत।')
        : '');

    const ok = await applyAppUpdate(
      decisionModal.app,
      targetStatus,
      targetStage,
      finalRemarks,
      draftGovtRef
    );
    if (ok) {
      setDraftStatus(targetStatus);
      setDraftStage(targetStage);
      setDraftRemarks(finalRemarks);
      setDecisionModal(null);
    }
  };

  const handleAttendance = async (type: 'check_in' | 'check_out') => {
    setError(null);
    setNotice(null);
    const staffId = profile?.id ?? 'demo-staff-001';
    if (isDemoMode) {
      const updated =
        type === 'check_in'
          ? recordDemoStaffCheckIn(staffId, 'Manual check-in')
          : recordDemoStaffCheckOut(staffId);
      setAttendance(updated.filter((a) => a.staff_id === staffId));
      setNotice(
        type === 'check_in'
          ? tr('Checked in for today.', 'आजचे चेक-इन नोंदवले.', 'आज का चेक-इन दर्ज हुआ।')
          : tr('Checked out for today.', 'आजचे चेक-आउट नोंदवले.', 'आज का चेक-आउट दर्ज हुआ।')
      );
      return;
    }
    if (!session?.accessToken) return;
    const res = await staffAttendanceAction(session.accessToken, type);
    if (res.error) setError(res.error);
    else {
      setNotice(type === 'check_in' ? tr('Checked in.', 'चेक-इन झाले.', 'चेक-इन हो गया।') : tr('Checked out.', 'चेक-आउट झाले.', 'चेक-आउट हो गया।'));
      loadStaffData();
    }
  };

  const myLeadMetrics = useMemo(() => {
    const leads = leadBundle?.leads ?? [];
    const active = leads.filter((l) => !l.is_archived);
    const mine = profile?.id ? active.filter((l) => l.assigned_staff_id === profile.id) : active;
    const pendingFollowups = mine.filter(
      (l) =>
        (l.status === 'Follow-up Required' || Boolean(l.next_followup_at)) &&
        l.status !== 'Converted' &&
        l.status !== 'Not Interested'
    ).length;
    const interested = mine.filter((l) => l.status === 'Interested').length;
    const converted = leads.filter(
      (l) =>
        l.status === 'Converted' &&
        (!profile?.id || l.assigned_staff_id === profile.id || l.assigned_executive_id === profile.id)
    ).length;
    return {
      myTotal: mine.length,
      pendingFollowups,
      interested,
      converted,
      totalAll: active.length,
    };
  }, [leadBundle?.leads, profile?.id]);

  const navItems: Array<{ id: StaffTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'today', label: tr('Home', 'मुख्यपृष्ठ', 'होम'), icon: LayoutDashboard },
    { id: 'assigned', label: tr('My Work', 'माझे काम', 'मेरा काम'), icon: FileText, badge: summary.active || undefined },
    { id: 'services', label: tr('Services & Walk-In', 'सेवा व थेट अर्ज', 'सेवाएं व वॉक-इन'), icon: FilePlus2 },
    { id: 'leads', label: tr('Leads & Follow-ups', 'लीड्स व फॉलो-अप', 'लीड्स व फॉलो-अप'), icon: Target, badge: myLeadMetrics.pendingFollowups || undefined },
    { id: 'daily_report', label: tr('Daily Report', 'दैनिक अहवाल', 'दैनिक रिपोर्ट'), icon: ClipboardCheck },
    { id: 'followups', label: tr('Desk Tasks', 'दैनिक कामे', 'दैनिक कार्य'), icon: ListTodo, badge: summary.pendingFollowups || undefined },
    { id: 'collections', label: tr('Collections', 'संकलन', 'संग्रह'), icon: CreditCard },
    { id: 'profile', label: tr('Profile', 'प्रोफाइल', 'प्रोफ़ाइल'), icon: UserCheck },
  ];

  const selectTab = (tab: StaffTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0B1E3D] cursor-pointer"
            aria-label={tr('Open Menu', 'मेनू उघडा', 'मेनू खोलें')}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <VenusHeaderLockup compact showTagline={false} />
          <span className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 text-[#EA580C] px-2.5 py-1 text-xs font-bold">
            <UserCheck className="w-3.5 h-3.5" />
            <span>{tr('Staff Portal', 'स्टाफ पोर्टल', 'स्टाफ पोर्टल')} · {profile?.staff_code || 'STAFF'}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadStaffData}
            disabled={loading}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-[#0B1E3D] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{tr('Refresh', 'रीफ्रेश', 'रीफ्रेश')}</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">{isDemoMode ? tr('Exit Demo', 'डेमो बाहेर', 'डेमो बंद') : tr('Logout', 'लॉगआउट', 'लॉगआउट')}</span>
          </button>
        </div>
      </header>

      {/* Mobile Collapsible Top Menu */}
      {mobileMenuOpen && (
        <nav
          aria-label={tr('Mobile Staff Menu', 'स्टाफ मेनू', 'स्टाफ मेनू')}
          className="lg:hidden bg-white border-b border-slate-200 px-3 py-3 space-y-1.5 shadow-sm"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-base font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F97316] text-white'
                    : 'bg-slate-50 text-[#0B1E3D] hover:bg-orange-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-5 h-5 ${active ? 'text-white' : 'text-[#F97316]'}`} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums ${
                      active ? 'bg-white text-[#EA580C]' : 'bg-orange-100 text-[#EA580C]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      <div className="flex-1 w-full max-w-[1440px] mx-auto flex">
        {/* Desktop Sidebar */}
        <aside
          aria-label={tr('Staff Sidebar', 'स्टाफ मेनू', 'स्टाफ मेनू')}
          className="hidden lg:flex lg:w-64 lg:flex-col shrink-0 bg-white border-r border-slate-200 p-4 space-y-1.5"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full min-h-[46px] flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F97316] text-white shadow-xs'
                    : 'text-[#0B1E3D] hover:bg-orange-50 hover:text-[#EA580C]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#F97316]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums ${
                      active ? 'bg-white text-[#EA580C]' : 'bg-orange-100 text-[#EA580C]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5">
          {error && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 0. SERVICES & WALK-IN APPLICATION DESK (DEFAULT AFTER STAFF LOGIN) */}
          {activeTab === 'services' && (
            <StaffServicesDesk
              staffProfile={profile}
              accessToken={session?.accessToken ?? null}
              isDemoMode={isDemoMode}
              categories={categories}
              services={services}
              businessDivisions={businessDivisions}
              knownCustomers={customers}
              knownDocuments={documents}
              initialConversionLead={conversionLead}
              onClearConversionLead={() => setConversionLead(null)}
              onEnquirySent={() => void loadLeadData()}
              onWalkInCreated={({ application, customer, payment, transaction, documents: createdDocs }) => {
                setApplications((prev) => [application, ...prev]);
                setCustomers((prev) =>
                  prev.some((c) => c.id === customer.id) ? prev : [customer, ...prev]
                );
                if (payment) {
                  setPayments((prev) => [payment, ...prev]);
                }
                if (transaction) {
                  setTransactions((prev) => [transaction, ...prev]);
                }
                if (createdDocs.length > 0) {
                  setDocuments((prev) => [...createdDocs, ...prev]);
                }
                setConversionLead(null);
                void loadLeadData();
                setNotice(
                  tr(
                    `Walk-in application ${application.application_number} submitted and assigned to you.`,
                    `थेट अर्ज ${application.application_number} यशस्वीरीत्या नोंदवला.`,
                    `वॉक-इन आवेदन ${application.application_number} सफलतापूर्वक जमा हो गया।`
                  )
                );
              }}
              onOpenApplication={(appId) => {
                setActiveTab('assigned');
                setAppFilter('all');
                setExpandedAppId(appId);
                setDraftStatus('pending');
                setDraftStage('submitted');
                setDraftGovtRef('');
                setDraftRemarks('');
              }}
            />
          )}

          {/* 0B. STAFF LEAD MANAGEMENT & FOLLOW-UPS */}
          {activeTab === 'leads' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums">
                <span className="text-slate-600">
                  {tr('My Leads:', 'माझे लीड्स:')}{' '}
                  <strong className="text-[#0B1E3D]">{myLeadMetrics.myTotal}</strong>
                </span>
                <span className="text-slate-600">
                  {tr('Follow-ups Due:', 'फॉलो-अप:')}{' '}
                  <strong className="text-[#EA580C]">{myLeadMetrics.pendingFollowups}</strong>
                </span>
                <span className="text-slate-600">
                  {tr('Interested:', 'इच्छुक:')}{' '}
                  <strong className="text-emerald-700">{myLeadMetrics.interested}</strong>
                </span>
                <span className="text-slate-600">
                  {tr('Converted:', 'रूपांतरित:')}{' '}
                  <strong className="text-emerald-700">{myLeadMetrics.converted}</strong>
                </span>
              </div>

              {leadBundle ? (
                <LeadManagementWorkspace
                  leads={leadBundle.leads}
                  activities={leadBundle.activities}
                  templates={leadBundle.templates}
                  whatsappLogs={leadBundle.whatsapp_logs}
                  settings={leadBundle.settings}
                  categories={
                    categories.length > 0 ? categories : leadBundle.categories
                  }
                  services={services.length > 0 ? services : leadBundle.services}
                  staffList={leadBundle.staff}
                  customers={customers.length > 0 ? customers : leadBundle.customers}
                  actor={profile}
                  accessToken={session?.accessToken ?? null}
                  isDemoMode={isDemoMode}
                  onRefresh={loadLeadData}
                  onLeadUpdated={(upd) =>
                    setLeadBundle((prev) =>
                      prev
                        ? { ...prev, leads: prev.leads.map((l) => (l.id === upd.id ? upd : l)) }
                        : prev
                    )
                  }
                  onLeadCreated={(created) =>
                    setLeadBundle((prev) =>
                      prev
                        ? {
                            ...prev,
                            leads: [created, ...prev.leads.filter((l) => l.id !== created.id)],
                          }
                        : prev
                    )
                  }
                  onActivityOrLogAdded={() => void loadLeadData()}
                  onStartWalkInConversion={(readyLead) => {
                    setConversionLead(readyLead);
                    setActiveTab('services');
                  }}
                />
              ) : (
                <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
                  {tr('Loading Lead Management...', 'लीड व्यवस्थापन लोड होत आहे...')}
                </div>
              )}
            </div>
          )}

          {/* 1. HOME (TODAY'S SUMMARY CARDS + MY WORK LIST) & 2. MY WORK WORKBENCH */}
          {activeTab === 'today' && (
            <div className="space-y-5">
              <section className="rounded-2xl bg-[#0B1E3D] text-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase text-orange-300">
                    {profile?.staff_code || 'STAFF'} · {profile?.department || 'Operations'}
                  </p>
                  <h1 className="mt-1 text-xl sm:text-2xl font-bold">
                    {tr('Welcome,', 'स्वागत आहे,', 'स्वागत है,')} {profile?.full_name}
                  </h1>
                  <p className="mt-1 text-sm text-slate-300">
                    {tr(
                      'Check today’s numbers and handle your assigned customer applications below.',
                      'आजची आकडेवारी पहा आणि नेमलेले अर्ज खाली तपासा.',
                      'आज की संख्या देखें और नीचे अपने आवंटित आवेदन संभालें।'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-xl bg-white/10 border border-white/15 p-3 flex flex-wrap items-center gap-3 text-sm">
                    <Clock className="w-4 h-4 text-[#F97316]" />
                    <div>
                      <p className="font-bold">
                        {todayAttendance?.check_out_at
                          ? tr('Shift Completed', 'शिफ्ट पूर्ण', 'शिफ्ट पूर्ण')
                          : todayAttendance?.check_in_at
                          ? tr('Checked In', 'चेक-इन झाले', 'चेक-इन हो गया')
                          : tr('Not Checked In', 'चेक-इन बाकी', 'चेक-इन शेष')}
                      </p>
                      <p className="text-xs text-slate-300 tabular-nums">
                        {todayAttendance?.check_in_at
                          ? `In ${new Date(todayAttendance.check_in_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
                          : todayDate}
                      </p>
                    </div>
                    {!todayAttendance?.check_in_at ? (
                      <button
                        type="button"
                        onClick={() => handleAttendance('check_in')}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] text-white px-3.5 py-2 font-bold cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{tr('Check In', 'चेक इन', 'चेक इन')}</span>
                      </button>
                    ) : !todayAttendance?.check_out_at ? (
                      <button
                        type="button"
                        onClick={() => handleAttendance('check_out')}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white text-[#0B1E3D] px-3.5 py-2 font-bold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{tr('Check Out', 'चेक आउट', 'चेक आउट')}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </section>

              {/* Today's 3 Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                <div className="rounded-2xl bg-white border border-slate-200 p-5">
                  <p className="text-sm font-semibold text-slate-500">
                    {tr('Assigned', 'नेमलेले अर्ज', 'आवंटित आवेदन')}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold text-[#0B1E3D]">{summary.total}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {summary.active} {tr('active in queue', 'रांगेत सुरू', 'सक्रिय')}
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-5">
                  <p className="text-sm font-semibold text-slate-500">
                    {tr('Pending Verification', 'पडताळणी बाकी', 'सत्यापन लंबित')}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold text-[#F97316]">{pendingVerificationCount}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr('Needs document check', 'कागदपत्र तपासणी बाकी', 'दस्तावेज़ जांच शेष')}
                  </p>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-5">
                  <p className="text-sm font-semibold text-slate-500">
                    {tr('Completed Today', 'आज पूर्ण', 'आज पूर्ण')}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold text-emerald-700">
                    {dailyTotals.completedCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    ₹{dailyTotals.collectedTotal.toLocaleString('en-IN')}{' '}
                    {tr('collected today', 'आज संकलित', 'आज एकत्रित')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {(activeTab === 'today' || activeTab === 'assigned') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0B1E3D]">
                    {tr('My Work', 'माझे काम', 'मेरा काम')}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {tr(
                      'Oldest requests are shown first. Tap any request to inspect customer details and documents.',
                      'सर्वात जुने अर्ज आधी दाखवले आहेत. तपशील व कागदपत्रे पाहण्यासाठी अर्जावर क्लिक करा.',
                      'सबसे पुराने आवेदन पहले दिखाए गए हैं। विवरण और दस्तावेज़ देखने के लिए आवेदन पर टैप करें।'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('services')}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-sm font-bold cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>{tr('New Walk-In / Enquiry', 'नवीन थेट अर्ज / चौकशी', 'नया वॉक-इन / पूछताछ')}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-white p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(['all', 'pending', 'in_progress', 'action_required', 'completed', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAppFilter(st)}
                      className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm font-semibold cursor-pointer ${
                        appFilter === st ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {st === 'all' ? tr('All', 'सर्व', 'सभी') : trStatus(st)}
                    </button>
                  ))}
                </div>
                <div className="relative min-w-[220px] flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    placeholder={tr(
                      'Search name, mobile or Customer ID...',
                      'नाव, मोबाइल किंवा ग्राहक आयडी शोधा...',
                      'नाम, मोबाइल या ग्राहक आईडी खोजें...'
                    )}
                    value={appQuery}
                    onChange={(e) => setAppQuery(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-10 pr-3 py-2 text-base"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {filteredApps.length === 0 ? (
                  <div className="rounded-2xl bg-white p-8 border border-slate-200 text-center space-y-3">
                    <p className="text-base text-slate-600">
                      {tr(
                        'No work items match your filter.',
                        'निवडलेल्या फिल्टरनुसार अर्ज आढळले नाहीत.',
                        'चयनित फ़िल्टर के अनुसार कोई कार्य नहीं मिला।'
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAppFilter('all');
                        setAppQuery('');
                      }}
                      className="min-h-[44px] rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-[#0B1E3D] cursor-pointer"
                    >
                      {tr('Show All Work', 'सर्व कामे पहा', 'सभी कार्य देखें')}
                    </button>
                  </div>
                ) : (
                  filteredApps.map((app) => {
                    const isExpanded = expandedAppId === app.id;
                    const cust = customers.find((c) => c.id === app.customer_id);
                    const appDocs = documents.filter((d) => d.application_id === app.id);
                    const appPay = payments.find((p) => p.application_id === app.id);
                    const customerName = app.form_data?.applicant_full_name || cust?.full_name || 'Applicant';
                    const customerMobile = cust?.mobile || app.form_data?.mobile || '-';
                    const quickChips = [
                      tr('All documents verified', 'सर्व कागदपत्रे तपासली', 'सभी दस्तावेज़ सत्यापित'),
                      tr('Please upload a clearer photo', 'कृपया स्पष्ट फोटो अपलोड करा', 'कृपया स्पष्ट फ़ोटो अपलोड करें'),
                      tr('Application details incomplete', 'अर्जाची माहिती अपूर्ण आहे', 'आवेदन विवरण अधूरा है'),
                      tr('Submitted on portal', 'पोर्टलवर सादर केले', 'पोर्टल पर जमा किया गया'),
                    ];

                    return (
                      <article
                        key={app.id}
                        className={`rounded-2xl bg-white border overflow-hidden ${
                          isExpanded ? 'border-[#F97316] ring-2 ring-orange-100' : 'border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleExpand(app)}
                          className="w-full min-h-[64px] p-4 sm:p-5 text-left flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70"
                        >
                          <div className="min-w-0">
                            <p className="text-base font-bold text-[#0B1E3D]">{app.service_name}</p>
                            <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
                              <span className="font-mono font-semibold text-[#0B1E3D]">{app.application_number}</span>
                              {' · '}
                              {customerName}
                              {cust?.customer_code ? ` (${cust.customer_code})` : ''}
                              {customerMobile !== '-' ? ` · ${customerMobile}` : ''}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {tr('Submitted:', 'सादर:', 'जमा:')}{' '}
                              {new Date(app.submitted_at).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusBadge status={app.status} size="sm" />
                            {isExpanded ? <ChevronUp className="w-5 h-5 text-[#F97316]" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-slate-100 bg-slate-50/60 p-4 sm:p-6 space-y-5 text-base">
                            {/* Customer Details At Top */}
                            <div className="rounded-xl bg-white border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
                              <div>
                                <p className="text-xs font-semibold text-slate-500">{tr('Customer Name', 'ग्राहकाचे नाव', 'ग्राहक का नाम')}</p>
                                <p className="font-bold text-[#0B1E3D]">{customerName}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-slate-500">{tr('Customer ID', 'ग्राहक आयडी', 'ग्राहक आईडी')}</p>
                                <p className="font-mono font-bold text-[#0B1E3D]">{cust?.customer_code || '-'}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-slate-500">{tr('Mobile', 'मोबाइल', 'मोबाइल')}</p>
                                <p className="font-semibold text-[#0B1E3D] tabular-nums">{customerMobile}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-slate-500">{tr('City / Address', 'शहर / पत्ता', 'शहर / पता')}</p>
                                <p className="font-semibold text-[#0B1E3D]">{cust?.address || cust?.city || 'Maharashtra'}</p>
                              </div>
                            </div>

                            {/* Documents with Zoom & Preview */}
                            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                              <h3 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
                                <FileCheck2 className="w-5 h-5 text-[#F97316]" />
                                <span>{tr('Documents & Preview', 'कागदपत्रे व प्रीव्ह्यू', 'दस्तावेज़ और प्रीव्यू')}</span>
                              </h3>
                              <input
                                type="text"
                                value={rejectReasonInput}
                                onChange={(e) => setRejectReasonInput(e.target.value)}
                                placeholder={tr(
                                  'Optional note if requesting document replacement...',
                                  'कागदपत्र बदलण्यासाठी सूचना...',
                                  'दस्तावेज़ बदलने के लिए नोट...'
                                )}
                                className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-sm"
                              />
                              {appDocs.length === 0 ? (
                                <p className="text-sm text-slate-500">
                                  {tr('No documents uploaded yet.', 'अद्याप कागदपत्रे अपलोड केलेली नाहीत.', 'अभी तक कोई दस्तावेज़ अपलोड नहीं हुआ है।')}
                                </p>
                              ) : (
                                appDocs.map((doc) => {
                                  const preferredFileName = resolvePreferredFilename(doc);
                                  return (
                                    <div key={doc.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <p className="text-sm font-bold text-[#0B1E3D]">{doc.document_name}</p>
                                          <StatusBadge status={doc.verification_status} size="sm" />
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 truncate">
                                          {preferredFileName} · {Math.max(1, Math.round(doc.file_size / 1024))} KB
                                        </p>
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleViewDoc(doc, false)}
                                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#0B1E3D] cursor-pointer"
                                        >
                                          <Eye className="w-4 h-4" />
                                          <span>{tr('Zoom / View', 'पहा', 'ज़ूम / देखें')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (isDemoMode) {
                                              setDocuments((p) =>
                                                p.map((d) =>
                                                  d.id === doc.id
                                                    ? {
                                                        ...d,
                                                        verification_status: 'verified',
                                                        replacement_requested: false,
                                                        rejection_reason: null,
                                                        is_reusable: !d.source_document_id,
                                                        verified_at: new Date().toISOString(),
                                                      }
                                                    : d
                                                )
                                              );
                                              return;
                                            }
                                            if (session?.accessToken) {
                                              await staffVerifyAssignedDocument(session.accessToken, {
                                                document_id: doc.id,
                                                verification_status: 'verified',
                                              });
                                              loadStaffData();
                                            }
                                          }}
                                          className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-2 text-sm font-semibold cursor-pointer"
                                        >
                                          <CheckCircle2 className="w-4 h-4" />
                                          <span>{tr('Verify Doc', 'तपासा', 'सत्यापित')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const reason = rejectReasonInput.trim() || 'Missing or unclear document. Please upload a replacement.';
                                            if (isDemoMode) {
                                              setDocuments((p) =>
                                                p.map((d) => {
                                                  if (d.id === doc.id || (doc.source_document_id && d.id === doc.source_document_id)) {
                                                    return {
                                                      ...d,
                                                      verification_status: d.id === doc.id ? 'rejected' : d.verification_status,
                                                      replacement_requested: true,
                                                      is_reusable: false,
                                                      rejection_reason: reason,
                                                    };
                                                  }
                                                  return d;
                                                })
                                              );
                                              return;
                                            }
                                            if (session?.accessToken) {
                                              await staffVerifyAssignedDocument(session.accessToken, {
                                                document_id: doc.id,
                                                verification_status: 'rejected',
                                                rejection_reason: reason,
                                              });
                                              loadStaffData();
                                            }
                                          }}
                                          className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white text-red-700 px-3 py-2 text-sm font-semibold cursor-pointer"
                                        >
                                          <XCircle className="w-4 h-4" />
                                          <span>{tr('Re-upload', 'नवीन प्रत', 'पुनः अपलोड')}</span>
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })
                              )}

                              {/* Staff Upload Completed / Customer Vault Document */}
                              <div className="border-t border-slate-100 pt-3 space-y-2 text-sm">
                                <p className="font-bold text-[#0B1E3D]">
                                  {tr('Upload Completed Output / Certificate', 'पूर्ण झालेले प्रमाणपत्र अपलोड करा', 'पूर्ण प्रमाणपत्र अपलोड करें')}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={completedDocTitle}
                                    onChange={(e) => setCompletedDocTitle(e.target.value)}
                                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2"
                                    placeholder={tr('Document / Certificate Name', 'कागदपत्राचे नाव', 'दस्तावेज़ का नाम')}
                                  />
                                  <select
                                    value={completedDocCategory}
                                    onChange={(e) =>
                                      setCompletedDocCategory(
                                        e.target.value as 'completed_output' | 'staff_upload'
                                      )
                                    }
                                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 bg-white"
                                  >
                                    <option value="completed_output">
                                      {tr('Completed Service Output', 'पूर्ण झालेले प्रमाणपत्र', 'पूर्ण सेवा प्रमाणपत्र')}
                                    </option>
                                    <option value="staff_upload">
                                      {tr('Verified Customer Vault Doc', 'ग्राहक व्हॉल्ट कागदपत्र', 'ग्राहक वॉल्ट दस्तावेज़')}
                                    </option>
                                  </select>
                                </div>
                                <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] px-4 py-2 font-semibold cursor-pointer">
                                  <UploadCloud className="w-4 h-4" />
                                  <span>{tr('Upload PDF / Image', 'PDF / इमेज अपलोड करा', 'PDF / छवि अपलोड करें')}</span>
                                  <input
                                    type="file"
                                    accept=".pdf,image/jpeg,image/png"
                                    className="sr-only"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      const resolvedName = completedDocTitle.trim() || file.name;
                                      const resolvedDocKey = resolveCanonicalDocType(undefined, resolvedName);
                                      if (isDemoMode) {
                                        const demoStoragePath = `demo/${Date.now()}-${file.name}`;
                                        const resolvedMime =
                                          normalizeUploadMimeType(file) ||
                                          file.type ||
                                          'application/pdf';
                                        registerLocalDocumentPreview(demoStoragePath, file);
                                        setDocuments((p) => [
                                          {
                                            id: `doc-stf-${Date.now()}`,
                                            application_id: app.id,
                                            application_number: app.application_number,
                                            service_name: app.service_name,
                                            customer_id: app.customer_id,
                                            document_name: resolvedName,
                                            doc_key: resolvedDocKey,
                                            original_filename: file.name,
                                            storage_path: demoStoragePath,
                                            mime_type: resolvedMime,
                                            file_size: file.size,
                                            verification_status: 'verified',
                                            document_category: completedDocCategory,
                                            is_reusable: true,
                                            verified_at: new Date().toISOString(),
                                            uploaded_at: new Date().toISOString(),
                                          },
                                          ...p,
                                        ]);
                                        setNotice(tr('Document uploaded.', 'कागदपत्र अपलोड झाले.', 'दस्तावेज़ अपलोड हो गया।'));
                                        return;
                                      }
                                      if (!session?.accessToken) return;
                                      const up = await uploadStaffOrAdminDocument(app.customer_id, app.id, resolvedName, file);
                                      if ('error' in up) {
                                        setError(up.error);
                                        return;
                                      }
                                      const res = await staffUploadCompletedDocument(session.accessToken, {
                                        application_id: app.id,
                                        document_name: resolvedName,
                                        doc_key: resolvedDocKey,
                                        original_filename: file.name,
                                        document_category: completedDocCategory,
                                        storage_path: up.storage_path,
                                        mime_type: up.mime_type,
                                        file_size: up.file_size,
                                      });
                                      if (res.error) setError(res.error);
                                      else {
                                        setNotice(tr('Document uploaded & saved.', 'कागदपत्र जतन झाले.', 'दस्तावेज़ सहेजा गया।'));
                                        loadStaffData();
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            </div>

                            {/* Staff Verification Actions & Remarks with Quick-Reply Chips */}
                            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-4">
                              <h3 className="text-base font-bold text-[#0B1E3D]">
                                {tr('Application Review & Decision', 'अर्ज तपासणी व निर्णय', 'आवेदन समीक्षा व निर्णय')}
                              </h3>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {tr('Processing Stage', 'प्रक्रियेचा टप्पा', 'प्रक्रिया चरण')}
                                  </label>
                                  <select
                                    value={draftStage}
                                    onChange={(e) => setDraftStage(e.target.value as ProcessingStage)}
                                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 bg-white"
                                  >
                                    <option value="submitted">{trStage('submitted')}</option>
                                    <option value="document_verification">{trStage('document_verification')}</option>
                                    <option value="processing">{trStage('processing')}</option>
                                    <option value="govt_portal_submission">{trStage('govt_portal_submission')}</option>
                                    <option value="completed">{trStage('completed')}</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {tr('Reference Number (Optional)', 'संदर्भ क्रमांक (ऐच्छिक)', 'संदर्भ संख्या (वैकल्पिक)')}
                                  </label>
                                  <input
                                    type="text"
                                    value={draftGovtRef}
                                    onChange={(e) => setDraftGovtRef(e.target.value)}
                                    placeholder={tr('Govt / Receipt Ref #', 'शासकीय संदर्भ क्र.', 'सरकारी संदर्भ क्र.')}
                                    className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 font-mono"
                                  />
                                </div>
                              </div>

                              <div>
                                <p className="text-xs font-semibold text-slate-600 mb-2">
                                  {tr('Quick Replies (Tap to fill remarks):', 'तयार शेरे (निवडण्यासाठी टॅप करा):', 'त्वरित उत्तर (टैप करें):')}
                                </p>
                                <div className="flex flex-wrap gap-2 mb-2.5">
                                  {quickChips.map((chip) => (
                                    <button
                                      key={chip}
                                      type="button"
                                      onClick={() => setDraftRemarks(chip)}
                                      className="min-h-[38px] rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-[#EA580C] hover:bg-orange-100 cursor-pointer"
                                    >
                                      {chip}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={2}
                                  value={draftRemarks}
                                  onChange={(e) => setDraftRemarks(e.target.value)}
                                  placeholder={tr('Write remarks for customer...', 'ग्राहकासाठी शेरा लिहा...', 'ग्राहक के लिए टिप्पणी लिखें...')}
                                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base"
                                />
                              </div>

                              {/* 3 Clear Decision Buttons + Stage Update */}
                              <div className="flex flex-wrap items-center gap-3 pt-1">
                                <button
                                  type="button"
                                  disabled={savingId === app.id}
                                  onClick={() =>
                                    setDecisionModal({
                                      app,
                                      action: 'verify',
                                      reason: draftRemarks,
                                      error: null,
                                    })
                                  }
                                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>{tr('Verify', 'तपासून मंजूर करा', 'सत्यापित करें')}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={savingId === app.id}
                                  onClick={() =>
                                    setDecisionModal({
                                      app,
                                      action: 'correction',
                                      reason: draftRemarks,
                                      error: null,
                                    })
                                  }
                                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 px-4 py-2.5 text-sm font-bold cursor-pointer"
                                >
                                  <AlertCircle className="w-4 h-4" />
                                  <span>{tr('Ask for Correction', 'दुरुस्ती मागवा', 'सुधार मांगें')}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={savingId === app.id}
                                  onClick={() =>
                                    setDecisionModal({
                                      app,
                                      action: 'reject',
                                      reason: draftRemarks,
                                      error: null,
                                    })
                                  }
                                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2.5 text-sm font-bold cursor-pointer"
                                >
                                  <XCircle className="w-4 h-4" />
                                  <span>{tr('Reject', 'नाकारा', 'अस्वीकार करें')}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={savingId === app.id}
                                  onClick={() => handleSaveApp(app)}
                                  className="min-h-[48px] ml-auto rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1E3D] px-4 py-2.5 text-sm font-semibold cursor-pointer"
                                >
                                  {savingId === app.id ? tr('Saving...', 'जतन होत आहे...', 'सहेजा जा रहा है...') : tr('Save Stage Note', 'टप्पा जतन करा', 'चरण सहेजें')}
                                </button>
                              </div>
                            </div>

                            {/* Cash Collection & UPI Verification Request */}
                            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 text-sm">
                              <h4 className="font-bold text-[#0B1E3D] flex items-center gap-2">
                                <CreditCard className="w-4 h-4 text-[#F97316]" />
                                <span>{tr('Cash / UPI Collection', 'रोख / UPI संकलन', 'नकद / UPI संग्रह')}</span>
                              </h4>
                              {appPay && (
                                <p className="text-slate-600 tabular-nums">
                                  Total: <strong>₹{appPay.service_fee}</strong> · Paid: <strong>₹{appPay.amount_paid}</strong> · Balance:{' '}
                                  <strong className="text-[#EA580C]">₹{Math.max(0, appPay.service_fee - appPay.amount_paid)}</strong>
                                </p>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <select
                                  value={colMode}
                                  onChange={(e) => setColMode(e.target.value as 'cash' | 'upi')}
                                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2"
                                >
                                  <option value="cash">{tr('Cash Collection', 'रोख संकलन', 'नकद संग्रह')}</option>
                                  <option value="upi">{tr('UPI Request', 'UPI पडताळणी', 'UPI अनुरोध')}</option>
                                </select>
                                <input
                                  type="number"
                                  placeholder={tr('Amount (₹)', 'रक्कम (₹)', 'राशि (₹)')}
                                  value={colAmount}
                                  onChange={(e) => setColAmount(e.target.value)}
                                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                                />
                                <input
                                  type="text"
                                  placeholder={tr('Notes (Optional)', 'टीप', 'नोट')}
                                  value={colNotes}
                                  onChange={(e) => setColNotes(e.target.value)}
                                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2"
                                />
                              </div>
                              {colMode === 'upi' && (
                                <input
                                  type="text"
                                  placeholder={tr('UPI Reference Number', 'UPI संदर्भ क्र.', 'UPI संदर्भ नंबर')}
                                  value={colUpiRef}
                                  onChange={(e) => setColUpiRef(e.target.value)}
                                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 font-mono"
                                />
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  const amt = Number(colAmount || 0);
                                  if (!amt || amt <= 0) return;
                                  if (isDemoMode) {
                                    setTransactions((p) => [
                                      {
                                        id: `txn-stf-${Date.now()}`,
                                        payment_id: appPay?.id,
                                        application_id: app.id,
                                        customer_id: app.customer_id,
                                        transaction_type: colMode === 'upi' ? 'upi_verification_request' : 'collection',
                                        payment_mode: colMode,
                                        amount: amt,
                                        upi_reference: colUpiRef || null,
                                        verification_status: colMode === 'cash' ? 'verified' : 'pending',
                                        recorded_by: profile?.id,
                                        notes: colNotes || null,
                                        created_at: new Date().toISOString(),
                                      },
                                      ...p,
                                    ]);
                                    setColAmount('');
                                    setColUpiRef('');
                                    setColNotes('');
                                    setNotice(tr('Collection recorded.', 'संकलन नोंदवले.', 'संग्रह दर्ज किया गया।'));
                                    return;
                                  }
                                  if (!session?.accessToken) return;
                                  const res = await staffRecordCollection(session.accessToken, {
                                    application_id: app.id,
                                    payment_mode: colMode,
                                    amount: amt,
                                    upi_reference: colUpiRef || null,
                                    notes: colNotes || null,
                                  });
                                  if (res.error) setError(res.error);
                                  else {
                                    setColAmount('');
                                    setColUpiRef('');
                                    setColNotes('');
                                    setNotice(tr('Collection saved.', 'संकलन जतन केले.', 'संग्रह सहेजा गया।'));
                                    loadStaffData();
                                  }
                                }}
                                className="min-h-[44px] rounded-xl bg-[#0B1E3D] text-white px-4 py-2 font-semibold cursor-pointer"
                              >
                                {colMode === 'upi'
                                  ? tr('Submit UPI Request', 'UPI विनंती पाठवा', 'UPI अनुरोध भेजें')
                                  : tr('Record Cash', 'रोख नोंदवा', 'नकद दर्ज करें')}
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 2B. DAILY REPORT (4-5 PRE-FILLED FIELDS + 1 SUBMIT BUTTON) */}
          {activeTab === 'daily_report' && (
            <div className="space-y-5 max-w-2xl">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  setNotice(null);
                  setReportSubmitting(true);
                  const payload = {
                    report_date: todayDate,
                    apps_processed: Number(reportAppsProcessed || 0),
                    docs_verified: Number(reportDocsVerified || 0),
                    completed_today: Number(reportCompletedToday || 0),
                    amount_collected: Number(reportAmountCollected || 0),
                    notes: reportNotes.trim(),
                  };

                  if (isDemoMode) {
                    setSubmittedReports((prev) => [
                      {
                        id: `rep-${Date.now()}`,
                        ...payload,
                        submitted_at: new Date().toISOString(),
                      },
                      ...prev,
                    ]);
                    setReportNotes('');
                    setReportSubmitting(false);
                    setNotice(
                      tr(
                        'Daily report submitted for today.',
                        'आजचा दैनिक अहवाल यशस्वीरीत्या सादर झाला.',
                        'आज की दैनिक रिपोर्ट सफलतापूर्वक जमा हो गई।'
                      )
                    );
                    return;
                  }

                  if (!session?.accessToken) {
                    setReportSubmitting(false);
                    setError(tr('Please sign in again.', 'कृपया पुन्हा लॉगिन करा.', 'कृपया पुनः लॉगिन करें।'));
                    return;
                  }

                  const res = await staffSubmitDailyReport(session.accessToken, payload);
                  setReportSubmitting(false);
                  if (res.error) {
                    setError(res.error);
                    return;
                  }

                  setSubmittedReports((prev) => [
                    {
                      id: res.data?.followup?.id || `rep-${Date.now()}`,
                      ...payload,
                      submitted_at: new Date().toISOString(),
                    },
                    ...prev,
                  ]);
                  setReportNotes('');
                  setNotice(
                    tr(
                      'Daily report submitted and saved.',
                      'दैनिक अहवाल सादर व जतन केला.',
                      'दैनिक रिपोर्ट जमा और सहेजी गई।'
                    )
                  );
                }}
                className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
              >
                <div>
                  <h2 className="text-lg font-bold text-[#0B1E3D]">
                    {tr('Daily Work Report', 'दैनिक कामाचा अहवाल', 'दैनिक कार्य रिपोर्ट')} ({todayDate})
                  </h2>
                  <p className="text-sm text-slate-600">
                    {tr(
                      'Numbers below are filled automatically from your day’s work. Review and tap Submit.',
                      'खालील संख्या आजच्या कामावरून आपोआप भरल्या आहेत. तपासून सबमिट करा.',
                      'नीचे दी गई संख्या आपके आज के काम से स्वतः भरी गई हैं। जांच कर जमा करें।'
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                      {tr('Applications Processed', 'हाताळलेले अर्ज', 'संसाधित आवेदन')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reportAppsProcessed}
                      onChange={(e) => setReportAppsProcessed(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                      {tr('Documents Verified', 'तपासलेली कागदपत्रे', 'सत्यापित दस्तावेज़')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reportDocsVerified}
                      onChange={(e) => setReportDocsVerified(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                      {tr('Completed Today', 'आज पूर्ण झालेले', 'आज पूर्ण हुए')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reportCompletedToday}
                      onChange={(e) => setReportCompletedToday(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                      {tr('Amount Collected (₹)', 'आजचे संकलन (₹)', 'आज एकत्रित राशि (₹)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reportAmountCollected}
                      onChange={(e) => setReportAmountCollected(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-200 px-3.5 py-2 text-base tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                    {tr('Work Notes / Issues (Optional)', 'कामाची नोंद / अडचणी (ऐच्छिक)', 'कार्य नोट्स / समस्याएं (वैकल्पिक)')}
                  </label>
                  <textarea
                    rows={3}
                    value={reportNotes}
                    onChange={(e) => setReportNotes(e.target.value)}
                    placeholder={tr(
                      'Anything important to share with Admin...',
                      'अॅडमिनला कळवण्यासाठी महत्त्वाची नोंद...',
                      'एडमिन के साथ साझा करने के लिए मुख्य बात...'
                    )}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base"
                  />
                </div>

                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-6 py-3 text-base font-bold cursor-pointer disabled:opacity-60"
                >
                  <ClipboardCheck className="w-5 h-5" />
                  <span>
                    {reportSubmitting
                      ? tr('Submitting...', 'पाठवत आहे...', 'जमा हो रहा है...')
                      : tr('Submit Daily Report', 'दैनिक अहवाल सबमिट करा', 'दैनिक रिपोर्ट जमा करें')}
                  </span>
                </button>
              </form>

              {submittedReports.length > 0 && (
                <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
                  <h3 className="text-base font-bold text-[#0B1E3D]">
                    {tr('Submitted Reports', 'सादर केलेले अहवाल', 'जमा की गई रिपोर्ट्स')}
                  </h3>
                  <div className="space-y-2.5">
                    {submittedReports.map((rep) => (
                      <div key={rep.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#0B1E3D]">{rep.report_date}</span>
                          <StatusBadge status="completed" size="sm" labelOverride={tr('Submitted', 'सादर', 'जमा')} />
                        </div>
                        <p className="mt-1 text-slate-600 tabular-nums">
                          {tr('Apps:', 'अर्ज:', 'आवेदन:')} <strong>{rep.apps_processed}</strong> ·{' '}
                          {tr('Docs:', 'कागद:', 'दस्तावेज़:')} <strong>{rep.docs_verified}</strong> ·{' '}
                          {tr('Completed:', 'पूर्ण:', 'पूर्ण:')} <strong>{rep.completed_today}</strong> ·{' '}
                          {tr('Collected:', 'संकलन:', 'संग्रह:')} <strong>₹{rep.amount_collected}</strong>
                        </p>
                        {rep.notes && <p className="mt-1 text-xs text-slate-500">{rep.notes}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. CUSTOMER FOLLOW-UPS & DAILY TASKS */}
          {activeTab === 'followups' && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!fupTitle.trim()) return;
                  if (isDemoMode) {
                    setFollowups((p) => [
                      {
                        id: `fup-${Date.now()}`,
                        staff_id: profile?.id ?? 'demo-staff-001',
                        title: fupTitle.trim(),
                        notes: fupNotes.trim() || null,
                        due_date: fupDueDate,
                        priority: fupPriority,
                        status: 'pending',
                        created_at: new Date().toISOString(),
                      },
                      ...p,
                    ]);
                    setFupTitle('');
                    setFupNotes('');
                    return;
                  }
                  if (session?.accessToken) {
                    const res = await staffUpsertFollowup(session.accessToken, {
                      title: fupTitle.trim(),
                      notes: fupNotes.trim(),
                      due_date: fupDueDate,
                      priority: fupPriority,
                    });
                    if (res.error) setError(res.error);
                    else {
                      setFupTitle('');
                      setFupNotes('');
                      loadStaffData();
                    }
                  }
                }}
                className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3 text-xs"
              >
                <h2 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
                  <ListTodo className="w-4 h-4 text-[#F97316]" />
                  <span>{tr('Add Follow-up / Daily Task', 'नवीन फॉलो-अप / दैनिक काम जोडा')}</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder={tr('Task / Follow-up Title', 'कामाचे शीर्षक')}
                    value={fupTitle}
                    onChange={(e) => setFupTitle(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                    required
                  />
                  <input
                    type="date"
                    value={fupDueDate}
                    onChange={(e) => setFupDueDate(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <select
                    value={fupPriority}
                    onChange={(e) => setFupPriority(e.target.value as 'low' | 'medium' | 'high')}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="low">Low Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="high">High Priority</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder={tr('Notes (Optional)', 'टीप')}
                    value={fupNotes}
                    onChange={(e) => setFupNotes(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-[#F97316] text-white px-4 py-2 font-semibold cursor-pointer">
                    <Plus className="w-4 h-4" />
                    <span>{tr('Add Task', 'काम जोडा')}</span>
                  </button>
                </div>
              </form>

              <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
                {followups.map((f) => (
                  <div key={f.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className={`font-bold ${f.status === 'completed' ? 'line-through text-slate-400' : 'text-[#0B1E3D]'}`}>
                        {f.title}
                      </p>
                      <p className="text-slate-500">
                        Due: {f.due_date} · Priority: {f.priority} {f.notes ? `· ${f.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = f.status === 'completed' ? 'pending' : 'completed';
                        if (isDemoMode) {
                          setFollowups((p) => p.map((x) => (x.id === f.id ? { ...x, status: nextStatus } : x)));
                          return;
                        }
                        if (session?.accessToken) {
                          await staffUpsertFollowup(session.accessToken, { ...f, status: nextStatus });
                          loadStaffData();
                        }
                      }}
                      className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                        f.status === 'completed' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {f.status === 'completed' ? tr('Reopen', 'पुन्हा उघडा') : tr('Mark Done', 'पूर्ण करा')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. COLLECTIONS, COMMISSIONS & WORK HISTORY */}
          {activeTab === 'collections' && (
            <div className="space-y-5">
              {/* Period Switch Bar + Calculated Daily/Monthly/All-Time Breakdown */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-[#0B1E3D]">
                      {tr('Daily & Monthly Collection Calculator', 'दैनिक व मासिक संकलन हिशोब')}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Switch between Today, This Month, and All Time to inspect live daily records.',
                        'दैनिक नोंदी तपासण्यासाठी आज, हा महिना किंवा सर्व नोंदी पर्याय निवडा.'
                      )}
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label={tr('Select collection period', 'संकलन कालावधी निवडा')}
                    className="inline-flex items-center rounded-xl bg-slate-100 p-1 gap-1"
                  >
                    {(
                      [
                        { id: 'today', label: tr('Today', 'आज') },
                        { id: 'month', label: tr('This Month', 'हा महिना') },
                        { id: 'all', label: tr('All Time', 'सर्व नोंदी') },
                      ] as const
                    ).map((btn) => {
                      const active = periodFilter === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => setPeriodFilter(btn.id)}
                          className={`min-h-[34px] rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#F97316] text-white shadow-xs'
                              : 'text-[#0B1E3D] hover:bg-white/70'
                          }`}
                        >
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500">{tr('Cash Collected', 'रोख संकलन')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#0B1E3D]">
                      ₹{activePeriodStats.cashTotal.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500">{tr('UPI Collected', 'UPI संकलन')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#0B1E3D]">
                      ₹{activePeriodStats.upiTotal.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3">
                    <p className="text-[11px] font-semibold text-[#EA580C]">
                      {tr('Total Collected', 'एकूण संकलन')}
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#F97316]">
                      ₹{activePeriodStats.collectedTotal.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500">{tr('Apps & Docs', 'अर्ज व कागदपत्रे')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#0B1E3D]">
                      {activePeriodStats.appsCount}{' '}
                      <span className="text-xs font-semibold text-slate-500">
                        / {activePeriodStats.docsCount} {tr('docs', 'कागद.')}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B1E3D] text-white p-3">
                    <p className="text-[11px] text-slate-300">{tr('Commission', 'कमिशन')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#F97316]">
                      ₹{activePeriodStats.earnedCommission.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Daily Record Upload Log (Date-wise auto-updating table) */}
              <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Daily Record Upload Ledger', 'दैनिक नोंदणी व अपलोड तक्ता')}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {tr(
                        'Automatically calculates each day’s submitted applications, uploaded docs, and fee collections.',
                        'दररोजचे अर्ज, अपलोड केलेली कागदपत्रे व संकलन रक्कम आपोआप मोजली जाते.'
                      )}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#F97316] tabular-nums">
                    {dailyRecordLedger.length} {tr('Day(s)', 'दिवस')}
                  </span>
                </div>
                {dailyRecordLedger.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">
                    {tr('No daily records in this period yet.', 'या कालावधीत अद्याप नोंदी नाहीत.')}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {dailyRecordLedger.map((row) => (
                      <div
                        key={row.date}
                        className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#0B1E3D]">{row.date}</span>
                          {row.date === todayDate && (
                            <span className="rounded-md bg-orange-50 border border-orange-200 text-[#EA580C] px-2 py-0.5 text-[10px] font-bold">
                              {tr('Today Live', 'आज')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-slate-600">
                          <span>
                            {tr('Apps:', 'अर्ज:')} <strong className="text-[#0B1E3D]">{row.appsCount}</strong>
                          </span>
                          <span>
                            {tr('Docs:', 'कागदपत्रे:')} <strong className="text-[#0B1E3D]">{row.docsCount}</strong>
                          </span>
                          <span>
                            {tr('Cash:', 'रोख:')} <strong className="text-[#0B1E3D]">₹{row.cashTotal.toLocaleString('en-IN')}</strong>
                          </span>
                          <span>
                            UPI: <strong className="text-[#0B1E3D]">₹{row.upiTotal.toLocaleString('en-IN')}</strong>
                          </span>
                          <span className="font-extrabold text-[#F97316]">
                            {tr('Total:', 'एकूण:')} ₹{row.collectedTotal.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0B1E3D]">
                    {tr('Recorded Cash & UPI Requests', 'नोंदवलेले रोख व UPI व्यवहार')} (
                    {activePeriodStats.transactions.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {activePeriodStats.transactions.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">
                      {tr('No collection entries in the selected period.', 'निवडलेल्या कालावधीत संकलन नोंद नाही.')}
                    </p>
                  ) : (
                    activePeriodStats.transactions.map((t) => (
                      <div key={t.id} className="p-4 flex items-center justify-between text-xs tabular-nums">
                        <div>
                          <p className="font-bold text-[#0B1E3D]">
                            {t.payment_mode.toUpperCase()} · ₹{t.amount.toLocaleString('en-IN')}
                          </p>
                          <p className="text-slate-500">
                            {t.upi_reference ? `Ref: ${t.upi_reference} · ` : ''}
                            {new Date(t.created_at).toLocaleString()}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ${
                            t.verification_status === 'verified'
                              ? 'bg-emerald-50 text-emerald-700'
                              : t.verification_status === 'rejected'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {t.verification_status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#F97316]" />
                  <h3 className="text-sm font-bold text-[#0B1E3D]">
                    {tr('My Commission, Daily & Monthly Payout Summary', 'माझे कमिशन, दैनिक व मासिक पेआउट सारांश')}
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50/70 border-b border-slate-100 tabular-nums">
                  <div className="rounded-xl bg-white border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500">{tr('Total Commission', 'एकूण कमिशन')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#0B1E3D]">
                      ₹{summary.earnedCommissions.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500">{tr('Pending Due', 'थकीत कमिशन')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#F97316]">
                      ₹{summary.pendingCommissions.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 p-3">
                    <p className="text-[11px] text-slate-500">{tr('Daily Payout (Today)', 'दैनिक पेआउट (आज)')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-emerald-700">
                      ₹{summary.dailyPayout.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B1E3D] text-white p-3">
                    <p className="text-[11px] text-slate-300">{tr('Monthly Payout', 'मासिक पेआउट')}</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#F97316]">
                      ₹{summary.monthlyPayout.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {activePeriodStats.commissions.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">
                      {tr('No commission records in the selected period.', 'निवडलेल्या कालावधीत कमिशन नोंद नाही.')}
                    </p>
                  ) : (
                    activePeriodStats.commissions.map((c) => (
                      <div key={c.id} className="p-4 flex items-center justify-between text-xs tabular-nums">
                        <div>
                          <p className="font-bold text-[#0B1E3D]">{c.service_name || 'Service'}</p>
                          <p className="text-slate-500">
                            {String(c.created_at).slice(0, 10)} · Rule: {c.rule_snapshot || 'standard'}
                            {c.payout_reference ? ` · Ref: ${c.payout_reference}` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-[#0B1E3D]">₹{c.commission_amount.toLocaleString('en-IN')}</p>
                          <span
                            className={`inline-block mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              c.payout_status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {c.payout_status}
                            {c.payout_period_type ? ` (${c.payout_period_type})` : ''}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. PROFILE, MONTHLY ATTENDANCE CALENDAR & CHANGE OWN PIN */}
          {activeTab === 'profile' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#0B1E3D]">
                      {tr('Staff Profile & Shift Status', 'स्टाफ प्रोफाइल व हजेरी स्थिती')}
                    </h2>
                    {!todayAttendance?.check_in_at ? (
                      <button
                        type="button"
                        onClick={() => handleAttendance('check_in')}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] text-white px-3 py-1.5 font-bold cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{tr('Check In Now', 'आता चेक इन करा')}</span>
                      </button>
                    ) : !todayAttendance?.check_out_at ? (
                      <button
                        type="button"
                        onClick={() => handleAttendance('check_out')}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white px-3 py-1.5 font-bold cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{tr('Check Out Now', 'आता चेक आउट करा')}</span>
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <p className="text-slate-500">{tr('Staff ID', 'स्टाफ आयडी')}</p>
                      <p className="font-mono font-bold text-[#0B1E3D]">{profile?.staff_code || 'STF'}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">{tr('Department', 'विभाग')}</p>
                      <p className="font-semibold text-[#0B1E3D]">{profile?.department || 'Operations'}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">{tr('Full Name', 'पूर्ण नाव')}</p>
                      <p className="font-semibold text-[#0B1E3D]">{profile?.full_name}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">{tr('Mobile', 'मोबाइल')}</p>
                      <p className="font-semibold text-[#0B1E3D] tabular-nums">{profile?.mobile}</p>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    setNotice(null);
                    if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
                      setError(tr('Both current and new PIN must be 6 digits.', 'सध्याचा आणि नवीन पिन ६ अंकी असणे आवश्यक आहे.'));
                      return;
                    }
                    if (isDemoMode) {
                      setNotice(tr('PIN updated in preview mode.', 'प्रीव्ह्यूमध्ये पिन बदलला.'));
                      setCurrentPin('');
                      setNewPin('');
                      return;
                    }
                    if (!session?.accessToken) return;
                    const res = await staffChangeOwnPin(session.accessToken, currentPin, newPin);
                    if (res.error) setError(res.error);
                    else {
                      setNotice(tr('Your 6-digit PIN has been changed.', 'तुमचा ६ अंकी पिन यशस्वीरित्या बदलला.'));
                      setCurrentPin('');
                      setNewPin('');
                    }
                  }}
                  className="rounded-2xl bg-white p-5 border border-slate-200 space-y-3 text-xs h-fit"
                >
                  <h3 className="text-base font-bold text-[#0B1E3D] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#F97316]" />
                    <span>{tr('Change Own 6-Digit PIN', 'स्वतःचा ६ अंकी पिन बदला')}</span>
                  </h3>
                  <input
                    type="password"
                    maxLength={6}
                    placeholder={tr('Current 6-digit PIN', 'सध्याचा ६ अंकी पिन')}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 tracking-widest tabular-nums"
                    required
                  />
                  <input
                    type="password"
                    maxLength={6}
                    placeholder={tr('New 6-digit PIN', 'नवीन ६ अंकी पिन')}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 tracking-widest tabular-nums"
                    required
                  />
                  <button type="submit" className="rounded-xl bg-[#0B1E3D] text-white px-4 py-2.5 font-semibold cursor-pointer">
                    {tr('Update Security PIN', 'सुरक्षा पिन अद्ययावत करा')}
                  </button>
                </form>
              </div>

              <StaffAttendanceCalendar
                attendance={attendance}
                staffName={profile?.full_name}
                staffCode={profile?.staff_code}
                department={profile?.department}
                todayDate={todayDate}
              />
            </div>
          )}
        </main>
      </div>

      {decisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0B1E3D]">
              {decisionModal.action === 'verify'
                ? tr('Confirm Verify & Approve', 'तपासून मंजूर करण्याची खात्री करा', 'सत्यापित और स्वीकृत करें')
                : decisionModal.action === 'correction'
                ? tr('Ask Customer for Correction', 'ग्राहकाकडून दुरुस्ती मागवा', 'ग्राहक से सुधार मांगें')
                : tr('Confirm Reject Application', 'अर्ज नाकारण्याची खात्री करा', 'आवेदन अस्वीकार करें')}
            </h3>
            <p className="text-sm text-slate-600">
              {decisionModal.app.service_name} ({decisionModal.app.application_number})
            </p>
            <div>
              <label className="block text-sm font-semibold text-[#0B1E3D] mb-1">
                {decisionModal.action === 'verify'
                  ? tr('Remarks (Optional)', 'शेरा (ऐच्छिक)', 'टिप्पणी (वैकल्पिक)')
                  : tr('Reason / Instruction (Required)', 'कारण / सूचना (आवश्यक)', 'कारण / निर्देश (आवश्यक)')}
              </label>
              <textarea
                rows={3}
                value={decisionModal.reason}
                onChange={(e) =>
                  setDecisionModal({ ...decisionModal, reason: e.target.value, error: null })
                }
                placeholder={tr(
                  'Enter message visible to customer...',
                  'ग्राहकाला दिसणारा संदेश लिहा...',
                  'ग्राहक को दिखने वाला संदेश दर्ज करें...'
                )}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base"
              />
              {decisionModal.error && (
                <p className="mt-1.5 text-sm font-semibold text-red-600">{decisionModal.error}</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                {tr('Cancel', 'रद्द करा', 'रद्द करें')}
              </button>
              <button
                type="button"
                disabled={savingId === decisionModal.app.id}
                onClick={handleConfirmDecision}
                className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-bold text-white cursor-pointer ${
                  decisionModal.action === 'verify'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : decisionModal.action === 'correction'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {savingId === decisionModal.app.id
                  ? tr('Saving...', 'जतन होत आहे...', 'सहेजा जा रहा है...')
                  : tr('Confirm', 'खात्री करा', 'पुष्टि करें')}
              </button>
            </div>
          </div>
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
    </div>
  );
};
