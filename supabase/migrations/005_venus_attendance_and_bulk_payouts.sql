-- =============================================================================
-- VENUS ONE: Customer Attendance, General Customer Document Uploads & Bulk Payouts
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration. Preserves all existing data.
-- =============================================================================

-- 1. Allow Super Admin to upload customer documents directly (even before an application exists)
ALTER TABLE public.application_documents
  ALTER COLUMN application_id DROP NOT NULL;

-- 2. Track payout period metadata on staff_commissions for daily/monthly bulk payouts
ALTER TABLE public.staff_commissions
  ADD COLUMN IF NOT EXISTS payout_period_type TEXT CHECK (payout_period_type IN ('single', 'daily', 'monthly', 'all')),
  ADD COLUMN IF NOT EXISTS payout_period_label TEXT;

-- 3. Customer Attendance / Desk Visit / Institute Log
CREATE TABLE IF NOT EXISTS public.customer_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'desk_visit', 'batch_class', 'absent')),
  notes TEXT,
  recorded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (customer_id, attendance_date)
);

ALTER TABLE public.customer_attendance ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'customer_attendance' AND policyname = 'Admin manage customer attendance'
  ) THEN
    CREATE POLICY "Admin manage customer attendance"
      ON public.customer_attendance FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'customer_attendance' AND policyname = 'Customer read own attendance'
  ) THEN
    CREATE POLICY "Customer read own attendance"
      ON public.customer_attendance FOR SELECT
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;
END $$;
