import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Filter,
  History,
  LayoutList,
  Loader2,
  MessageCircle,
  MessageSquareText,
  MoreHorizontal,
  PhoneCall,
  Plus,
  Search,
  Send,
  Smartphone,
  StickyNote,
  UserCheck,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  addLeadNoteAction,
  archiveNotInterestedLeadsAction,
  assignLeadAction,
  createLeadAction,
  extractRequiredDocumentLabels,
  generateLeadIdAction,
  logLeadCallAction,
  scheduleLeadFollowupAction,
  updateLeadStatusAction,
} from '../services/leadService';
import { LeadConvertModal } from './LeadConvertModal';
import { LeadWhatsAppModal } from './LeadWhatsAppModal';
import {
  ALL_LEAD_STATUSES,
  type CustomerProfile,
  type LeadActivity,
  type LeadManagementSettings,
  type LeadRecord,
  type LeadStatus,
  type LeadWhatsAppLog,
  type LeadWhatsAppTemplate,
  type ServiceCategory,
  type ServiceItem,
} from '../types/database';

interface LeadManagementWorkspaceProps {
  leads: LeadRecord[];
  activities: LeadActivity[];
  templates: LeadWhatsAppTemplate[];
  whatsappLogs: LeadWhatsAppLog[];
  settings: LeadManagementSettings;
  categories: ServiceCategory[];
  services: ServiceItem[];
  staffList: CustomerProfile[];
  customers: CustomerProfile[];
  actor: CustomerProfile | null;
  accessToken: string | null;
  isDemoMode: boolean;
  onRefresh: () => Promise<void> | void;
  onLeadUpdated: (lead: LeadRecord) => void;
  onLeadCreated: (lead: LeadRecord) => void;
  onActivityOrLogAdded: () => void;
  onStartWalkInConversion?: (lead: LeadRecord) => void;
  initialViewMode?: 'all' | 'assigned' | 'followups';
  defaultDisplayMode?: 'focus' | 'list';
}

const STATUS_STYLE: Record<LeadStatus, string> = {
  'New Lead': 'bg-sky-50 text-sky-800 border-sky-200',
  'Call Not Received': 'bg-amber-50 text-amber-800 border-amber-200',
  Interested: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Will Think Later': 'bg-slate-100 text-slate-700 border-slate-300',
  'Follow-up Required': 'bg-orange-50 text-[#EA580C] border-orange-200',
  'Ready to Apply': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Not Interested': 'bg-red-50 text-red-700 border-red-200',
  Converted: 'bg-emerald-600 text-white border-emerald-700',
};

const toLocalDateTimeInput = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

interface ParsedBulkLeadEntry {
  customerName: string | null;
  mobile: string;
}

const parseBulkLeadLines = (raw: string): { valid: ParsedBulkLeadEntry[]; invalidCount: number } => {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const seenMobiles = new Set<string>();
  const valid: ParsedBulkLeadEntry[] = [];
  let invalidCount = 0;

  for (const line of lines) {
    // Match 10-digit mobile number (with optional +91 / 91 / 0 prefix)
    const phoneMatch = line.match(/(?:\+?91[\s-]*)?0?([6-9]\d{9}|\d{10})(?!\d)/);
    if (!phoneMatch) {
      // Ignore obvious CSV header lines like "name,mobile" without flagging error
      if (/^(name|customer|mobile|phone|sr|no)/i.test(line)) continue;
      invalidCount += 1;
      continue;
    }
    const mobile = phoneMatch[1];
    if (seenMobiles.has(mobile)) continue;
    seenMobiles.add(mobile);

    const cleanedName = line
      .replace(phoneMatch[0], ' ')
      .replace(/[,;\t|]+/g, ' ')
      .replace(/^\s*[-:]+\s*|\s*[-:]+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    valid.push({
      customerName: cleanedName.length > 0 ? cleanedName : null,
      mobile,
    });
  }

  return { valid, invalidCount };
};

export const LeadManagementWorkspace: React.FC<LeadManagementWorkspaceProps> = ({
  leads,
  activities,
  templates,
  whatsappLogs,
  settings,
  categories,
  services,
  staffList,
  customers,
  actor,
  accessToken,
  isDemoMode,
  onRefresh,
  onLeadUpdated,
  onLeadCreated,
  onActivityOrLogAdded,
  onStartWalkInConversion,
  initialViewMode = 'all',
  defaultDisplayMode,
}) => {
  const { tr } = useLanguage();

  const isAdmin = actor?.role === 'admin' || actor?.role === 'super_admin';
  const isLeadManager = actor?.role === 'lead_manager';
  const isStaff = actor?.role === 'staff';

  const canCreateLeadId =
    !isLeadManager && (isAdmin || (isStaff && actor?.permissions?.create_lead_id !== false));
  const canConvertLead =
    !isLeadManager &&
    Boolean(onStartWalkInConversion) &&
    (isAdmin || (isStaff && actor?.permissions?.convert_leads !== false));
  const canAssignLead = isAdmin
    ? true
    : isLeadManager
    ? settings.lead_manager_permissions?.assign_leads !== false &&
      actor?.permissions?.assign_leads !== false
    : actor?.permissions?.assign_leads !== false;
  const canArchiveLead = isAdmin || actor?.permissions?.archive_leads !== false;
  const canBulkWhatsApp = isAdmin || actor?.permissions?.bulk_whatsapp !== false;

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<
    LeadStatus | 'all' | 'pending_followup' | 'new_followup' | 'old_followup'
  >(initialViewMode === 'followups' ? 'new_followup' : 'all');
  const [onlyMyLeads, setOnlyMyLeads] = useState(initialViewMode === 'assigned');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [openMenuLeadId, setOpenMenuLeadId] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<'focus' | 'list'>(
    defaultDisplayMode ??
      (typeof window !== 'undefined' && window.innerWidth < 768 ? 'focus' : 'list')
  );
  const [focusIndex, setFocusIndex] = useState(0);
  const [showFiltersInFocus, setShowFiltersInFocus] = useState(false);
  const [slideAnim, setSlideAnim] = useState<'next' | 'prev' | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);

  // Post-Call Outcome Bottom Sheet (triggers automatically when user calls a customer)
  const [callOutcomeModal, setCallOutcomeModal] = useState<{
    lead: LeadRecord;
    selectedStatus: LeadStatus;
    assignedStaffId: string;
    note: string;
    followupDatetime: string;
    archiveAfter: boolean;
    saving: boolean;
    returnedFromDialer: boolean;
  } | null>(null);

  // Modals
  const [waModalState, setWaModalState] = useState<{
    open: boolean;
    leads: LeadRecord[];
    initialTag?: string;
  }>({ open: false, leads: [] });
  const [convertLead, setConvertLead] = useState<LeadRecord | null>(null);
  const [historyLead, setHistoryLead] = useState<LeadRecord | null>(null);
  const [noteModal, setNoteModal] = useState<{ lead: LeadRecord; text: string } | null>(null);
  const [followupModal, setFollowupModal] = useState<{
    lead: LeadRecord;
    datetime: string;
    note: string;
  } | null>(null);
  const [assignModal, setAssignModal] = useState<{
    lead: LeadRecord;
    staffId: string;
  } | null>(null);
  const [addLeadOpen, setAddLeadOpen] = useState(false);

  // Add Lead Form State (Single + Bulk)
  const [addLeadMode, setAddLeadMode] = useState<'single' | 'bulk'>('single');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newServiceId, setNewServiceId] = useState('');
  const [newLeadSource, setNewLeadSource] = useState('Walk-in Enquiry');
  const [newStatus, setNewStatus] = useState<LeadStatus>('New Lead');
  const [newAssignStaffId, setNewAssignStaffId] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [bulkRawText, setBulkRawText] = useState('');
  const [addingLead, setAddingLead] = useState(false);

  const parsedBulk = useMemo(() => parseBulkLeadLines(bulkRawText), [bulkRawText]);

  const activeLeads = useMemo(() => leads.filter((l) => !l.is_archived), [leads]);

  const getLeadApplicationName = useMemo(
    () => (l: LeadRecord): string => {
      const matchedSvc = l.service_id ? services.find((s) => s.id === l.service_id) : undefined;
      return matchedSvc?.name || l.service_name || l.category_name || 'Other Services';
    },
    [services]
  );

  // Dynamically derive particular applications (Passport, PAN Card, Udyam, Gazette, Shop Act, etc.) from DB services + leads
  const dynamicApplications = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) {
      if (s.is_active !== false && s.name) {
        map.set(s.name.toLowerCase(), s.name);
      }
    }
    for (const l of activeLeads) {
      const appName = getLeadApplicationName(l);
      if (appName && !map.has(appName.toLowerCase())) {
        map.set(appName.toLowerCase(), appName);
      }
    }
    return Array.from(map.values());
  }, [services, activeLeads, getLeadApplicationName]);

  const dynamicCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      if (c.is_active !== false && c.name) map.set(c.name.toLowerCase(), c.name);
    }
    return Array.from(map.values());
  }, [categories]);

  const assignableStaff = useMemo(
    () =>
      staffList
        .filter((s) => s.is_active !== false && ['staff', 'lead_manager'].includes(s.role ?? ''))
        .sort((a, b) => {
          if (a.role === b.role) return (a.full_name ?? '').localeCompare(b.full_name ?? '');
          return a.role === 'staff' ? -1 : 1;
        }),
    [staffList]
  );

  const staffOnlyAssignable = useMemo(
    () => assignableStaff.filter((s) => s.role === 'staff'),
    [assignableStaff]
  );

  const todayDateIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const isOldFollowupLead = useMemo(
    () => (l: LeadRecord): boolean => {
      if (l.status === 'New Lead' || l.status === 'Converted' || l.status === 'Not Interested') {
        return false;
      }
      if (l.status === 'Call Not Received') return true;
      if (l.next_followup_at && l.next_followup_at.slice(0, 10) < todayDateIso) return true;
      if (l.created_at.slice(0, 10) < todayDateIso) return true;
      return false;
    },
    [todayDateIso]
  );

  const isNewFollowupLead = useMemo(
    () => (l: LeadRecord): boolean => {
      if (l.status === 'New Lead' || l.status === 'Converted' || l.status === 'Not Interested') {
        return false;
      }
      return !isOldFollowupLead(l);
    },
    [isOldFollowupLead]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: 0,
      pending_followup: 0,
      new_followup: 0,
      old_followup: 0,
    };
    for (const st of ALL_LEAD_STATUSES) counts[st] = 0;

    for (const l of activeLeads) {
      if (onlyMyLeads && actor && l.assigned_staff_id !== actor.id) continue;
      if (
        selectedCategory !== 'all' &&
        getLeadApplicationName(l).toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        continue;
      }
      counts.all += 1;
      counts[l.status] = (counts[l.status] ?? 0) + 1;
      if (isNewFollowupLead(l)) counts.new_followup += 1;
      if (isOldFollowupLead(l)) counts.old_followup += 1;
      if (
        (l.status === 'Follow-up Required' || Boolean(l.next_followup_at)) &&
        l.status !== 'Converted' &&
        l.status !== 'Not Interested'
      ) {
        counts.pending_followup += 1;
      }
    }
    return counts;
  }, [
    activeLeads,
    onlyMyLeads,
    actor,
    selectedCategory,
    getLeadApplicationName,
    isNewFollowupLead,
    isOldFollowupLead,
  ]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeLeads.filter((l) => {
      if (onlyMyLeads && actor && l.assigned_staff_id !== actor.id) return false;
      if (
        selectedCategory !== 'all' &&
        getLeadApplicationName(l).toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }
      if (statusFilter === 'new_followup') {
        if (!isNewFollowupLead(l)) return false;
      } else if (statusFilter === 'old_followup') {
        if (!isOldFollowupLead(l)) return false;
      } else if (statusFilter === 'pending_followup') {
        const isPending =
          (l.status === 'Follow-up Required' || Boolean(l.next_followup_at)) &&
          l.status !== 'Converted' &&
          l.status !== 'Not Interested';
        if (!isPending) return false;
      } else if (statusFilter !== 'all' && l.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          l.customer_name,
          l.mobile_number,
          l.normalized_mobile,
          l.lead_code,
          l.category_name,
          l.service_name,
          getLeadApplicationName(l),
          l.assigned_staff_name,
          l.lead_source,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeLeads,
    onlyMyLeads,
    actor,
    selectedCategory,
    statusFilter,
    searchQuery,
    getLeadApplicationName,
    isNewFollowupLead,
    isOldFollowupLead,
  ]);

  // Group leads by particular application dynamically so every application has its own section
  const groupedByCategory = useMemo(() => {
    const groups = new Map<string, LeadRecord[]>();
    if (selectedCategory === 'all') {
      for (const appName of dynamicApplications) groups.set(appName, []);
    }
    for (const l of filteredLeads) {
      const key = getLeadApplicationName(l);
      const arr = groups.get(key) ?? [];
      arr.push(l);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).filter(([, items]) => items.length > 0);
  }, [filteredLeads, dynamicApplications, selectedCategory, getLeadApplicationName]);

  const toggleSelectLead = (id: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedLeadObjects = useMemo(
    () => activeLeads.filter((l) => selectedLeadIds.includes(l.id)),
    [activeLeads, selectedLeadIds]
  );

  const selectedNotInterestedIds = useMemo(
    () =>
      selectedLeadObjects
        .filter((l) => l.status === 'Not Interested')
        .map((l) => l.id),
    [selectedLeadObjects]
  );

  const handleSelectAllNotInterested = () => {
    const ids = filteredLeads.filter((l) => l.status === 'Not Interested').map((l) => l.id);
    setSelectedLeadIds(ids);
  };

  useEffect(() => {
    setFocusIndex((prev) => {
      if (filteredLeads.length === 0) return 0;
      return Math.min(prev, filteredLeads.length - 1);
    });
  }, [filteredLeads.length]);

  useEffect(() => {
    const handleReturnFromDialer = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setCallOutcomeModal((prev) =>
        prev && !prev.returnedFromDialer ? { ...prev, returnedFromDialer: true } : prev
      );
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleReturnFromDialer);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleReturnFromDialer);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleReturnFromDialer);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleReturnFromDialer);
      }
    };
  }, []);

  const stepFocusLead = (dir: 'next' | 'prev') => {
    if (filteredLeads.length <= 1) return;
    setSlideAnim(dir);
    setOpenMenuLeadId(null);
    setFocusIndex((prev) => {
      if (dir === 'next') return (prev + 1) % filteredLeads.length;
      return (prev - 1 + filteredLeads.length) % filteredLeads.length;
    });
    window.setTimeout(() => setSlideAnim(null), 220);
  };

  const handleCardTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleCardTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === 'number') {
      const diff = touchStartXRef.current - endX;
      if (diff > 55) stepFocusLead('next');
      else if (diff < -55) stepFocusLead('prev');
    }
    touchStartXRef.current = null;
  };

  const handleCallNow = async (lead: LeadRecord) => {
    setErrorMsg(null);
    const defaultFollowup = toLocalDateTimeInput(new Date(Date.now() + 86_400_000));
    setCallOutcomeModal({
      lead,
      selectedStatus:
        lead.status === 'New Lead' || lead.status === 'Follow-up Required'
          ? 'Interested'
          : lead.status,
      assignedStaffId: lead.assigned_staff_id || '',
      note: '',
      followupDatetime: defaultFollowup,
      archiveAfter: false,
      saving: false,
      returnedFromDialer: false,
    });

    if (typeof window !== 'undefined') {
      const a = document.createElement('a');
      a.href = `tel:+91${lead.normalized_mobile}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    const res = await logLeadCallAction(accessToken, isDemoMode, actor, lead.id);
    if (res.data?.lead) {
      onLeadUpdated(res.data.lead);
      onActivityOrLogAdded();
    }
  };

  const handleSaveCallOutcome = async (openWhatsAppAfter = false) => {
    if (!callOutcomeModal) return;
    const { lead, selectedStatus, assignedStaffId, note, followupDatetime, archiveAfter } =
      callOutcomeModal;
    setCallOutcomeModal((prev) => (prev ? { ...prev, saving: true } : null));
    setErrorMsg(null);

    let latestLead = lead;

    if (selectedStatus !== lead.status) {
      const statusRes = await updateLeadStatusAction(
        accessToken,
        isDemoMode,
        actor,
        lead.id,
        selectedStatus
      );
      if (statusRes.error || !statusRes.data?.lead) {
        setErrorMsg(statusRes.error ?? 'Could not update call outcome.');
        setCallOutcomeModal((prev) => (prev ? { ...prev, saving: false } : null));
        return;
      }
      latestLead = statusRes.data.lead;
    }

    if (canAssignLead && assignedStaffId !== (lead.assigned_staff_id || '')) {
      const assignRes = await assignLeadAction(
        accessToken,
        isDemoMode,
        actor,
        lead.id,
        assignedStaffId || null,
        'staff',
        staffList
      );
      if (assignRes.error) {
        setErrorMsg(assignRes.error);
        setCallOutcomeModal((prev) => (prev ? { ...prev, saving: false } : null));
        return;
      }
      if (assignRes.data?.lead) latestLead = assignRes.data.lead;
    }

    if (note.trim()) {
      const noteRes = await addLeadNoteAction(
        accessToken,
        isDemoMode,
        actor,
        lead.id,
        note.trim()
      );
      if (noteRes.data?.lead) latestLead = noteRes.data.lead;
    }

    if (
      ['Follow-up Required', 'Call Not Received', 'Will Think Later'].includes(selectedStatus) &&
      followupDatetime
    ) {
      const fuRes = await scheduleLeadFollowupAction(
        accessToken,
        isDemoMode,
        actor,
        lead.id,
        followupDatetime,
        note.trim() || `Callback after ${selectedStatus}`
      );
      if (fuRes.data?.lead) latestLead = fuRes.data.lead;
    }

    onLeadUpdated(latestLead);

    if (selectedStatus === 'Not Interested' && archiveAfter && canArchiveLead) {
      await archiveNotInterestedLeadsAction(accessToken, isDemoMode, actor, [lead.id]);
      await onRefresh();
    } else {
      onActivityOrLogAdded();
    }

    setCallOutcomeModal(null);
    const assignedSuffix = latestLead.assigned_staff_name
      ? ` · ${tr('Assigned:', 'स्टाफ:')} ${latestLead.assigned_staff_name}`
      : '';
    setToastMsg(
      tr(
        `Saved: ${latestLead.customer_name || latestLead.mobile_number} (${selectedStatus})${assignedSuffix}`,
        `जतन केले: ${latestLead.customer_name || latestLead.mobile_number} (${selectedStatus})${assignedSuffix}`
      )
    );

    if (openWhatsAppAfter) {
      setWaModalState({
        open: true,
        leads: [latestLead],
        initialTag:
          selectedStatus === 'Call Not Received'
            ? 'call_not_received'
            : selectedStatus === 'Interested'
            ? 'interested'
            : 'document_checklist',
      });
    } else if (displayMode === 'focus' && filteredLeads.length > 1) {
      stepFocusLead('next');
    }
  };

  const handleGenerateLeadId = async (lead: LeadRecord) => {
    setBusyLeadId(lead.id);
    setErrorMsg(null);
    const res = await generateLeadIdAction(accessToken, isDemoMode, actor, lead.id);
    setBusyLeadId(null);
    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not create Lead ID.');
      return;
    }
    onLeadUpdated(res.data.lead);
    onActivityOrLogAdded();
    setToastMsg(tr(`Lead ID ${res.data.lead_code} generated permanently.`, `Lead ID ${res.data.lead_code} तयार झाले.`));
  };

  const handleChangeStatus = async (lead: LeadRecord, nextStatus: LeadStatus) => {
    setBusyLeadId(lead.id);
    setErrorMsg(null);
    const res = await updateLeadStatusAction(accessToken, isDemoMode, actor, lead.id, nextStatus);
    setBusyLeadId(null);
    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not update lead status.');
      return;
    }
    onLeadUpdated(res.data.lead);
    onActivityOrLogAdded();
  };

  const handleArchiveNotInterested = async (leadIds: string[]) => {
    if (leadIds.length === 0) return;
    setErrorMsg(null);
    const res = await archiveNotInterestedLeadsAction(accessToken, isDemoMode, actor, leadIds);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setSelectedLeadIds((prev) => prev.filter((id) => !leadIds.includes(id)));
    setToastMsg(
      tr(
        `${res.data?.archived_count ?? leadIds.length} Not Interested lead(s) archived cleanly.`,
        `${res.data?.archived_count ?? leadIds.length} लीड आर्काइव्ह केले.`
      )
    );
    await onRefresh();
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteModal || !noteModal.text.trim()) return;
    setBusyLeadId(noteModal.lead.id);
    const res = await addLeadNoteAction(
      accessToken,
      isDemoMode,
      actor,
      noteModal.lead.id,
      noteModal.text
    );
    setBusyLeadId(null);
    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not save note.');
      return;
    }
    onLeadUpdated(res.data.lead);
    onActivityOrLogAdded();
    setNoteModal(null);
  };

  const handleSaveFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followupModal || !followupModal.datetime) return;
    setBusyLeadId(followupModal.lead.id);
    const res = await scheduleLeadFollowupAction(
      accessToken,
      isDemoMode,
      actor,
      followupModal.lead.id,
      followupModal.datetime,
      followupModal.note
    );
    setBusyLeadId(null);
    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not schedule follow-up.');
      return;
    }
    onLeadUpdated(res.data.lead);
    onActivityOrLogAdded();
    setFollowupModal(null);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal) return;
    setBusyLeadId(assignModal.lead.id);
    const res = await assignLeadAction(
      accessToken,
      isDemoMode,
      actor,
      assignModal.lead.id,
      assignModal.staffId || null,
      'staff',
      staffList
    );
    setBusyLeadId(null);
    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not assign lead.');
      return;
    }
    onLeadUpdated(res.data.lead);
    onActivityOrLogAdded();
    setAssignModal(null);
  };

  const handleCreateManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const selectedSvc = services.find((s) => s.id === newServiceId);
    const resolvedCategoryName =
      selectedSvc?.category_name ||
      categories.find((c) => c.id === selectedSvc?.category_id)?.name ||
      newCategoryName ||
      dynamicCategories[0] ||
      'Other Services';
    const catName = resolvedCategoryName;
    const targetCategoryId =
      selectedSvc?.category_id ?? categories.find((c) => c.name === catName)?.id ?? null;
    const targetStaffId =
      canAssignLead && newAssignStaffId
        ? newAssignStaffId
        : actor?.role === 'staff'
        ? actor.id
        : null;

    if (addLeadMode === 'bulk') {
      if (parsedBulk.valid.length === 0) {
        setErrorMsg(
          tr(
            'Enter at least one valid 10-digit mobile number.',
            'किमान एक वैध १० अंकी मोबाइल क्रमांक टाका.'
          )
        );
        return;
      }

      setAddingLead(true);
      let createdCount = 0;
      let mergedCount = 0;
      let failedCount = 0;

      for (const entry of parsedBulk.valid) {
        const res = await createLeadAction(accessToken, isDemoMode, actor, {
          customer_name: entry.customerName,
          mobile_number: entry.mobile,
          category_id: targetCategoryId,
          category_name: catName,
          service_id: selectedSvc?.id ?? null,
          service_name: selectedSvc?.name ?? null,
          required_documents_snapshot: extractRequiredDocumentLabels(
            selectedSvc?.required_documents
          ),
          lead_source: newLeadSource,
          status: newStatus,
          notes: newNotes.trim() || null,
          assigned_staff_id: targetStaffId,
        });
        if (res.error || !res.data?.lead) {
          failedCount += 1;
        } else {
          if (res.data.merged_existing) mergedCount += 1;
          else createdCount += 1;
          onLeadCreated(res.data.lead);
        }
      }

      setAddingLead(false);
      onActivityOrLogAdded();
      await onRefresh();
      setAddLeadOpen(false);
      setBulkRawText('');
      setNewNotes('');
      setToastMsg(
        tr(
          `Bulk leads saved: ${createdCount} added${mergedCount ? `, ${mergedCount} merged` : ''}${failedCount ? `, ${failedCount} failed` : ''}.`,
          `एकत्र लीड जतन केले: ${createdCount} नवीन${mergedCount ? `, ${mergedCount} अपडेट` : ''}.`
        )
      );
      return;
    }

    setAddingLead(true);
    const res = await createLeadAction(accessToken, isDemoMode, actor, {
      customer_name: newCustomerName.trim() || null,
      mobile_number: newMobile,
      category_id: targetCategoryId,
      category_name: catName,
      service_id: selectedSvc?.id ?? null,
      service_name: selectedSvc?.name ?? null,
      required_documents_snapshot: extractRequiredDocumentLabels(selectedSvc?.required_documents),
      lead_source: newLeadSource,
      status: newStatus,
      notes: newNotes.trim() || null,
      assigned_staff_id: targetStaffId,
    });
    setAddingLead(false);

    if (res.error || !res.data?.lead) {
      setErrorMsg(res.error ?? 'Could not create lead.');
      return;
    }

    onLeadCreated(res.data.lead);
    onActivityOrLogAdded();
    setAddLeadOpen(false);
    setNewCustomerName('');
    setNewMobile('');
    setNewNotes('');
    setToastMsg(
      res.data.merged_existing
        ? tr('Active lead already existed for this mobile & category — updated follow-up.', 'या मोबाइलसाठी आधीच लीड होते — फॉलो-अप अद्ययावत केले.')
        : tr('New lead added to Lead Management.', 'नवीन लीड यशस्वीरित्या जोडले.')
    );
  };

  const historyActivities = useMemo(
    () =>
      historyLead
        ? activities.filter((a) => a.lead_id === historyLead.id)
        : [],
    [activities, historyLead]
  );

  const historyWaLogs = useMemo(
    () =>
      historyLead
        ? whatsappLogs.filter((w) => w.lead_id === historyLead.id)
        : [],
    [whatsappLogs, historyLead]
  );

  return (
    <div className="space-y-4">
      {/* Clean Unified Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#0B1E3D]">
                {tr('Leads & Calling', 'लीड्स व कॉलिंग')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums">
                {filteredLeads.length} {tr('leads', 'लीड्स')}
                {selectedCategory !== 'all' ? ` · ${selectedCategory}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Focus Call vs List Toggle */}
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDisplayMode('focus')}
                className={`h-8 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  displayMode === 'focus'
                    ? 'bg-white text-[#0B1E3D] shadow-xs font-bold'
                    : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 text-[#F97316]" />
                <span>{tr('1-by-1 Call', 'एक-एक कॉल')}</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('list')}
                className={`h-8 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  displayMode === 'list'
                    ? 'bg-white text-[#0B1E3D] shadow-xs font-bold'
                    : 'text-slate-600'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>{tr('List', 'यादी')}</span>
              </button>
            </div>

            {displayMode === 'focus' && (
              <button
                type="button"
                onClick={() => setShowFiltersInFocus((v) => !v)}
                className={`h-9 rounded-xl border px-2.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer relative ${
                  showFiltersInFocus
                    ? 'bg-[#0B1E3D] text-white border-[#0B1E3D]'
                    : 'bg-white text-[#0B1E3D] border-slate-200'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr('Filter', 'फिल्टर')}</span>
                {(selectedCategory !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== '') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />
                )}
              </button>
            )}

            {isStaff && (
              <div className="hidden sm:inline-flex items-center rounded-xl bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setOnlyMyLeads(true)}
                  className={`h-8 px-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    onlyMyLeads ? 'bg-white text-[#0B1E3D] shadow-xs font-bold' : 'text-slate-600'
                  }`}
                >
                  {tr('My Leads', 'माझे लीड्स')}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyMyLeads(false)}
                  className={`h-8 px-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    !onlyMyLeads ? 'bg-white text-[#0B1E3D] shadow-xs font-bold' : 'text-slate-600'
                  }`}
                >
                  {tr('All Desk', 'सर्व')}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const firstActiveSvc = services.find((s) => s.is_active !== false);
                setNewServiceId(firstActiveSvc?.id || '');
                setNewCategoryName(firstActiveSvc?.category_name || dynamicCategories[0] || '');
                setAddLeadOpen(true);
              }}
              className="h-9 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-3 sm:px-4 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('Add', 'नवीन')}</span>
            </button>
          </div>
        </div>

        {(displayMode === 'list' || showFiltersInFocus) && (
          <>
            {isStaff && (
              <div className="sm:hidden inline-flex w-full items-center rounded-xl bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setOnlyMyLeads(true)}
                  className={`flex-1 h-8 rounded-lg transition-colors cursor-pointer ${
                    onlyMyLeads ? 'bg-white text-[#0B1E3D] shadow-xs font-bold' : 'text-slate-600'
                  }`}
                >
                  {tr('My Leads', 'माझे लीड्स')}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyMyLeads(false)}
                  className={`flex-1 h-8 rounded-lg transition-colors cursor-pointer ${
                    !onlyMyLeads ? 'bg-white text-[#0B1E3D] shadow-xs font-bold' : 'text-slate-600'
                  }`}
                >
                  {tr('All Desk', 'सर्व')}
                </button>
              </div>
            )}
            {/* Organized 3-Part Filter Row: 1) All Applications, 2) Search Box, 3) Follow-up Category */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-1 items-center">
              <div className="md:col-span-4">
                <select
                  aria-label={tr('Filter by Application', 'अर्ज निवडा')}
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0B1E3D] cursor-pointer focus:outline-none focus:border-[#F97316]"
                >
                  <option value="all">
                    {tr('All Applications', 'सर्व अर्ज')} ({activeLeads.length})
                  </option>
                  {dynamicApplications.map((appName) => {
                    const count = activeLeads.filter(
                      (l) => getLeadApplicationName(l).toLowerCase() === appName.toLowerCase()
                    ).length;
                    return (
                      <option key={appName} value={appName}>
                        {appName} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('Search name, mobile or Lead ID...', 'नाव, मोबाइल किंवा Lead ID शोधा...')}
                  className="w-full h-10 rounded-xl border border-slate-200 pl-9 pr-3 text-xs text-[#0B1E3D] focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div className="md:col-span-4">
                <select
                  aria-label={tr('Follow-up Category', 'फॉलो-अप प्रकार')}
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as
                        | LeadStatus
                        | 'all'
                        | 'pending_followup'
                        | 'new_followup'
                        | 'old_followup'
                    )
                  }
                  className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0B1E3D] cursor-pointer focus:outline-none focus:border-[#F97316]"
                >
                  <option value="all">
                    {tr('Follow-up Category: All', 'सर्व फॉलो-अप')} ({statusCounts.all})
                  </option>
                  <option value="New Lead">
                    {tr('New Lead', 'नवीन लीड')} ({statusCounts['New Lead'] ?? 0})
                  </option>
                  <option value="new_followup">
                    {tr('New Follow-up', 'नवीन फॉलो-अप')} ({statusCounts.new_followup ?? 0})
                  </option>
                  <option value="old_followup">
                    {tr('Old Follow-up', 'जुना फॉलो-अप')} ({statusCounts.old_followup ?? 0})
                  </option>
                  <option value="Not Interested">
                    {tr('Not Interested', 'स्वारस्य नाही')} ({statusCounts['Not Interested'] ?? 0})
                  </option>
                  <option disabled>──────────</option>
                  {ALL_LEAD_STATUSES.filter(
                    (st) => st !== 'New Lead' && st !== 'Not Interested'
                  ).map((st) => (
                    <option key={st} value={st}>
                      {st} ({statusCounts[st] ?? 0})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {((canBulkWhatsApp && selectedLeadObjects.length > 0) ||
              (canArchiveLead && statusFilter === 'Not Interested' && filteredLeads.length > 0) ||
              (canArchiveLead && selectedNotInterestedIds.length > 0)) && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {canBulkWhatsApp && selectedLeadObjects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setWaModalState({ open: true, leads: selectedLeadObjects })}
                    className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>WhatsApp ({selectedLeadObjects.length})</span>
                  </button>
                )}

                {canArchiveLead && statusFilter === 'Not Interested' && filteredLeads.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllNotInterested}
                    className="h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B1E3D] px-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {tr('Select All', 'सर्व निवडा')}
                  </button>
                )}

                {canArchiveLead && selectedNotInterestedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleArchiveNotInterested(selectedNotInterestedIds)}
                    className="h-9 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{tr(`Archive (${selectedNotInterestedIds.length})`, `आर्काइव्ह (${selectedNotInterestedIds.length})`)}</span>
                  </button>
                )}
              </div>
            )}

            {/* Centralized Follow-up Category Tabs */}
            <div className="flex justify-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-1.5 bg-slate-100/90 rounded-xl">
                {[
                  { id: 'all' as const, label: tr('All', 'सर्व'), count: statusCounts.all },
                  {
                    id: 'New Lead' as const,
                    label: tr('New Lead', 'नवीन लीड'),
                    count: statusCounts['New Lead'] ?? 0,
                  },
                  {
                    id: 'new_followup' as const,
                    label: tr('New Follow-up', 'नवीन फॉलो-अप'),
                    count: statusCounts.new_followup ?? 0,
                  },
                  {
                    id: 'old_followup' as const,
                    label: tr('Old Follow-up', 'जुना फॉलो-अप'),
                    count: statusCounts.old_followup ?? 0,
                  },
                  {
                    id: 'Not Interested' as const,
                    label: tr('Not Interested', 'स्वारस्य नाही'),
                    count: statusCounts['Not Interested'] ?? 0,
                  },
                ].map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-white text-[#0B1E3D] shadow-xs font-bold'
                          : 'text-slate-600 hover:text-[#0B1E3D]'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {toastMsg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </span>
          <button type="button" onClick={() => setToastMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ONE-BY-ONE FOCUS CALL MODE (Default on Mobile / Lead Manager — Swipeable Single Lead Card) */}
      {displayMode === 'focus' ? (
        filteredLeads.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
            {tr(
              'No leads found for this filter. Try changing the status or add a new lead.',
              'या फिल्टरनुसार कोणतेही लीड आढळले नाही.'
            )}
          </div>
        ) : (() => {
          const lead = filteredLeads[Math.min(focusIndex, filteredLeads.length - 1)];
          const isBusy = busyLeadId === lead.id;
          const docCount = extractRequiredDocumentLabels(lead.required_documents_snapshot).length;
          const progressPct = Math.round(((focusIndex + 1) / filteredLeads.length) * 100);

          return (
            <div className="max-w-xl mx-auto space-y-3">
              {/* Top Progress & Swipe Hint */}
              <div className="flex items-center justify-between px-1 text-xs text-slate-500 tabular-nums">
                <span className="font-bold text-[#0B1E3D]">
                  {tr('Lead', 'लीड')} {focusIndex + 1} / {filteredLeads.length}
                </span>
                <span>{tr('Swipe card or tap Next', 'पुढील लीडसाठी स्लाईड किंवा Next दाबा')}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#F97316] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Single Focused Lead Card */}
              <article
                onTouchStart={handleCardTouchStart}
                onTouchEnd={handleCardTouchEnd}
                className={`rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5 transition-all duration-200 ${
                  slideAnim === 'next'
                    ? '-translate-x-2 opacity-90'
                    : slideAnim === 'prev'
                    ? 'translate-x-2 opacity-90'
                    : 'translate-x-0 opacity-100'
                }`}
              >
                {/* Application + Status Row */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#EA580C]">
                    {getLeadApplicationName(lead)} · {lead.lead_source}
                  </span>
                  <select
                    aria-label="Change lead status"
                    disabled={isBusy || lead.status === 'Converted'}
                    value={lead.status}
                    onChange={(e) => void handleChangeStatus(lead, e.target.value as LeadStatus)}
                    className={`h-8 rounded-xl border px-2.5 text-xs font-bold cursor-pointer ${
                      STATUS_STYLE[lead.status]
                    }`}
                  >
                    {ALL_LEAD_STATUSES.map((st) => (
                      <option
                        key={st}
                        value={st}
                        disabled={st === 'Converted' && !isAdmin && !lead.converted_application_id}
                      >
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Big Scannable Customer Identity */}
                <div className="space-y-1">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-[#0B1E3D] leading-tight">
                    {lead.customer_name || tr('Enquiry Customer', 'चौकशी ग्राहक')}
                  </h3>
                  <p className="text-base font-mono font-bold text-slate-700 tabular-nums">
                    {lead.mobile_number}
                  </p>
                </div>

                {/* Clean Info Block */}
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5 space-y-1.5 text-xs text-slate-600 tabular-nums">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {tr('Staff:', 'स्टाफ:')}{' '}
                      <strong className="text-[#0B1E3D]">
                        {lead.assigned_staff_name || tr('Unassigned', 'नेमलेले नाही')}
                      </strong>
                    </span>
                    {lead.lead_code ? (
                      <span className="font-mono font-bold text-[#0B1E3D]">{lead.lead_code}</span>
                    ) : (
                      <span className="text-slate-400">{tr('No Lead ID', 'Lead ID नाही')}</span>
                    )}
                  </div>

                  {lead.next_followup_at && (
                    <p className="text-[#EA580C] font-semibold">
                      {tr('Next Follow-up:', 'पुढील फॉलो-अप:')}{' '}
                      {new Date(lead.next_followup_at).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  )}

                  {lead.last_call_at && (
                    <p>
                      {tr('Last Call:', 'शेवटचा कॉल:')}{' '}
                      {new Date(lead.last_call_at).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  )}

                  {docCount > 0 && (
                    <p>
                      {tr('Documents Checklist:', 'कागदपत्रे यादी:')}{' '}
                      <strong className="text-[#0B1E3D]">{docCount}</strong>
                    </p>
                  )}

                  {lead.notes_summary && (
                    <p className="pt-1 text-slate-700 border-t border-slate-200/80 whitespace-pre-line">
                      “{lead.notes_summary}”
                    </p>
                  )}
                </div>

                {/* Hero Call Button (Thumb-Friendly Primary CTA) */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCallNow(lead)}
                    className="w-full min-h-[52px] rounded-2xl bg-[#0B1E3D] hover:bg-slate-800 active:scale-[0.99] text-white px-5 text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-transform cursor-pointer"
                  >
                    <PhoneCall className="w-5 h-5 text-[#F97316]" />
                    <span>{tr('Call Now', 'आता कॉल करा')} · {lead.normalized_mobile}</span>
                  </button>

                  {/* Clean 3-Button Row Below Call: History, Assign, WhatsApp */}
                  <div className={`grid gap-2 ${canAssignLead ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    <button
                      type="button"
                      onClick={() => setHistoryLead(lead)}
                      className="min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B1E3D] px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <History className="w-4 h-4 text-slate-600" />
                      <span>{tr('History', 'इतिहास')}</span>
                    </button>

                    {canAssignLead && (
                      <button
                        type="button"
                        onClick={() =>
                          setAssignModal({ lead, staffId: lead.assigned_staff_id || '' })
                        }
                        className="min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B1E3D] px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4 text-[#0B1E3D]" />
                        <span>{tr('Assign', 'नेमा')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setWaModalState({
                          open: true,
                          leads: [lead],
                          initialTag: 'document_checklist',
                        })
                      }
                      className="min-h-[44px] rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </button>
                  </div>

                  {/* Contextual Actions Row (Shown only when applicable) */}
                  {((canCreateLeadId && !lead.lead_code) ||
                    (canConvertLead && lead.status !== 'Converted') ||
                    (canArchiveLead && lead.status === 'Not Interested')) && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {canCreateLeadId && !lead.lead_code && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleGenerateLeadId(lead)}
                          className="min-h-[38px] rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 px-3 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>{tr('Create Lead ID', 'Lead ID')}</span>
                        </button>
                      )}
                      {canConvertLead && lead.status !== 'Converted' && (
                        <button
                          type="button"
                          onClick={() => setConvertLead(lead)}
                          className="min-h-[38px] rounded-xl bg-[#F97316] text-white px-3.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>{tr('Convert', 'अर्ज करा')}</span>
                        </button>
                      )}
                      {canArchiveLead && lead.status === 'Not Interested' && (
                        <button
                          type="button"
                          onClick={() => void handleArchiveNotInterested([lead.id])}
                          className="min-h-[38px] rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>{tr('Archive', 'आर्काइव्ह')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>

              {/* Thumb-Zone Slide Navigation Bar */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={filteredLeads.length <= 1}
                  onClick={() => stepFocusLead('prev')}
                  className="min-h-[48px] rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1E3D] px-4 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{tr('Previous', 'मागील')}</span>
                </button>
                <button
                  type="button"
                  disabled={filteredLeads.length <= 1}
                  onClick={() => stepFocusLead('next')}
                  className="min-h-[48px] rounded-2xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-40"
                >
                  <span>{tr('Next Lead', 'पुढील लीड')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })()
      ) : groupedByCategory.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
          {tr(
            'No leads found for this filter. Try changing the status or add a new lead.',
            'या फिल्टरनुसार कोणतेही लीड आढळले नाही.'
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByCategory.map(([catName, catLeads]) => (
            <section
              key={catName}
              className="rounded-xl bg-white border border-slate-200"
            >
              <header className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-2 rounded-t-xl">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1E3D]">
                  {catName}
                </h3>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {catLeads.length} {tr('leads', 'लीड्स')}
                </span>
              </header>

              <div className="divide-y divide-slate-100">
                {catLeads.map((lead) => {
                  const isSelected = selectedLeadIds.includes(lead.id);
                  const isBusy = busyLeadId === lead.id;
                  const menuOpen = openMenuLeadId === lead.id;

                  return (
                    <article key={lead.id} className="p-4 space-y-2.5 hover:bg-slate-50/40">
                      {/* Header Row: Identity + Status Dropdown */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectLead(lead.id)}
                            aria-label={`Select ${lead.customer_name || lead.mobile_number}`}
                            className="mt-1 rounded border-slate-300 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                              <h4 className="text-sm font-bold text-[#0B1E3D]">
                                {lead.customer_name || tr('Customer Enquiry', 'चौकशी ग्राहक')}
                              </h4>
                              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                                {lead.mobile_number}
                              </span>
                              {lead.lead_code && (
                                <span className="text-xs font-mono font-bold text-[#0B1E3D]">
                                  {lead.lead_code}
                                </span>
                              )}
                            </div>

                            {/* Single Clean Unboxed Metadata Line */}
                            <p className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                              <span className="font-medium text-slate-700">
                                {lead.service_name || lead.category_name}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {lead.assigned_staff_name || tr('Unassigned', 'नेमलेले नाही')}
                              </span>
                              {lead.next_followup_at && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#EA580C] font-semibold">
                                    {tr('Follow-up:', 'फॉलो-अप:')}{' '}
                                    {new Date(lead.next_followup_at).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </>
                              )}
                              {lead.converted_application_id && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 font-semibold">
                                    App #{lead.converted_application_id}
                                  </span>
                                </>
                              )}
                            </p>

                            {lead.notes_summary && (
                              <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                                “{lead.notes_summary}”
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Inline Status Selector (Serves as status badge + switcher) */}
                        <div className="shrink-0 flex items-center gap-2">
                          <select
                            aria-label="Change lead status"
                            disabled={isBusy || lead.status === 'Converted'}
                            value={lead.status}
                            onChange={(e) =>
                              void handleChangeStatus(lead, e.target.value as LeadStatus)
                            }
                            className={`h-8 rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${
                              STATUS_STYLE[lead.status]
                            }`}
                          >
                            {ALL_LEAD_STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                disabled={
                                  st === 'Converted' && !isAdmin && !lead.converted_application_id
                                }
                              >
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Simplified Action Row: Everyday Buttons Left + 1 Focal CTA Right */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                        <div className="flex flex-wrap items-center gap-1.5 relative">
                          <button
                            type="button"
                            onClick={() => void handleCallNow(lead)}
                            className="h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1E3D] px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-[#F97316]" />
                            <span>{tr('Call', 'कॉल')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setWaModalState({
                                open: true,
                                leads: [lead],
                                initialTag: 'document_checklist',
                              })
                            }
                            className="h-8 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setFollowupModal({
                                lead,
                                datetime: toLocalDateTimeInput(new Date(Date.now() + 86_400_000)),
                                note: '',
                              })
                            }
                            className="h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1E3D] px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
                            <span>{tr('Follow-up', 'फॉलो-अप')}</span>
                          </button>

                          {/* Compact More Actions Menu */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuLeadId(menuOpen ? null : lead.id)
                              }
                              className="h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-2.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                              <span>{tr('More', 'इतर')}</span>
                              <ChevronDown className="w-3 h-3" />
                            </button>

                            {menuOpen && (
                              <div className="absolute left-0 top-9 z-20 w-52 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuLeadId(null);
                                    setWaModalState({
                                      open: true,
                                      leads: [lead],
                                      initialTag: 'followup_reminder',
                                    });
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-[#0B1E3D] font-medium cursor-pointer"
                                >
                                  <MessageSquareText className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>{tr('Select Message Template', 'संदेश नमुना निवडा')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuLeadId(null);
                                    setNoteModal({ lead, text: '' });
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-[#0B1E3D] font-medium cursor-pointer"
                                >
                                  <StickyNote className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{tr('Add Call Note', 'कॉल टीप जोडा')}</span>
                                </button>

                                {canAssignLead && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuLeadId(null);
                                      setAssignModal({
                                        lead,
                                        staffId: lead.assigned_staff_id || '',
                                      });
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-[#0B1E3D] font-medium cursor-pointer"
                                  >
                                    <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                                    <span>{tr('Assign Staff', 'स्टाफ नेमा')}</span>
                                  </button>
                                )}

                                {canCreateLeadId && !lead.lead_code && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setOpenMenuLeadId(null);
                                      void handleGenerateLeadId(lead);
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-indigo-700 font-semibold cursor-pointer"
                                  >
                                    <BadgeCheck className="w-3.5 h-3.5" />
                                    <span>{tr('Create Lead ID', 'Lead ID तयार करा')}</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuLeadId(null);
                                    setHistoryLead(lead);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-[#0B1E3D] font-medium cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{tr('Activity & WhatsApp Log', 'इतिहास पहा')}</span>
                                </button>

                                {canArchiveLead && lead.status === 'Not Interested' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuLeadId(null);
                                      void handleArchiveNotInterested([lead.id]);
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-red-50 flex items-center gap-2 text-red-700 font-semibold cursor-pointer"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                    <span>{tr('Archive Lead', 'आर्काइव्ह करा')}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right Focal Action */}
                        <div className="flex items-center gap-2">
                          {canArchiveLead && lead.status === 'Not Interested' ? (
                            <button
                              type="button"
                              onClick={() => void handleArchiveNotInterested([lead.id])}
                              className="h-8 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 px-3 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>{tr('Archive', 'आर्काइव्ह')}</span>
                            </button>
                          ) : (
                            <>
                              {canCreateLeadId && !lead.lead_code && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleGenerateLeadId(lead)}
                                  className="h-8 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-800 px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <BadgeCheck className="w-3.5 h-3.5" />
                                  )}
                                  <span>{tr('Create Lead ID', 'Lead ID')}</span>
                                </button>
                              )}

                              {canConvertLead && lead.status !== 'Converted' && (
                                <button
                                  type="button"
                                  onClick={() => setConvertLead(lead)}
                                  className="h-8 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <FilePlus2 className="w-3.5 h-3.5" />
                                  <span>{tr('Convert', 'अर्ज करा')}</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* WhatsApp Single / Bulk Queue Modal */}
      <LeadWhatsAppModal
        open={waModalState.open}
        leads={waModalState.leads}
        templates={templates}
        recentLogs={whatsappLogs}
        settings={settings}
        actor={actor}
        accessToken={accessToken}
        isDemoMode={isDemoMode}
        initialTag={waModalState.initialTag}
        onClose={() => setWaModalState({ open: false, leads: [] })}
        onLogRecorded={() => {
          onActivityOrLogAdded();
        }}
      />

      {/* Convert to Application Modal */}
      <LeadConvertModal
        open={Boolean(convertLead)}
        lead={convertLead}
        staffList={staffList}
        customers={customers}
        actor={actor}
        accessToken={accessToken}
        isDemoMode={isDemoMode}
        onClose={() => setConvertLead(null)}
        onLeadUpdated={(upd) => {
          setConvertLead(upd);
          onLeadUpdated(upd);
        }}
        onProceedToApplication={(readyLead) => {
          setConvertLead(null);
          onStartWalkInConversion?.(readyLead);
        }}
      />

      {/* Add Note Modal */}
      {noteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNote}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Add Call / Customer Note', 'कॉल / ग्राहक टीप जोडा')}
              </h3>
              <button type="button" onClick={() => setNoteModal(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <textarea
              rows={4}
              required
              value={noteModal.text}
              onChange={(e) => setNoteModal({ ...noteModal, text: e.target.value })}
              placeholder={tr('Record conversation details...', 'संभाषणाचा तपशील लिहा...')}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs text-[#0B1E3D]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="min-h-[38px] rounded-xl bg-slate-100 px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Cancel', 'रद्द करा')}
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-xl bg-[#F97316] text-white px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Save Note', 'टीप जतन करा')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule Follow-up Modal */}
      {followupModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveFollowup}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Schedule Next Follow-up', 'पुढील फॉलो-अप वेळ ठरवा')}
              </h3>
              <button type="button" onClick={() => setFollowupModal(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                {tr('Follow-up Date & Time', 'तारीख आणि वेळ')}
              </label>
              <input
                type="datetime-local"
                required
                value={followupModal.datetime}
                onChange={(e) => setFollowupModal({ ...followupModal, datetime: e.target.value })}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs text-[#0B1E3D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                {tr('Reminder Note (Optional)', 'टीप (ऐच्छिक)')}
              </label>
              <input
                type="text"
                value={followupModal.note}
                onChange={(e) => setFollowupModal({ ...followupModal, note: e.target.value })}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs text-[#0B1E3D]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFollowupModal(null)}
                className="min-h-[38px] rounded-xl bg-slate-100 px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Cancel', 'रद्द करा')}
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-xl bg-[#F97316] text-white px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Schedule', 'वेळ जतन करा')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Staff Modal */}
      {assignModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAssignment}
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Assign Lead to Staff', 'लीड स्टाफकडे सोपवा')}
              </h3>
              <button type="button" onClick={() => setAssignModal(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <select
              value={assignModal.staffId}
              onChange={(e) => setAssignModal({ ...assignModal, staffId: e.target.value })}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#0B1E3D]"
            >
              <option value="">{tr('-- Unassigned --', '-- नेमलेले नाही --')}</option>
              {assignableStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.staff_code || s.role})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="min-h-[38px] rounded-xl bg-slate-100 px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Cancel', 'रद्द करा')}
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-xl bg-[#0B1E3D] text-white px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Update Assignment', 'नेमणूक जतन करा')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lead Activity & WhatsApp History Modal */}
      {historyLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="bg-[#0B1E3D] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-orange-300 uppercase">
                  {historyLead.lead_code || historyLead.category_name}
                </p>
                <h3 className="text-base font-bold">
                  {historyLead.customer_name || historyLead.mobile_number} · {tr('History', 'इतिहास')}
                </h3>
              </div>
              <button type="button" onClick={() => setHistoryLead(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-300" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#0B1E3D] uppercase tracking-wide">
                  {tr('Lead Activity History', 'लीड कृती इतिहास')} ({historyActivities.length})
                </h4>
                <div className="space-y-2">
                  {historyActivities.length === 0 ? (
                    <p className="text-xs text-slate-500">{tr('No activity logged yet.', 'कोणतीही नोंद नाही.')}</p>
                  ) : (
                    historyActivities.map((act) => (
                      <div key={act.id} className="rounded-xl border border-slate-200 p-2.5 text-xs space-y-0.5">
                        <p className="font-semibold text-[#0B1E3D]">{act.summary}</p>
                        <p className="text-[11px] text-slate-500">
                          {act.actor_name || 'System'} · {new Date(act.created_at).toLocaleString('en-IN')}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#0B1E3D] uppercase tracking-wide">
                  {tr('WhatsApp Message History', 'WhatsApp संदेश इतिहास')} ({historyWaLogs.length})
                </h4>
                <div className="space-y-2">
                  {historyWaLogs.length === 0 ? (
                    <p className="text-xs text-slate-500">{tr('No WhatsApp messages logged yet.', 'WhatsApp नोंद नाही.')}</p>
                  ) : (
                    historyWaLogs.map((w) => (
                      <div key={w.id} className="rounded-xl border border-slate-200 p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-emerald-700">{w.message_type}</span>
                          <span className="font-semibold text-slate-500">{w.status}</span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-line line-clamp-4">{w.message_body}</p>
                        <p className="text-[11px] text-slate-400">
                          {w.sent_by_name || 'Staff'} · {new Date(w.created_at).toLocaleString('en-IN')}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add New Lead Modal (Single + Bulk Many Leads) */}
      {addLeadOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateManualLead}
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="bg-[#0B1E3D] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-base font-bold">{tr('Add New Lead', 'नवीन लीड जोडा')}</h3>
              <button type="button" onClick={() => setAddLeadOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-300" />
              </button>
            </div>

            <div className="px-5 pt-4">
              <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setAddLeadMode('single')}
                  className={`min-h-[36px] rounded-lg transition-colors cursor-pointer ${
                    addLeadMode === 'single'
                      ? 'bg-white text-[#0B1E3D] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {tr('Single Lead', 'एक लीड')}
                </button>
                <button
                  type="button"
                  onClick={() => setAddLeadMode('bulk')}
                  className={`min-h-[36px] rounded-lg transition-colors cursor-pointer ${
                    addLeadMode === 'bulk'
                      ? 'bg-white text-[#0B1E3D] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {tr('Bulk Add (Many Leads)', 'एकाच वेळी अनेक लीड्स')}
                </button>
              </div>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              {addLeadMode === 'single' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                      {tr('Customer Name (Optional)', 'ग्राहकाचे नाव (ऐच्छिक)')}
                    </label>
                    <input
                      type="text"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs text-[#0B1E3D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                      {tr('Mobile Number *', 'मोबाइल क्रमांक *')}
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={newMobile}
                      onChange={(e) => setNewMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="98XXXXXXXX"
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs text-[#0B1E3D] tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-[#0B1E3D]">
                      {tr(
                        'Paste or Type Customers (One per line) *',
                        'ग्राहकांची यादी पेस्ट / टाइप करा (प्रत्येक ओळीत एक) *'
                      )}
                    </label>
                    <label className="text-[11px] font-bold text-[#EA580C] hover:underline cursor-pointer">
                      {tr('Upload .CSV / .TXT', '.CSV / .TXT अपलोड')}
                      <input
                        type="file"
                        accept=".csv,.txt"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const content = typeof reader.result === 'string' ? reader.result : '';
                            setBulkRawText((prev) => (prev.trim() ? `${prev.trim()}\n${content}` : content));
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <textarea
                    rows={5}
                    value={bulkRawText}
                    onChange={(e) => setBulkRawText(e.target.value)}
                    placeholder={
                      'Rajesh Patil, 9822011223\nSneha Kulkarni - 9765411220\n9890123456'
                    }
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs text-[#0B1E3D] font-mono leading-relaxed focus:outline-none focus:border-[#F97316]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="font-bold text-emerald-700">
                      {tr(
                        `Ready to add: ${parsedBulk.valid.length} lead(s)`,
                        `तयार लीड्स: ${parsedBulk.valid.length}`
                      )}
                    </span>
                    {parsedBulk.invalidCount > 0 && (
                      <span className="font-semibold text-amber-700">
                        {tr(
                          `${parsedBulk.invalidCount} line(s) missing 10-digit mobile`,
                          `${parsedBulk.invalidCount} ओळींमध्ये १० अंकी क्रमांक नाही`
                        )}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Application / Service *', 'अर्ज / सेवा निवडा *')}
                </label>
                <select
                  value={newServiceId}
                  onChange={(e) => {
                    const svcId = e.target.value;
                    setNewServiceId(svcId);
                    const svc = services.find((s) => s.id === svcId);
                    if (svc) {
                      setNewCategoryName(
                        svc.category_name ||
                          categories.find((c) => c.id === svc.category_id)?.name ||
                          'Other Services'
                      );
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#0B1E3D]"
                >
                  {services
                    .filter((s) => s.is_active !== false)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  <option value="">{tr('-- Other / General Enquiry --', '-- इतर सामान्य चौकशी --')}</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                    {tr('Lead Source', 'लीड स्रोत')}
                  </label>
                  <select
                    value={newLeadSource}
                    onChange={(e) => setNewLeadSource(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#0B1E3D]"
                  >
                    <option value="Walk-in Enquiry">Walk-in Enquiry</option>
                    <option value="Application Enquiry">Application Enquiry</option>
                    <option value="Marketing Campaign">Marketing Campaign</option>
                    <option value="Phone Enquiry">Phone Enquiry</option>
                    <option value="WhatsApp Enquiry">WhatsApp Enquiry</option>
                    <option value="Referral">Referral</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                    {tr('Initial Status', 'सुरुवातीची स्थिती')}
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as LeadStatus)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#0B1E3D]"
                  >
                    {ALL_LEAD_STATUSES.filter((s) => s !== 'Converted').map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {canAssignLead && assignableStaff.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                    {tr('Assign to Staff (Optional)', 'स्टाफ नेमा (ऐच्छिक)')}
                  </label>
                  <select
                    value={newAssignStaffId}
                    onChange={(e) => setNewAssignStaffId(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#0B1E3D]"
                  >
                    <option value="">{tr('-- Keep Unassigned --', '-- नेमलेले नाही --')}</option>
                    {assignableStaff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.staff_code || s.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Notes (Optional)', 'टीप (ऐच्छिक)')}
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-[#0B1E3D]"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddLeadOpen(false)}
                className="min-h-[38px] rounded-xl bg-white border border-slate-200 px-4 text-xs font-bold cursor-pointer"
              >
                {tr('Cancel', 'रद्द करा')}
              </button>
              <button
                type="submit"
                disabled={addingLead || (addLeadMode === 'bulk' && parsedBulk.valid.length === 0)}
                className="min-h-[38px] rounded-xl bg-[#F97316] text-white px-5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {addingLead && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {addLeadMode === 'bulk'
                    ? tr(
                        `Save ${parsedBulk.valid.length} Leads`,
                        `${parsedBulk.valid.length} लीड्स जतन करा`
                      )
                    : tr('Save Lead', 'लीड जतन करा')}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* POST-CALL OUTCOME BOTTOM SHEET (Asks Interested / Not Interested / Call Status on return) */}
      {callOutcomeModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 mb-1" />

            <div className="px-5 pt-3 pb-3 sm:pt-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                  {callOutcomeModal.returnedFromDialer
                    ? tr('Call Completed — Update Lead', 'कॉल पूर्ण — स्थिती निवडा')
                    : tr('Update After Your Call', 'कॉल नंतर स्थिती अपडेट करा')}
                </p>
                <h3 className="text-base sm:text-lg font-extrabold text-[#0B1E3D]">
                  {callOutcomeModal.lead.customer_name || callOutcomeModal.lead.mobile_number}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {callOutcomeModal.lead.mobile_number} ·{' '}
                  {callOutcomeModal.lead.service_name || callOutcomeModal.lead.category_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCallOutcomeModal(null)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <p className="text-xs font-bold text-[#0B1E3D] mb-2">
                  {tr('How did the call go?', 'कॉलवर ग्राहकाचे उत्तर काय होते?')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { status: 'Interested', label: tr('Interested', 'इच्छुक (Interested)'), tone: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
                      { status: 'Not Interested', label: tr('Not Interested', 'स्वारस्य नाही'), tone: 'border-red-300 bg-red-50 text-red-800' },
                      { status: 'Call Not Received', label: tr('Call Not Received', 'कॉल उचलला नाही'), tone: 'border-amber-300 bg-amber-50 text-amber-900' },
                      { status: 'Follow-up Required', label: tr('Follow-up Later', 'पुन्हा कॉल करायचा'), tone: 'border-orange-300 bg-orange-50 text-[#EA580C]' },
                      { status: 'Will Think Later', label: tr('Will Think Later', 'विचार करून सांगेल'), tone: 'border-slate-300 bg-slate-100 text-[#0B1E3D]' },
                      { status: 'Ready to Apply', label: tr('Ready to Apply', 'अर्जास तयार'), tone: 'border-indigo-300 bg-indigo-50 text-indigo-900' },
                    ] as Array<{ status: LeadStatus; label: string; tone: string }>
                  ).map((opt) => {
                    const selected = callOutcomeModal.selectedStatus === opt.status;
                    return (
                      <button
                        key={opt.status}
                        type="button"
                        onClick={() =>
                          setCallOutcomeModal((prev) =>
                            prev ? { ...prev, selectedStatus: opt.status } : null
                          )
                        }
                        className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-xs font-bold text-left transition-all cursor-pointer ${
                          selected
                            ? `${opt.tone} ring-2 ring-offset-1 ring-[#0B1E3D]`
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {['Follow-up Required', 'Call Not Received', 'Will Think Later'].includes(
                callOutcomeModal.selectedStatus
              ) && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-[#0B1E3D]">
                    {tr('When should we call again?', 'पुढील कॉल कधी करायचा?')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      {
                        label: tr('In 2 Hours', '२ तासांत'),
                        dt: toLocalDateTimeInput(new Date(Date.now() + 2 * 3600_000)),
                      },
                      {
                        label: tr('Tomorrow 11 AM', 'उद्या ११ वा.'),
                        dt: (() => {
                          const d = new Date(Date.now() + 86_400_000);
                          d.setHours(11, 0, 0, 0);
                          return toLocalDateTimeInput(d);
                        })(),
                      },
                      {
                        label: tr('In 3 Days', '३ दिवसांत'),
                        dt: toLocalDateTimeInput(new Date(Date.now() + 3 * 86_400_000)),
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setCallOutcomeModal((prev) =>
                            prev ? { ...prev, followupDatetime: preset.dt } : null
                          )
                        }
                        className="h-8 rounded-lg bg-white border border-slate-200 hover:border-[#F97316] px-2.5 text-xs font-semibold text-[#0B1E3D] cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="datetime-local"
                    value={callOutcomeModal.followupDatetime}
                    onChange={(e) =>
                      setCallOutcomeModal((prev) =>
                        prev ? { ...prev, followupDatetime: e.target.value } : null
                      )
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#0B1E3D]"
                  />
                </div>
              )}

              {callOutcomeModal.selectedStatus === 'Not Interested' && canArchiveLead && (
                <label className="flex items-center gap-2.5 rounded-xl bg-red-50/70 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={callOutcomeModal.archiveAfter}
                    onChange={(e) =>
                      setCallOutcomeModal((prev) =>
                        prev ? { ...prev, archiveAfter: e.target.checked } : null
                      )
                    }
                  />
                  <span>{tr('Archive this lead immediately', 'हे लीड लगेच आर्काइव्ह करा')}</span>
                </label>
              )}

              {canAssignLead && assignableStaff.length > 0 && callOutcomeModal.selectedStatus !== 'Not Interested' && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0B1E3D] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#F97316]" />
                      <span>{tr('Assign to Staff (Optional)', 'स्टाफकडे सोपवा (ऐच्छिक)')}</span>
                    </p>
                    {callOutcomeModal.assignedStaffId && (
                      <button
                        type="button"
                        onClick={() =>
                          setCallOutcomeModal((prev) =>
                            prev ? { ...prev, assignedStaffId: '' } : null
                          )
                        }
                        className="text-[11px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        {tr('Clear', 'काढा')}
                      </button>
                    )}
                  </div>

                  {staffOnlyAssignable.length > 0 && staffOnlyAssignable.length <= 4 && (
                    <div className="flex flex-wrap gap-1.5">
                      {staffOnlyAssignable.map((st) => {
                        const active = callOutcomeModal.assignedStaffId === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              setCallOutcomeModal((prev) =>
                                prev
                                  ? { ...prev, assignedStaffId: active ? '' : st.id }
                                  : null
                              )
                            }
                            className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0B1E3D] border-[#0B1E3D] text-white'
                                : 'bg-white border-slate-200 text-[#0B1E3D] hover:border-[#F97316]'
                            }`}
                          >
                            {st.full_name}
                            {st.staff_code ? ` (${st.staff_code})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {(staffOnlyAssignable.length === 0 || assignableStaff.length > 4) && (
                    <select
                      aria-label={tr('Assign to Staff', 'स्टाफ निवडा')}
                      value={callOutcomeModal.assignedStaffId}
                      onChange={(e) =>
                        setCallOutcomeModal((prev) =>
                          prev ? { ...prev, assignedStaffId: e.target.value } : null
                        )
                      }
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0B1E3D]"
                    >
                      <option value="">{tr('-- Keep Unassigned --', '-- नेमलेले नाही --')}</option>
                      {assignableStaff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} ({s.staff_code || s.role})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <input
                  type="text"
                  value={callOutcomeModal.note}
                  onChange={(e) =>
                    setCallOutcomeModal((prev) =>
                      prev ? { ...prev, note: e.target.value } : null
                    )
                  }
                  placeholder={tr('Quick call note (optional)...', 'कॉल बद्दल छोटी टीप (ऐच्छिक)...')}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-xs text-[#0B1E3D]"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-2">
              <button
                type="button"
                disabled={callOutcomeModal.saving}
                onClick={() => void handleSaveCallOutcome(true)}
                className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{tr('Save & WhatsApp', 'WhatsApp')}</span>
              </button>
              <button
                type="button"
                disabled={callOutcomeModal.saving}
                onClick={() => void handleSaveCallOutcome(false)}
                className="min-h-[48px] flex-1 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white px-4 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {callOutcomeModal.saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {displayMode === 'focus' && filteredLeads.length > 1
                    ? tr('Save & Next Lead →', 'जतन करा आणि पुढील →')
                    : tr('Save Outcome', 'जतन करा')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
