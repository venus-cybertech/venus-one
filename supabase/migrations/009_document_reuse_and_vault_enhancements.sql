-- =============================================================================
-- VENUS ONE: Reusable Document Vault & Original Filename Preservation
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration. Preserves all existing records & storage.
-- =============================================================================

-- 1. Preserve original filenames alongside document_name & storage_path
ALTER TABLE public.application_documents
  ADD COLUMN IF NOT EXISTS original_filename TEXT;

-- Non-destructive backfill of original_filename from storage_path basename where missing
UPDATE public.application_documents
SET original_filename = REGEXP_REPLACE(SPLIT_PART(storage_path, '/', -1), '^[0-9]+-', '')
WHERE original_filename IS NULL AND storage_path IS NOT NULL AND storage_path <> '';

-- 2. Reinforce that the customer-documents bucket remains strictly PRIVATE
UPDATE storage.buckets
SET public = false
WHERE id = 'customer-documents';
