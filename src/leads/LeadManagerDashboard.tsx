import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart3,
  Download,
  Loader2,
  LogOut,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { VenusLogoImage } from '../components/VenusBrand';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  exportLeadsCsv,
  fetchLeadWorkspace,
  type LeadWorkspaceBundle,
} from '../services/leadService';
import { LeadManagementWorkspace } from './LeadManagementWorkspace';
import type { LeadRecord } from '../types/database';

type ManagerTab = 'overview' | 'leads' | 'team_reports' | 'archived';

export const LeadManagerDashboard: React.FC = () => {
  const { profile, session, isDemoMode, logout } = useAuth();
  const { tr } = useLanguage();

  const [activeTab, setActiveTab] = useState<ManagerTab>('leads');
  const [bundle, setBundle] = useState<LeadWorkspaceBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchLeadWorkspace(session?.accessToken ?? null, isDemoMode);
    setLoading(false);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? 'Could not load Lead Manager dashboard.');
      return;
    }
    setBundle(res.data);
  }, [session?.accessToken, isDemoMode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const leads = bundle?.leads ?? [];
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeLeads = leads.filter((l) => !l.is_archived);
    const archivedLeads = leads.filter((l) => l.is_archived);
    const todaysLeads = leads.filter((l) => l.created_at.slice(0, 10) === todayStr);
    const interestedLeads = activeLeads.filter((l) => l.status === 'Interested');
    const followupPending = activeLeads.filter(
      (l) =>
        (l.status === 'Follow-up Required' || Boolean(l.next_followup_at)) &&
        l.status !== 'Converted' &&
        l.status !== 'Not Interested'
    );
    const callNotReceived = activeLeads.filter((l) => l.status === 'Call Not Received');
    const notInterested = activeLeads.filter((l) => l.status === 'Not Interested');
    const converted = leads.filter((l) => l.status === 'Converted');
    const conversionRate =
      leads.length > 0 ? Math.round((converted.length / leads.length) * 1000) / 10 : 0;

    // Application-wise breakdown (Passport, PAN Card, Shop Act, Udyam, GST, etc.)
    const appMap = new Map<
      string,
      { application: string; total: number; interested: number; followup: number; converted: number }
    >();
    const servicesList = bundle?.services ?? [];
    for (const s of servicesList) {
      if (s.is_active !== false && s.name) {
        appMap.set(s.name, { application: s.name, total: 0, interested: 0, followup: 0, converted: 0 });
      }
    }
    for (const l of leads) {
      const matchedSvc = l.service_id ? servicesList.find((s) => s.id === l.service_id) : undefined;
      const key = matchedSvc?.name || l.service_name || l.category_name || 'Other Services';
      const cur = appMap.get(key) ?? {
        application: key,
        total: 0,
        interested: 0,
        followup: 0,
        converted: 0,
      };
      cur.total += 1;
      if (!l.is_archived && l.status === 'Interested') cur.interested += 1;
      if (!l.is_archived && l.status === 'Follow-up Required') cur.followup += 1;
      if (l.status === 'Converted') cur.converted += 1;
      appMap.set(key, cur);
    }

    // Staff-wise breakdown
    const staffRows = (bundle?.staff ?? [])
      .filter((s) => s.role === 'staff')
      .map((st) => {
        const assigned = leads.filter((l) => l.assigned_staff_id === st.id);
        const conv = assigned.filter((l) => l.status === 'Converted').length;
        const inter = assigned.filter((l) => !l.is_archived && l.status === 'Interested').length;
        const pend = assigned.filter(
          (l) => !l.is_archived && l.status === 'Follow-up Required'
        ).length;
        const rate = assigned.length > 0 ? Math.round((conv / assigned.length) * 1000) / 10 : 0;
        const actCount = (bundle?.activities ?? []).filter((a) => a.actor_id === st.id).length;
        return {
          staff: st,
          total: assigned.length,
          interested: inter,
          followup: pend,
          converted: conv,
          rate,
          activities: actCount,
        };
      });

    return {
      total: leads.length,
      today: todaysLeads.length,
      interested: interestedLeads.length,
      followupPending: followupPending.length,
      callNotReceived: callNotReceived.length,
      notInterested: notInterested.length,
      archived: archivedLeads.length,
      converted: converted.length,
      conversionRate,
      applicationRows: Array.from(appMap.values()),
      staffRows,
      archivedList: archivedLeads,
    };
  }, [bundle]);

  const handleLeadUpdated = (upd: LeadRecord) => {
    setBundle((prev) =>
      prev
        ? { ...prev, leads: prev.leads.map((l) => (l.id === upd.id ? upd : l)) }
        : prev
    );
  };

  const handleLeadCreated = (created: LeadRecord) => {
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            leads: [created, ...prev.leads.filter((l) => l.id !== created.id)],
          }
        : prev
    );
  };

  const lmPermissions = bundle?.settings.lead_manager_permissions ?? {
    assign_leads: true,
    export_reports: true,
    view_archived: true,
    modify_applications: false,
  };

  const navItems: Array<{ id: ManagerTab; label: string; icon: React.ReactNode }> = [
    { id: 'leads', label: tr('All Leads', 'सर्व लीड्स'), icon: <Users className="w-4 h-4" /> },
    { id: 'overview', label: tr('Overview', 'सारांश'), icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'team_reports', label: tr('Team & Reports', 'स्टाफ व अहवाल'), icon: <TrendingUp className="w-4 h-4" /> },
    ...(lmPermissions.view_archived !== false
      ? [{ id: 'archived' as const, label: tr('Archived', 'आर्काइव्ह'), icon: <Archive className="w-4 h-4" /> }]
      : []),
  ];

  return (
    <div className="min-h-screen w-full bg-slate-100 flex flex-col">
      <header className="bg-[#0B1E3D] text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <VenusLogoImage className="h-8 sm:h-9 w-auto rounded-lg bg-white p-1 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-bold leading-none truncate">
                  {tr('Lead Manager', 'लीड मॅनेजर')}
                </h1>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#F97316] text-white text-[10px] font-extrabold uppercase tracking-wide shrink-0">
                  LEAD MANAGER
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300 truncate">
                {profile?.full_name} · <span className="font-mono">{profile?.staff_code || 'LDM-2001'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData()}
              aria-label={tr('Refresh', 'रिफ्रेश')}
              className="min-h-[34px] rounded-xl bg-white/10 hover:bg-white/20 px-2.5 sm:px-3 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{tr('Refresh', 'रिफ्रेश')}</span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label={tr('Sign Out', 'बाहेर पडा')}
              className="min-h-[34px] rounded-xl bg-red-600 hover:bg-red-700 px-2.5 sm:px-3 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr('Sign Out', 'बाहेर पडा')}</span>
            </button>
          </div>
        </div>

        <nav className="bg-slate-900/60 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-3 sm:px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[34px] shrink-0 rounded-xl px-3 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-[#F97316] text-white'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-3.5 sm:py-5 space-y-4">
        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-800">
            {errorMsg}
          </div>
        )}

        {loading && !bundle ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-10 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-[#F97316]" />
            <span>{tr('Loading Lead Manager Workspace...', 'लीड मॅनेजर पोर्टल लोड होत आहे...')}</span>
          </div>
        ) : bundle ? (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-5">
                {/* Compact 4-Card Summary Strip + Concise Secondary Row */}
                <section className="space-y-2.5">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                    <div className="rounded-xl bg-white border border-slate-200 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        {tr('Total Leads', 'एकूण लीड्स')}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold text-[#0B1E3D]">
                        {metrics.total}
                        <span className="ml-2 text-xs font-semibold text-[#EA580C]">
                          +{metrics.today} {tr('today', 'आज')}
                        </span>
                      </p>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        {tr('Follow-up Pending', 'फॉलो-अप प्रलंबित')}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold text-[#EA580C]">
                        {metrics.followupPending}
                      </p>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        {tr('Interested Leads', 'इच्छुक लीड्स')}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                        {metrics.interested}
                      </p>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        {tr('Converted Apps', 'रूपांतरित अर्ज')}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                        {metrics.converted}
                        <span className="ml-2 text-xs font-semibold text-slate-500">
                          ({metrics.conversionRate}%)
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="px-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
                    <span>Call Not Received: <strong className="text-[#0B1E3D]">{metrics.callNotReceived}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Not Interested: <strong className="text-[#0B1E3D]">{metrics.notInterested}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Archived: <strong className="text-[#0B1E3D]">{metrics.archived}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Applications: <strong className="text-[#0B1E3D]">{metrics.applicationRows.length}</strong></span>
                  </div>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <header className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                    <h2 className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Application Breakdown', 'अर्जानुसार संख्या')}
                    </h2>
                  </header>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5 font-bold">{tr('Application', 'अर्ज')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Total', 'एकूण')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Interested', 'इच्छुक')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Follow-up', 'फॉलो-अप')}</th>
                          <th className="px-4 py-2.5 font-bold text-right">{tr('Converted', 'पूर्ण')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {metrics.applicationRows.map((row) => (
                          <tr key={row.application} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-bold text-[#0B1E3D]">{row.application}</td>
                            <td className="px-3 py-2.5 text-right font-semibold">{row.total}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">{row.interested}</td>
                            <td className="px-3 py-2.5 text-right text-[#EA580C] font-semibold">{row.followup}</td>
                            <td className="px-4 py-2.5 text-right font-bold text-emerald-700">{row.converted}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <header className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#0B1E3D] flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-[#F97316]" />
                      <span>{tr('Recent Staff Activity', 'अलीकडील स्टाफ कृती')}</span>
                    </h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {bundle.activities.length}
                    </span>
                  </header>
                  <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
                    {bundle.activities.slice(0, 18).map((act) => (
                      <div key={act.id} className="px-4 py-2.5 text-xs space-y-0.5">
                        <p className="font-medium text-[#0B1E3D]">{act.summary}</p>
                        <p className="text-[11px] text-slate-500">
                          {act.actor_name || 'Staff'} · {new Date(act.created_at).toLocaleString('en-IN')}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
              </div>
            )}

            {activeTab === 'leads' && (
              <LeadManagementWorkspace
                leads={bundle.leads}
                activities={bundle.activities}
                templates={bundle.templates}
                whatsappLogs={bundle.whatsapp_logs}
                settings={bundle.settings}
                categories={bundle.categories}
                services={bundle.services}
                staffList={bundle.staff}
                customers={bundle.customers}
                actor={profile}
                accessToken={session?.accessToken ?? null}
                isDemoMode={isDemoMode}
                defaultDisplayMode="focus"
                onRefresh={loadData}
                onLeadUpdated={handleLeadUpdated}
                onLeadCreated={handleLeadCreated}
                onActivityOrLogAdded={() => void loadData()}
              />
            )}

            {activeTab === 'team_reports' && (
              <div className="space-y-4">
                {lmPermissions.export_reports !== false && (
                  <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-[#0B1E3D]">
                        {tr('Export Lead Reports', 'लीड अहवाल डाउनलोड')}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {tr('Download all leads, follow-up dates, notes & conversion metrics as CSV.', 'सर्व लीड्सचा CSV अहवाल डाउनलोड करा.')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => exportLeadsCsv(bundle.leads, 'venus-all-leads')}
                        className="h-9 rounded-lg bg-[#0B1E3D] hover:bg-slate-800 text-white px-4 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>{tr('All Leads CSV', 'सर्व लीड्स CSV')} ({bundle.leads.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportLeadsCsv(
                            bundle.leads.filter((l) => !l.is_archived && l.status === 'Follow-up Required'),
                            'venus-pending-followups'
                          )
                        }
                        className="h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1E3D] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>{tr('Follow-ups CSV', 'फॉलो-अप CSV')}</span>
                      </button>
                    </div>
                  </div>
                )}

                <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                  <header className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                    <h2 className="text-sm font-bold text-[#0B1E3D]">
                      {tr('Staff Performance', 'स्टाफ कामगिरी')}
                    </h2>
                  </header>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-2.5 font-bold">{tr('Staff Member', 'स्टाफ')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Assigned', 'नेमलेले')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Interested', 'इच्छुक')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Follow-ups', 'फॉलो-अप')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Converted', 'रूपांतरित')}</th>
                          <th className="px-3 py-2.5 font-bold text-right">{tr('Rate', 'दर')}</th>
                          <th className="px-4 py-2.5 font-bold text-right">{tr('Activities', 'कृती')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {metrics.staffRows.map((row) => (
                          <tr key={row.staff.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <p className="font-bold text-[#0B1E3D]">{row.staff.full_name}</p>
                              <p className="text-[11px] text-slate-500 font-mono">{row.staff.staff_code}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold">{row.total}</td>
                            <td className="px-3 py-3 text-right text-emerald-700 font-semibold">{row.interested}</td>
                            <td className="px-3 py-3 text-right text-[#EA580C] font-semibold">{row.followup}</td>
                            <td className="px-3 py-3 text-right text-emerald-700 font-bold">{row.converted}</td>
                            <td className="px-3 py-3 text-right font-bold">{row.rate}%</td>
                            <td className="px-4 py-3 text-right text-slate-600">{row.activities}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'archived' && (
              <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <header className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1E3D]">
                    {tr('Archived Leads', 'आर्काइव्ह लीड्स')}
                  </h2>
                  <span className="text-xs text-slate-500">
                    {tr('Read-only (Admin can restore)', 'फक्त पाहण्यासाठी')}
                  </span>
                </header>
                <div className="divide-y divide-slate-100">
                  {metrics.archivedList.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      {tr('No archived leads yet.', 'सध्या कोणतेही आर्काइव्ह लीड नाही.')}
                    </p>
                  ) : (
                    metrics.archivedList.map((l) => (
                      <div key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-[#0B1E3D]">
                            {l.customer_name || l.mobile_number} · <span className="font-mono">{l.lead_code || 'No Lead ID'}</span>
                          </p>
                          <p className="text-slate-600">
                            {l.service_name || l.category_name}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-slate-500">
                          {tr('Archived', 'आर्काइव्ह')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
};
