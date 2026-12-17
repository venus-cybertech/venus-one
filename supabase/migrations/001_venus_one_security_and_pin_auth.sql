-- =============================================================================
-- VENUS ONE: Non-destructive Security, PIN Auth & Customer RLS Migration
-- Target Project: bufogcathoyabdpoghbm
-- IMPORTANT: Run supabase/inspect_schema.sql first to verify column names.
-- This migration NEVER drops tables or deletes/overwrites existing data.
-- =============================================================================

-- 1. Server-only table for PBKDF2 PIN hashes & rate-limit lockout state.
-- RLS is enabled with ZERO client policies so anon/authenticated roles cannot read or write PIN hashes.
-- Only Supabase Edge Functions (using service_role) access this table.
CREATE TABLE IF NOT EXISTS public.customer_pin_credentials (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mobile_e164 TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  hash_algorithm TEXT NOT NULL DEFAULT 'PBKDF2-SHA256-210000',
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  last_failed_at TIMESTAMPTZ NULL,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.customer_pin_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_pin_credentials FROM anon, authenticated;

-- 2. Optional configurable customer support settings table (admin-editable, public-read)
CREATE TABLE IF NOT EXISTS public.app_support_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  support_phone TEXT,
  support_whatsapp TEXT,
  support_email TEXT,
  support_hours TEXT,
  faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.app_support_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'app_support_settings' AND policyname = 'Public read support settings'
  ) THEN
    CREATE POLICY "Public read support settings"
      ON public.app_support_settings FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

-- 3. Private storage bucket for sensitive identity documents (Aadhaar, PAN, etc.)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'customer-documents',
  'customer-documents',
  false,
  5242880,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];

-- 4. Storage RLS policies: Customers can only upload/view within their own folder (<auth.uid()>/...)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Customer upload own documents'
  ) THEN
    CREATE POLICY "Customer upload own documents"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'customer-documents'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Customer read own documents'
  ) THEN
    CREATE POLICY "Customer read own documents"
      ON storage.objects FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'customer-documents'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;

-- 5. Reference RLS policies for customer access on existing tables (verify column names first!)
-- Uncomment / adapt column names after running inspect_schema.sql:
--
-- ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Customers read own profile"
--   ON public.profiles FOR SELECT TO authenticated
--   USING (id = auth.uid());
--
-- Note: Prevent privilege escalation! Never let customers update role, account_status, or is_active.
-- Use a BEFORE UPDATE trigger or column-restricted GRANT on profiles:
-- REVOKE UPDATE (role, account_status, is_active) ON public.profiles FROM authenticated;
