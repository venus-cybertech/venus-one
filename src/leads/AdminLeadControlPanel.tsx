import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArchiveRestore,
  BarChart3,
  CheckCircle2,
  Download,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  adminDeleteWhatsAppTemplateAction,
  adminSaveLeadSettingsAction,
  adminSaveWhatsAppTemplateAction,
  exportLeadsCsv,
  fetchLeadWorkspace,
  restoreArchivedLeadsAction,
  type LeadWorkspaceBundle,
} from '../services/leadService';
import { adminUpdateStaffAccount } from '../services/portalService';
import { LeadManagementWorkspace } from './LeadManagementWorkspace';
import type {
  AuditLogItem,
  CustomerProfile,
  LeadRecord,
  LeadWhatsAppTemplate,
  LeadWhatsAppTemplateTag,
  StaffPermissions,
} from '../types/database';

interface AdminLeadControlPanelProps {
  actor: CustomerProfile | null;
  accessToken: string | null;
  isDemoMode: boolean;
  staffMembers: CustomerProfile[];
  auditLogs: AuditLogItem[];
  onStaffUpdated: (staff: CustomerProfile) => void;
  onRefreshDashboard?: () => Promise<void> | void;
}

type AdminLeadSubTab = 'workspace' | 'archived' | 'templates_settings' | 'team_reports';

export const AdminLeadControlPanel: React.FC<AdminLeadControlPanelProps> = ({
  actor,
  accessToken,
  isDemoMode,
  staffMembers,
  auditLogs,
  onStaffUpdated,
  onRefreshDashboard,
}) => {
  const { tr } = useLanguage();
  const [subTab, setSubTab] = useState<AdminLeadSubTab>('workspace');
  const [bundle, setBundle] = useState<LeadWorkspaceBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Archive selection
  const [restoreSelection, setRestoreSelection] = useState<string[]>([]);

  // Settings form
  const [prefixInput, setPrefixInput] = useState('LD');
  const [nextSeqInput, setNextSeqInput] = useState(1);
  const [bulkDelayInput, setBulkDelayInput] = useState(8);
  const [followupHoursInput, setFollowupHoursInput] = useState(24);
  const [cooldownMinInput, setCooldownMinInput] = useState(60);
  const [lmAssign, setLmAssign] = useState(true);
  const [lmReports, setLmReports] = useState(true);
  const [lmViewArchived, setLmViewArchived] = useState(true);

  // Template editor
  const [tplId, setTplId] = useState<string | undefined>(undefined);
  const [tplTitle, setTplTitle] = useState('');
  const [tplTag, setTplTag] = useState<LeadWhatsAppTemplateTag>('custom');
  const [tplBody, setTplBody] = useState('');
  const [tplActive, setTplActive] = useState(true);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchLeadWorkspace(accessToken, isDemoMode);
    setLoading(false);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? 'Failed to load Lead Control data.');
      return;
    }
    setBundle(res.data);
    setPrefixInput(res.data.settings.lead_id_prefix || 'LD');
    setNextSeqInput(res.data.settings.next_lead_seq || 1);
    setBulkDelayInput(res.data.settings.default_bulk_delay_sec || 8);
    setFollowupHoursInput(res.data.settings.followup_reminder_hours || 24);
    setCooldownMinInput(res.data.settings.duplicate_message_cooldown_min || 60);
    setLmAssign(res.data.settings.lead_manager_permissions?.assign_leads !== false);
    setLmReports(res.data.settings.lead_manager_permissions?.export_reports !== false);
    setLmViewArchived(res.data.settings.lead_manager_permissions?.view_archived !== false);
  }, [accessToken, isDemoMode]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const archivedLeads = useMemo(
    () => (bundle?.leads ?? []).filter((l) => l.is_archived),
    [bundle?.leads]
  );

  const handleRestoreLeads = async (ids: string[]) => {
    if (ids.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    const res = await restoreArchivedLeadsAction(accessToken, isDemoMode, actor, ids);
    setSaving(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setRestoreSelection((prev) => prev.filter((id) => !ids.includes(id)));
    const restoredCount = res.data?.leads.length ?? 0;
    const conflictCount = res.data?.skipped_conflicts?.length ?? 0;
    setNotice(
      conflictCount > 0
        ? `Restored ${restoredCount} lead(s); skipped ${conflictCount} with existing active leads.`
        : tr(`Restored ${restoredCount} archived lead(s) cleanly.`, `${restoredCount} आर्काइव्ह लीड पुनर्संचयित केले.`)
    );
    await loadWorkspace();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    const res = await adminSaveLeadSettingsAction(accessToken, isDemoMode, {
      lead_id_prefix: prefixInput,
      next_lead_seq: nextSeqInput,
      default_bulk_delay_sec: bulkDelayInput,
      followup_reminder_hours: followupHoursInput,
      duplicate_message_cooldown_min: cooldownMinInput,
      lead_manager_permissions: {
        assign_leads: lmAssign,
        export_reports: lmReports,
        view_archived: lmViewArchived,
        modify_applications: false,
      },
    });
    setSaving(false);
    if (res.error || !res.data?.settings) {
      setErrorMsg(res.error ?? 'Could not save settings.');
      return;
    }
    setBundle((prev) => (prev ? { ...prev, settings: res.data!.settings } : prev));
    setNotice(tr('Lead Management settings & Lead Manager permissions saved.', 'लीड सेटिंग्ज व परवानग्या जतन केल्या.'));
  };

  const handleToggleStaffPermission = async (
    staff: CustomerProfile,
    permKey: keyof StaffPermissions
  ) => {
    const currentPerms = staff.permissions ?? {};
    const currentVal = currentPerms[permKey] !== false;
    const updatedPerms: StaffPermissions = {
      ...currentPerms,
      [permKey]: !currentVal,
      // Strict backend + UI rule: Lead Manager never gets create_lead_id
      ...(staff.role === 'lead_manager' ? { create_lead_id: false } : {}),
    };

    if (isDemoMode || !accessToken) {
      onStaffUpdated({ ...staff, permissions: updatedPerms });
      setNotice(`Updated permissions for ${staff.full_name}.`);
      return;
    }

    const res = await adminUpdateStaffAccount(accessToken, {
      staff_id: staff.id,
      permissions: updatedPerms,
    });
    if (res.error || !res.data?.staff) {
      setErrorMsg(res.error ?? 'Could not update staff permission.');
      return;
    }
    onStaffUpdated(res.data.staff);
    setNotice(`Updated permissions for ${staff.full_name}.`);
    await onRefreshDashboard?.();
  };

  const handleEditTemplate = (tpl: LeadWhatsAppTemplate) => {
    setTplId(tpl.id);
    setTplTitle(tpl.title);
    setTplTag(tpl.category_tag);
    setTplBody(tpl.body_template);
    setTplActive(tpl.is_active !== false);
  };

  const resetTemplateForm = () => {
    setTplId(undefined);
    setTplTitle('');
    setTplTag('custom');
    setTplBody('');
    setTplActive(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    const res = await adminSaveWhatsAppTemplateAction(accessToken, isDemoMode, {
      id: tplId,
      title: tplTitle,
      category_tag: tplTag,
      body_template: tplBody,
      is_active: tplActive,
    });
    setSaving(false);
    if (res.error || !res.data?.template) {
      setErrorMsg(res.error ?? 'Could not save template.');
      return;
    }
    resetTemplateForm();
    setNotice(tr('WhatsApp template saved.', 'WhatsApp नमुना जतन केला.'));
    await loadWorkspace();
  };

  const handleDeleteTemplate = async (id: string) => {
    setSaving(true);
    const res = await adminDeleteWhatsAppTemplateAction(accessToken, isDemoMode, id);
    setSaving(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setNotice(tr('WhatsApp template deleted.', 'WhatsApp नमुना काढला.'));
    await loadWorkspace();
  };

  const leadAuditLogs = useMemo(
    () =>
      auditLogs.filter(
        (a) => a.entity_type?.includes('lead') || a.action.toLowerCase().includes('lead')
      ),
    [auditLogs]
  );

  const staffPerformanceRows = useMemo(() => {
    const leads = bundle?.leads ?? [];
    return staffMembers
      .filter((s) => s.role === 'staff')
      .map((s) => {
        const assigned = leads.filter((l) => l.assigned_staff_id === s.id);
        const converted = assigned.filter((l) => l.status === 'Converted').length;
        const rate = assigned.length > 0 ? Math.round((converted / assigned.length) * 1000) / 10 : 0;
        return { staff: s, total: assigned.length, converted, rate };
      });
  }, [bundle?.leads, staffMembers]);

  const handleLeadUpdated = (upd: LeadRecord) => {
    setBundle((prev) =>
      prev ? { ...prev, leads: prev.leads.map((l) => (l.id === upd.id ? upd : l)) } : prev
    );
  };

  const handleLeadCreated = (created: LeadRecord) => {
    setBundle((prev) =>
      prev
        ? { ...prev, leads: [created, ...prev.leads.filter((l) => l.id !== created.id)] }
        : prev
    );
  };

  if (loading && !bundle) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 flex items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-[#F97316]" />
        <span>{tr('Loading Lead Management Control Panel...', 'लीड नियंत्रण पॅनेल लोड होत आहे...')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'workspace' as const, label: tr('Leads', 'लीड्स'), icon: <Users className="w-3.5 h-3.5" /> },
            {
              id: 'archived' as const,
              label: tr(`Archived (${archivedLeads.length})`, `आर्काइव्ह (${archivedLeads.length})`),
              icon: <ArchiveRestore className="w-3.5 h-3.5" />,
            },
            { id: 'templates_settings' as const, label: tr('Templates & Rules', 'नमुने व नियम'), icon: <MessageSquarePlus className="w-3.5 h-3.5" /> },
            { id: 'team_reports' as const, label: tr('Team & Reports', 'स्टाफ व अहवाल'), icon: <BarChart3 className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`h-8 rounded-md px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subTab === tab.id
                  ? 'bg-white text-[#0B1E3D] shadow-xs font-bold'
                  : 'text-slate-600 hover:text-[#0B1E3D]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadWorkspace()}
          className="min-h-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 px-3 text-xs font-bold text-[#0B1E3D] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{tr('Refresh', 'रिफ्रेश')}</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-800">
          {errorMsg}
        </div>
      )}

      {bundle && subTab === 'workspace' && (
        <LeadManagementWorkspace
          leads={bundle.leads}
          activities={bundle.activities}
          templates={bundle.templates}
          whatsappLogs={bundle.whatsapp_logs}
          settings={bundle.settings}
          categories={bundle.categories}
          services={bundle.services}
          staffList={bundle.staff.length > 0 ? bundle.staff : staffMembers}
          customers={bundle.customers}
          actor={actor}
          accessToken={accessToken}
          isDemoMode={isDemoMode}
          onRefresh={loadWorkspace}
          onLeadUpdated={handleLeadUpdated}
          onLeadCreated={handleLeadCreated}
          onActivityOrLogAdded={() => void loadWorkspace()}
        />
      )}

      {subTab === 'archived' && (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <header className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Archived Leads & Admin Restore', 'आर्काइव्ह लीड्स व पुनर्संचयन')}
              </h2>
              <p className="text-[11px] text-slate-500">
                {tr('Not Interested leads are never deleted permanently. Restore selected leads anytime.', 'Not Interested लीड्स कायमचे हटवले जात नाहीत.')}
              </p>
            </div>
            {restoreSelection.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleRestoreLeads(restoreSelection)}
                className="min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArchiveRestore className="w-4 h-4" />
                <span>{tr(`Restore Selected (${restoreSelection.length})`, `निवडलेले पुनर्संचयित करा (${restoreSelection.length})`)}</span>
              </button>
            )}
          </header>

          <div className="divide-y divide-slate-100">
            {archivedLeads.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                {tr('No archived leads.', 'कोणतेही आर्काइव्ह लीड नाही.')}
              </p>
            ) : (
              archivedLeads.map((lead) => (
                <div key={lead.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={restoreSelection.includes(lead.id)}
                      onChange={() =>
                        setRestoreSelection((prev) =>
                          prev.includes(lead.id) ? prev.filter((x) => x !== lead.id) : [...prev, lead.id]
                        )
                      }
                      className="mt-1 cursor-pointer"
                    />
                    <div>
                      <p className="font-bold text-[#0B1E3D]">
                        {lead.customer_name || lead.mobile_number} · {lead.mobile_number}
                      </p>
                      <p className="text-slate-600">
                        {lead.category_name} · {lead.service_name || 'General'} ·{' '}
                        <span className="font-mono">{lead.lead_code || 'No Lead ID'}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleRestoreLeads([lead.id])}
                    className="min-h-[36px] rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 px-3 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>{tr('Restore', 'पुनर्संचयित करा')}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {bundle && subTab === 'templates_settings' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0B1E3D]">
              {tplId ? tr('Edit WhatsApp Template', 'WhatsApp नमुना संपादित करा') : tr('New WhatsApp Template', 'नवीन WhatsApp नमुना')}
            </h2>
            <form onSubmit={handleSaveTemplate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Template Title', 'शीर्षक')}
                </label>
                <input
                  type="text"
                  required
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                    {tr('Template Category', 'प्रकार')}
                  </label>
                  <select
                    value={tplTag}
                    onChange={(e) => setTplTag(e.target.value as LeadWhatsAppTemplateTag)}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                  >
                    <option value="document_checklist">Document Checklist</option>
                    <option value="followup_reminder">Follow-up Reminder</option>
                    <option value="interested">Interested Customer</option>
                    <option value="call_not_received">Call Not Received</option>
                    <option value="documents_pending">Documents Pending</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-[#0B1E3D] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplActive}
                    onChange={(e) => setTplActive(e.target.checked)}
                  />
                  <span>{tr('Active Template', 'सक्रिय')}</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0B1E3D] mb-1">
                  {tr('Body (Variables: {{customer_name}}, {{service_name}}, {{category_name}}, {{document_list}}, {{staff_name}}, {{lead_id}})', 'संदेश मजकूर')}
                </label>
                <textarea
                  rows={5}
                  required
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[38px] rounded-xl bg-[#F97316] text-white px-4 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{tr('Save Template', 'नमुना जतन करा')}</span>
                </button>
                {tplId && (
                  <button
                    type="button"
                    onClick={resetTemplateForm}
                    className="min-h-[38px] rounded-xl bg-slate-100 px-3 text-xs font-bold cursor-pointer"
                  >
                    {tr('New Instead', 'नवीन तयार करा')}
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
            <header className="px-4 py-3 bg-slate-50 border-b border-slate-200">
              <h2 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Configured Templates', 'उपलब्ध नमुने')} ({bundle.templates.length})
              </h2>
            </header>
            <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {bundle.templates.map((tpl) => (
                <div key={tpl.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#0B1E3D]">{tpl.title}</p>
                      <span className="text-[11px] font-semibold text-[#EA580C]">{tpl.category_tag}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditTemplate(tpl)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
                      >
                        {tr('Edit', 'बदला')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-600 whitespace-pre-line">{tpl.body_template}</p>
                </div>
              ))}
            </div>
          </section>
          </div>

          <form onSubmit={handleSaveSettings} className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Lead ID, Follow-up & Lead Manager Settings', 'Lead ID व लीड मॅनेजर नियम')}</span>
            </h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">Lead ID Prefix</label>
                <input
                  type="text"
                  maxLength={6}
                  value={prefixInput}
                  onChange={(e) => setPrefixInput(e.target.value.toUpperCase())}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">Next Sequence #</label>
                <input
                  type="number"
                  min={1}
                  value={nextSeqInput}
                  onChange={(e) => setNextSeqInput(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">Default Bulk Delay (sec)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={bulkDelayInput}
                  onChange={(e) => setBulkDelayInput(Math.max(1, Number(e.target.value) || 8))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1E3D] mb-1">Follow-up Window (hrs)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={followupHoursInput}
                  onChange={(e) => setFollowupHoursInput(Math.max(1, Number(e.target.value) || 24))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 tabular-nums"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-[#0B1E3D] mb-1">
                  Duplicate WhatsApp Cooldown (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={cooldownMinInput}
                  onChange={(e) => setCooldownMinInput(Math.max(1, Number(e.target.value) || 60))}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
              <p className="font-bold text-[#0B1E3D]">{tr('Lead Manager Permissions', 'लीड मॅनेजर परवानग्या')}</p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={lmAssign} onChange={(e) => setLmAssign(e.target.checked)} />
                <span>{tr('Allow Lead Manager to assign/reassign leads', 'लीड नेमणूक करण्याची परवानगी')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={lmReports} onChange={(e) => setLmReports(e.target.checked)} />
                <span>{tr('Allow Lead Manager to export CSV reports', 'CSV अहवाल डाउनलोड परवानगी')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lmViewArchived}
                  onChange={(e) => setLmViewArchived(e.target.checked)}
                />
                <span>{tr('Allow Lead Manager to view Archived Leads', 'आर्काइव्ह लीड्स पाहण्याची परवानगी')}</span>
              </label>
              <p className="text-[11px] text-slate-500 pt-1">
                {tr(
                  'Locked Policy: Lead Manager can NEVER create Lead IDs, delete leads permanently, or edit customer applications.',
                  'नियम: लीड मॅनेजर कधीही Lead ID तयार करू शकत नाही किंवा अर्ज बदलू शकत नाही.'
                )}
              </p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4 text-[#F97316]" />
              <span>{tr('Save Settings', 'सेटिंग्ज जतन करा')}</span>
            </button>
          </form>
        </div>
      )}

      {bundle && subTab === 'team_reports' && (
        <div className="space-y-5">
          {/* Per-Staff Lead Permission Matrix */}
          <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <header className="px-4 py-3 bg-slate-50 border-b border-slate-200">
              <h2 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Staff Lead Permissions Control', 'स्टाफनुसार लीड परवानग्या')}
              </h2>
            </header>
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {staffMembers.map((st) => {
                const isMgr = st.role === 'lead_manager';
                const p = st.permissions ?? {};
                return (
                  <div key={st.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#0B1E3D]">{st.full_name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {st.staff_code} · {isMgr ? 'LEAD MANAGER' : 'STAFF'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {!isMgr && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={p.create_lead_id !== false}
                            onChange={() => void handleToggleStaffPermission(st, 'create_lead_id')}
                          />
                          <span>Create Lead ID</span>
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.assign_leads !== false}
                          onChange={() => void handleToggleStaffPermission(st, 'assign_leads')}
                        />
                        <span>Assign Leads</span>
                      </label>
                      {!isMgr && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={p.convert_leads !== false}
                            onChange={() => void handleToggleStaffPermission(st, 'convert_leads')}
                          />
                          <span>Convert to App</span>
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.archive_leads !== false}
                          onChange={() => void handleToggleStaffPermission(st, 'archive_leads')}
                        />
                        <span>Archive</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.bulk_whatsapp !== false}
                          onChange={() => void handleToggleStaffPermission(st, 'bulk_whatsapp')}
                        />
                        <span>Bulk WhatsApp</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0B1E3D]">
                {tr('Lead Reports & Staff Conversion Performance', 'लीड अहवाल व स्टाफ रूपांतरण कामगिरी')}
              </h2>
              <p className="text-xs text-slate-500">
                {tr('Download full CSV exports and inspect lead-related audit logs.', 'CSV अहवाल डाउनलोड करा व ऑडिट नोंदी पहा.')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportLeadsCsv(bundle.leads, 'venus-admin-leads-report')}
              className="min-h-[40px] rounded-xl bg-[#0B1E3D] hover:bg-slate-800 text-white px-4 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#F97316]" />
              <span>{tr(`Export All Leads (${bundle.leads.length})`, `सर्व लीड्स CSV (${bundle.leads.length})`)}</span>
            </button>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
              <header className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <h3 className="text-sm font-bold text-[#0B1E3D]">
                  {tr('Staff Lead Conversion Performance', 'स्टाफ लीड रूपांतरण कामगिरी')}
                </h3>
              </header>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5">Staff</th>
                    <th className="px-3 py-2.5 text-right">Assigned</th>
                    <th className="px-3 py-2.5 text-right">Converted</th>
                    <th className="px-4 py-2.5 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {staffPerformanceRows.map((r) => (
                    <tr key={r.staff.id}>
                      <td className="px-4 py-2.5 font-bold text-[#0B1E3D]">{r.staff.full_name}</td>
                      <td className="px-3 py-2.5 text-right">{r.total}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-700 font-bold">{r.converted}</td>
                      <td className="px-4 py-2.5 text-right font-bold">{r.rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
              <header className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <h3 className="text-sm font-bold text-[#0B1E3D]">
                  {tr('Lead Audit Logs', 'लीड ऑडिट नोंदी')}
                </h3>
              </header>
              <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                {leadAuditLogs.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    {tr('No lead audit events recorded yet.', 'अद्याप लीड ऑडिट नोंदी नाहीत.')}
                  </p>
                ) : (
                  leadAuditLogs.slice(0, 40).map((log) => (
                    <div key={log.id} className="px-4 py-2.5 text-xs">
                      <p className="font-bold text-[#0B1E3D]">{log.action}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(log.created_at).toLocaleString('en-IN')} · {log.entity_id || 'System'}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
