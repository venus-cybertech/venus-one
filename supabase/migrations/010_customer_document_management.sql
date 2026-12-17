-- =============================================================================
-- VENUS ONE: Customer Profile Document Upload & Remove RLS Policies
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration.
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'application_documents'
      AND policyname = 'Customer delete own vault documents'
  ) THEN
    CREATE POLICY "Customer delete own vault documents"
      ON public.application_documents FOR DELETE
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Customer delete own storage documents'
  ) THEN
    CREATE POLICY "Customer delete own storage documents"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'customer-documents'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;
