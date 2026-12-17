-- =============================================================================
-- VENUS ONE: Third-Party Fees, Strict Service-Charge Discounting &
-- Centralized Reusable Customer Document Vault
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration. Zero existing records deleted.
-- =============================================================================

-- 1. Support explicit Third-Party Fees on services & historical snapshots on applications
-- Rule: Government Fees & Third-Party Fees NEVER receive membership discounts.
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS third_party_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (third_party_fee >= 0);

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS third_party_fee_snapshot NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (third_party_fee_snapshot >= 0);

-- 2. Extend existing application_documents table as Centralized Reusable Vault
-- Preserves all historical per-application links without duplicating files in storage.
ALTER TABLE public.application_documents
  ADD COLUMN IF NOT EXISTS doc_key TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_reusable BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS source_document_id UUID REFERENCES public.application_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS replacement_requested BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

-- Expand document_category check safely to include staff_upload & kyc_vault
DO $$
DECLARE
  chk_name TEXT;
BEGIN
  SELECT conname INTO chk_name
  FROM pg_constraint
  WHERE conrelid = 'public.application_documents'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%document_category%';

  IF chk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.application_documents DROP CONSTRAINT %I', chk_name);
  END IF;

  ALTER TABLE public.application_documents
    ADD CONSTRAINT application_documents_document_category_check
    CHECK (document_category IN ('customer_upload', 'completed_output', 'admin_upload', 'staff_upload', 'kyc_vault'));
END $$;

-- Non-destructive backfill of doc_key for existing records where null
UPDATE public.application_documents
SET doc_key = LOWER(REGEXP_REPLACE(TRIM(document_name), '[^a-zA-Z0-9]+', '_', 'g'))
WHERE doc_key IS NULL AND document_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_app_docs_customer_vault
  ON public.application_documents (customer_id, verification_status, expires_at);

CREATE INDEX IF NOT EXISTS idx_app_docs_customer_dockey
  ON public.application_documents (customer_id, doc_key);

CREATE INDEX IF NOT EXISTS idx_app_docs_source_doc
  ON public.application_documents (source_document_id);

-- 3. Staff-Customer Assignment Helper & Tightened Vault RLS
CREATE OR REPLACE FUNCTION public.is_staff_assigned_customer(cust_uuid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.applications a
    WHERE a.customer_id = cust_uuid
      AND a.assigned_staff_id = auth.uid()
  );
$$;

ALTER TABLE public.application_documents ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'application_documents' AND policyname = 'Customer read own vault documents'
  ) THEN
    CREATE POLICY "Customer read own vault documents"
      ON public.application_documents FOR SELECT
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'application_documents' AND policyname = 'Customer insert own vault documents'
  ) THEN
    CREATE POLICY "Customer insert own vault documents"
      ON public.application_documents FOR INSERT
      TO authenticated
      WITH CHECK (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'application_documents' AND policyname = 'Admin manage all documents'
  ) THEN
    CREATE POLICY "Admin manage all documents"
      ON public.application_documents FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  -- Staff can inspect documents on their assigned applications AND verified reusable vault docs of assigned customers
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'application_documents' AND policyname = 'Staff read assigned app and customer vault documents'
  ) THEN
    CREATE POLICY "Staff read assigned app and customer vault documents"
      ON public.application_documents FOR SELECT
      TO authenticated
      USING (
        public.is_venus_staff()
        AND (
          (application_id IS NOT NULL AND public.is_staff_assigned_app(application_id))
          OR (
            public.is_staff_assigned_customer(customer_id)
            AND verification_status = 'verified'
            AND COALESCE(is_reusable, true) = true
          )
        )
      );
  END IF;

  -- Storage SELECT policy for staff strictly scoped to customers with an assigned application
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Staff read assigned customer documents'
  ) THEN
    CREATE POLICY "Staff read assigned customer documents"
      ON storage.objects FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'customer-documents'
        AND public.is_venus_staff()
        AND EXISTS (
          SELECT 1 FROM public.applications a
          WHERE a.assigned_staff_id = auth.uid()
            AND (storage.foldername(name))[1] = a.customer_id::text
        )
      );
  END IF;
END $$;
