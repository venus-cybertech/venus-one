import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Globe,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sliders,
  Tag,
  Target,
  UploadCloud,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { BarChart, DonutChart } from '../components/AnalyticsCharts';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { StatusBadge } from '../components/StatusBadge';
import { VenusHeaderLockup } from '../components/VenusBrand';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  DEMO_ADMIN_CUSTOMERS,
  DEMO_APPLICATIONS,
  DEMO_AUDIT_LOGS,
  DEMO_BUSINESS_DIVISIONS,
  DEMO_CATEGORIES,
  DEMO_COMMISSIONS,
  DEMO_CUSTOMER_ATTENDANCE,
  DEMO_CUSTOMER_MEMBERSHIPS,
  DEMO_DOCUMENTS,
  DEMO_FINANCIAL_ENTRIES,
  DEMO_MEMBERSHIP_PAYMENTS,
  DEMO_MEMBERSHIP_PLAN,
  DEMO_MEMBERSHIP_WALLETS,
  DEMO_PAYMENT_TRANSACTIONS,
  DEMO_PAYMENTS,
  DEMO_SERVICES,
  DEMO_STAFF_LIST,
  DEMO_WALLET_TRANSACTIONS,
  getDemoStaffAttendance,
} from '../services/demoStore';
import { DEFAULT_BUSINESS_DIVISIONS } from '../services/businessDivisions';
import { DEFAULT_ANNUAL_MEMBERSHIP_PLAN } from '../services/membershipService';
import {
  adminAddApplicationDocument,
  adminBulkPayCommissions,
  adminCreateStaffAccount,
  adminDeleteBusinessDivision,
  adminDeleteFinancialEntry,
  adminMarkCustomerAttendance,
  adminRecordPaymentOrRefund,
  adminRejectMembershipPayment,
  adminUpdateApplication,
  adminUpdateBusinessSettings,
  adminUpdateCommissionPayout,
  adminUpdateMembershipPlan,
  adminUpdateMembershipStatus,
  adminUpdateServiceMembershipRules,
  adminUpdateStaffAccount,
  adminUpsertBusinessDivision,
  adminUpsertCategory,
  adminUpsertFinancialEntry,
  adminUpsertService,
  adminVerifyMembershipPayment,
  fetchAdminDashboardData,
  uploadStaffOrAdminDocument,
} from '../services/portalService';
import { callEdgeFunction, getSupabaseClient } from '../services/supabaseClient';
import {
  normalizeUploadMimeType,
  registerLocalDocumentPreview,
  resolveDemoDocumentPreview,
  resolveEffectiveMimeType,
  resolveStorageObjectPath,
} from '../services/documentPreviewService';
import { resolveCanonicalDocType, resolvePreferredFilename } from '../services/documentVaultService';
import { requestDocumentSignedUrl } from '../services/supabaseRepository';
import type {
  AccountStatus,
  ApplicationDocument,
  ApplicationStatus,
  AuditLogItem,
  BusinessDivision,
  BusinessSettings,
  CustomerApplication,
  CustomerAttendance,
  CustomerMembership,
  CustomerProfile,
  FinancialEntry,
  MembershipPayment,
  MembershipPlanConfig,
  MembershipStatus,
  MembershipWallet,
  PaymentRecord,
  PaymentStatus,
  PaymentTransaction,
  ProcessingStage,
  ServiceCategory,
  ServiceItem,
  StaffAttendance,
  StaffCommission,
  StaffPermissions,
  WalletTransaction,
} from '../types/database';
import { AdminBusinessesManager } from './AdminBusinessesManager';
import {
  AdminCommissionsTab,
  AdminFinanceTab,
  AdminPaymentsTab,
  AdminReportsTab,
  AdminSettingsLogsTab,
  AdminWebsiteAppTab,
} from './AdminFinanceAndSettingsModules';
import { AdminOffersManager } from './AdminOffersManager';
import { AdminMembershipTab } from './AdminMembershipTab';
import { AdminLeadControlPanel } from '../leads/AdminLeadControlPanel';
import {
  AdminCustomersTab,
  AdminServicesTab,
  AdminStaffTab,
} from './AdminOperationsModules';
import { ReasonConfirmModal, downloadCsv } from './adminUtils';

type AdminTab =
  | 'overview'
  | 'services'
  | 'businesses'
  | 'applications'
  | 'leads'
  | 'staff'
  | 'customers'
  | 'payments'
  | 'membership'
  | 'finance'
  | 'commissions'
  | 'offers'
  | 'website'
  | 'reports'
  | 'settings';

export const AdminDashboard: React.FC = () => {
  const { profile, session, isDemoMode, logout } = useAuth();
  const { tr, trStatus, trStage } = useLanguage();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [pendingAppReject, setPendingAppReject] = useState<CustomerApplication | null>(null);

  // Core Datasets
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [staff, setStaff] = useState<CustomerProfile[]>([]);
  const [applications, setApplications] = useState<CustomerApplication[]>([]);
  const [documents, setDocuments] = useState<ApplicationDocument[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [financialEntries, setFinancialEntries] = useState<FinancialEntry[]>([]);
  const [commissions, setCommissions] = useState<StaffCommission[]>([]);
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendance[]>([]);
  const [customerAttendance, setCustomerAttendance] = useState<CustomerAttendance[]>([]);
  const [businessSettings, setBusinessSettings] = useState<BusinessSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [membershipPlan, setMembershipPlan] = useState<MembershipPlanConfig>(
    DEFAULT_ANNUAL_MEMBERSHIP_PLAN
  );
  const [memberships, setMemberships] = useState<CustomerMembership[]>([]);
  const [membershipPayments, setMembershipPayments] = useState<MembershipPayment[]>([]);
  const [membershipWallets, setMembershipWallets] = useState<MembershipWallet[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [businessDivisions, setBusinessDivisions] = useState<BusinessDivision[]>(
    DEFAULT_BUSINESS_DIVISIONS
  );

  // Application filters & expansion state
  const [appFilter, setAppFilter] = useState<'all' | ApplicationStatus>('all');
  const [appStaffFilter, setAppStaffFilter] = useState<string>('all');
  const [appQuery, setAppQuery] = useState('');
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);

  const [draftStatus, setDraftStatus] = useState<ApplicationStatus>('pending');
  const [draftStage, setDraftStage] = useState<ProcessingStage>('submitted');
  const [draftAssignedStaffId, setDraftAssignedStaffId] = useState<string>('');
  const [draftGovtRef, setDraftGovtRef] = useState('');
  const [draftRemarks, setDraftRemarks] = useState('');
  const [draftRevisedFee, setDraftRevisedFee] = useState('');

  // Admin Upload Document inside Application or Customers Page
  const [adminDocLabel, setAdminDocLabel] = useState('Completed Certificate / Receipt');
  const [adminDocCategory, setAdminDocCategory] = useState<'completed_output' | 'admin_upload'>(
    'completed_output'
  );
  const [uploadingDocAppId, setUploadingDocAppId] = useState<string | null>(null);
  const [uploadingCustomerDoc, setUploadingCustomerDoc] = useState(false);
  const [bulkPayingCommissions, setBulkPayingCommissions] = useState(false);

  // Document Viewer Modal
  const [viewerDoc, setViewerDoc] = useState<{
    title: string;
    url: string | null;
    mimeType?: string;
    fileName?: string;
    isEphemeralBlob?: boolean;
  } | null>(null);

  const recordAuditLog = useCallback(
    (
      action: string,
      entityType: string,
      entityId: string | null,
      metadata?: Record<string, unknown>
    ) => {
      const entry: AuditLogItem = {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor_id: profile?.id ?? 'demo-admin-001',
        action,
        entity_type: entityType,
        entity_id: entityId,
        metadata: metadata ?? {},
        created_at: new Date().toISOString(),
      };
      setAuditLogs((prev) => [entry, ...prev]);

      if (!isDemoMode) {
        const supabase = getSupabaseClient();
        if (supabase) {
          void supabase.from('audit_logs').insert({
            actor_id: profile?.id ?? null,
            action,
            entity_type: entityType,
            entity_id: entityId,
            metadata: metadata ?? {},
          });
        }
      }
    },
    [isDemoMode, profile?.id]
  );

  const loadDashboard = useCallback(async () => {
    setError(null);

    if (isDemoMode) {
      setCustomers(DEMO_ADMIN_CUSTOMERS);
      setStaff(DEMO_STAFF_LIST);
      setApplications(DEMO_APPLICATIONS);
      setDocuments(DEMO_DOCUMENTS);
      setPayments(DEMO_PAYMENTS);
      setTransactions(DEMO_PAYMENT_TRANSACTIONS);
      setCategories(DEMO_CATEGORIES);
      setServices(DEMO_SERVICES);
      setFinancialEntries(DEMO_FINANCIAL_ENTRIES);
      setCommissions(DEMO_COMMISSIONS);
      setStaffAttendance(getDemoStaffAttendance());
      setCustomerAttendance(DEMO_CUSTOMER_ATTENDANCE);
      setAuditLogs(DEMO_AUDIT_LOGS);
      setMembershipPlan(DEMO_MEMBERSHIP_PLAN);
      setMemberships(DEMO_CUSTOMER_MEMBERSHIPS);
      setMembershipPayments(DEMO_MEMBERSHIP_PAYMENTS);
      setMembershipWallets(DEMO_MEMBERSHIP_WALLETS);
      setWalletTransactions(DEMO_WALLET_TRANSACTIONS);
      setBusinessDivisions(DEMO_BUSINESS_DIVISIONS);
      return;
    }

    if (!session?.accessToken) return;
    setLoading(true);
    const res = await fetchAdminDashboardData(session.accessToken);
    setLoading(false);

    if (res.error || !res.data) {
      setError(res.error ?? tr('Failed to load admin data.', 'अॅडमिन डेटा लोड करण्यात अयशस्वी.'));
      return;
    }

    setCustomers(res.data.customers);
    setStaff(res.data.staff);
    setApplications(res.data.applications);
    setDocuments(res.data.documents);
    setPayments(res.data.payments);
    setTransactions(res.data.payment_transactions);
    setCategories(res.data.categories);
    setServices(res.data.services);
    setFinancialEntries(res.data.financial_entries);
    setCommissions(res.data.commissions);
    setStaffAttendance(res.data.staff_attendance ?? []);
    setCustomerAttendance(res.data.customer_attendance ?? []);
    setBusinessSettings(res.data.settings);
    setAuditLogs(res.data.audit_logs);
    setMembershipPlan(res.data.membership_plan ?? DEFAULT_ANNUAL_MEMBERSHIP_PLAN);
    setMemberships(res.data.memberships ?? []);
    setMembershipPayments(res.data.membership_payments ?? []);
    setMembershipWallets(res.data.membership_wallets ?? []);
    setWalletTransactions(res.data.wallet_transactions ?? []);
    setBusinessDivisions(
      res.data.business_divisions && res.data.business_divisions.length > 0
        ? res.data.business_divisions
        : DEFAULT_BUSINESS_DIVISIONS
    );
  }, [isDemoMode, session?.accessToken, tr]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Analytics & KPI Calculations
  const metrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const totalApps = applications.length;
    const todayApps = applications.filter(
      (a) => String(a.submitted_at ?? '').slice(0, 10) === todayStr
    ).length;
    const completedApps = applications.filter((a) => a.status === 'completed').length;
    const incompleteApps = applications.filter(
      (a) => a.status !== 'completed' && a.status !== 'rejected'
    ).length;
    const rejectedApps = applications.filter((a) => a.status === 'rejected').length;

    const totalCollected = payments
      .filter((p) => p.payment_status !== 'refunded')
      .reduce((sum, p) => sum + Number(p.amount_paid ?? 0), 0);
    const pendingPayCount = payments.filter((p) => p.payment_status === 'pending').length;
    const pendingPayAmount = payments
      .filter((p) => p.payment_status === 'pending')
      .reduce((sum, p) => sum + Math.max(0, Number(p.service_fee ?? 0) - Number(p.amount_paid ?? 0)), 0);

    const manualIncome = financialEntries
      .filter((f) => f.entry_type === 'income')
      .reduce((s, f) => s + Number(f.amount ?? 0), 0);
    const totalExpenses = financialEntries
      .filter((f) => f.entry_type === 'expense')
      .reduce((s, f) => s + Number(f.amount ?? 0), 0);
    const totalRevenue = totalCollected + manualIncome;
    const totalProfit = totalRevenue - totalExpenses;
    const pendingUpiCount = transactions.filter(
      (t) => t.transaction_type === 'upi_verification_request' && t.verification_status === 'pending'
    ).length;

    return {
      totalCustomers: customers.length,
      activeStaff: staff.filter((s) => s.is_active !== false).length,
      totalApps,
      todayApps,
      completedApps,
      incompleteApps,
      rejectedApps,
      totalCollected,
      pendingPayCount,
      pendingPayAmount,
      totalRevenue,
      totalExpenses,
      totalProfit,
      pendingUpiCount,
    };
  }, [applications, customers, financialEntries, payments, staff, transactions]);

  const last7DaysData = useMemo(() => {
    const palette = ['#0B1E3D', '#0B1E3D', '#0B1E3D', '#0B1E3D', '#0B1E3D', '#0B1E3D', '#F97316'];
    const result: Array<{ label: string; value: number; color: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const count = applications.filter((a) => String(a.submitted_at ?? '').slice(0, 10) === iso).length;
      result.push({
        label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        value: count,
        color: palette[6 - i],
      });
    }
    return result;
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    return applications.filter((a) => {
      if (appFilter !== 'all' && a.status !== appFilter) return false;
      if (appStaffFilter === 'unassigned' && a.assigned_staff_id) return false;
      if (appStaffFilter !== 'all' && appStaffFilter !== 'unassigned' && a.assigned_staff_id !== appStaffFilter) {
        return false;
      }
      if (!q) return true;
      const applicant = String(a.form_data?.applicant_full_name ?? '').toLowerCase();
      return (
        a.application_number.toLowerCase().includes(q) ||
        (a.service_name ?? '').toLowerCase().includes(q) ||
        applicant.includes(q)
      );
    });
  }, [appFilter, appQuery, appStaffFilter, applications]);

  const handleToggleExpandApp = (app: CustomerApplication) => {
    if (expandedAppId === app.id) {
      setExpandedAppId(null);
      return;
    }
    setExpandedAppId(app.id);
    setDraftStatus(app.status);
    setDraftStage(app.processing_stage);
    setDraftAssignedStaffId(app.assigned_staff_id ?? '');
    setDraftGovtRef(app.government_reference_number ?? '');
    setDraftRemarks(app.customer_remarks ?? '');
    setDraftRevisedFee(String(app.final_payable_amount ?? app.service_fee ?? ''));
  };

  const handleViewOrDownloadDocument = async (doc: ApplicationDocument, download = false) => {
    setError(null);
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
      setError(res.error ?? tr('Could not load document link.', 'कागदपत्र लिंक लोड झाली नाही.'));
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

  const handleAdminUploadDoc = async (app: CustomerApplication, file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    const resolvedName = adminDocLabel.trim() || file.name;
    const resolvedDocKey = resolveCanonicalDocType(undefined, resolvedName);

    if (isDemoMode) {
      const demoStoragePath = `demo/${Date.now()}-${file.name}`;
      const resolvedMime =
        normalizeUploadMimeType(file) || file.type || 'application/pdf';
      registerLocalDocumentPreview(demoStoragePath, file);
      const newDoc: ApplicationDocument = {
        id: `doc-demo-${Date.now()}`,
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
        document_category: adminDocCategory,
        is_reusable: true,
        verified_at: new Date().toISOString(),
        uploaded_by: profile?.id ?? 'demo-admin-001',
        uploaded_at: new Date().toISOString(),
      };
      setDocuments((prev) => [newDoc, ...prev]);
      setNotice(tr('Document uploaded to application in preview.', 'प्रीव्ह्यूमध्ये कागदपत्र अपलोड केले.'));
      return;
    }

    if (!session?.accessToken) return;
    setUploadingDocAppId(app.id);
    const up = await uploadStaffOrAdminDocument(
      app.customer_id,
      app.id,
      resolvedName,
      file
    );
    if ('error' in up) {
      setUploadingDocAppId(null);
      setError(up.error);
      return;
    }

    const res = await adminAddApplicationDocument(session.accessToken, {
      application_id: app.id,
      customer_id: app.customer_id,
      document_name: resolvedName,
      doc_key: resolvedDocKey,
      original_filename: file.name,
      storage_path: up.storage_path,
      mime_type: up.mime_type,
      file_size: up.file_size,
      document_category: adminDocCategory,
    });
    setUploadingDocAppId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(tr('Document uploaded & attached to customer application.', 'कागदपत्र अर्जावर यशस्वीरित्या जोडले.'));
    loadDashboard();
  };

  const executeSaveApplicationUpdate = async (
    app: CustomerApplication,
    overrideRemarks?: string
  ) => {
    setNotice(null);
    setError(null);
    setSavingId(app.id);

    const finalRemarks = (overrideRemarks ?? draftRemarks).trim() || null;
    const parsedFee = draftRevisedFee.trim() ? Number(draftRevisedFee) : undefined;
    const origFee = app.final_payable_amount ?? app.service_fee ?? 0;
    const feeChanged = parsedFee !== undefined && parsedFee !== origFee;

    if (isDemoMode) {
      const effectiveFee = feeChanged && parsedFee !== undefined ? parsedFee : origFee;
      setApplications((prev) =>
        prev.map((a) =>
          a.id === app.id
            ? {
                ...a,
                status: draftStatus,
                processing_stage: draftStage,
                assigned_staff_id: draftAssignedStaffId || null,
                government_reference_number: draftGovtRef.trim() || null,
                customer_remarks: finalRemarks,
                final_payable_amount: feeChanged ? parsedFee : a.final_payable_amount,
              }
            : a
        )
      );

      if (draftStatus === 'completed' && draftAssignedStaffId) {
        const svc = services.find((s) => s.id === app.service_id);
        const commAmt =
          svc?.staff_commission_type === 'percentage'
            ? Math.round((effectiveFee * Number(svc?.staff_commission_value ?? 0)) / 100)
            : Number(svc?.staff_commission_value ?? 0);
        if (commAmt > 0) {
          setCommissions((prev) => {
            const exists = prev.some(
              (c) => c.application_id === app.id && c.staff_id === draftAssignedStaffId
            );
            if (exists) return prev;
            return [
              {
                id: `comm-demo-${Date.now()}`,
                staff_id: draftAssignedStaffId,
                application_id: app.id,
                service_id: app.service_id,
                service_name: app.service_name,
                commission_amount: commAmt,
                rule_snapshot: `${svc?.staff_commission_type ?? 'fixed'}:${svc?.staff_commission_value ?? commAmt}`,
                payout_status: 'pending',
                created_at: new Date().toISOString(),
              },
              ...prev,
            ];
          });
        }
      }

      recordAuditLog('application_updated', 'application', app.application_number || app.id, {
        status: draftStatus,
        assigned_staff_id: draftAssignedStaffId || null,
        reason: finalRemarks || undefined,
      });
      setSavingId(null);
      setNotice(tr('Application updated in preview.', 'प्रीव्ह्यूमध्ये अर्ज अद्ययावत केला.', 'आवेदन अपडेट किया गया।'));
      return;
    }

    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminUpdateApplication(session.accessToken, {
      application_id: app.id,
      status: draftStatus,
      processing_stage: draftStage,
      assigned_staff_id: draftAssignedStaffId || null,
      government_reference_number: draftGovtRef.trim() || null,
      customer_remarks: finalRemarks,
      final_payable_amount: feeChanged ? parsedFee : undefined,
    });
    setSavingId(null);

    if (res.error) {
      setError(res.error);
      return;
    }
    recordAuditLog('application_updated', 'application', app.application_number || app.id, {
      status: draftStatus,
      assigned_staff_id: draftAssignedStaffId || null,
      reason: finalRemarks || undefined,
    });
    setNotice(tr('Application updated and customer notified.', 'अर्ज अद्ययावत केला आणि ग्राहकाला कळवले.', 'आवेदन अपडेट किया गया।'));
    loadDashboard();
  };

  const handleSaveApplicationUpdate = async (app: CustomerApplication) => {
    if (draftStatus === 'rejected') {
      setPendingAppReject(app);
      return;
    }
    await executeSaveApplicationUpdate(app);
  };

  const handleVerifyDocument = async (
    documentId: string,
    verificationStatus: 'verified' | 'rejected'
  ) => {
    setNotice(null);
    setError(null);
    const reason =
      verificationStatus === 'rejected'
        ? tr('Document unclear. Please re-upload.', 'कागदपत्र अस्पष्ट आहे. कृपया पुन्हा अपलोड करा.', 'दस्तावेज़ स्पष्ट नहीं है।')
        : null;

    if (isDemoMode) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === documentId
            ? { ...d, verification_status: verificationStatus, rejection_reason: reason }
            : d
        )
      );
      setNotice(tr('Document status updated in preview.', 'प्रीव्ह्यूमध्ये कागदपत्र स्थिती अद्ययावत केली.', 'दस्तावेज़ स्थिति अपडेट की गई।'));
      return;
    }

    const res = await callEdgeFunction(
      'admin-portal-ops',
      {
        action: 'verify_document',
        document_id: documentId,
        verification_status: verificationStatus,
        rejection_reason: reason,
      },
      session?.accessToken
    );

    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(tr('Document verification updated.', 'कागदपत्र तपासणी अद्ययावत केली.', 'दस्तावेज़ सत्यापन अपडेट किया गया।'));
    loadDashboard();
  };

  const handleUpdateCustomerStatus = async (
    customerId: string,
    nextStatus: AccountStatus,
    reason?: string
  ) => {
    setNotice(null);
    setError(null);
    setSavingId(customerId);
    const cust = customers.find((c) => c.id === customerId);
    if (isDemoMode) {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? { ...c, account_status: nextStatus, is_active: nextStatus === 'approved' }
            : c
        )
      );
      recordAuditLog(
        nextStatus === 'suspended' ? 'customer_suspended' : 'customer_reactivated',
        'customer',
        cust?.customer_code || customerId,
        { reason, name: cust?.full_name }
      );
      setSavingId(null);
      setNotice(
        nextStatus === 'suspended'
          ? tr('Customer account suspended.', 'ग्राहक खाते निलंबित केले.', 'ग्राहक खाता निलंबित किया गया।')
          : tr('Customer account reactivated.', 'ग्राहक खाते पुन्हा सुरू केले.', 'ग्राहक खाता फिर से सक्रिय किया गया।')
      );
      return;
    }
    const res = await callEdgeFunction(
      'admin-portal-ops',
      { action: 'update_customer_status', customer_id: customerId, account_status: nextStatus, reason },
      session?.accessToken
    );
    setSavingId(null);
    if (res.error) setError(res.error);
    else {
      recordAuditLog(
        nextStatus === 'suspended' ? 'customer_suspended' : 'customer_reactivated',
        'customer',
        cust?.customer_code || customerId,
        { reason, name: cust?.full_name }
      );
      setNotice(
        nextStatus === 'suspended'
          ? tr('Customer account suspended.', 'ग्राहक खाते निलंबित केले.', 'ग्राहक खाता निलंबित किया गया।')
          : tr('Customer account reactivated.', 'ग्राहक खाते पुन्हा सुरू केले.', 'ग्राहक खाता फिर से सक्रिय किया गया।')
      );
      loadDashboard();
    }
  };

  const handleCustomerDocUpload = async (payload: {
    customerId: string;
    applicationId: string | null;
    documentName: string;
    category: 'admin_upload' | 'completed_output' | 'customer_upload';
    file: File;
  }) => {
    setError(null);
    setNotice(null);
    const linkedApp = payload.applicationId
      ? applications.find((a) => a.id === payload.applicationId)
      : undefined;

    const resolvedDocKey = resolveCanonicalDocType(
      undefined,
      payload.documentName || payload.file.name
    );

    if (isDemoMode) {
      const demoStoragePath = `demo/${Date.now()}-${payload.file.name}`;
      const resolvedMime =
        normalizeUploadMimeType(payload.file) || payload.file.type || 'application/pdf';
      registerLocalDocumentPreview(demoStoragePath, payload.file);
      const newDoc: ApplicationDocument = {
        id: `doc-cust-${Date.now()}`,
        application_id: payload.applicationId,
        application_number: linkedApp?.application_number ?? 'GENERAL',
        service_name: linkedApp?.service_name ?? 'Customer Vault',
        customer_id: payload.customerId,
        document_name: payload.documentName || payload.file.name,
        doc_key: resolvedDocKey,
        original_filename: payload.file.name,
        storage_path: demoStoragePath,
        mime_type: resolvedMime,
        file_size: payload.file.size,
        verification_status: 'verified',
        document_category: payload.category,
        is_reusable: true,
        verified_at: new Date().toISOString(),
        uploaded_by: profile?.id ?? 'demo-admin-001',
        uploaded_at: new Date().toISOString(),
      };
      setDocuments((prev) => [newDoc, ...prev]);
      setNotice(tr('Customer document uploaded in preview.', 'ग्राहकाचे कागदपत्र प्रीव्ह्यूमध्ये अपलोड केले.'));
      return;
    }

    if (!session?.accessToken) return;
    setUploadingCustomerDoc(true);
    const up = await uploadStaffOrAdminDocument(
      payload.customerId,
      payload.applicationId,
      payload.documentName,
      payload.file
    );
    if ('error' in up) {
      setUploadingCustomerDoc(false);
      setError(up.error);
      return;
    }

    const res = await adminAddApplicationDocument(session.accessToken, {
      application_id: payload.applicationId,
      customer_id: payload.customerId,
      document_name: payload.documentName,
      doc_key: resolvedDocKey,
      original_filename: payload.file.name,
      storage_path: up.storage_path,
      mime_type: up.mime_type,
      file_size: up.file_size,
      document_category: payload.category,
    });
    setUploadingCustomerDoc(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(tr('Document uploaded to customer profile.', 'ग्राहक प्रोफाइलवर कागदपत्र अपलोड केले.'));
    loadDashboard();
  };

  const handleMarkCustomerAttendance = async (payload: {
    customerId: string;
    attendanceDate: string;
    status: 'present' | 'desk_visit' | 'batch_class' | 'absent';
    notes?: string;
  }) => {
    setError(null);
    setNotice(null);
    setSavingId(payload.customerId);

    if (isDemoMode) {
      setCustomerAttendance((prev) => {
        const idx = prev.findIndex(
          (a) => a.customer_id === payload.customerId && a.attendance_date === payload.attendanceDate
        );
        const record: CustomerAttendance = {
          id: idx >= 0 ? prev[idx].id : `catt-demo-${Date.now()}`,
          customer_id: payload.customerId,
          attendance_date: payload.attendanceDate,
          status: payload.status,
          notes: payload.notes ?? null,
          recorded_by: profile?.id ?? 'demo-admin-001',
          created_at: new Date().toISOString(),
        };
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = record;
          return next;
        }
        return [record, ...prev];
      });
      setSavingId(null);
      setNotice(tr('Customer attendance recorded in preview.', 'ग्राहक हजेरी प्रीव्ह्यूमध्ये नोंदवली.'));
      return;
    }

    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminMarkCustomerAttendance(session.accessToken, {
      customer_id: payload.customerId,
      attendance_date: payload.attendanceDate,
      status: payload.status,
      notes: payload.notes,
    });
    setSavingId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(tr('Customer attendance saved.', 'ग्राहक हजेरी जतन केली.'));
    loadDashboard();
  };

  const handleBulkPayCommissions = async (payload: {
    staffId: string | 'all';
    periodType: 'daily' | 'monthly' | 'all';
    periodValue?: string;
    payoutReference?: string;
  }) => {
    setError(null);
    setNotice(null);
    setBulkPayingCommissions(true);

    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      let settledCount = 0;
      let settledTotal = 0;
      setCommissions((prev) =>
        prev.map((c) => {
          if (c.payout_status === 'paid') return c;
          if (payload.staffId !== 'all' && c.staff_id !== payload.staffId) return c;
          const createdDay = String(c.created_at ?? '').slice(0, 10);
          if (payload.periodType === 'daily' && payload.periodValue && createdDay !== payload.periodValue) {
            return c;
          }
          if (payload.periodType === 'monthly' && payload.periodValue && createdDay.slice(0, 7) !== payload.periodValue) {
            return c;
          }
          settledCount += 1;
          settledTotal += Number(c.commission_amount ?? 0);
          return {
            ...c,
            payout_status: 'paid',
            payout_reference: payload.payoutReference || `BULK-${payload.periodType.toUpperCase()}`,
            payout_period_type: payload.periodType,
            payout_period_label: payload.periodValue ?? nowIso.slice(0, 10),
            paid_at: nowIso,
          };
        })
      );
      setBulkPayingCommissions(false);
      setNotice(
        tr(
          `Settled ${settledCount} commission(s) totaling ₹${settledTotal.toLocaleString('en-IN')} together.`,
          `${settledCount} कमिशन नोंदी (₹${settledTotal.toLocaleString('en-IN')}) एकत्रित भरल्या.`
        )
      );
      return;
    }

    if (!session?.accessToken) {
      setBulkPayingCommissions(false);
      return;
    }
    const res = await adminBulkPayCommissions(session.accessToken, {
      staff_id: payload.staffId,
      period_type: payload.periodType,
      period_value: payload.periodValue,
      payout_reference: payload.payoutReference,
    });
    setBulkPayingCommissions(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    const count = res.data?.count ?? 0;
    const totalAmt = res.data?.total_amount ?? 0;
    setNotice(
      tr(
        `Bulk payout complete: ${count} commission(s), ₹${totalAmt.toLocaleString('en-IN')} paid.`,
        `एकत्रित पेआउट पूर्ण: ${count} नोंदी, ₹${totalAmt.toLocaleString('en-IN')} दिले.`
      )
    );
    loadDashboard();
  };

  const pendingMembershipPayCount = useMemo(
    () => membershipPayments.filter((p) => p.payment_status === 'pending').length,
    [membershipPayments]
  );

  const handleVerifyMembershipPayment = async (
    paymentId: string,
    transactionReference?: string
  ) => {
    setError(null);
    setNotice(null);
    setSavingId(paymentId);

    if (isDemoMode) {
      const targetPay = membershipPayments.find((p) => p.id === paymentId);
      if (!targetPay || targetPay.payment_status !== 'pending') {
        setSavingId(null);
        return;
      }
      const nowIso = new Date().toISOString();
      const expiryIso = new Date(
        Date.now() + Number(membershipPlan.validity_days || 365) * 24 * 60 * 60 * 1000
      ).toISOString();
      const creditAmt = Number(membershipPlan.token_credit_amount ?? 999);
      const refCode = transactionReference?.trim() || targetPay.upi_reference || `VNS-MEM-${Date.now()}`;

      setMembershipPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                payment_status: 'verified',
                transaction_reference: refCode,
                tokens_credited: creditAmt,
                verified_by: profile?.id ?? 'demo-admin-001',
                verified_at: nowIso,
              }
            : p
        )
      );
      setMemberships((prev) =>
        prev.map((m) =>
          m.id === targetPay.membership_id
            ? {
                ...m,
                status: 'active',
                starts_at: nowIso,
                expires_at: expiryIso,
                activated_by: profile?.id ?? 'demo-admin-001',
              }
            : m
        )
      );

      const existingWallet = membershipWallets.find((w) => w.customer_id === targetPay.customer_id);
      const balBefore = Number(existingWallet?.token_balance ?? 0);
      const balAfter = balBefore + creditAmt;

      setMembershipWallets((prev) => {
        if (existingWallet) {
          return prev.map((w) =>
            w.customer_id === targetPay.customer_id
              ? {
                  ...w,
                  token_balance: balAfter,
                  total_credited: Number(w.total_credited) + creditAmt,
                  updated_at: nowIso,
                }
              : w
          );
        }
        return [
          {
            customer_id: targetPay.customer_id,
            token_balance: balAfter,
            total_credited: creditAmt,
            total_debited: 0,
            updated_at: nowIso,
          },
          ...prev,
        ];
      });

      setWalletTransactions((prev) => [
        {
          id: `wtxn-demo-${Date.now()}`,
          customer_id: targetPay.customer_id,
          membership_id: targetPay.membership_id,
          membership_payment_id: paymentId,
          transaction_type: 'credit',
          amount: creditAmt,
          balance_before: balBefore,
          balance_after: balAfter,
          description: `Annual Membership token credit (${refCode})`,
          reference_code: refCode,
          created_by: profile?.id ?? 'demo-admin-001',
          created_at: nowIso,
        },
        ...prev,
      ]);

      setSavingId(null);
      setNotice(
        tr(
          `Verified payment and credited ₹${creditAmt} tokens in preview.`,
          `पेमेंट पडताळले आणि ₹${creditAmt} टोकन वॉलेटमध्ये जमा केले.`
        )
      );
      return;
    }

    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminVerifyMembershipPayment(session.accessToken, {
      membership_payment_id: paymentId,
      transaction_reference: transactionReference,
    });
    setSavingId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(
      tr(
        'Membership payment verified. 365-day pass activated and tokens credited.',
        'सदस्यत्व पेमेंट पडताळले. ३६५ दिवसांचा पास सुरू झाला आणि टोकन जमा झाले.'
      )
    );
    loadDashboard();
  };

  const handleRejectMembershipPayment = async (paymentId: string, reason?: string) => {
    setError(null);
    setNotice(null);
    setSavingId(paymentId);

    if (isDemoMode) {
      const targetPay = membershipPayments.find((p) => p.id === paymentId);
      setMembershipPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                payment_status: 'failed',
                tokens_credited: 0,
                notes: reason?.trim() || 'Payment verification failed',
              }
            : p
        )
      );
      if (targetPay) {
        setMemberships((prev) =>
          prev.map((m) =>
            m.id === targetPay.membership_id && m.status === 'pending_payment'
              ? { ...m, status: 'cancelled' }
              : m
          )
        );
      }
      setSavingId(null);
      setNotice(tr('Membership payment marked rejected in preview.', 'पेमेंट नाकारले.'));
      return;
    }

    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminRejectMembershipPayment(session.accessToken, {
      membership_payment_id: paymentId,
      reason,
    });
    setSavingId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(tr('Membership payment rejected. No tokens credited.', 'सदस्यत्व पेमेंट नाकारले. टोकन जमा केले नाहीत.'));
    loadDashboard();
  };

  const handleUpdateMembershipStatus = async (
    membershipId: string,
    status: Exclude<MembershipStatus, 'active' | 'pending_payment'>
  ) => {
    setError(null);
    setNotice(null);
    setSavingId(membershipId);
    if (isDemoMode) {
      setMemberships((prev) =>
        prev.map((m) => (m.id === membershipId ? { ...m, status } : m))
      );
      setSavingId(null);
      setNotice(tr('Membership status updated in preview.', 'सदस्यत्व स्थिती अद्ययावत केली.'));
      return;
    }
    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminUpdateMembershipStatus(session.accessToken, {
      membership_id: membershipId,
      status,
    });
    setSavingId(null);
    if (res.error) setError(res.error);
    else {
      setNotice(tr('Membership status updated.', 'सदस्यत्व स्थिती अद्ययावत केली.'));
      loadDashboard();
    }
  };

  const handleUpdateMembershipPlan = async (partialPlan: Partial<MembershipPlanConfig>) => {
    setError(null);
    setNotice(null);
    setSavingId('membership-plan');
    if (isDemoMode) {
      setMembershipPlan((prev) => ({
        ...prev,
        ...partialPlan,
        id: 1,
        updated_at: new Date().toISOString(),
      }));
      setSavingId(null);
      setNotice(tr('Annual Membership plan updated in preview.', 'वार्षिक सदस्यत्व योजना अद्ययावत केली.'));
      return;
    }
    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminUpdateMembershipPlan(session.accessToken, partialPlan);
    setSavingId(null);
    if (res.error) setError(res.error);
    else {
      if (res.data?.plan) setMembershipPlan(res.data.plan);
      setNotice(tr('Annual Membership plan saved.', 'वार्षिक सदस्यत्व योजना जतन केली.'));
      loadDashboard();
    }
  };

  const handleToggleServiceMembershipRules = async (
    serviceId: string,
    membershipDiscountEligible: boolean,
    tokenRedemptionEligible: boolean
  ) => {
    setError(null);
    setNotice(null);
    setSavingId(`svc-rule-${serviceId}`);
    if (isDemoMode) {
      setServices((prev) =>
        prev.map((s) =>
          s.id === serviceId
            ? {
                ...s,
                membership_discount_eligible: membershipDiscountEligible,
                token_redemption_eligible: tokenRedemptionEligible,
              }
            : s
        )
      );
      setSavingId(null);
      setNotice(tr('Service eligibility updated in preview.', 'सेवा पात्रता अद्ययावत केली.'));
      return;
    }
    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminUpdateServiceMembershipRules(session.accessToken, {
      service_id: serviceId,
      membership_discount_eligible: membershipDiscountEligible,
      token_redemption_eligible: tokenRedemptionEligible,
    });
    setSavingId(null);
    if (res.error) setError(res.error);
    else {
      setNotice(tr('Service membership rule updated.', 'सेवा सदस्यत्व नियम अद्ययावत केला.'));
      loadDashboard();
    }
  };

  const handleSaveBusinessDivision = async (division: BusinessDivision) => {
    setError(null);
    setNotice(null);
    setSavingId(division.id);
    if (isDemoMode) {
      setBusinessDivisions((prev) => {
        const exists = prev.some((d) => d.id === division.id);
        return exists
          ? prev.map((d) => (d.id === division.id ? division : d))
          : [...prev, division];
      });
      setSavingId(null);
      setNotice(tr('Business showcase updated in preview.', 'व्यवसाय विभाग अद्ययावत केला.'));
      return;
    }
    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminUpsertBusinessDivision(session.accessToken, division);
    setSavingId(null);
    if (res.error) setError(res.error);
    else {
      setNotice(tr('Business division saved and synced.', 'व्यवसाय विभाग जतन केला.'));
      loadDashboard();
    }
  };

  const handleDeleteBusinessDivision = async (divisionId: string, reason?: string) => {
    setError(null);
    setNotice(null);
    setSavingId(divisionId);
    if (isDemoMode) {
      setBusinessDivisions((prev) => prev.filter((d) => d.id !== divisionId));
      recordAuditLog('division_deleted', 'business_division', divisionId, { reason });
      setSavingId(null);
      setNotice(tr('Business division removed in preview.', 'व्यवसाय विभाग काढला.', 'व्यवसाय विभाग हटाया गया।'));
      return;
    }
    if (!session?.accessToken) {
      setSavingId(null);
      return;
    }
    const res = await adminDeleteBusinessDivision(session.accessToken, divisionId);
    setSavingId(null);
    if (res.error) setError(res.error);
    else {
      recordAuditLog('division_deleted', 'business_division', divisionId, { reason });
      setNotice(tr('Business division deleted.', 'व्यवसाय विभाग हटवला.', 'व्यवसाय विभाग हटाया गया।'));
      loadDashboard();
    }
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: tr('Dashboard', 'डॅशबोर्ड'), icon: LayoutDashboard },
    { id: 'applications', label: tr('Applications', 'अर्ज'), icon: FileText, badge: metrics.incompleteApps || undefined },
    { id: 'leads', label: tr('Leads & Control', 'लीड व्यवस्थापन'), icon: Target },
    { id: 'services', label: tr('Services & Rates', 'सेवा व दर'), icon: Sliders },
    { id: 'businesses', label: tr('Group Businesses', 'व्यवसाय गट'), icon: Building2 },
    { id: 'staff', label: tr('Staff', 'स्टाफ'), icon: UserCheck },
    { id: 'customers', label: tr('Customers', 'ग्राहक'), icon: Users },
    { id: 'payments', label: tr('Payments', 'पेमेंट'), icon: CreditCard, badge: metrics.pendingUpiCount || undefined },
    {
      id: 'membership',
      label: tr('Membership & Wallet', 'सदस्यत्व व वॉलेट'),
      icon: Wallet,
      badge: pendingMembershipPayCount || undefined,
    },
    { id: 'finance', label: tr('Income & Expense', 'उत्पन्न व खर्च'), icon: IndianRupee },
    { id: 'commissions', label: tr('Commissions', 'कमिशन'), icon: Award },
    { id: 'offers', label: tr('Offers & Coupons', 'ऑफर्स व कूपन'), icon: Tag },
    { id: 'website', label: tr('Website & App', 'वेबसाइट व अॅप'), icon: Globe },
    { id: 'reports', label: tr('Reports & Analytics', 'अहवाल व विश्लेषण'), icon: BarChart3 },
    { id: 'settings', label: tr('Settings & Logs', 'सेटिंग्ज व नोंदी'), icon: Settings },
  ];

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0B1E3D] cursor-pointer"
            aria-label={tr('Menu', 'मेनू', 'मेनू')}
            aria-expanded={mobileNavOpen}
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <VenusHeaderLockup compact showTagline={false} />
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#0B1E3D] text-white px-2.5 py-0.5 text-[11px] font-bold">
            <Shield className="w-3 h-3 text-[#F97316]" />
            <span>{tr('Super Admin', 'सुपर अॅडमिन', 'सुपर एडमिन')}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-[#0B1E3D] hover:bg-slate-50 cursor-pointer"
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

      {/* Collapsible Mobile Top Menu */}
      {mobileNavOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-3 shadow-md z-20">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold text-left cursor-pointer ${
                    active ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-[#0B1E3D]'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="rounded-full bg-white/90 text-[#EA580C] px-1.5 py-0.5 text-[11px] tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isDemoMode && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-6 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <p>
            <strong>{tr('Super Admin Preview Mode:', 'सुपर अॅडमिन प्रीव्ह्यू मोड:', 'सुपर एडमिन प्रीव्यू मोड:')}</strong>{' '}
            {profile?.full_name || 'Admin'} ({profile?.mobile}) · Sample operational dataset.
          </p>
        </div>
      )}

      {/* Main Layout: Desktop Sidebar + Content */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-200 bg-white p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1E3D] text-white'
                    : 'text-slate-700 hover:bg-orange-50 hover:text-[#0B1E3D]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F97316]' : 'text-slate-500'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active ? 'bg-[#F97316] text-white' : 'bg-orange-100 text-[#EA580C]'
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
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-sm font-medium text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 1. OVERVIEW DASHBOARD WITH 5 KPI CARDS + 7-DAY BAR CHART */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <section className="rounded-2xl bg-[#0B1E3D] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-orange-300">
                    {tr('Venus Group · Super Admin Overview', 'व्हीनस ग्रुप · सुपर अॅडमिन', 'वीनस ग्रुप · सुपर एडमिन')}
                  </p>
                  <h1 className="mt-1 text-xl sm:text-2xl font-bold">
                    {tr('Business & Operations Overview', 'व्यवसाय व कार्यसंचालन आढावा', 'व्यवसाय व संचालन सारांश')}
                  </h1>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('applications')}
                    className="min-h-[44px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 text-sm font-bold cursor-pointer"
                  >
                    {tr('Review Applications', 'अर्ज पहा', 'आवेदन देखें')}
                  </button>
                </div>
              </section>

              {/* 5 Spec Overview KPI Cards */}
              <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 tabular-nums">
                <div className="rounded-2xl bg-white p-4 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">{tr("Today's Applications", 'आजचे अर्ज', 'आज के आवेदन')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#0B1E3D]">{metrics.todayApps}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {metrics.totalApps} {tr('total apps', 'एकूण अर्ज', 'कुल आवेदन')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-4 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">{tr('Pending Items', 'प्रलंबित कामे', 'लंबित कार्य')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-amber-600">{metrics.incompleteApps}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {metrics.pendingPayCount} {tr('pending pay', 'प्रलंबित पेमेंट', 'लंबित भुगतान')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-4 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">{tr('Payments Collected', 'जमा पेमेंट', 'कुल संग्रह')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                    ₹{metrics.totalCollected.toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr('Dues:', 'बाकी:', 'बकाया:')} ₹{metrics.pendingPayAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-4 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">{tr('Expenses', 'खर्च', 'खर्च')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-red-600">
                    ₹{metrics.totalExpenses.toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr('Operating costs', 'कार्यालयीन खर्च', 'कुल व्यय')}
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-4 border border-orange-200 col-span-2 sm:col-span-1">
                  <p className="text-xs font-semibold text-slate-500">{tr('Net Income', 'निव्वळ उत्पन्न', 'शुद्ध आय')}</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#F97316]">
                    ₹{metrics.totalProfit.toLocaleString('en-IN')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {metrics.totalCustomers} {tr('customers', 'ग्राहक')} · {metrics.activeStaff} {tr('staff', 'स्टाफ')}
                  </p>
                </div>
              </section>

              {/* Last 7 Days Bar Chart + Donut Breakdown */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <BarChart
                  title={tr('Last 7 Days Applications', 'मागील ७ दिवसांचे अर्ज', 'पिछले 7 दिनों के आवेदन')}
                  subtitle={tr('Daily application volume over the past week', 'दररोज आलेल्या अर्जांची संख्या', 'पिछले 7 दिनों में प्राप्त आवेदन')}
                  data={last7DaysData}
                />

                <DonutChart
                  title={tr('Applications Breakdown', 'अर्ज पूर्णता स्थिती', 'आवेदन स्थिति')}
                  subtitle={tr('Completed, In Progress, Pending Pay & Rejected', 'पूर्ण, सुरू, प्रलंबित आणि नाकारलेले अर्ज')}
                  centerLabel={tr('Total Apps', 'एकूण अर्ज')}
                  centerValue={String(metrics.totalApps)}
                  segments={[
                    { label: tr('Approved', 'पूर्ण'), value: metrics.completedApps, color: '#10B981' },
                    { label: tr('In Progress', 'प्रक्रियेत'), value: metrics.incompleteApps, color: '#F97316' },
                    { label: tr('Rejected', 'नाकारलेले'), value: metrics.rejectedApps, color: '#EF4444' },
                    { label: tr('Pending Pay', 'प्रलंबित पेमेंट'), value: metrics.pendingPayCount, color: '#F59E0B' },
                  ]}
                />
              </section>

              {/* Financial Overview + Recent Applications */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7">
                  <BarChart
                    title={tr('Payments, Expenses & Net Income', 'जमा, खर्च व निव्वळ उत्पन्न', 'आय, खर्च व शुद्ध लाभ')}
                    subtitle={tr('Revenue vs Expenses vs Net Income (₹)', 'उत्पन्न विरुद्ध खर्च आणि निव्वळ नफा')}
                    valuePrefix="₹"
                    data={[
                      { label: tr('Revenue', 'उत्पन्न'), value: metrics.totalRevenue, color: '#0B1E3D' },
                      { label: tr('Collected', 'जमा'), value: metrics.totalCollected, color: '#F97316' },
                      { label: tr('Expenses', 'खर्च'), value: metrics.totalExpenses, color: '#EF4444' },
                      { label: tr('Net Income', 'निव्वळ नफा'), value: Math.max(0, metrics.totalProfit), color: '#10B981' },
                    ]}
                  />
                </div>

                <div className="lg:col-span-5 rounded-2xl bg-white p-5 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#0B1E3D]">
                      {tr('Recent Applications', 'अलीकडील अर्ज', 'हाल के आवेदन')}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('applications')}
                      className="min-h-[44px] px-2 text-sm font-bold text-[#F97316] underline cursor-pointer"
                    >
                      {tr('View All', 'सर्व पहा', 'सभी देखें')}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {applications.slice(0, 4).map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl bg-slate-50 border border-slate-100 p-3 flex items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0B1E3D] truncate">{a.service_name}</p>
                          <p className="font-mono text-xs text-slate-500">{a.application_number}</p>
                        </div>
                        <StatusBadge status={a.status} size="sm" />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* 2. APPLICATIONS MANAGEMENT (TABLE ON DESKTOP, CARDS ON MOBILE, ASSIGN STAFF, EXPORT CSV) */}
          {activeTab === 'applications' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white p-4 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['all', 'pending', 'in_progress', 'action_required', 'completed', 'rejected'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setAppFilter(st)}
                          className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm font-semibold cursor-pointer ${
                            appFilter === st ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {st === 'all' ? tr('All', 'सर्व', 'सभी') : trStatus(st)}
                        </button>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={filteredApps.length === 0}
                    onClick={() =>
                      downloadCsv(
                        `venus-applications-${new Date().toISOString().slice(0, 10)}.csv`,
                        filteredApps.map((a) => ({
                          application_number: a.application_number,
                          service_name: a.service_name || '',
                          applicant: a.form_data?.applicant_full_name || 'Applicant',
                          status: a.status,
                          stage: a.processing_stage,
                          fee: a.final_payable_amount ?? a.service_fee ?? 0,
                          assigned_staff:
                            staff.find((s) => s.id === a.assigned_staff_id)?.full_name || 'Unassigned',
                          submitted_at: String(a.submitted_at).slice(0, 10),
                        }))
                      )
                    }
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0B1E3D] text-white px-4 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 text-[#F97316]" />
                    <span>{tr('Export CSV', 'CSV एक्सपोर्ट', 'CSV निर्यात')}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={appStaffFilter}
                    onChange={(e) => setAppStaffFilter(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-3 py-2 text-base"
                  >
                    <option value="all">{tr('All Staff', 'सर्व स्टाफ', 'सभी स्टाफ')}</option>
                    <option value="unassigned">{tr('Unassigned', 'न नेमलेले', 'असाइन नहीं')}</option>
                    {staff
                      .filter((st) => st.role !== 'lead_manager')
                      .map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.full_name} ({st.staff_code})
                        </option>
                      ))}
                  </select>
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      placeholder={tr('Search # or applicant...', 'अर्ज क्र. किंवा नाव शोधा...', 'आवेदन # या नाम खोजें...')}
                      value={appQuery}
                      onChange={(e) => setAppQuery(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-base"
                    />
                  </div>
                </div>
              </div>

              {filteredApps.length === 0 ? (
                <div className="rounded-2xl bg-white p-8 border border-slate-200 text-center space-y-3">
                  <p className="text-base font-semibold text-slate-700">
                    {tr('No applications match your filter.', 'निवडलेल्या फिल्टरनुसार अर्ज सापडले नाहीत.', 'इस फ़िल्टर से कोई आवेदन नहीं मिला।')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAppFilter('all');
                      setAppStaffFilter('all');
                      setAppQuery('');
                    }}
                    className="min-h-[44px] rounded-xl bg-[#F97316] text-white px-5 py-2 text-sm font-bold cursor-pointer"
                  >
                    {tr('Reset Filters', 'फिल्टर रीसेट करा', 'फ़िल्टर रीसेट करें')}
                  </button>
                </div>
              ) : (
                <>
                  {/* Desktop Table Header Legend */}
                  <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 bg-slate-100 rounded-xl">
                    <span className="col-span-3">{tr('Service & App #', 'सेवा व अर्ज क्र.', 'सेवा व आवेदन #')}</span>
                    <span className="col-span-3">{tr('Applicant', 'अर्जदार', 'आवेदक')}</span>
                    <span className="col-span-2">{tr('Assigned Staff', 'स्टाफ', 'स्टाफ')}</span>
                    <span className="col-span-1 text-right">{tr('Fee', 'शुल्क', 'शुल्क')}</span>
                    <span className="col-span-3 text-right">{tr('Status & Manage', 'स्थिती', 'स्थिति')}</span>
                  </div>

                  <div className="space-y-3">
                    {filteredApps.map((app) => {
                      const isExpanded = expandedAppId === app.id;
                      const appDocs = documents.filter((d) => d.application_id === app.id);
                      const appPay = payments.find((p) => p.application_id === app.id);
                      const assignedStaff = staff.find((s) => s.id === app.assigned_staff_id);

                      return (
                        <article
                          key={app.id}
                          className={`rounded-2xl bg-white border overflow-hidden ${
                            isExpanded ? 'border-[#F97316] ring-2 ring-orange-100' : 'border-slate-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleExpandApp(app)}
                            className="w-full p-4 text-left hover:bg-slate-50/70 cursor-pointer"
                          >
                            {/* Mobile Card Layout */}
                            <div className="flex flex-wrap items-center justify-between gap-3 lg:hidden">
                              <div>
                                <p className="text-base font-bold text-[#0B1E3D]">{app.service_name}</p>
                                <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
                                  <span className="font-mono font-semibold text-[#0B1E3D]">{app.application_number}</span>
                                  {' · '}
                                  {app.form_data?.applicant_full_name || 'Applicant'}
                                  {' · ₹'}
                                  {(app.final_payable_amount ?? app.service_fee ?? 0).toLocaleString('en-IN')}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {assignedStaff
                                    ? `${tr('Staff:', 'स्टाफ:')} ${assignedStaff.full_name}`
                                    : tr('Unassigned', 'स्टाफ नेमलेला नाही')}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <StatusBadge status={app.status} size="sm" />
                                {isExpanded ? (
                                  <ChevronUp className="w-5 h-5 text-[#F97316]" />
                                ) : (
                                  <ChevronDown className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                            </div>

                            {/* Desktop Table Row Layout */}
                            <div className="hidden lg:grid lg:grid-cols-12 gap-3 items-center text-sm">
                              <div className="col-span-3 min-w-0">
                                <p className="font-bold text-[#0B1E3D] truncate">{app.service_name}</p>
                                <p className="font-mono text-xs text-slate-500">{app.application_number}</p>
                              </div>
                              <div className="col-span-3 truncate text-slate-700 font-medium">
                                {app.form_data?.applicant_full_name || 'Applicant'}
                              </div>
                              <div className="col-span-2 truncate text-slate-600">
                                {assignedStaff ? assignedStaff.full_name : tr('Unassigned', 'न नेमलेले')}
                              </div>
                              <div className="col-span-1 text-right font-bold tabular-nums text-[#0B1E3D]">
                                ₹{(app.final_payable_amount ?? app.service_fee ?? 0).toLocaleString('en-IN')}
                              </div>
                              <div className="col-span-3 flex items-center justify-end gap-2">
                                <StatusBadge status={app.status} size="sm" />
                                {isExpanded ? (
                                  <ChevronUp className="w-5 h-5 text-[#F97316]" />
                                ) : (
                                  <ChevronDown className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                            </div>
                          </button>

                      {isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/60 p-4 sm:p-5 space-y-5">
                          {/* Process, Assign Staff & Rate Revision */}
                          <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
                            <h3 className="font-bold uppercase tracking-wider text-slate-500">
                              {tr('Assign Staff, Update Status & Rate', 'स्टाफ नेमणूक व अर्ज अद्ययावत करा')}
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              <div>
                                <label className="block font-semibold text-[#0B1E3D] mb-1">
                                  {tr('Assign Staff', 'स्टाफ निवडा')}
                                </label>
                                <select
                                  value={draftAssignedStaffId}
                                  onChange={(e) => setDraftAssignedStaffId(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                                >
                                  <option value="">{tr('Unassigned', 'कोणीही नाही')}</option>
                                  {staff
                                    .filter((st) => st.role !== 'lead_manager')
                                    .map((st) => (
                                      <option key={st.id} value={st.id}>
                                        {st.full_name} ({st.staff_code})
                                      </option>
                                    ))}
                                </select>
                              </div>
                              <div>
                                <label className="block font-semibold text-[#0B1E3D] mb-1">
                                  {tr('Status', 'स्थिती')}
                                </label>
                                <select
                                  value={draftStatus}
                                  onChange={(e) => setDraftStatus(e.target.value as ApplicationStatus)}
                                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                                >
                                  <option value="pending">{trStatus('pending')}</option>
                                  <option value="in_progress">{trStatus('in_progress')}</option>
                                  <option value="action_required">{trStatus('action_required')}</option>
                                  <option value="completed">{trStatus('completed')}</option>
                                  <option value="rejected">{trStatus('rejected')}</option>
                                </select>
                              </div>
                              <div>
                                <label className="block font-semibold text-[#0B1E3D] mb-1">
                                  {tr('Processing Stage', 'प्रक्रिया टप्पा')}
                                </label>
                                <select
                                  value={draftStage}
                                  onChange={(e) => setDraftStage(e.target.value as ProcessingStage)}
                                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                                >
                                  <option value="submitted">{trStage('submitted')}</option>
                                  <option value="document_verification">{trStage('document_verification')}</option>
                                  <option value="processing">{trStage('processing')}</option>
                                  <option value="govt_portal_submission">{trStage('govt_portal_submission')}</option>
                                  <option value="completed">{trStage('completed')}</option>
                                </select>
                              </div>
                              <div>
                                <label className="block font-semibold text-[#0B1E3D] mb-1">
                                  {tr('Revise Fee (₹) [Optional]', 'शुल्क सुधारणा (₹)')}
                                </label>
                                <input
                                  type="number"
                                  value={draftRevisedFee}
                                  onChange={(e) => setDraftRevisedFee(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 px-3 py-2 tabular-nums"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <input
                                type="text"
                                value={draftGovtRef}
                                onChange={(e) => setDraftGovtRef(e.target.value)}
                                placeholder={tr('Govt Reference Number (e.g. PSK-2026...)', 'शासकीय संदर्भ क्र.')}
                                className="rounded-xl border border-slate-200 px-3 py-2 font-mono"
                              />
                              <input
                                type="text"
                                value={draftRemarks}
                                onChange={(e) => setDraftRemarks(e.target.value)}
                                placeholder={tr('Customer Remarks', 'ग्राहकासाठी शेरा')}
                                className="rounded-xl border border-slate-200 px-3 py-2"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={savingId === app.id}
                              onClick={() => handleSaveApplicationUpdate(app)}
                              className="min-h-[38px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 py-2 font-semibold cursor-pointer"
                            >
                              {savingId === app.id
                                ? tr('Saving...', 'जतन होत आहे...')
                                : tr('Save Update & Notify Customer', 'अपडेट जतन करा')}
                            </button>
                          </div>

                          {/* Documents (View, Download, Verify, AND Admin Upload) */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 text-xs">
                              <h4 className="font-bold text-[#0B1E3D] flex items-center gap-1.5">
                                <FileCheck2 className="w-4 h-4 text-[#F97316]" />
                                <span>
                                  {tr('Documents (View / Download / Verify)', 'कागदपत्रे (पहा / डाउनलोड / तपासा)')} ({appDocs.length})
                                </span>
                              </h4>

                              {appDocs.length === 0 ? (
                                <p className="text-slate-500">{tr('No documents uploaded yet.', 'कागदपत्रे अपलोड केलेली नाहीत.')}</p>
                              ) : (
                                <div className="space-y-2">
                                  {appDocs.map((doc) => (
                                    <div
                                      key={doc.id}
                                      className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-semibold text-[#0B1E3D] truncate">{doc.document_name}</p>
                                        <p className="text-[11px] text-slate-500">
                                          {trStatus(doc.verification_status)} · {doc.document_category || 'customer_upload'}
                                        </p>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleViewOrDownloadDocument(doc, false)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#0B1E3D] cursor-pointer"
                                        >
                                          <Eye className="w-3 h-3" />
                                          <span>{tr('View', 'पहा')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleViewOrDownloadDocument(doc, true)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B1E3D] text-white px-2 py-1 text-[11px] font-semibold cursor-pointer"
                                        >
                                          <Download className="w-3 h-3" />
                                          <span>{tr('Download', 'डाउनलोड')}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleVerifyDocument(doc.id, 'verified')}
                                          className="rounded-lg bg-emerald-600 text-white px-2 py-1 text-[11px] font-semibold cursor-pointer"
                                        >
                                          {tr('Verify', 'तपासा')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleVerifyDocument(doc.id, 'rejected')}
                                          className="rounded-lg border border-red-200 text-red-600 px-2 py-1 text-[11px] font-semibold cursor-pointer"
                                        >
                                          <XCircle className="w-3.5 h-3.5 inline" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Admin Upload Document to Application */}
                              <div className="border-t border-slate-100 pt-3 space-y-2">
                                <p className="font-bold text-[#0B1E3D]">
                                  {tr('Upload Document / Completed Copy to Application', 'अर्जावर कागदपत्र / पूर्ण प्रत अपलोड करा')}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={adminDocLabel}
                                    onChange={(e) => setAdminDocLabel(e.target.value)}
                                    placeholder={tr('Document Name', 'कागदपत्र नाव')}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                                  />
                                  <select
                                    value={adminDocCategory}
                                    onChange={(e) =>
                                      setAdminDocCategory(e.target.value as 'completed_output' | 'admin_upload')
                                    }
                                    className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                                  >
                                    <option value="completed_output">{tr('Completed Output (Customer Download)', 'पूर्ण प्रत')}</option>
                                    <option value="admin_upload">{tr('Supporting Document', 'सहाय्यक कागदपत्र')}</option>
                                  </select>
                                </div>
                                <label className="inline-flex items-center gap-2 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] px-3.5 py-2 font-semibold cursor-pointer hover:bg-orange-100">
                                  <UploadCloud className="w-4 h-4" />
                                  <span>
                                    {uploadingDocAppId === app.id
                                      ? tr('Uploading...', 'अपलोड होत आहे...')
                                      : tr('Choose PDF / JPG / PNG to Upload', 'PDF / JPG / PNG निवडा व अपलोड करा')}
                                  </span>
                                  <input
                                    type="file"
                                    accept=".pdf,image/jpeg,image/png"
                                    onChange={(e) => handleAdminUploadDoc(app, e.target.files?.[0])}
                                    className="sr-only"
                                  />
                                </label>
                              </div>
                            </div>

                            {/* Payment Box */}
                            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5 text-xs h-fit">
                              <h4 className="font-bold text-[#0B1E3D] flex items-center gap-1.5">
                                <CreditCard className="w-4 h-4 text-[#F97316]" />
                                <span>{tr('Payment Status', 'पेमेंट स्थिती')}</span>
                              </h4>
                              {appPay ? (
                                <>
                                  <p className="text-slate-600 tabular-nums">
                                    Fee: <strong>₹{appPay.service_fee.toLocaleString('en-IN')}</strong> · Paid:{' '}
                                    <strong>₹{appPay.amount_paid.toLocaleString('en-IN')}</strong> · Status:{' '}
                                    <strong>{trStatus(appPay.payment_status)}</strong>
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('payments')}
                                    className="rounded-lg bg-[#0B1E3D] text-white px-3 py-1.5 font-semibold cursor-pointer"
                                  >
                                    {tr('Manage in Payments Module', 'पेमेंट विभागात उघडा')}
                                  </button>
                                </>
                              ) : (
                                <p className="text-slate-500">{tr('No payment record linked yet.', 'पेमेंट नोंद नाही.')}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* 3. SERVICES & RATES */}
          {activeTab === 'services' && (
            <AdminServicesTab
              categories={categories}
              services={services}
              saving={savingId === 'service'}
              onSaveCategory={async (cat) => {
                setSavingId('service');
                if (isDemoMode) {
                  setCategories((p) => [...p, { id: `cat-${Date.now()}`, name: cat.name!, slug: cat.name!.toLowerCase(), is_active: true }]);
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpsertCategory(session.accessToken, cat);
                  if (res.error) setError(res.error);
                  else loadDashboard();
                }
                setSavingId(null);
              }}
              onSaveService={async (svc) => {
                setSavingId('service');
                if (isDemoMode) {
                  setServices((prev) =>
                    svc.id
                      ? prev.map((s) => (s.id === svc.id ? { ...s, ...svc } as ServiceItem : s))
                      : [{ ...DEMO_SERVICES[0], ...svc, id: `svc-${Date.now()}` } as ServiceItem, ...prev]
                  );
                  setNotice(tr('Service rate updated in preview (new applications only).', 'प्रीव्ह्यूमध्ये सेवा दर अद्ययावत केला.'));
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpsertService(session.accessToken, svc);
                  if (res.error) setError(res.error);
                  else {
                    setNotice(tr('Service rate saved (applies to new applications only).', 'सेवा दर जतन केला.'));
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
            />
          )}

          {/* 4. STAFF MANAGEMENT */}
          {activeTab === 'staff' && (
            <AdminStaffTab
              staff={staff}
              services={services}
              applications={applications}
              commissions={commissions}
              attendance={staffAttendance}
              saving={savingId === 'staff'}
              onOpenCommissions={() => setActiveTab('commissions')}
              onCreateStaff={async (payload) => {
                setSavingId('staff');
                if (isDemoMode) {
                  const chosenRole = payload.role === 'lead_manager' ? 'lead_manager' : 'staff';
                  const newStaff: CustomerProfile = {
                    id: `demo-staff-${Date.now()}`,
                    full_name: payload.full_name,
                    mobile: `+91 ${payload.mobile}`,
                    email: payload.email ?? null,
                    role: chosenRole,
                    account_status: 'approved',
                    is_active: true,
                    staff_code: payload.staff_code,
                    department: payload.department,
                    permissions:
                      chosenRole === 'lead_manager'
                        ? { ...payload.permissions, create_lead_id: false, convert_leads: false }
                        : payload.permissions,
                    assigned_service_ids: chosenRole === 'lead_manager' ? [] : payload.assigned_service_ids,
                  };
                  setStaff((p) => [newStaff, ...p]);
                  setNotice(
                    tr(
                      `${chosenRole === 'lead_manager' ? 'Lead Manager' : 'Staff'} ${payload.staff_code} created in preview.`,
                      `${payload.staff_code} तयार केला.`
                    )
                  );
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminCreateStaffAccount(session.accessToken, payload);
                  if (res.error) setError(res.error);
                  else {
                    setNotice(tr(`Staff account ${payload.staff_code} created.`, `स्टाफ खाते ${payload.staff_code} तयार केले.`));
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
              onUpdateStaff={async (payload: {
                staff_id: string;
                department?: string;
                permissions?: StaffPermissions;
                assigned_service_ids?: string[];
                is_active?: boolean;
                reason?: string;
              }) => {
                setSavingId('staff');
                const targetStaff = staff.find((s) => s.id === payload.staff_id);
                if (isDemoMode) {
                  setStaff((prev) =>
                    prev.map((st) => (st.id === payload.staff_id ? { ...st, ...payload } : st))
                  );
                  if (typeof payload.is_active === 'boolean') {
                    recordAuditLog(
                      payload.is_active ? 'staff_reactivated' : 'staff_suspended',
                      'staff',
                      targetStaff?.staff_code || payload.staff_id,
                      { reason: payload.reason, name: targetStaff?.full_name }
                    );
                  }
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpdateStaffAccount(session.accessToken, payload);
                  if (res.error) setError(res.error);
                  else {
                    if (typeof payload.is_active === 'boolean') {
                      recordAuditLog(
                        payload.is_active ? 'staff_reactivated' : 'staff_suspended',
                        'staff',
                        targetStaff?.staff_code || payload.staff_id,
                        { reason: payload.reason, name: targetStaff?.full_name }
                      );
                    }
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
            />
          )}

          {/* 5. CUSTOMERS */}
          {activeTab === 'customers' && (
            <AdminCustomersTab
              customers={customers}
              applications={applications}
              documents={documents}
              payments={payments}
              customerAttendance={customerAttendance}
              savingId={savingId}
              uploadingDoc={uploadingCustomerDoc}
              onUpdateStatus={handleUpdateCustomerStatus}
              onViewDoc={handleViewOrDownloadDocument}
              onUploadCustomerDoc={handleCustomerDocUpload}
              onMarkCustomerAttendance={handleMarkCustomerAttendance}
            />
          )}

          {/* 6. PAYMENTS */}
          {activeTab === 'payments' && (
            <AdminPaymentsTab
              payments={payments}
              transactions={transactions}
              applications={applications}
              savingId={savingId}
              onUpdatePayment={async (payload) => {
                setSavingId(payload.payment_id);
                if (isDemoMode) {
                  setPayments((prev) =>
                    prev.map((p) =>
                      p.id === payload.payment_id
                        ? {
                            ...p,
                            payment_status: payload.payment_status,
                            amount_paid: payload.amount_paid,
                            transaction_reference: payload.transaction_reference ?? p.transaction_reference,
                            refund_reason: payload.refund_reason ?? p.refund_reason,
                          }
                        : p
                    )
                  );
                  if (payload.transaction_id) {
                    setTransactions((prev) =>
                      prev.map((t) =>
                        t.id === payload.transaction_id
                          ? { ...t, verification_status: payload.payment_status === 'failed' ? 'rejected' : 'verified' }
                          : t
                      )
                    );
                  }
                  recordAuditLog(
                    payload.payment_status === 'refunded'
                      ? 'payment_refunded'
                      : payload.payment_status === 'failed'
                      ? 'upi_verification_rejected'
                      : 'payment_recorded',
                    'payment',
                    payload.payment_id,
                    { amount: payload.amount_paid, reason: payload.refund_reason }
                  );
                  setSavingId(null);
                  setNotice(tr('Payment updated in preview.', 'प्रीव्ह्यूमध्ये पेमेंट अद्ययावत केले.', 'भुगतान अपडेट किया गया।'));
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminRecordPaymentOrRefund(session.accessToken, payload);
                  if (res.error) setError(res.error);
                  else {
                    recordAuditLog(
                      payload.payment_status === 'refunded'
                        ? 'payment_refunded'
                        : payload.payment_status === 'failed'
                        ? 'upi_verification_rejected'
                        : 'payment_recorded',
                      'payment',
                      payload.payment_id,
                      { amount: payload.amount_paid, reason: payload.refund_reason }
                    );
                    setNotice(tr('Payment updated.', 'पेमेंट अद्ययावत केले.', 'भुगतान अपडेट किया गया।'));
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
            />
          )}

          {/* 6B. ANNUAL MEMBERSHIP & TOKEN WALLET */}
          {activeTab === 'membership' && (
            <AdminMembershipTab
              plan={membershipPlan}
              memberships={memberships}
              membershipPayments={membershipPayments}
              wallets={membershipWallets}
              walletTransactions={walletTransactions}
              customers={customers}
              services={services}
              savingId={savingId}
              onVerifyPayment={handleVerifyMembershipPayment}
              onRejectPayment={handleRejectMembershipPayment}
              onUpdateMembershipStatus={handleUpdateMembershipStatus}
              onUpdatePlan={handleUpdateMembershipPlan}
              onToggleServiceEligibility={handleToggleServiceMembershipRules}
            />
          )}

          {/* 7. INCOME & EXPENSES */}
          {activeTab === 'finance' && (
            <AdminFinanceTab
              entries={financialEntries}
              serviceRevenue={metrics.totalCollected}
              saving={savingId === 'finance'}
              onSaveEntry={async (entry) => {
                setSavingId('finance');
                if (isDemoMode) {
                  setFinancialEntries((prev) => [
                    {
                      id: `fin-${Date.now()}`,
                      entry_type: entry.entry_type ?? 'income',
                      category: entry.category ?? 'General',
                      title: entry.title ?? 'Entry',
                      amount: Number(entry.amount ?? 0),
                      payment_mode: entry.payment_mode ?? 'cash',
                      entry_date: entry.entry_date ?? new Date().toISOString().slice(0, 10),
                      notes: entry.notes ?? null,
                      created_at: new Date().toISOString(),
                    },
                    ...prev,
                  ]);
                  recordAuditLog('financial_entry_added', 'finance', entry.title ?? 'entry', {
                    type: entry.entry_type,
                    amount: entry.amount,
                  });
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpsertFinancialEntry(session.accessToken, entry);
                  if (res.error) setError(res.error);
                  else {
                    recordAuditLog('financial_entry_added', 'finance', entry.title ?? 'entry', {
                      type: entry.entry_type,
                      amount: entry.amount,
                    });
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
              onDeleteEntry={async (id, reason) => {
                if (isDemoMode) {
                  setFinancialEntries((prev) => prev.filter((e) => e.id !== id));
                  recordAuditLog('financial_entry_deleted', 'finance', id, { reason });
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminDeleteFinancialEntry(session.accessToken, id);
                  if (res.error) setError(res.error);
                  else {
                    recordAuditLog('financial_entry_deleted', 'finance', id, { reason });
                    loadDashboard();
                  }
                }
              }}
            />
          )}

          {/* 8. COMMISSIONS */}
          {activeTab === 'commissions' && (
            <AdminCommissionsTab
              commissions={commissions}
              staff={staff}
              savingId={savingId}
              bulkPaying={bulkPayingCommissions}
              onBulkPay={handleBulkPayCommissions}
              onUpdatePayout={async (id, status, ref) => {
                setSavingId(id);
                if (isDemoMode) {
                  const nowIso = new Date().toISOString();
                  setCommissions((prev) =>
                    prev.map((c) =>
                      c.id === id
                        ? {
                            ...c,
                            payout_status: status,
                            payout_reference: ref,
                            payout_period_type: 'single',
                            paid_at: status === 'paid' ? nowIso : c.paid_at,
                          }
                        : c
                    )
                  );
                  recordAuditLog('commission_paid', 'commission', id, { payout_reference: ref });
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpdateCommissionPayout(session.accessToken, {
                    commission_id: id,
                    payout_status: status,
                    payout_reference: ref,
                  });
                  if (res.error) setError(res.error);
                  else {
                    recordAuditLog('commission_paid', 'commission', id, { payout_reference: ref });
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
            />
          )}

          {/* 9. OFFERS & COUPONS DIRECT TAB */}
          {activeTab === 'offers' && (
            <AdminOffersManager
              accessToken={session?.accessToken ?? ''}
              services={services}
              isDemoMode={isDemoMode}
              onAuditLog={(action, entityType, entityId, metadata) =>
                recordAuditLog(action, entityType, entityId, metadata)
              }
            />
          )}

          {/* 3B. VENUS GROUP BUSINESS SHOWCASE MANAGEMENT */}
          {activeTab === 'businesses' && (
            <AdminBusinessesManager
              divisions={businessDivisions}
              services={services}
              savingId={savingId}
              onSaveDivision={handleSaveBusinessDivision}
              onDeleteDivision={handleDeleteBusinessDivision}
            />
          )}

          {/* 10. WEBSITE & APP MANAGEMENT */}
          {activeTab === 'website' && (
            <AdminWebsiteAppTab
              accessToken={session?.accessToken ?? ''}
              services={services}
              isDemoMode={isDemoMode}
              settings={businessSettings}
              saving={savingId === 'settings'}
              onOpenStaff={() => setActiveTab('staff')}
              onSaveSettings={async (s) => {
                setSavingId('settings');
                if (isDemoMode) {
                  setBusinessSettings(s);
                  recordAuditLog('settings_updated', 'business_settings', 'main', {
                    support_phone: s.support_phone,
                    has_logo: Boolean(s.logo_url),
                  });
                  setNotice(tr('Settings updated in preview.', 'सेटिंग्ज अद्ययावत केल्या.', 'सेटिंग्स अपडेट की गईं।'));
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpdateBusinessSettings(session.accessToken, s);
                  if (res.error) setError(res.error);
                  else {
                    recordAuditLog('settings_updated', 'business_settings', 'main', {
                      support_phone: s.support_phone,
                    });
                    setNotice(tr('Settings synced live.', 'सेटिंग्ज लाइव्ह सिंक केल्या.', 'सेटिंग्स सहेजी गईं।'));
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
            />
          )}

          {/* 11. REPORTS & ANALYTICS */}
          {activeTab === 'reports' && (
            <AdminReportsTab
              applications={applications}
              payments={payments}
              financialEntries={financialEntries}
              staff={staff}
              commissions={commissions}
            />
          )}

          {/* 12. SETTINGS & AUDIT LOGS */}
          {activeTab === 'settings' && (
            <AdminSettingsLogsTab
              auditLogs={auditLogs}
              staff={staff}
              settings={businessSettings}
              savingSettings={savingId === 'settings'}
              onOpenStaff={() => setActiveTab('staff')}
              onSaveSettings={async (s) => {
                setSavingId('settings');
                if (isDemoMode) {
                  setBusinessSettings(s);
                  recordAuditLog('settings_updated', 'business_settings', 'main', {
                    support_phone: s.support_phone,
                    has_logo: Boolean(s.logo_url),
                  });
                  setNotice(tr('Settings updated in preview.', 'सेटिंग्ज अद्ययावत केल्या.', 'सेटिंग्स अपडेट की गईं।'));
                  setSavingId(null);
                  return;
                }
                if (session?.accessToken) {
                  const res = await adminUpdateBusinessSettings(session.accessToken, s);
                  if (res.error) setError(res.error);
                  else {
                    recordAuditLog('settings_updated', 'business_settings', 'main', {
                      support_phone: s.support_phone,
                    });
                    setNotice(tr('Settings synced live.', 'सेटिंग्ज लाइव्ह सिंक केल्या.', 'सेटिंग्स सहेजी गईं।'));
                    loadDashboard();
                  }
                }
                setSavingId(null);
              }}
              exportPayload={{
                exported_at: new Date().toISOString(),
                customers,
                staff,
                services,
                applications,
                payments,
                financialEntries,
                commissions,
              }}
            />
          )}

          {/* 13. LEAD MANAGEMENT & RBAC CONTROL */}
          {activeTab === 'leads' && (
            <AdminLeadControlPanel
              actor={profile}
              accessToken={session?.accessToken ?? null}
              isDemoMode={isDemoMode}
              staffMembers={staff}
              auditLogs={auditLogs}
              onStaffUpdated={(updatedStaff) =>
                setStaff((prev) =>
                  prev.map((s) => (s.id === updatedStaff.id ? updatedStaff : s))
                )
              }
              onRefreshDashboard={loadDashboard}
            />
          )}
        </main>
      </div>

      <ReasonConfirmModal
        open={Boolean(pendingAppReject)}
        title={tr('Reject Application?', 'अर्ज नाकारायचा का?', 'आवेदन अस्वीकार करें?')}
        description={
          pendingAppReject
            ? tr(
                `Application ${pendingAppReject.application_number} will be marked Rejected and the reason will be shown to the customer.`,
                `अर्ज ${pendingAppReject.application_number} नाकारला जाईल व कारण ग्राहकाला दिसेल.`,
                `आवेदन ${pendingAppReject.application_number} अस्वीकार कर दिया जाएगा।`
              )
            : ''
        }
        confirmLabel={tr('Confirm Reject', 'नाकारणे निश्चित करा', 'अस्वीकार करें')}
        initialReason={draftRemarks}
        busy={Boolean(pendingAppReject && savingId === pendingAppReject.id)}
        onCancel={() => setPendingAppReject(null)}
        onConfirm={async (reason) => {
          if (!pendingAppReject) return;
          setDraftRemarks(reason);
          await executeSaveApplicationUpdate(pendingAppReject, reason);
          setPendingAppReject(null);
        }}
      />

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
