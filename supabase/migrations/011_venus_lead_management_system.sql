-- =============================================================================
-- VENUS ONE: Lead Management System, Lead Manager Role, WhatsApp Logs & RBAC
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration. Preserves all existing data & flows.
-- =============================================================================

-- 1. Safely allow 'lead_manager' role in public.profiles if a CHECK constraint exists
DO $$
DECLARE
  chk_name TEXT;
BEGIN
  SELECT conname INTO chk_name
  FROM pg_constraint
  WHERE conrelid = 'public.profiles'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%role%';

  IF chk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', chk_name);
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check
      CHECK (role IN ('customer', 'staff', 'lead_manager', 'admin', 'super_admin'));
  END IF;
END $$;

-- 2. Helper Functions for Lead Management RLS
CREATE OR REPLACE FUNCTION public.is_venus_lead_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'lead_manager'
      AND COALESCE(p.is_active, true) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_venus_staff_or_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('staff', 'lead_manager', 'admin', 'super_admin')
      AND COALESCE(p.is_active, true) = true
  );
$$;

-- 3. Lead Management Global Settings (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.lead_management_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  lead_id_prefix TEXT NOT NULL DEFAULT 'LD',
  next_lead_seq INTEGER NOT NULL DEFAULT 1 CHECK (next_lead_seq >= 1),
  default_bulk_delay_sec INTEGER NOT NULL DEFAULT 8 CHECK (default_bulk_delay_sec BETWEEN 1 AND 120),
  followup_reminder_hours INTEGER NOT NULL DEFAULT 24 CHECK (followup_reminder_hours BETWEEN 1 AND 720),
  duplicate_message_cooldown_min INTEGER NOT NULL DEFAULT 60 CHECK (duplicate_message_cooldown_min BETWEEN 1 AND 1440),
  lead_manager_permissions JSONB NOT NULL DEFAULT '{
    "assign_leads": true,
    "export_reports": true,
    "view_archived": true,
    "modify_applications": false
  }'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.lead_management_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 4. Core Leads Table (Reuses profiles, service_categories, services, applications)
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code TEXT UNIQUE,
  lead_code_created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  lead_code_created_at TIMESTAMPTZ,
  customer_name TEXT,
  mobile_number TEXT NOT NULL,
  normalized_mobile TEXT NOT NULL,
  category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
  category_name TEXT NOT NULL,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name TEXT,
  required_documents_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  lead_source TEXT NOT NULL DEFAULT 'Application Enquiry',
  status TEXT NOT NULL DEFAULT 'New Lead' CHECK (
    status IN (
      'New Lead',
      'Call Not Received',
      'Interested',
      'Will Think Later',
      'Follow-up Required',
      'Ready to Apply',
      'Not Interested',
      'Converted'
    )
  ),
  assigned_staff_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_staff_name TEXT,
  assigned_executive_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_executive_name TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  converted_application_id UUID REFERENCES public.applications(id) ON DELETE SET NULL,
  converted_at TIMESTAMPTZ,
  last_call_at TIMESTAMPTZ,
  next_followup_at TIMESTAMPTZ,
  notes_summary TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  archived_at TIMESTAMPTZ,
  archived_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leads_category_id ON public.leads (category_id);
CREATE INDEX IF NOT EXISTS idx_leads_category_name ON public.leads (category_name);
CREATE INDEX IF NOT EXISTS idx_leads_status ON public.leads (status);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_staff ON public.leads (assigned_staff_id);
CREATE INDEX IF NOT EXISTS idx_leads_normalized_mobile ON public.leads (normalized_mobile);
CREATE INDEX IF NOT EXISTS idx_leads_next_followup ON public.leads (next_followup_at);
CREATE INDEX IF NOT EXISTS idx_leads_archived ON public.leads (is_archived);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads (created_at DESC);

-- Prevent duplicate active leads for the same mobile number & category
CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_active_mobile_category
  ON public.leads (normalized_mobile, category_name)
  WHERE is_archived = false AND status <> 'Converted';

-- 5. Link Applications back to Lead ID (non-destructive)
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS lead_code TEXT;

CREATE INDEX IF NOT EXISTS idx_applications_lead_id ON public.applications (lead_id);

-- 6. Lead Activity History Table
CREATE TABLE IF NOT EXISTS public.lead_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_role TEXT,
  action_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_activities_lead_created
  ON public.lead_activities (lead_id, created_at DESC);

-- 7. WhatsApp Message Templates
CREATE TABLE IF NOT EXISTS public.lead_whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category_tag TEXT NOT NULL DEFAULT 'custom' CHECK (
    category_tag IN (
      'document_checklist',
      'followup_reminder',
      'interested',
      'call_not_received',
      'documents_pending',
      'custom'
    )
  ),
  service_category_slug TEXT,
  body_template TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.lead_whatsapp_templates (template_key, title, category_tag, body_template)
VALUES
  (
    'doc_checklist_default',
    'Document Checklist (Enquiry)',
    'document_checklist',
    E'Namaskar {{customer_name}}! 🙏\nThank you for your enquiry at *Venus One (Venus Group)* for *{{service_name}}* ({{category_name}}).\n\n📋 *Required Documents Checklist:*\n{{document_list}}\n\nPlease reply with your documents or visit our office desk. Our executive {{staff_name}} is ready to assist you!'
  ),
  (
    'followup_reminder_default',
    'Follow-up Reminder',
    'followup_reminder',
    E'Namaskar {{customer_name}}! 🙏\nThis is a friendly follow-up from *Venus One* regarding your *{{service_name}}* enquiry ({{lead_id}}).\nLet us know when would be a good time to proceed or share the documents.'
  ),
  (
    'interested_customer_default',
    'Interested Customer Next Steps',
    'interested',
    E'Namaskar {{customer_name}}! 🌟\nThank you for confirming your interest in *{{service_name}}* with *Venus One*.\nPlease keep the following documents ready so we can submit your application promptly:\n{{document_list}}\n\nReference: {{lead_id}}'
  ),
  (
    'call_not_received_default',
    'Call Not Received',
    'call_not_received',
    E'Namaskar {{customer_name}}! 📞\nWe tried reaching you from *Venus One* regarding your enquiry for *{{service_name}}*.\nPlease call or WhatsApp us back at your convenience so we can assist you with the required steps.'
  ),
  (
    'documents_pending_default',
    'Documents Pending Reminder',
    'documents_pending',
    E'Namaskar {{customer_name}}! 📄\nYour *{{service_name}}* process at *Venus One* is waiting for the remaining documents:\n{{document_list}}\n\nYou can send clear photos/PDF here on WhatsApp or visit our counter.'
  )
ON CONFLICT (template_key) DO NOTHING;

-- 8. WhatsApp Message Logs (Sending Attempt History & Duplicate Prevention)
CREATE TABLE IF NOT EXISTS public.lead_whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.lead_whatsapp_templates(id) ON DELETE SET NULL,
  message_type TEXT NOT NULL,
  message_body TEXT NOT NULL,
  recipient_mobile TEXT NOT NULL,
  sent_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_by_name TEXT,
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (
    status IN ('prepared', 'confirmed_sent', 'failed', 'skipped')
  ),
  duplicate_guard_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_wa_logs_lead_created
  ON public.lead_whatsapp_logs (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_wa_logs_dup
  ON public.lead_whatsapp_logs (recipient_mobile, duplicate_guard_hash, created_at DESC);

-- 9. Atomic Unique Lead ID Generator (Backend-Enforced Staff-Only Rule)
CREATE OR REPLACE FUNCTION public.generate_unique_lead_code(
  p_lead_id UUID,
  p_actor_id UUID
)
RETURNS TABLE (lead_code TEXT, created_at TIMESTAMPTZ, already_existed BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor RECORD;
  v_lead RECORD;
  v_settings RECORD;
  v_prefix TEXT;
  v_seq INTEGER;
  v_year TEXT;
  v_candidate TEXT;
  v_now TIMESTAMPTZ := NOW();
  v_perm_allowed BOOLEAN;
BEGIN
  SELECT id, role, full_name, is_active, permissions
  INTO v_actor
  FROM public.profiles
  WHERE id = p_actor_id;

  IF NOT FOUND OR COALESCE(v_actor.is_active, true) = false THEN
    RAISE EXCEPTION 'Forbidden: Inactive or unknown account.';
  END IF;

  -- Strictly forbid Lead Manager from creating Lead IDs
  IF v_actor.role = 'lead_manager' THEN
    RAISE EXCEPTION 'Forbidden: Lead Manager is not permitted to create Lead IDs.';
  END IF;

  IF v_actor.role NOT IN ('staff', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Forbidden: Only authorized Staff or Admin can create Lead IDs.';
  END IF;

  IF v_actor.role = 'staff' THEN
    v_perm_allowed := COALESCE((v_actor.permissions->>'create_lead_id')::boolean, true);
    IF NOT v_perm_allowed THEN
      RAISE EXCEPTION 'Forbidden: Your account does not have Lead ID creation permission.';
    END IF;
  END IF;

  SELECT * INTO v_lead
  FROM public.leads
  WHERE id = p_lead_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead record not found.';
  END IF;

  IF v_lead.lead_code IS NOT NULL THEN
    RETURN QUERY SELECT v_lead.lead_code, v_lead.lead_code_created_at, true;
    RETURN;
  END IF;

  INSERT INTO public.lead_management_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
  SELECT * INTO v_settings
  FROM public.lead_management_settings
  WHERE id = 1
  FOR UPDATE;

  v_prefix := COALESCE(NULLIF(TRIM(v_settings.lead_id_prefix), ''), 'LD');
  v_seq := GREATEST(1, COALESCE(v_settings.next_lead_seq, 1));
  v_year := to_char(v_now, 'YYYY');

  LOOP
    v_candidate := UPPER(v_prefix) || '-' || v_year || '-' || LPAD(v_seq::TEXT, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.leads l WHERE l.lead_code = v_candidate);
    v_seq := v_seq + 1;
  END LOOP;

  UPDATE public.leads
  SET
    lead_code = v_candidate,
    lead_code_created_by = p_actor_id,
    lead_code_created_at = v_now,
    updated_at = v_now
  WHERE id = p_lead_id;

  UPDATE public.lead_management_settings
  SET
    next_lead_seq = v_seq + 1,
    updated_at = v_now
  WHERE id = 1;

  INSERT INTO public.lead_activities (
    lead_id, actor_id, actor_name, actor_role, action_type, summary, metadata
  )
  VALUES (
    p_lead_id,
    p_actor_id,
    v_actor.full_name,
    v_actor.role,
    'lead_id_created',
    'Lead ID ' || v_candidate || ' generated permanently',
    jsonb_build_object('lead_code', v_candidate)
  );

  RETURN QUERY SELECT v_candidate, v_now, false;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_unique_lead_code(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_unique_lead_code(UUID, UUID) TO service_role;

-- 10. Enable RLS & Strict Policies (No permanent delete for Staff or Lead Manager)
ALTER TABLE public.lead_management_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_whatsapp_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Settings: Admin full, Staff/Lead Manager read
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_management_settings' AND policyname = 'Admin manage lead settings') THEN
    CREATE POLICY "Admin manage lead settings"
      ON public.lead_management_settings FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_management_settings' AND policyname = 'Staff and Manager read lead settings') THEN
    CREATE POLICY "Staff and Manager read lead settings"
      ON public.lead_management_settings FOR SELECT
      TO authenticated
      USING (public.is_venus_staff_or_manager());
  END IF;

  -- Leads: Admin all; Staff & Lead Manager read/insert/update (ZERO delete for non-admin!)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Admin manage all leads') THEN
    CREATE POLICY "Admin manage all leads"
      ON public.leads FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Staff and Manager read leads') THEN
    CREATE POLICY "Staff and Manager read leads"
      ON public.leads FOR SELECT
      TO authenticated
      USING (public.is_venus_staff_or_manager());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Staff and Manager insert leads') THEN
    CREATE POLICY "Staff and Manager insert leads"
      ON public.leads FOR INSERT
      TO authenticated
      WITH CHECK (public.is_venus_staff_or_manager() AND lead_code IS NULL);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leads' AND policyname = 'Staff and Manager update leads') THEN
    CREATE POLICY "Staff and Manager update leads"
      ON public.leads FOR UPDATE
      TO authenticated
      USING (public.is_venus_staff_or_manager())
      WITH CHECK (public.is_venus_staff_or_manager());
  END IF;

  -- Lead Activities
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_activities' AND policyname = 'Staff Manager Admin manage activities') THEN
    CREATE POLICY "Staff Manager Admin manage activities"
      ON public.lead_activities FOR SELECT
      TO authenticated
      USING (public.is_venus_staff_or_manager());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_activities' AND policyname = 'Staff Manager Admin insert activities') THEN
    CREATE POLICY "Staff Manager Admin insert activities"
      ON public.lead_activities FOR INSERT
      TO authenticated
      WITH CHECK (public.is_venus_staff_or_manager());
  END IF;

  -- WhatsApp Templates
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_whatsapp_templates' AND policyname = 'Admin manage WA templates') THEN
    CREATE POLICY "Admin manage WA templates"
      ON public.lead_whatsapp_templates FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_whatsapp_templates' AND policyname = 'Staff Manager read WA templates') THEN
    CREATE POLICY "Staff Manager read WA templates"
      ON public.lead_whatsapp_templates FOR SELECT
      TO authenticated
      USING (public.is_venus_staff_or_manager());
  END IF;

  -- WhatsApp Logs
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_whatsapp_logs' AND policyname = 'Staff Manager Admin read WA logs') THEN
    CREATE POLICY "Staff Manager Admin read WA logs"
      ON public.lead_whatsapp_logs FOR SELECT
      TO authenticated
      USING (public.is_venus_staff_or_manager());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_whatsapp_logs' AND policyname = 'Staff Manager Admin insert WA logs') THEN
    CREATE POLICY "Staff Manager Admin insert WA logs"
      ON public.lead_whatsapp_logs FOR INSERT
      TO authenticated
      WITH CHECK (public.is_venus_staff_or_manager());
  END IF;
END $$;
