-- =============================================================================
-- VENUS ONE: Super Admin Panel, Staff Panel, Financial Ledger & Strict RBAC
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration. Preserves all existing data.
-- =============================================================================

-- 1. Extend profiles for Staff IDs, permissions, department, and assigned services
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS staff_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS assigned_service_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Backfill existing pending customers to approved so registration is automatic
UPDATE public.profiles
SET account_status = 'approved', is_active = true
WHERE (role IS NULL OR role = 'customer')
  AND account_status = 'pending';

-- 2. Extend services for complete rate & commission structure (new rates apply to new apps only)
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS govt_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS urgent_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS staff_commission_type TEXT NOT NULL DEFAULT 'fixed' CHECK (staff_commission_type IN ('fixed', 'percentage')),
  ADD COLUMN IF NOT EXISTS staff_commission_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 3. Extend applications for staff assignment & historical fee snapshots
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS assigned_staff_id UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS urgent_requested BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS govt_fee_snapshot NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS service_charge_snapshot NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS urgent_charge_snapshot NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS rate_revised_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS rate_revised_at TIMESTAMPTZ;

-- 4. Extend application_documents to track customer uploads vs staff/admin completed uploads
ALTER TABLE public.application_documents
  ADD COLUMN IF NOT EXISTS document_category TEXT NOT NULL DEFAULT 'customer_upload'
    CHECK (document_category IN ('customer_upload', 'completed_output', 'admin_upload')),
  ADD COLUMN IF NOT EXISTS uploaded_by UUID REFERENCES auth.users(id);

-- 5. Extend payments for partial payments, balance due, UPI verification & refunds
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS balance_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_mode TEXT,
  ADD COLUMN IF NOT EXISTS upi_reference TEXT,
  ADD COLUMN IF NOT EXISTS collected_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS refund_reason TEXT,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;

-- 6. Extend app_support_settings for Website & App banner, announcements & business profile sync
ALTER TABLE public.app_support_settings
  ADD COLUMN IF NOT EXISTS business_name TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT,
  ADD COLUMN IF NOT EXISTS office_address TEXT,
  ADD COLUMN IF NOT EXISTS office_map_url TEXT,
  ADD COLUMN IF NOT EXISTS banner_text TEXT,
  ADD COLUMN IF NOT EXISTS announcements JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 7. New tables required for Super Admin & Staff operations

-- 7a. Income & Expense Ledger (Super Admin only)
CREATE TABLE IF NOT EXISTS public.financial_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  payment_mode TEXT NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'online')),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_no TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7b. Staff Commissions Ledger
CREATE TABLE IF NOT EXISTS public.staff_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name TEXT,
  commission_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  rule_snapshot TEXT,
  payout_status TEXT NOT NULL DEFAULT 'pending' CHECK (payout_status IN ('pending', 'approved', 'paid')),
  payout_reference TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, application_id)
);

-- 7c. Staff Follow-Ups & Daily Tasks
CREATE TABLE IF NOT EXISTS public.staff_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  notes TEXT,
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7d. Staff Attendance
CREATE TABLE IF NOT EXISTS public.staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, work_date)
);

-- 7e. Payment Transactions (Cash, UPI Verification Requests, Partial Payments & Refunds)
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID REFERENCES public.payments(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('collection', 'upi_verification_request', 'refund')),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'online')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  upi_reference TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  recorded_by UUID REFERENCES auth.users(id),
  verified_by UUID REFERENCES auth.users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Role & Ownership Helper Functions for RLS
CREATE OR REPLACE FUNCTION public.is_venus_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('admin', 'super_admin')
      AND COALESCE(p.is_active, true) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_venus_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'staff'
      AND COALESCE(p.is_active, true) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_assigned_app(app_uuid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.applications a
    WHERE a.id = app_uuid
      AND a.assigned_staff_id = auth.uid()
  );
$$;

-- 9. Enable RLS on new tables
ALTER TABLE public.financial_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

-- 10. Strict RBAC Policies
DO $$
BEGIN
  -- financial_entries: SUPER ADMIN ONLY (Staff strictly excluded from company income/expense reports)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'financial_entries' AND policyname = 'Super Admin manage financial entries') THEN
    CREATE POLICY "Super Admin manage financial entries"
      ON public.financial_entries FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  -- staff_commissions: Admin full access; Staff read own only
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'staff_commissions' AND policyname = 'Admin manage commissions') THEN
    CREATE POLICY "Admin manage commissions"
      ON public.staff_commissions FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'staff_commissions' AND policyname = 'Staff read own commissions') THEN
    CREATE POLICY "Staff read own commissions"
      ON public.staff_commissions FOR SELECT
      TO authenticated
      USING (staff_id = auth.uid() AND public.is_venus_staff());
  END IF;

  -- staff_followups: Admin all; Staff own tasks
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'staff_followups' AND policyname = 'Admin manage followups') THEN
    CREATE POLICY "Admin manage followups"
      ON public.staff_followups FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'staff_followups' AND policyname = 'Staff manage own followups') THEN
    CREATE POLICY "Staff manage own followups"
      ON public.staff_followups FOR ALL
      TO authenticated
      USING (staff_id = auth.uid() AND public.is_venus_staff())
      WITH CHECK (staff_id = auth.uid() AND public.is_venus_staff());
  END IF;

  -- staff_attendance: Admin all; Staff own attendance
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'staff_attendance' AND policyname = 'Admin manage attendance') THEN
    CREATE POLICY "Admin manage attendance"
      ON public.staff_attendance FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'staff_attendance' AND policyname = 'Staff manage own attendance') THEN
    CREATE POLICY "Staff manage own attendance"
      ON public.staff_attendance FOR ALL
      TO authenticated
      USING (staff_id = auth.uid() AND public.is_venus_staff())
      WITH CHECK (staff_id = auth.uid() AND public.is_venus_staff());
  END IF;

  -- payment_transactions: Admin all; Staff insert non-refund collections for assigned apps & read own
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_transactions' AND policyname = 'Admin manage payment transactions') THEN
    CREATE POLICY "Admin manage payment transactions"
      ON public.payment_transactions FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_transactions' AND policyname = 'Staff insert assigned collection') THEN
    CREATE POLICY "Staff insert assigned collection"
      ON public.payment_transactions FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_venus_staff()
        AND transaction_type IN ('collection', 'upi_verification_request')
        AND recorded_by = auth.uid()
        AND public.is_staff_assigned_app(application_id)
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_transactions' AND policyname = 'Staff read own recorded transactions') THEN
    CREATE POLICY "Staff read own recorded transactions"
      ON public.payment_transactions FOR SELECT
      TO authenticated
      USING (
        (recorded_by = auth.uid() AND public.is_venus_staff())
        OR customer_id = auth.uid()
      );
  END IF;

  -- Support settings: Admin can insert/update
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'app_support_settings' AND policyname = 'Admin manage support settings') THEN
    CREATE POLICY "Admin manage support settings"
      ON public.app_support_settings FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  -- Storage: Admin & active Staff can read/upload completed docs in customer-documents bucket
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admin read and upload customer documents'
  ) THEN
    CREATE POLICY "Admin read and upload customer documents"
      ON storage.objects FOR ALL
      TO authenticated
      USING (bucket_id = 'customer-documents' AND public.is_venus_admin())
      WITH CHECK (bucket_id = 'customer-documents' AND public.is_venus_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Staff upload completed documents'
  ) THEN
    CREATE POLICY "Staff upload completed documents"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'customer-documents'
        AND public.is_venus_staff()
      );
  END IF;
END $$;
