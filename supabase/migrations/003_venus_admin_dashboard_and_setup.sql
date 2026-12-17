-- =============================================================================
-- VENUS ONE: Support Contact Config & Admin Account Setup (Non-Destructive)
-- Target Project: bufogcathoyabdpoghbm
-- =============================================================================

-- 1. Upsert default support contact numbers for Venus Public Servises
INSERT INTO public.app_support_settings (
  id,
  support_phone,
  support_whatsapp,
  support_hours
)
VALUES (
  1,
  '+91 93565 42082',
  '919356542082',
  'Available Anytime'
)
ON CONFLICT (id) DO UPDATE SET
  support_phone = EXCLUDED.support_phone,
  support_whatsapp = EXCLUDED.support_whatsapp,
  support_hours = EXCLUDED.support_hours,
  updated_at = NOW();

-- 3. Promote the registered Admin account (+919359169551, profile name: Admin)
-- NOTE: For security, NEVER store plaintext PINs in SQL migrations.
-- Step A: Register mobile 9359169551 with your chosen 6-digit PIN via the app Sign Up
--         screen (or auth-register Edge Function) so its PBKDF2-SHA256 hash is created securely.
-- Step B: Run the following UPDATE statement in Supabase SQL Editor to promote that account:
--
-- UPDATE public.profiles
-- SET
--   full_name = 'Admin',
--   role = 'admin',
--   account_status = 'approved',
--   is_active = true,
--   updated_at = NOW()
-- WHERE mobile = '+919359169551';
