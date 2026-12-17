import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = Deno.env.get('ALLOWED_ORIGIN');
  const requestOrigin = req.headers.get('Origin');
  const allowOrigin = configuredOrigin || requestOrigin || 'https://bufogcathoyabdpoghbm.supabase.co';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

const VALID_LEAD_STATUSES = new Set([
  'New Lead',
  'Call Not Received',
  'Interested',
  'Will Think Later',
  'Follow-up Required',
  'Ready to Apply',
  'Not Interested',
  'Converted',
]);

const VALID_TEMPLATE_TAGS = new Set([
  'document_checklist',
  'followup_reminder',
  'interested',
  'call_not_received',
  'documents_pending',
  'custom',
]);

const VALID_WA_LOG_STATUSES = new Set(['prepared', 'confirmed_sent', 'failed', 'skipped']);
const PBKDF2_ITERATIONS = 210_000;

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

async function derivePinHash(pin: string, saltBytes: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return toBase64(new Uint8Array(derivedBits));
}

async function deriveAuthPassword(userId: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId));
  return toBase64(new Uint8Array(sig)) + '!V1';
}

function normalizeIndianMobile(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '').slice(-10);
}

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authPepper = Deno.env.get('VENUS_AUTH_PEPPER') ?? serviceRoleKey;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: actorProfile } = await admin
      .from('profiles')
      .select('id, role, is_active, full_name, staff_code, permissions')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (
      !actorProfile ||
      !['staff', 'lead_manager', 'admin', 'super_admin'].includes(actorProfile.role) ||
      actorProfile.is_active === false
    ) {
      return json({ error: 'Forbidden: Operations or Admin privileges required.' }, 403);
    }

    const actorId = actorProfile.id;
    const actorName = actorProfile.full_name || 'Team Member';
    const actorRole = actorProfile.role as 'staff' | 'lead_manager' | 'admin' | 'super_admin';
    const isAdmin = actorRole === 'admin' || actorRole === 'super_admin';
    const isLeadManager = actorRole === 'lead_manager';
    const actorPerms = (actorProfile.permissions && typeof actorProfile.permissions === 'object'
      ? actorProfile.permissions
      : {}) as Record<string, boolean | undefined>;

    const body = await req.json();
    const action = String(body.action ?? '');

    const getSettings = async () => {
      await admin.from('lead_management_settings').upsert({ id: 1 }, { onConflict: 'id', ignoreDuplicates: true });
      const { data } = await admin
        .from('lead_management_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      return (
        data ?? {
          id: 1,
          lead_id_prefix: 'LD',
          next_lead_seq: 1,
          default_bulk_delay_sec: 8,
          followup_reminder_hours: 24,
          duplicate_message_cooldown_min: 60,
          lead_manager_permissions: {
            assign_leads: true,
            export_reports: true,
            view_archived: true,
            modify_applications: false,
          },
          updated_at: new Date().toISOString(),
        }
      );
    };

    const logActivity = async (
      leadId: string,
      actionType: string,
      summary: string,
      metadata: Record<string, unknown> = {}
    ) => {
      await admin.from('lead_activities').insert({
        lead_id: leadId,
        actor_id: actorId,
        actor_name: actorName,
        actor_role: actorRole,
        action_type: actionType,
        summary,
        metadata,
      });
    };

    const logAudit = async (
      auditAction: string,
      entityId: string | null,
      metadata: Record<string, unknown> = {},
      entityType = 'leads'
    ) => {
      await admin.from('audit_logs').insert({
        actor_id: actorId,
        action: auditAction,
        entity_type: entityType,
        entity_id: entityId,
        metadata: { actor_role: actorRole, ...metadata },
      });
    };

    if (action === 'get_workspace_data') {
      const [settings, leadsRes, activitiesRes, templatesRes, waLogsRes, catsRes, servicesRes, staffRes, customersRes] =
        await Promise.all([
          getSettings(),
          admin.from('leads').select('*').order('created_at', { ascending: false }).limit(800),
          admin.from('lead_activities').select('*').order('created_at', { ascending: false }).limit(1500),
          admin.from('lead_whatsapp_templates').select('*').order('created_at', { ascending: true }),
          admin.from('lead_whatsapp_logs').select('*').order('created_at', { ascending: false }).limit(1000),
          admin.from('service_categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
          admin.from('services').select('*').eq('is_active', true).order('name', { ascending: true }),
          admin
            .from('profiles')
            .select('id, full_name, mobile, email, role, is_active, staff_code, department, permissions')
            .in('role', ['staff', 'lead_manager'])
            .order('full_name', { ascending: true }),
          admin
            .from('profiles')
            .select('id, full_name, mobile, email, customer_code, city, state, role')
            .eq('role', 'customer')
            .order('created_at', { ascending: false })
            .limit(400),
        ]);

      return json({
        settings,
        leads: leadsRes.data ?? [],
        activities: activitiesRes.data ?? [],
        templates: templatesRes.data ?? [],
        whatsapp_logs: waLogsRes.data ?? [],
        categories: catsRes.data ?? [],
        services: servicesRes.data ?? [],
        staff: staffRes.data ?? [],
        customers: customersRes.data ?? [],
      });
    }

    if (action === 'create_lead') {
      const mobileDigits = normalizeIndianMobile(body.mobile_number);
      if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
        return json({ error: 'Please enter a valid 10-digit Indian mobile number.' }, 400);
      }

      const customerName = body.customer_name ? String(body.customer_name).trim().slice(0, 100) : null;
      const categoryIdInput = body.category_id ? String(body.category_id).trim() : null;
      const serviceIdInput = body.service_id ? String(body.service_id).trim() : null;
      const categoryNameInput = body.category_name ? String(body.category_name).trim().slice(0, 100) : null;
      const leadSource = body.lead_source ? String(body.lead_source).trim().slice(0, 80) : 'Application Enquiry';
      const notes = body.notes ? String(body.notes).trim().slice(0, 600) : null;
      const initialStatusRaw = body.status ? String(body.status).trim() : '';
      const whatsappMessage = body.whatsapp_message ? String(body.whatsapp_message).trim() : null;

      let resolvedService: {
        id: string;
        name: string;
        category: string;
        category_id?: string | null;
        required_documents?: unknown;
      } | null = null;

      if (serviceIdInput) {
        const { data: svc } = await admin
          .from('services')
          .select('id, name, category, category_id, required_documents')
          .eq('id', serviceIdInput)
          .maybeSingle();
        if (svc) resolvedService = svc;
      }

      let resolvedCategory: { id: string; name: string } | null = null;
      if (categoryIdInput) {
        const { data: cat } = await admin
          .from('service_categories')
          .select('id, name')
          .eq('id', categoryIdInput)
          .maybeSingle();
        if (cat) resolvedCategory = cat;
      } else if (resolvedService?.category_id) {
        const { data: cat } = await admin
          .from('service_categories')
          .select('id, name')
          .eq('id', resolvedService.category_id)
          .maybeSingle();
        if (cat) resolvedCategory = cat;
      } else if (resolvedService?.category || categoryNameInput) {
        const targetCatName = resolvedService?.category || categoryNameInput!;
        const { data: cat } = await admin
          .from('service_categories')
          .select('id, name')
          .ilike('name', targetCatName)
          .limit(1)
          .maybeSingle();
        if (cat) resolvedCategory = cat;
      }

      const categoryName = resolvedCategory?.name || resolvedService?.category || categoryNameInput || 'Other Services';
      const serviceName = resolvedService?.name || (body.service_name ? String(body.service_name).trim() : null);
      const rawReqDocs = Array.isArray(body.required_documents_snapshot)
        ? body.required_documents_snapshot
        : Array.isArray(resolvedService?.required_documents)
        ? resolvedService!.required_documents
        : [];
      const reqDocs = rawReqDocs
        .map((d: unknown) =>
          typeof d === 'string'
            ? d.trim()
            : String((d as Record<string, unknown>)?.label ?? (d as Record<string, unknown>)?.name ?? '').trim()
        )
        .filter((s: string) => s.length > 0);

      const settings = await getSettings();
      const now = new Date();
      const nowIso = now.toISOString();
      const defaultFollowupAt = new Date(
        now.getTime() + Number(settings.followup_reminder_hours ?? 24) * 3600_000
      ).toISOString();

      const nextFollowupAt = body.next_followup_at
        ? String(body.next_followup_at)
        : leadSource === 'Application Enquiry'
        ? defaultFollowupAt
        : null;

      const desiredStatus =
        VALID_LEAD_STATUSES.has(initialStatusRaw) && initialStatusRaw !== 'Converted'
          ? initialStatusRaw
          : leadSource === 'Application Enquiry'
          ? 'Follow-up Required'
          : 'New Lead';

      // Prevent duplicate active non-converted lead for same mobile + category
      const { data: existingDup } = await admin
        .from('leads')
        .select('*')
        .eq('normalized_mobile', mobileDigits)
        .eq('category_name', categoryName)
        .eq('is_archived', false)
        .neq('status', 'Converted')
        .limit(1)
        .maybeSingle();

      if (existingDup) {
        const updatedNotes = notes
          ? [existingDup.notes_summary, notes].filter(Boolean).join('\n• ').slice(0, 1500)
          : existingDup.notes_summary;

        const { data: updatedLead, error: updErr } = await admin
          .from('leads')
          .update({
            customer_name: existingDup.customer_name || customerName,
            service_id: resolvedService?.id ?? existingDup.service_id,
            service_name: serviceName ?? existingDup.service_name,
            required_documents_snapshot: reqDocs.length > 0 ? reqDocs : existingDup.required_documents_snapshot,
            status: desiredStatus === 'Follow-up Required' ? 'Follow-up Required' : existingDup.status,
            next_followup_at: nextFollowupAt || existingDup.next_followup_at,
            notes_summary: updatedNotes,
            updated_at: nowIso,
          })
          .eq('id', existingDup.id)
          .select('*')
          .single();

        if (updErr || !updatedLead) {
          return json({ error: updErr?.message ?? 'Could not update existing active lead.' }, 400);
        }

        await logActivity(
          existingDup.id,
          'duplicate_enquiry_merged',
          `Re-enquired via ${leadSource}${serviceName ? ` (${serviceName})` : ''}; added to follow-up.`,
          { lead_source: leadSource, service_name: serviceName }
        );

        let waLog = null;
        if (whatsappMessage) {
          const { data: waRow } = await admin
            .from('lead_whatsapp_logs')
            .insert({
              lead_id: existingDup.id,
              message_type: 'document_checklist',
              message_body: whatsappMessage,
              recipient_mobile: mobileDigits,
              sent_by: actorId,
              sent_by_name: actorName,
              status: 'confirmed_sent',
              duplicate_guard_hash: `checklist_${mobileDigits}_${categoryName.toLowerCase()}`,
            })
            .select('*')
            .maybeSingle();
          waLog = waRow ?? null;
        }

        return json({ lead: updatedLead, whatsapp_log: waLog, merged_existing: true });
      }

      const assignedStaffId =
        body.assigned_staff_id
          ? String(body.assigned_staff_id)
          : actorRole === 'staff'
          ? actorId
          : null;
      let assignedStaffName: string | null = assignedStaffId === actorId ? actorName : null;

      if (assignedStaffId && !assignedStaffName) {
        const { data: st } = await admin.from('profiles').select('full_name').eq('id', assignedStaffId).maybeSingle();
        assignedStaffName = st?.full_name ?? null;
      }

      const { data: insertedLead, error: insErr } = await admin
        .from('leads')
        .insert({
          customer_name: customerName,
          mobile_number: `+91 ${mobileDigits}`,
          normalized_mobile: mobileDigits,
          category_id: resolvedCategory?.id ?? null,
          category_name: categoryName,
          service_id: resolvedService?.id ?? null,
          service_name: serviceName,
          required_documents_snapshot: reqDocs,
          lead_source: leadSource,
          status: desiredStatus,
          assigned_staff_id: assignedStaffId,
          assigned_staff_name: assignedStaffName,
          created_by: actorId,
          created_by_name: actorName,
          next_followup_at: nextFollowupAt,
          notes_summary: notes,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('*')
        .single();

      if (insErr || !insertedLead) {
        return json({ error: insErr?.message ?? 'Could not save lead.' }, 400);
      }

      await logActivity(
        insertedLead.id,
        'lead_created',
        `Lead created via ${leadSource}${serviceName ? ` for ${serviceName}` : ` in ${categoryName}`}.`,
        { lead_source: leadSource, category_name: categoryName, service_name: serviceName, status: desiredStatus }
      );

      let waLog = null;
      if (whatsappMessage) {
        const { data: waRow } = await admin
          .from('lead_whatsapp_logs')
          .insert({
            lead_id: insertedLead.id,
            message_type: 'document_checklist',
            message_body: whatsappMessage,
            recipient_mobile: mobileDigits,
            sent_by: actorId,
            sent_by_name: actorName,
            status: 'confirmed_sent',
            duplicate_guard_hash: `checklist_${mobileDigits}_${categoryName.toLowerCase()}`,
          })
          .select('*')
          .maybeSingle();
        waLog = waRow ?? null;

        await logActivity(
          insertedLead.id,
          'whatsapp_sent',
          `Document checklist prepared for WhatsApp (${mobileDigits}).`,
          { message_type: 'document_checklist' }
        );
      }

      await logAudit('lead_created', insertedLead.id, { category_name: categoryName, lead_source: leadSource });
      return json({ lead: insertedLead, whatsapp_log: waLog, merged_existing: false });
    }

    if (action === 'generate_lead_id') {
      if (isLeadManager) {
        return json({ error: 'Forbidden: Lead Manager is not permitted to create Lead IDs.' }, 403);
      }
      if (!isAdmin && actorPerms.create_lead_id === false) {
        return json({ error: 'Forbidden: Your Staff permissions do not allow Lead ID creation.' }, 403);
      }

      const leadId = String(body.lead_id ?? '').trim();
      if (!leadId) return json({ error: 'Lead ID reference is required.' }, 400);

      const { data: rpcData, error: rpcErr } = await admin.rpc('generate_unique_lead_code', {
        p_lead_id: leadId,
        p_actor_id: actorId,
      });

      if (rpcErr) {
        const statusCode = rpcErr.message.toLowerCase().includes('forbidden') ? 403 : 400;
        return json({ error: rpcErr.message }, statusCode);
      }

      const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      const { data: updatedLead } = await admin.from('leads').select('*').eq('id', leadId).maybeSingle();
      await logAudit('lead_id_generated', leadId, { lead_code: row?.lead_code });

      return json({
        lead: updatedLead,
        lead_code: row?.lead_code,
        already_existed: Boolean(row?.already_existed),
      });
    }

    if (action === 'update_lead_status') {
      const leadId = String(body.lead_id ?? '').trim();
      const nextStatus = String(body.status ?? '').trim();
      const note = body.note ? String(body.note).trim().slice(0, 500) : null;

      if (!leadId || !VALID_LEAD_STATUSES.has(nextStatus)) {
        return json({ error: 'Invalid lead status.' }, 400);
      }

      const { data: existing } = await admin.from('leads').select('*').eq('id', leadId).maybeSingle();
      if (!existing) return json({ error: 'Lead not found.' }, 404);

      if (nextStatus === 'Converted' && !isAdmin && !existing.converted_application_id) {
        return json(
          { error: 'Leads can only become Converted after an application is created via Convert to Application.' },
          400
        );
      }

      const nowIso = new Date().toISOString();
      const nextNotes = note
        ? [existing.notes_summary, `[${nextStatus}] ${note}`].filter(Boolean).join('\n• ').slice(0, 2000)
        : existing.notes_summary;

      const { data: updated, error: updErr } = await admin
        .from('leads')
        .update({
          status: nextStatus,
          notes_summary: nextNotes,
          updated_at: nowIso,
        })
        .eq('id', leadId)
        .select('*')
        .single();

      if (updErr || !updated) return json({ error: updErr?.message ?? 'Failed to update status.' }, 400);

      await logActivity(
        leadId,
        'status_changed',
        `Status changed from ${existing.status} to ${nextStatus}${note ? ` — ${note}` : ''}.`,
        { previous_status: existing.status, new_status: nextStatus }
      );
      await logAudit('lead_status_changed', leadId, { from: existing.status, to: nextStatus });

      return json({ lead: updated });
    }

    if (action === 'add_lead_note') {
      const leadId = String(body.lead_id ?? '').trim();
      const note = String(body.note ?? '').trim().slice(0, 800);
      if (!leadId || !note) return json({ error: 'Note text is required.' }, 400);

      const { data: existing } = await admin.from('leads').select('id, notes_summary').eq('id', leadId).maybeSingle();
      if (!existing) return json({ error: 'Lead not found.' }, 404);

      const stamped = `${actorName} (${new Date().toLocaleDateString('en-IN')}): ${note}`;
      const combined = [existing.notes_summary, stamped].filter(Boolean).join('\n• ').slice(0, 2500);

      const { data: updated, error: updErr } = await admin
        .from('leads')
        .update({ notes_summary: combined, updated_at: new Date().toISOString() })
        .eq('id', leadId)
        .select('*')
        .single();

      if (updErr || !updated) return json({ error: updErr?.message ?? 'Could not save note.' }, 400);

      await logActivity(leadId, 'note_added', note, {});
      return json({ lead: updated });
    }

    if (action === 'schedule_followup') {
      const leadId = String(body.lead_id ?? '').trim();
      const nextFollowupAt = String(body.next_followup_at ?? '').trim();
      const note = body.note ? String(body.note).trim().slice(0, 400) : null;

      if (!leadId || !nextFollowupAt || Number.isNaN(new Date(nextFollowupAt).getTime())) {
        return json({ error: 'Valid follow-up date and time is required.' }, 400);
      }

      const { data: existing } = await admin.from('leads').select('id, status, notes_summary').eq('id', leadId).maybeSingle();
      if (!existing) return json({ error: 'Lead not found.' }, 404);

      const nextStatus =
        existing.status === 'New Lead' || existing.status === 'Call Not Received'
          ? 'Follow-up Required'
          : existing.status;

      const { data: updated, error: updErr } = await admin
        .from('leads')
        .update({
          next_followup_at: new Date(nextFollowupAt).toISOString(),
          status: nextStatus,
          notes_summary: note
            ? [existing.notes_summary, `Follow-up scheduled: ${note}`].filter(Boolean).join('\n• ').slice(0, 2500)
            : existing.notes_summary,
          updated_at: new Date().toISOString(),
        })
        .eq('id', leadId)
        .select('*')
        .single();

      if (updErr || !updated) return json({ error: updErr?.message ?? 'Could not schedule follow-up.' }, 400);

      await logActivity(
        leadId,
        'followup_scheduled',
        `Next follow-up scheduled for ${new Date(nextFollowupAt).toLocaleString('en-IN')}${note ? ` (${note})` : ''}.`,
        { next_followup_at: nextFollowupAt }
      );
      return json({ lead: updated });
    }

    if (action === 'log_call') {
      const leadId = String(body.lead_id ?? '').trim();
      const outcomeNote = body.note ? String(body.note).trim().slice(0, 400) : null;
      if (!leadId) return json({ error: 'Lead ID is required.' }, 400);

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await admin
        .from('leads')
        .update({ last_call_at: nowIso, updated_at: nowIso })
        .eq('id', leadId)
        .select('*')
        .single();

      if (updErr || !updated) return json({ error: updErr?.message ?? 'Could not record call.' }, 400);

      await logActivity(
        leadId,
        'call_logged',
        `Call initiated/logged${outcomeNote ? `: ${outcomeNote}` : '.'}`,
        { last_call_at: nowIso }
      );
      return json({ lead: updated });
    }

    if (action === 'assign_lead') {
      const settings = await getSettings();
      const lmPerm = (settings.lead_manager_permissions ?? {}) as Record<string, boolean | undefined>;

      if (isLeadManager) {
        if (lmPerm.assign_leads === false || actorPerms.assign_leads === false) {
          return json({ error: 'Forbidden: Admin has disabled lead assignment for Lead Managers.' }, 403);
        }
      } else if (!isAdmin && actorPerms.assign_leads === false) {
        return json({ error: 'Forbidden: You do not have permission to assign or transfer leads.' }, 403);
      }

      const leadId = String(body.lead_id ?? '').trim();
      const targetStaffId = body.staff_id ? String(body.staff_id).trim() : null;
      const roleTarget = body.target_field === 'executive' ? 'executive' : 'staff';

      if (!leadId) return json({ error: 'Lead reference is required.' }, 400);

      let targetName: string | null = null;
      if (targetStaffId) {
        const { data: targetProf } = await admin
          .from('profiles')
          .select('id, full_name, role, is_active')
          .eq('id', targetStaffId)
          .maybeSingle();

        if (!targetProf || targetProf.is_active === false || !['staff', 'lead_manager'].includes(targetProf.role)) {
          return json({ error: 'Target staff member is inactive or invalid.' }, 400);
        }
        targetName = targetProf.full_name;
      }

      const patch =
        roleTarget === 'executive'
          ? {
              assigned_executive_id: targetStaffId,
              assigned_executive_name: targetName,
              updated_at: new Date().toISOString(),
            }
          : {
              assigned_staff_id: targetStaffId,
              assigned_staff_name: targetName,
              updated_at: new Date().toISOString(),
            };

      const { data: updated, error: updErr } = await admin
        .from('leads')
        .update(patch)
        .eq('id', leadId)
        .select('*')
        .single();

      if (updErr || !updated) return json({ error: updErr?.message ?? 'Could not assign lead.' }, 400);

      await logActivity(
        leadId,
        'lead_assigned',
        targetName
          ? `Assigned ${roleTarget === 'executive' ? 'Application Executive' : 'Lead Owner'} to ${targetName}.`
          : `Unassigned ${roleTarget === 'executive' ? 'Application Executive' : 'Lead Owner'}.`,
        { target_field: roleTarget, target_staff_id: targetStaffId, target_name: targetName }
      );
      await logAudit('lead_assigned', leadId, { target_field: roleTarget, target_staff_id: targetStaffId });

      return json({ lead: updated });
    }

    if (action === 'archive_leads') {
      if (!isAdmin && actorPerms.archive_leads === false) {
        return json({ error: 'Forbidden: You do not have permission to archive leads.' }, 403);
      }

      const leadIds = Array.isArray(body.lead_ids)
        ? body.lead_ids.map((x: unknown) => String(x)).filter(Boolean)
        : [];
      if (leadIds.length === 0) return json({ error: 'Select at least one Not Interested lead to archive.' }, 400);

      const { data: candidates } = await admin
        .from('leads')
        .select('id, status, is_archived')
        .in('id', leadIds);

      const validIds = (candidates ?? [])
        .filter((l) => l.status === 'Not Interested' && !l.is_archived)
        .map((l) => l.id);

      if (validIds.length === 0) {
        return json({ error: 'Only active "Not Interested" leads can be archived.' }, 400);
      }

      const nowIso = new Date().toISOString();
      const { data: archivedRows, error: archErr } = await admin
        .from('leads')
        .update({
          is_archived: true,
          archived_at: nowIso,
          archived_by: actorId,
          updated_at: nowIso,
        })
        .in('id', validIds)
        .select('*');

      if (archErr) return json({ error: archErr.message }, 400);

      for (const id of validIds) {
        await logActivity(id, 'lead_archived', 'Not Interested lead archived (soft archive).', {});
      }
      await logAudit('leads_archived', null, { lead_ids: validIds, count: validIds.length });

      return json({ leads: archivedRows ?? [], archived_count: validIds.length });
    }

    if (action === 'restore_leads') {
      if (!isAdmin) {
        return json({ error: 'Forbidden: Only Admin / Super Admin can restore archived leads.' }, 403);
      }

      const leadIds = Array.isArray(body.lead_ids)
        ? body.lead_ids.map((x: unknown) => String(x)).filter(Boolean)
        : [];
      if (leadIds.length === 0) return json({ error: 'Select at least one archived lead to restore.' }, 400);

      const { data: rowsToRestore } = await admin
        .from('leads')
        .select('*')
        .in('id', leadIds)
        .eq('is_archived', true);

      const restored: unknown[] = [];
      const skippedConflicts: string[] = [];
      const nowIso = new Date().toISOString();

      for (const row of rowsToRestore ?? []) {
        const { data: conflict } = await admin
          .from('leads')
          .select('id')
          .eq('normalized_mobile', row.normalized_mobile)
          .eq('category_name', row.category_name)
          .eq('is_archived', false)
          .neq('status', 'Converted')
          .limit(1)
          .maybeSingle();

        if (conflict) {
          skippedConflicts.push(row.mobile_number);
          continue;
        }

        const nextStatus = row.status === 'Not Interested' ? 'Follow-up Required' : row.status;
        const { data: restoredRow } = await admin
          .from('leads')
          .update({
            is_archived: false,
            archived_at: null,
            archived_by: null,
            status: nextStatus,
            updated_at: nowIso,
          })
          .eq('id', row.id)
          .select('*')
          .single();

        if (restoredRow) {
          restored.push(restoredRow);
          await logActivity(row.id, 'lead_restored', `Archived lead restored by Admin (${actorName}).`, {});
        }
      }

      await logAudit('leads_restored', null, { restored_count: restored.length, skippedConflicts });
      return json({ leads: restored, skipped_conflicts: skippedConflicts });
    }

    if (action === 'log_whatsapp_send') {
      const leadId = String(body.lead_id ?? '').trim();
      const messageType = String(body.message_type ?? 'custom').trim();
      const messageBody = String(body.message_body ?? '').trim();
      const status = VALID_WA_LOG_STATUSES.has(String(body.status)) ? String(body.status) : 'confirmed_sent';
      const templateId = body.template_id ? String(body.template_id).trim() : null;
      const forceSend = Boolean(body.force_send);

      if (!leadId || !messageBody) {
        return json({ error: 'Lead and message text are required.' }, 400);
      }

      const { data: leadRow } = await admin
        .from('leads')
        .select('id, normalized_mobile, status')
        .eq('id', leadId)
        .maybeSingle();

      if (!leadRow) return json({ error: 'Lead not found.' }, 404);

      const settings = await getSettings();
      const cooldownMin = Math.max(1, Number(settings.duplicate_message_cooldown_min ?? 60));
      const guardHash = `${messageType}:${messageBody.slice(0, 80).toLowerCase()}`;

      if (!forceSend && status === 'confirmed_sent') {
        const sinceIso = new Date(Date.now() - cooldownMin * 60_000).toISOString();
        const { data: recentDup } = await admin
          .from('lead_whatsapp_logs')
          .select('id, created_at')
          .eq('lead_id', leadId)
          .eq('duplicate_guard_hash', guardHash)
          .eq('status', 'confirmed_sent')
          .gte('created_at', sinceIso)
          .limit(1)
          .maybeSingle();

        if (recentDup) {
          return json(
            {
              error: `Duplicate prevention: Same message was already confirmed within the last ${cooldownMin} minutes.`,
              duplicate_blocked: true,
            },
            409
          );
        }
      }

      const { data: logRow, error: logErr } = await admin
        .from('lead_whatsapp_logs')
        .insert({
          lead_id: leadId,
          template_id: templateId,
          message_type: messageType,
          message_body: messageBody,
          recipient_mobile: leadRow.normalized_mobile,
          sent_by: actorId,
          sent_by_name: actorName,
          status,
          duplicate_guard_hash: guardHash,
        })
        .select('*')
        .single();

      if (logErr || !logRow) return json({ error: logErr?.message ?? 'Could not record WhatsApp log.' }, 400);

      await logActivity(
        leadId,
        `whatsapp_${status}`,
        `WhatsApp ${messageType.replace(/_/g, ' ')} marked as ${status.replace(/_/g, ' ')}.`,
        { template_id: templateId, status }
      );

      return json({ log: logRow });
    }

    if (action === 'convert_lead_lookup_customer') {
      if (isLeadManager) {
        return json({ error: 'Forbidden: Lead Manager cannot convert leads into customer applications.' }, 403);
      }

      const leadId = String(body.lead_id ?? '').trim();
      if (!leadId) return json({ error: 'Lead reference is required.' }, 400);

      const { data: leadRow } = await admin.from('leads').select('*').eq('id', leadId).maybeSingle();
      if (!leadRow) return json({ error: 'Lead not found.' }, 404);
      if (!leadRow.lead_code) {
        return json({ error: 'Please create a unique Lead ID before converting this lead to an application.' }, 400);
      }

      const digits = leadRow.normalized_mobile;
      const mobileE164 = `+91${digits}`;
      let customerId: string | null = leadRow.customer_id ?? null;

      if (!customerId) {
        const { data: cred } = await admin
          .from('customer_pin_credentials')
          .select('user_id')
          .eq('mobile_e164', mobileE164)
          .maybeSingle();
        if (cred?.user_id) customerId = cred.user_id;
      }

      if (!customerId) {
        const { data: prof } = await admin
          .from('profiles')
          .select('id')
          .or(`mobile.eq.${mobileE164},mobile.eq.${digits}`)
          .limit(1)
          .maybeSingle();
        if (prof?.id) customerId = prof.id;
      }

      const { data: customer } = customerId
        ? await admin
            .from('profiles')
            .select('id, full_name, mobile, email, customer_code, city, state, role')
            .eq('id', customerId)
            .maybeSingle()
        : { data: null };

      return json({ lead: leadRow, customer: customer ?? null });
    }

    if (action === 'convert_lead_prepare') {
      if (isLeadManager) {
        return json({ error: 'Forbidden: Lead Manager cannot convert leads into applications.' }, 403);
      }
      if (!isAdmin && actorPerms.convert_leads === false) {
        return json({ error: 'Forbidden: Your account does not have Lead conversion permission.' }, 403);
      }

      const leadId = String(body.lead_id ?? '').trim();
      const executiveId = body.executive_id ? String(body.executive_id).trim() : actorId;
      const createCustomerIfMissing = Boolean(body.create_customer_if_missing);
      const overrideCustomerName = body.customer_name ? String(body.customer_name).trim().slice(0, 100) : null;

      const { data: leadRow } = await admin.from('leads').select('*').eq('id', leadId).maybeSingle();
      if (!leadRow) return json({ error: 'Lead not found.' }, 404);
      if (!leadRow.lead_code) {
        return json({ error: 'Lead ID must be generated before assigning for Application Conversion.' }, 400);
      }

      const digits = leadRow.normalized_mobile;
      const mobileE164 = `+91${digits}`;
      let customerId: string | null = leadRow.customer_id ?? null;
      let generatedPin: string | null = null;

      if (!customerId) {
        const { data: cred } = await admin
          .from('customer_pin_credentials')
          .select('user_id')
          .eq('mobile_e164', mobileE164)
          .maybeSingle();
        if (cred?.user_id) customerId = cred.user_id;
      }

      if (!customerId) {
        const { data: prof } = await admin
          .from('profiles')
          .select('id')
          .or(`mobile.eq.${mobileE164},mobile.eq.${digits}`)
          .limit(1)
          .maybeSingle();
        if (prof?.id) customerId = prof.id;
      }

      if (!customerId && createCustomerIfMissing) {
        const custFullName = overrideCustomerName || leadRow.customer_name || `Customer ${digits.slice(-4)}`;
        const internalEmail = `customer.${digits}@venusone.internal`;
        const initialPassword = toBase64(crypto.getRandomValues(new Uint8Array(32)));

        const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
          email: internalEmail,
          password: initialPassword,
          email_confirm: true,
          user_metadata: {
            full_name: custFullName,
            mobile: mobileE164,
            role: 'customer',
          },
        });

        if (createErr || !createdUser.user) {
          return json({ error: createErr?.message ?? 'Could not create Customer ID.' }, 400);
        }

        customerId = createdUser.user.id;
        const derivedPwd = await deriveAuthPassword(customerId, authPepper);
        await admin.auth.admin.updateUserById(customerId, { password: derivedPwd });

        const randBuf = new Uint32Array(1);
        crypto.getRandomValues(randBuf);
        const tempPin = String(100000 + (randBuf[0] % 900000));
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const pinHash = await derivePinHash(tempPin, saltBytes);
        const pinSalt = toBase64(saltBytes);

        const { error: credErr } = await admin.from('customer_pin_credentials').insert({
          user_id: customerId,
          mobile_e164: mobileE164,
          pin_hash: pinHash,
          pin_salt: pinSalt,
        });

        if (credErr) {
          await admin.auth.admin.deleteUser(customerId);
          return json({ error: 'Could not initialize customer credentials.' }, 500);
        }

        const customerCode = `VON${digits.slice(-6)}`;
        await admin.from('profiles').upsert({
          id: customerId,
          full_name: custFullName,
          mobile: mobileE164,
          role: 'customer',
          account_status: 'approved',
          is_active: true,
          customer_code: customerCode,
          state: 'Maharashtra',
        });
        generatedPin = tempPin;
      }

      const { data: execProfile } = await admin
        .from('profiles')
        .select('id, full_name, role')
        .eq('id', executiveId)
        .maybeSingle();

      const execName = execProfile?.full_name || actorName;
      const nowIso = new Date().toISOString();

      const { data: updatedLead, error: updErr } = await admin
        .from('leads')
        .update({
          customer_id: customerId,
          customer_name: overrideCustomerName || leadRow.customer_name,
          assigned_executive_id: executiveId,
          assigned_executive_name: execName,
          status: leadRow.status === 'Converted' ? 'Converted' : 'Ready to Apply',
          updated_at: nowIso,
        })
        .eq('id', leadId)
        .select('*')
        .single();

      if (updErr || !updatedLead) return json({ error: updErr?.message ?? 'Could not prepare lead conversion.' }, 400);

      const { data: linkedCustomer } = customerId
        ? await admin
            .from('profiles')
            .select('id, full_name, mobile, email, customer_code, city, state, role')
            .eq('id', customerId)
            .maybeSingle()
        : { data: null };

      await logActivity(
        leadId,
        'conversion_prepared',
        `Prepared for application conversion under ${execName}${
          linkedCustomer?.customer_code ? ` (Customer ${linkedCustomer.customer_code})` : ''
        }.`,
        {
          executive_id: executiveId,
          customer_id: customerId,
          customer_code: linkedCustomer?.customer_code ?? null,
        }
      );
      await logAudit('lead_conversion_prepared', leadId, { executive_id: executiveId, customer_id: customerId });

      return json({
        lead: updatedLead,
        customer: linkedCustomer ?? null,
        generated_pin: generatedPin,
      });
    }

    if (action === 'admin_save_lead_settings') {
      if (!isAdmin) return json({ error: 'Forbidden: Admin privileges required.' }, 403);

      const prefix = String(body.lead_id_prefix ?? 'LD')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6) || 'LD';
      const nextSeq = Math.max(1, Number(body.next_lead_seq ?? 1));
      const bulkDelay = Math.min(120, Math.max(1, Number(body.default_bulk_delay_sec ?? 8)));
      const followupHours = Math.min(720, Math.max(1, Number(body.followup_reminder_hours ?? 24)));
      const dupCooldown = Math.min(1440, Math.max(1, Number(body.duplicate_message_cooldown_min ?? 60)));
      const rawLmPerms =
        body.lead_manager_permissions && typeof body.lead_manager_permissions === 'object'
          ? (body.lead_manager_permissions as Record<string, unknown>)
          : {};

      const lmPerms = {
        assign_leads: Boolean(rawLmPerms.assign_leads ?? true),
        export_reports: Boolean(rawLmPerms.export_reports ?? true),
        view_archived: Boolean(rawLmPerms.view_archived ?? true),
        modify_applications: false, // Locked by requirement
      };

      const { data: saved, error: saveErr } = await admin
        .from('lead_management_settings')
        .upsert(
          {
            id: 1,
            lead_id_prefix: prefix,
            next_lead_seq: nextSeq,
            default_bulk_delay_sec: bulkDelay,
            followup_reminder_hours: followupHours,
            duplicate_message_cooldown_min: dupCooldown,
            lead_manager_permissions: lmPerms,
            updated_by: actorId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (saveErr) return json({ error: saveErr.message }, 400);
      await logAudit('admin_updated_lead_settings', null, { prefix, nextSeq, bulkDelay, lmPerms }, 'lead_management_settings');

      return json({ settings: saved });
    }

    if (action === 'admin_save_whatsapp_template') {
      if (!isAdmin) return json({ error: 'Forbidden: Admin privileges required.' }, 403);

      const templateId = body.id ? String(body.id).trim() : null;
      const title = String(body.title ?? '').trim().slice(0, 120);
      const categoryTag = VALID_TEMPLATE_TAGS.has(String(body.category_tag))
        ? String(body.category_tag)
        : 'custom';
      const bodyTemplate = String(body.body_template ?? '').trim().slice(0, 2000);
      const isActive = body.is_active !== false;
      const serviceCategorySlug = body.service_category_slug ? String(body.service_category_slug).trim() : null;

      if (!title || !bodyTemplate) {
        return json({ error: 'Template title and message body are required.' }, 400);
      }

      const templateKey =
        (body.template_key ? String(body.template_key).trim() : '') ||
        `${categoryTag}_${Date.now()}`;

      if (templateId) {
        const { data: updated, error: updErr } = await admin
          .from('lead_whatsapp_templates')
          .update({
            title,
            category_tag: categoryTag,
            service_category_slug: serviceCategorySlug,
            body_template: bodyTemplate,
            is_active: isActive,
            updated_at: new Date().toISOString(),
          })
          .eq('id', templateId)
          .select('*')
          .single();
        if (updErr) return json({ error: updErr.message }, 400);
        await logAudit('admin_updated_wa_template', templateId, { title, categoryTag }, 'lead_whatsapp_templates');
        return json({ template: updated });
      }

      const { data: inserted, error: insErr } = await admin
        .from('lead_whatsapp_templates')
        .insert({
          template_key: templateKey,
          title,
          category_tag: categoryTag,
          service_category_slug: serviceCategorySlug,
          body_template: bodyTemplate,
          is_active: isActive,
          created_by: actorId,
        })
        .select('*')
        .single();

      if (insErr) return json({ error: insErr.message }, 400);
      await logAudit('admin_created_wa_template', inserted.id, { title, categoryTag }, 'lead_whatsapp_templates');
      return json({ template: inserted });
    }

    if (action === 'admin_delete_whatsapp_template') {
      if (!isAdmin) return json({ error: 'Forbidden: Admin privileges required.' }, 403);
      const templateId = String(body.id ?? '').trim();
      if (!templateId) return json({ error: 'Template ID is required.' }, 400);

      const { error: delErr } = await admin.from('lead_whatsapp_templates').delete().eq('id', templateId);
      if (delErr) return json({ error: delErr.message }, 400);
      await logAudit('admin_deleted_wa_template', templateId, {}, 'lead_whatsapp_templates');
      return json({ success: true });
    }

    return json({ error: `Unsupported action: ${action}` }, 400);
  } catch (err) {
    console.error('lead-management-ops error:', err);
    return json(
      { error: err instanceof Error ? err.message : 'Unexpected Lead Management server error.' },
      500
    );
  }
});
