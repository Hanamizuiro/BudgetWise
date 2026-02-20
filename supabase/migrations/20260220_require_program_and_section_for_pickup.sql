-- ============================================================================
-- Add program + section profile fields (pickup gating update deferred)
-- ============================================================================

ALTER TABLE public.users_profiles
  ADD COLUMN IF NOT EXISTS program TEXT,
  ADD COLUMN IF NOT EXISTS section TEXT;
