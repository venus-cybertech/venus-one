import {
  DEMO_ADMIN_CUSTOMERS,
  DEMO_CATEGORIES,
  DEMO_SERVICES,
  DEMO_STAFF_LIST,
  appendDemoLeadActivity,
  loadDemoLeadBundle,
  saveDemoLeadBundle,
} from './demoStore';
import { callEdgeFunction, getSupabaseClient } from './supabaseClient';
import type {
  CustomerProfile,
  LeadActivity,
  LeadManagementSettings,
  LeadRecord,
  LeadStatus,
  LeadWhatsAppLog,
  LeadWhatsAppTemplate,
  LeadWhatsAppTemplateTag,
  RequiredDocumentSpec,
  ServiceCategory,
  ServiceItem,
} from '../types/database';

export interface LeadWorkspaceBundle {
  settings: LeadManagementSettings;
  leads: LeadRecord[];
  activities: LeadActivity[];
  templates: LeadWhatsAppTemplate[];
  whatsapp_logs: LeadWhatsAppLog[];
  categories: ServiceCategory[];
  services: ServiceItem[];
  staff: CustomerProfile[];
  customers: CustomerProfile[];
}

function isEdgeUnavailable(status: number): boolean {
  return status === 0 || status === 404;
}

export function normalizeLeadMobile(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

export function extractRequiredDocumentLabels(
  docs?: (string | RequiredDocumentSpec)[] | null
): string[] {
  if (!Array.isArray(docs)) return [];
  return docs
    .map((d) => (typeof d === 'string' ? d.trim() : (d?.label ?? '').trim()))
    .filter((s) => s.length > 0);
}

export function buildDocumentChecklistWhatsAppMessage(params: {
  customerName?: string | null;
  serviceName: string;
  categoryName: string;
  requiredDocuments: (string | RequiredDocumentSpec)[];
  staffName?: string | null;
}): string {
  const greetingName = params.customerName?.trim() || 'Sir/Madam';
  const labels = extractRequiredDocumentLabels(params.requiredDocuments);
  const docs =
    labels.length > 0
      ? labels.map((d, idx) => `${idx + 1}. ${d}`).join('\n')
      : '1. Aadhaar Card\n2. PAN Card\n3. Passport Size Photo';
  const staffLine = params.staffName?.trim()
    ? `\n\nFor assistance, contact ${params.staffName.trim()} at Venus One.`
    : '\n\nReply here or visit Venus One desk to start your application.';

  return (
    `Namaskar ${greetingName}! 🙏\n` +
    `Thank you for your enquiry at *Venus One (Venus Group)* for *${params.serviceName}* (${params.categoryName}).\n\n` +
    `📋 *Required Documents Checklist:*\n${docs}` +
    `${staffLine}`
  );
}

export function renderLeadWhatsAppTemplate(
  templateBody: string,
  lead: Pick<
    LeadRecord,
    'customer_name' | 'service_name' | 'category_name' | 'required_documents_snapshot' | 'lead_code'
  >,
  staffName?: string | null
): string {
  const docLabels = extractRequiredDocumentLabels(lead.required_documents_snapshot);
  const docs =
    docLabels.length > 0
      ? docLabels.map((d, i) => `${i + 1}. ${d}`).join('\n')
      : '1. Aadhaar Card\n2. PAN Card';

  return templateBody
    .replaceAll('{{customer_name}}', lead.customer_name?.trim() || 'Sir/Madam')
    .replaceAll('{{service_name}}', lead.service_name || lead.category_name || 'Venus One Service')
    .replaceAll('{{category_name}}', lead.category_name || 'Services')
    .replaceAll('{{document_list}}', docs)
    .replaceAll('{{staff_name}}', staffName?.trim() || 'Venus One Executive')
    .replaceAll('{{lead_id}}', lead.lead_code || 'Pending Lead ID');
}

export function buildWhatsAppDeepLink(mobile: string, message: string): string {
  const digits = normalizeLeadMobile(mobile);
  const fullNumber = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

export function openWhatsAppChatWindow(mobile: string, message: string): void {
  const url = buildWhatsAppDeepLink(mobile, message);
  if (typeof window !== 'undefined') {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

export function exportLeadsCsv(leads: LeadRecord[], filenamePrefix = 'venus-one-leads'): void {
  const headers = [
    'Lead ID',
    'Customer Name',
    'Mobile Number',
    'Category',
    'Service',
    'Lead Source',
    'Status',
    'Assigned Staff',
    'Assigned Executive',
    'Customer ID',
    'Application ID',
    'Archived',
    'Last Call',
    'Next Follow-up',
    'Created At',
    'Notes',
  ];

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${s.replace(/"/g, '""')}"`;
  };

  const rows = leads.map((l) =>
    [
      l.lead_code ?? 'Not Created',
      l.customer_name ?? '',
      l.mobile_number,
      l.category_name,
      l.service_name ?? '',
      l.lead_source,
      l.status,
      l.assigned_staff_name ?? 'Unassigned',
      l.assigned_executive_name ?? '',
      l.customer_id ?? '',
      l.converted_application_id ?? '',
      l.is_archived ? 'Yes' : 'No',
      l.last_call_at ?? '',
      l.next_followup_at ?? '',
      l.created_at,
      l.notes_summary ?? '',
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ============================================================================
// WORKSPACE & CRUD OPERATIONS (EDGE FUNCTION -> RLS FALLBACK -> DEMO STORE)
// ============================================================================

export async function fetchLeadWorkspace(
  accessToken: string | null,
  isDemoMode: boolean
): Promise<{ data: LeadWorkspaceBundle | null; error: string | null }> {
  if (isDemoMode || !accessToken) {
    const demo = loadDemoLeadBundle();
    return {
      data: {
        ...demo,
        categories: DEMO_CATEGORIES,
        services: DEMO_SERVICES,
        staff: DEMO_STAFF_LIST,
        customers: DEMO_ADMIN_CUSTOMERS,
      },
      error: null,
    };
  }

  const res = await callEdgeFunction<LeadWorkspaceBundle>(
    'lead-management-ops',
    { action: 'get_workspace_data' },
    accessToken
  );

  if (res.data && !res.error) {
    return { data: res.data, error: null };
  }

  if (isEdgeUnavailable(res.status)) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const [settingsRes, leadsRes, actRes, tplRes, waRes, catRes, svcRes, staffRes, custRes] =
        await Promise.all([
          supabase.from('lead_management_settings').select('*').eq('id', 1).maybeSingle(),
          supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(800),
          supabase.from('lead_activities').select('*').order('created_at', { ascending: false }).limit(1200),
          supabase.from('lead_whatsapp_templates').select('*').order('created_at', { ascending: true }),
          supabase.from('lead_whatsapp_logs').select('*').order('created_at', { ascending: false }).limit(800),
          supabase.from('service_categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
          supabase.from('services').select('*').eq('is_active', true).order('name', { ascending: true }),
          supabase
            .from('profiles')
            .select('id, full_name, mobile, email, role, is_active, staff_code, department, permissions')
            .in('role', ['staff', 'lead_manager'])
            .order('full_name', { ascending: true }),
          supabase
            .from('profiles')
            .select('id, full_name, mobile, email, customer_code, city, state, role')
            .eq('role', 'customer')
            .limit(400),
        ]);

      if (!leadsRes.error) {
        return {
          data: {
            settings: (settingsRes.data as LeadManagementSettings) ?? loadDemoLeadBundle().settings,
            leads: (leadsRes.data ?? []) as LeadRecord[],
            activities: (actRes.data ?? []) as LeadActivity[],
            templates: (tplRes.data ?? []) as LeadWhatsAppTemplate[],
            whatsapp_logs: (waRes.data ?? []) as LeadWhatsAppLog[],
            categories: (catRes.data ?? []) as ServiceCategory[],
            services: (svcRes.data ?? []) as ServiceItem[],
            staff: (staffRes.data ?? []) as CustomerProfile[],
            customers: (custRes.data ?? []) as CustomerProfile[],
          },
          error: null,
        };
      }
      return { data: null, error: leadsRes.error.message };
    }
  }

  return { data: null, error: res.error ?? 'Could not load Lead Management workspace.' };
}

export async function createLeadAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  payload: {
    customer_name?: string | null;
    mobile_number: string;
    category_id?: string | null;
    category_name?: string;
    service_id?: string | null;
    service_name?: string | null;
    required_documents_snapshot?: string[];
    lead_source?: string;
    status?: LeadStatus;
    notes?: string | null;
    assigned_staff_id?: string | null;
    next_followup_at?: string | null;
    whatsapp_message?: string | null;
  }
): Promise<{
  data: { lead: LeadRecord; whatsapp_log?: LeadWhatsAppLog | null; merged_existing?: boolean } | null;
  error: string | null;
}> {
  const digits = normalizeLeadMobile(payload.mobile_number);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { data: null, error: 'Please enter a valid 10-digit Indian mobile number.' };
  }

  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const svc =
      payload.service_id
        ? DEMO_SERVICES.find((s) => s.id === payload.service_id)
        : undefined;
    const catName =
      payload.category_name ||
      svc?.category_name ||
      DEMO_CATEGORIES.find((c) => c.id === (payload.category_id ?? svc?.category_id))?.name ||
      'Other Services';
    const cat =
      DEMO_CATEGORIES.find((c) => c.id === (payload.category_id ?? svc?.category_id)) ||
      DEMO_CATEGORIES.find((c) => c.name.toLowerCase() === catName.toLowerCase());
    const reqDocs =
      payload.required_documents_snapshot && payload.required_documents_snapshot.length > 0
        ? extractRequiredDocumentLabels(payload.required_documents_snapshot)
        : extractRequiredDocumentLabels(svc?.required_documents);
    const leadSource = payload.lead_source || 'Application Enquiry';
    const now = new Date();
    const nowIso = now.toISOString();
    const defaultFollowup = new Date(
      now.getTime() + Number(bundle.settings.followup_reminder_hours ?? 24) * 3600_000
    ).toISOString();

    const dupIdx = bundle.leads.findIndex(
      (l) =>
        l.normalized_mobile === digits &&
        l.category_name.toLowerCase() === catName.toLowerCase() &&
        !l.is_archived &&
        l.status !== 'Converted'
    );

    if (dupIdx !== -1) {
      const existing = bundle.leads[dupIdx];
      const updatedLead: LeadRecord = {
        ...existing,
        customer_name: existing.customer_name || payload.customer_name?.trim() || null,
        service_id: svc?.id ?? existing.service_id,
        service_name: payload.service_name ?? svc?.name ?? existing.service_name,
        required_documents_snapshot: reqDocs.length > 0 ? reqDocs : existing.required_documents_snapshot,
        status: leadSource === 'Application Enquiry' ? 'Follow-up Required' : existing.status,
        next_followup_at:
          payload.next_followup_at ??
          (leadSource === 'Application Enquiry' ? defaultFollowup : existing.next_followup_at),
        notes_summary: payload.notes
          ? [existing.notes_summary, payload.notes].filter(Boolean).join('\n• ')
          : existing.notes_summary,
        updated_at: nowIso,
      };
      bundle.leads[dupIdx] = updatedLead;
      appendDemoLeadActivity(
        bundle,
        updatedLead.id,
        actor,
        'duplicate_enquiry_merged',
        `Re-enquired via ${leadSource}; updated follow-up in ${catName}.`
      );
      let waLog: LeadWhatsAppLog | null = null;
      if (payload.whatsapp_message) {
        waLog = {
          id: `walog-demo-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          lead_id: updatedLead.id,
          message_type: 'document_checklist',
          message_body: payload.whatsapp_message,
          recipient_mobile: digits,
          sent_by: actor?.id ?? 'demo-staff-001',
          sent_by_name: actor?.full_name ?? 'Staff',
          status: 'confirmed_sent',
          created_at: nowIso,
        };
        bundle.whatsapp_logs = [waLog, ...bundle.whatsapp_logs];
      }
      saveDemoLeadBundle(bundle);
      return { data: { lead: updatedLead, whatsapp_log: waLog, merged_existing: true }, error: null };
    }

    const assignedId =
      payload.assigned_staff_id ?? (actor?.role === 'staff' ? actor.id : null);
    const assignedStaff = DEMO_STAFF_LIST.find((s) => s.id === assignedId);
    const desiredStatus: LeadStatus =
      payload.status && payload.status !== 'Converted'
        ? payload.status
        : leadSource === 'Application Enquiry'
        ? 'Follow-up Required'
        : 'New Lead';

    const newLead: LeadRecord = {
      id: `lead-demo-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      lead_code: null,
      customer_name: payload.customer_name?.trim() || null,
      mobile_number: `+91 ${digits}`,
      normalized_mobile: digits,
      category_id: cat?.id ?? null,
      category_name: catName,
      service_id: svc?.id ?? payload.service_id ?? null,
      service_name: svc?.name ?? payload.service_name ?? null,
      required_documents_snapshot: reqDocs,
      lead_source: leadSource,
      status: desiredStatus,
      assigned_staff_id: assignedId,
      assigned_staff_name: assignedStaff?.full_name ?? (assignedId === actor?.id ? actor?.full_name : null) ?? null,
      created_by: actor?.id ?? 'demo-staff-001',
      created_by_name: actor?.full_name ?? 'Staff',
      next_followup_at:
        payload.next_followup_at ??
        (leadSource === 'Application Enquiry' ? defaultFollowup : null),
      notes_summary: payload.notes?.trim() || null,
      is_archived: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    bundle.leads = [newLead, ...bundle.leads];
    appendDemoLeadActivity(
      bundle,
      newLead.id,
      actor,
      'lead_created',
      `Lead created via ${leadSource}${newLead.service_name ? ` for ${newLead.service_name}` : ` in ${catName}`}.`
    );

    let waLog: LeadWhatsAppLog | null = null;
    if (payload.whatsapp_message) {
      waLog = {
        id: `walog-demo-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        lead_id: newLead.id,
        message_type: 'document_checklist',
        message_body: payload.whatsapp_message,
        recipient_mobile: digits,
        sent_by: actor?.id ?? 'demo-staff-001',
        sent_by_name: actor?.full_name ?? 'Staff',
        status: 'confirmed_sent',
        created_at: nowIso,
      };
      bundle.whatsapp_logs = [waLog, ...bundle.whatsapp_logs];
      appendDemoLeadActivity(
        bundle,
        newLead.id,
        actor,
        'whatsapp_sent',
        `Document checklist prepared for WhatsApp (${digits}).`
      );
    }

    saveDemoLeadBundle(bundle);
    return { data: { lead: newLead, whatsapp_log: waLog, merged_existing: false }, error: null };
  }

  const res = await callEdgeFunction<{
    lead: LeadRecord;
    whatsapp_log?: LeadWhatsAppLog | null;
    merged_existing?: boolean;
  }>('lead-management-ops', { action: 'create_lead', ...payload }, accessToken);

  return { data: res.data, error: res.error };
}

export async function generateLeadIdAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadId: string
): Promise<{ data: { lead: LeadRecord; lead_code: string } | null; error: string | null }> {
  if (actor?.role === 'lead_manager') {
    return { data: null, error: 'Forbidden: Lead Manager is not permitted to create Lead IDs.' };
  }
  if (actor?.role === 'staff' && actor.permissions?.create_lead_id === false) {
    return { data: null, error: 'Forbidden: Your Staff account does not have Lead ID creation permission.' };
  }

  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const idx = bundle.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return { data: null, error: 'Lead not found.' };

    const existing = bundle.leads[idx];
    if (existing.lead_code) {
      return { data: { lead: existing, lead_code: existing.lead_code }, error: null };
    }

    let seq = Math.max(1, bundle.settings.next_lead_seq || 1);
    const prefix = (bundle.settings.lead_id_prefix || 'LD').toUpperCase();
    const year = new Date().getFullYear();
    let candidate = '';
    while (true) {
      candidate = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
      if (!bundle.leads.some((l) => l.lead_code === candidate)) break;
      seq += 1;
    }

    const nowIso = new Date().toISOString();
    const updated: LeadRecord = {
      ...existing,
      lead_code: candidate,
      lead_code_created_by: actor?.id ?? 'demo-staff-001',
      lead_code_created_at: nowIso,
      updated_at: nowIso,
    };
    bundle.leads[idx] = updated;
    bundle.settings = { ...bundle.settings, next_lead_seq: seq + 1, updated_at: nowIso };
    appendDemoLeadActivity(
      bundle,
      leadId,
      actor,
      'lead_id_created',
      `Lead ID ${candidate} generated permanently`,
      { lead_code: candidate }
    );
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated, lead_code: candidate }, error: null };
  }

  const res = await callEdgeFunction<{ lead: LeadRecord; lead_code: string }>(
    'lead-management-ops',
    { action: 'generate_lead_id', lead_id: leadId },
    accessToken
  );
  return { data: res.data, error: res.error };
}

export async function updateLeadStatusAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadId: string,
  status: LeadStatus,
  note?: string
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const idx = bundle.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return { data: null, error: 'Lead not found.' };
    const existing = bundle.leads[idx];
    if (status === 'Converted' && actor?.role !== 'admin' && actor?.role !== 'super_admin' && !existing.converted_application_id) {
      return { data: null, error: 'Convert to Application first to mark Converted.' };
    }
    const updated: LeadRecord = {
      ...existing,
      status,
      notes_summary: note?.trim()
        ? [existing.notes_summary, `[${status}] ${note.trim()}`].filter(Boolean).join('\n• ')
        : existing.notes_summary,
      updated_at: new Date().toISOString(),
    };
    bundle.leads[idx] = updated;
    appendDemoLeadActivity(
      bundle,
      leadId,
      actor,
      'status_changed',
      `Status changed from ${existing.status} to ${status}${note ? ` — ${note}` : ''}.`
    );
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated }, error: null };
  }
  return callEdgeFunction<{ lead: LeadRecord }>(
    'lead-management-ops',
    { action: 'update_lead_status', lead_id: leadId, status, note },
    accessToken
  );
}

export async function addLeadNoteAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadId: string,
  note: string
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const idx = bundle.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return { data: null, error: 'Lead not found.' };
    const stamped = `${actor?.full_name ?? 'Staff'} (${new Date().toLocaleDateString('en-IN')}): ${note.trim()}`;
    const updated: LeadRecord = {
      ...bundle.leads[idx],
      notes_summary: [bundle.leads[idx].notes_summary, stamped].filter(Boolean).join('\n• '),
      updated_at: new Date().toISOString(),
    };
    bundle.leads[idx] = updated;
    appendDemoLeadActivity(bundle, leadId, actor, 'note_added', note.trim());
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated }, error: null };
  }
  return callEdgeFunction<{ lead: LeadRecord }>(
    'lead-management-ops',
    { action: 'add_lead_note', lead_id: leadId, note },
    accessToken
  );
}

export async function scheduleLeadFollowupAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadId: string,
  nextFollowupAt: string,
  note?: string
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const idx = bundle.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return { data: null, error: 'Lead not found.' };
    const ex = bundle.leads[idx];
    const nextStatus: LeadStatus =
      ex.status === 'New Lead' || ex.status === 'Call Not Received' ? 'Follow-up Required' : ex.status;
    const updated: LeadRecord = {
      ...ex,
      next_followup_at: new Date(nextFollowupAt).toISOString(),
      status: nextStatus,
      notes_summary: note?.trim()
        ? [ex.notes_summary, `Follow-up scheduled: ${note.trim()}`].filter(Boolean).join('\n• ')
        : ex.notes_summary,
      updated_at: new Date().toISOString(),
    };
    bundle.leads[idx] = updated;
    appendDemoLeadActivity(
      bundle,
      leadId,
      actor,
      'followup_scheduled',
      `Next follow-up scheduled for ${new Date(nextFollowupAt).toLocaleString('en-IN')}.`
    );
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated }, error: null };
  }
  return callEdgeFunction<{ lead: LeadRecord }>(
    'lead-management-ops',
    { action: 'schedule_followup', lead_id: leadId, next_followup_at: nextFollowupAt, note },
    accessToken
  );
}

export async function logLeadCallAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadId: string,
  note?: string
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const idx = bundle.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return { data: null, error: 'Lead not found.' };
    const nowIso = new Date().toISOString();
    const updated: LeadRecord = {
      ...bundle.leads[idx],
      last_call_at: nowIso,
      updated_at: nowIso,
    };
    bundle.leads[idx] = updated;
    appendDemoLeadActivity(
      bundle,
      leadId,
      actor,
      'call_logged',
      `Call initiated/logged${note ? `: ${note}` : '.'}`
    );
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated }, error: null };
  }
  return callEdgeFunction<{ lead: LeadRecord }>(
    'lead-management-ops',
    { action: 'log_call', lead_id: leadId, note },
    accessToken
  );
}

export async function assignLeadAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadId: string,
  staffId: string | null,
  targetField: 'staff' | 'executive' = 'staff',
  staffList: CustomerProfile[] = DEMO_STAFF_LIST
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    if (
      actor?.role === 'lead_manager' &&
      (bundle.settings.lead_manager_permissions?.assign_leads === false ||
        actor.permissions?.assign_leads === false)
    ) {
      return { data: null, error: 'Forbidden: Lead assignment disabled for Lead Manager.' };
    }
    const idx = bundle.leads.findIndex((l) => l.id === leadId);
    if (idx === -1) return { data: null, error: 'Lead not found.' };
    const target = staffId ? staffList.find((s) => s.id === staffId) : undefined;
    const updated: LeadRecord =
      targetField === 'executive'
        ? {
            ...bundle.leads[idx],
            assigned_executive_id: staffId,
            assigned_executive_name: target?.full_name ?? null,
            updated_at: new Date().toISOString(),
          }
        : {
            ...bundle.leads[idx],
            assigned_staff_id: staffId,
            assigned_staff_name: target?.full_name ?? null,
            updated_at: new Date().toISOString(),
          };
    bundle.leads[idx] = updated;
    appendDemoLeadActivity(
      bundle,
      leadId,
      actor,
      'lead_assigned',
      `Assigned ${targetField === 'executive' ? 'Application Executive' : 'Lead Owner'} to ${
        target?.full_name ?? 'Unassigned'
      }.`
    );
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated }, error: null };
  }
  return callEdgeFunction<{ lead: LeadRecord }>(
    'lead-management-ops',
    { action: 'assign_lead', lead_id: leadId, staff_id: staffId, target_field: targetField },
    accessToken
  );
}

export async function archiveNotInterestedLeadsAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadIds: string[]
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const nowIso = new Date().toISOString();
    let count = 0;
    bundle.leads = bundle.leads.map((l) => {
      if (leadIds.includes(l.id) && l.status === 'Not Interested' && !l.is_archived) {
        count += 1;
        appendDemoLeadActivity(bundle, l.id, actor, 'lead_archived', 'Not Interested lead archived.');
        return {
          ...l,
          is_archived: true,
          archived_at: nowIso,
          archived_by: actor?.id ?? 'demo-staff-001',
          updated_at: nowIso,
        };
      }
      return l;
    });
    if (count === 0) return { data: null, error: 'Select active "Not Interested" leads to archive.' };
    saveDemoLeadBundle(bundle);
    return { data: { leads: bundle.leads, archived_count: count }, error: null };
  }
  return callEdgeFunction<{ leads: LeadRecord[]; archived_count: number }>(
    'lead-management-ops',
    { action: 'archive_leads', lead_ids: leadIds },
    accessToken
  );
}

export async function restoreArchivedLeadsAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  leadIds: string[]
) {
  if (actor && !['admin', 'super_admin'].includes(actor.role ?? '')) {
    return { data: null, error: 'Forbidden: Only Admin can restore archived leads.' };
  }
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const restored: LeadRecord[] = [];
    const nowIso = new Date().toISOString();
    bundle.leads = bundle.leads.map((l) => {
      if (leadIds.includes(l.id) && l.is_archived) {
        const up: LeadRecord = {
          ...l,
          is_archived: false,
          archived_at: null,
          archived_by: null,
          status: l.status === 'Not Interested' ? 'Follow-up Required' : l.status,
          updated_at: nowIso,
        };
        restored.push(up);
        appendDemoLeadActivity(bundle, l.id, actor, 'lead_restored', 'Archived lead restored by Admin.');
        return up;
      }
      return l;
    });
    saveDemoLeadBundle(bundle);
    return { data: { leads: restored, skipped_conflicts: [] as string[] }, error: null };
  }
  return callEdgeFunction<{ leads: LeadRecord[]; skipped_conflicts: string[] }>(
    'lead-management-ops',
    { action: 'restore_leads', lead_ids: leadIds },
    accessToken
  );
}

export async function logLeadWhatsAppSendAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  payload: {
    lead_id: string;
    template_id?: string | null;
    message_type: string;
    message_body: string;
    status: 'prepared' | 'confirmed_sent' | 'failed' | 'skipped';
    force_send?: boolean;
  }
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const lead = bundle.leads.find((l) => l.id === payload.lead_id);
    if (!lead) return { data: null, error: 'Lead not found.' };

    const cooldownMin = Math.max(1, bundle.settings.duplicate_message_cooldown_min ?? 60);
    const guardHash = `${payload.message_type}:${payload.message_body.slice(0, 80).toLowerCase()}`;
    if (!payload.force_send && payload.status === 'confirmed_sent') {
      const since = Date.now() - cooldownMin * 60_000;
      const dup = bundle.whatsapp_logs.find(
        (w) =>
          w.lead_id === payload.lead_id &&
          w.duplicate_guard_hash === guardHash &&
          w.status === 'confirmed_sent' &&
          new Date(w.created_at).getTime() >= since
      );
      if (dup) {
        return {
          data: null,
          error: `Duplicate prevention: Same message already sent in the last ${cooldownMin} min.`,
        };
      }
    }

    const logRow: LeadWhatsAppLog = {
      id: `walog-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      lead_id: payload.lead_id,
      template_id: payload.template_id ?? null,
      message_type: payload.message_type,
      message_body: payload.message_body,
      recipient_mobile: lead.normalized_mobile,
      sent_by: actor?.id ?? 'demo-staff-001',
      sent_by_name: actor?.full_name ?? 'Staff',
      status: payload.status,
      duplicate_guard_hash: guardHash,
      created_at: new Date().toISOString(),
    };
    bundle.whatsapp_logs = [logRow, ...bundle.whatsapp_logs];
    appendDemoLeadActivity(
      bundle,
      payload.lead_id,
      actor,
      `whatsapp_${payload.status}`,
      `WhatsApp ${payload.message_type.replace(/_/g, ' ')} (${payload.status.replace(/_/g, ' ')}).`
    );
    saveDemoLeadBundle(bundle);
    return { data: { log: logRow }, error: null };
  }
  return callEdgeFunction<{ log: LeadWhatsAppLog }>(
    'lead-management-ops',
    { action: 'log_whatsapp_send', ...payload },
    accessToken
  );
}

export async function lookupCustomerForLeadConversionAction(
  accessToken: string | null,
  isDemoMode: boolean,
  leadId: string,
  knownCustomers: CustomerProfile[] = DEMO_ADMIN_CUSTOMERS
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const lead = bundle.leads.find((l) => l.id === leadId);
    if (!lead) return { data: null, error: 'Lead not found.' };
    if (!lead.lead_code) return { data: null, error: 'Generate a Lead ID first.' };
    const matched =
      knownCustomers.find(
        (c) => normalizeLeadMobile(c.mobile ?? '') === lead.normalized_mobile
      ) ?? null;
    return { data: { lead, customer: matched }, error: null };
  }
  return callEdgeFunction<{ lead: LeadRecord; customer: CustomerProfile | null }>(
    'lead-management-ops',
    { action: 'convert_lead_lookup_customer', lead_id: leadId },
    accessToken
  );
}

export async function prepareLeadConversionAction(
  accessToken: string | null,
  isDemoMode: boolean,
  actor: CustomerProfile | null,
  payload: {
    lead_id: string;
    executive_id: string;
    create_customer_if_missing: boolean;
    customer_name?: string;
  },
  knownCustomers: CustomerProfile[] = DEMO_ADMIN_CUSTOMERS,
  staffList: CustomerProfile[] = DEMO_STAFF_LIST
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const idx = bundle.leads.findIndex((l) => l.id === payload.lead_id);
    if (idx === -1) return { data: null, error: 'Lead not found.' };
    const lead = bundle.leads[idx];
    if (!lead.lead_code) return { data: null, error: 'Lead ID is required before conversion.' };

    let matched =
      knownCustomers.find(
        (c) => normalizeLeadMobile(c.mobile ?? '') === lead.normalized_mobile
      ) ?? null;
    let generatedPin: string | null = null;
    if (!matched && payload.create_customer_if_missing) {
      generatedPin = String(Math.floor(100000 + Math.random() * 900000));
      matched = {
        id: `cust-lead-${Date.now()}`,
        full_name: payload.customer_name?.trim() || lead.customer_name || `Customer ${lead.normalized_mobile.slice(-4)}`,
        mobile: `+91 ${lead.normalized_mobile}`,
        email: null,
        role: 'customer',
        account_status: 'approved',
        is_active: true,
        customer_code: `VON${lead.normalized_mobile.slice(-6)}`,
        state: 'Maharashtra',
      };
    }
    const exec = staffList.find((s) => s.id === payload.executive_id);
    const updated: LeadRecord = {
      ...lead,
      customer_id: matched?.id ?? lead.customer_id ?? null,
      customer_name: payload.customer_name?.trim() || lead.customer_name,
      assigned_executive_id: payload.executive_id,
      assigned_executive_name: exec?.full_name ?? actor?.full_name ?? 'Executive',
      status: lead.status === 'Converted' ? 'Converted' : 'Ready to Apply',
      updated_at: new Date().toISOString(),
    };
    bundle.leads[idx] = updated;
    appendDemoLeadActivity(
      bundle,
      lead.id,
      actor,
      'conversion_prepared',
      `Prepared for conversion under ${updated.assigned_executive_name}${
        matched?.customer_code ? ` (Customer ${matched.customer_code})` : ''
      }.`
    );
    saveDemoLeadBundle(bundle);
    return { data: { lead: updated, customer: matched, generated_pin: generatedPin }, error: null };
  }

  return callEdgeFunction<{
    lead: LeadRecord;
    customer: CustomerProfile | null;
    generated_pin: string | null;
  }>('lead-management-ops', { action: 'convert_lead_prepare', ...payload }, accessToken);
}

export async function adminSaveLeadSettingsAction(
  accessToken: string | null,
  isDemoMode: boolean,
  settings: Partial<LeadManagementSettings>
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const updated: LeadManagementSettings = {
      ...bundle.settings,
      ...settings,
      lead_manager_permissions: {
        ...bundle.settings.lead_manager_permissions,
        ...(settings.lead_manager_permissions ?? {}),
        modify_applications: false,
      },
      updated_at: new Date().toISOString(),
    };
    bundle.settings = updated;
    saveDemoLeadBundle(bundle);
    return { data: { settings: updated }, error: null };
  }
  return callEdgeFunction<{ settings: LeadManagementSettings }>(
    'lead-management-ops',
    { action: 'admin_save_lead_settings', ...settings },
    accessToken
  );
}

export async function adminSaveWhatsAppTemplateAction(
  accessToken: string | null,
  isDemoMode: boolean,
  template: {
    id?: string;
    title: string;
    category_tag: LeadWhatsAppTemplateTag;
    service_category_slug?: string | null;
    body_template: string;
    is_active: boolean;
  }
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    const nowIso = new Date().toISOString();
    if (template.id) {
      let saved: LeadWhatsAppTemplate | null = null;
      bundle.templates = bundle.templates.map((t) => {
        if (t.id === template.id) {
          saved = { ...t, ...template, updated_at: nowIso };
          return saved;
        }
        return t;
      });
      saveDemoLeadBundle(bundle);
      return { data: saved ? { template: saved } : null, error: saved ? null : 'Template not found.' };
    }
    const created: LeadWhatsAppTemplate = {
      id: `wa-tpl-${Date.now()}`,
      template_key: `${template.category_tag}_${Date.now()}`,
      title: template.title,
      category_tag: template.category_tag,
      service_category_slug: template.service_category_slug ?? null,
      body_template: template.body_template,
      is_active: template.is_active,
      created_at: nowIso,
      updated_at: nowIso,
    };
    bundle.templates = [...bundle.templates, created];
    saveDemoLeadBundle(bundle);
    return { data: { template: created }, error: null };
  }
  return callEdgeFunction<{ template: LeadWhatsAppTemplate }>(
    'lead-management-ops',
    { action: 'admin_save_whatsapp_template', ...template },
    accessToken
  );
}

export async function adminDeleteWhatsAppTemplateAction(
  accessToken: string | null,
  isDemoMode: boolean,
  templateId: string
) {
  if (isDemoMode || !accessToken) {
    const bundle = loadDemoLeadBundle();
    bundle.templates = bundle.templates.filter((t) => t.id !== templateId);
    saveDemoLeadBundle(bundle);
    return { data: { success: true }, error: null };
  }
  return callEdgeFunction<{ success: boolean }>(
    'lead-management-ops',
    { action: 'admin_delete_whatsapp_template', id: templateId },
    accessToken
  );
}
