-- =============================================================================
-- VENUS ONE: Phase 1 Schema & RLS Inspection Script
-- Run this read-only SQL in Supabase SQL Editor (project: bufogcathoyabdpoghbm)
-- before applying migrations, to confirm exact existing column names & policies.
-- =============================================================================

-- 1. List columns for the 10 existing tables
SELECT
  table_name,
  ordinal_position,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles',
    'service_categories',
    'services',
    'applications',
    'application_documents',
    'staff_assignments',
    'application_status_history',
    'payments',
    'notifications',
    'audit_logs'
  )
ORDER BY table_name, ordinal_position;

-- 2. Check RLS status on all 10 tables
SELECT
  schemaname,
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'service_categories',
    'services',
    'applications',
    'application_documents',
    'staff_assignments',
    'application_status_history',
    'payments',
    'notifications',
    'audit_logs'
  )
ORDER BY tablename;

-- 3. Inspect existing RLS policies
SELECT
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- 4. Inspect existing Storage buckets & policies
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets;
