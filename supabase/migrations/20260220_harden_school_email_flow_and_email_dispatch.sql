-- ============================================================================
-- Harden school email verification flow + enable service_role code dispatch
-- This migration is additive and safe after 20260220_add_school_email_verification.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Bootstrap base objects (safe if 20260220_add_school_email_verification.sql
-- has not been applied yet).
-- ----------------------------------------------------------------------------
ALTER TABLE public.users_profiles
  ADD COLUMN IF NOT EXISTS school_email TEXT,
  ADD COLUMN IF NOT EXISTS school_email_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS school_email_pending BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS ux_users_profiles_school_email_lower
  ON public.users_profiles (LOWER(school_email))
  WHERE school_email IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.school_email_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  school_email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_school_email_verifications_user_created
  ON public.school_email_verifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_school_email_verifications_email_active
  ON public.school_email_verifications (LOWER(school_email), expires_at DESC)
  WHERE consumed_at IS NULL;

ALTER TABLE public.school_email_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own school email verifications" ON public.school_email_verifications;
CREATE POLICY "Users can view own school email verifications"
  ON public.school_email_verifications
  FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.is_bulsu_email(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT LOWER(COALESCE(p_email, '')) LIKE '%@ms.bulsu.edu.ph';
$$;

-- ----------------------------------------------------------------------------
-- Prevent authenticated users from checking pickup eligibility for other users
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_user_place_pickup_order(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not allowed to check another user''s pickup eligibility';
  END IF;

  RETURN (
    WITH auth_info AS (
      SELECT u.email, u.email_confirmed_at
      FROM auth.users u
      WHERE u.id = p_user_id
    ),
    profile_info AS (
      SELECT up.school_email_verified_at
      FROM public.users_profiles up
      WHERE up.id = p_user_id
    )
    SELECT (
      EXISTS (
        SELECT 1
        FROM auth_info ai
        WHERE public.is_bulsu_email(ai.email)
          AND ai.email_confirmed_at IS NOT NULL
      )
      OR EXISTS (
        SELECT 1
        FROM profile_info pi
        WHERE pi.school_email_verified_at IS NOT NULL
      )
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- Ensure settings status RPC exists (needed by app)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_school_email_status()
RETURNS TABLE (
  auth_email TEXT,
  auth_email_confirmed BOOLEAN,
  auth_email_is_bulsu BOOLEAN,
  linked_school_email TEXT,
  linked_school_email_verified_at TIMESTAMPTZ,
  school_email_pending BOOLEAN,
  can_place_pickup_order BOOLEAN
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH me AS (
    SELECT (SELECT auth.uid()) AS user_id
  ),
  a AS (
    SELECT u.email, u.email_confirmed_at
    FROM auth.users u
    JOIN me ON me.user_id = u.id
  ),
  p AS (
    SELECT up.school_email, up.school_email_verified_at, up.school_email_pending
    FROM public.users_profiles up
    JOIN me ON me.user_id = up.id
  )
  SELECT
    a.email,
    (a.email_confirmed_at IS NOT NULL),
    public.is_bulsu_email(a.email),
    p.school_email,
    p.school_email_verified_at,
    COALESCE(p.school_email_pending, FALSE),
    public.can_user_place_pickup_order((SELECT user_id FROM me))
  FROM a
  JOIN p ON TRUE;
$$;

-- ----------------------------------------------------------------------------
-- Guard school verification columns from direct client updates
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_school_email_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF COALESCE(current_setting('app.school_email_flow', TRUE), '') = '1' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.school_email IS NOT NULL
      OR NEW.school_email_verified_at IS NOT NULL
      OR COALESCE(NEW.school_email_pending, FALSE) = TRUE THEN
      RAISE EXCEPTION 'Direct school email column writes are not allowed';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.school_email IS DISTINCT FROM OLD.school_email
    OR NEW.school_email_verified_at IS DISTINCT FROM OLD.school_email_verified_at
    OR NEW.school_email_pending IS DISTINCT FROM OLD.school_email_pending THEN
    RAISE EXCEPTION 'Direct school email column updates are not allowed';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_school_email_columns ON public.users_profiles;
CREATE TRIGGER trg_protect_school_email_columns
BEFORE INSERT OR UPDATE ON public.users_profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_school_email_columns();

-- ----------------------------------------------------------------------------
-- Internal helper for edge function: creates challenge and returns raw code.
-- service_role only.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_school_email_verification_challenge(
  p_user_id UUID,
  p_school_email TEXT
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  expires_at TIMESTAMPTZ,
  verification_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_email TEXT;
  v_code TEXT;
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Only service_role can create verification challenges';
  END IF;

  IF p_user_id IS NULL THEN
    RETURN QUERY SELECT FALSE, 'User is required', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  v_email := LOWER(TRIM(COALESCE(p_school_email, '')));
  IF v_email = '' THEN
    RETURN QUERY SELECT FALSE, 'School email is required', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF NOT public.is_bulsu_email(v_email) THEN
    RETURN QUERY SELECT FALSE, 'Only @ms.bulsu.edu.ph email addresses are allowed', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users_profiles up
    WHERE up.id <> p_user_id
      AND LOWER(COALESCE(up.school_email, '')) = v_email
      AND up.school_email_verified_at IS NOT NULL
  ) THEN
    RETURN QUERY SELECT FALSE, 'This school email is already linked to another account', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  UPDATE public.school_email_verifications
  SET consumed_at = NOW()
  WHERE user_id = p_user_id
    AND consumed_at IS NULL
    AND expires_at > NOW();

  v_code := LPAD((FLOOR(RANDOM() * 1000000))::INT::TEXT, 6, '0');
  v_expires_at := NOW() + INTERVAL '10 minutes';

  PERFORM set_config('app.school_email_flow', '1', TRUE);

  INSERT INTO public.school_email_verifications (
    user_id,
    school_email,
    code_hash,
    expires_at
  )
  VALUES (
    p_user_id,
    v_email,
    ENCODE(DIGEST(v_code, 'sha256'), 'hex'),
    v_expires_at
  );

  UPDATE public.users_profiles
  SET
    school_email = v_email,
    school_email_pending = TRUE,
    school_email_verified_at = NULL,
    updated_at = NOW()
  WHERE id = p_user_id;

  RETURN QUERY SELECT TRUE, 'Verification code generated', v_expires_at, v_code;
END;
$$;

-- ----------------------------------------------------------------------------
-- Public RPC still available for compatibility, but no code leakage.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_school_email_verification(p_school_email TEXT)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  expires_at TIMESTAMPTZ,
  dev_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
  v_code TEXT;
  v_expires_at TIMESTAMPTZ;
BEGIN
  v_user_id := (SELECT auth.uid());

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_email := LOWER(TRIM(COALESCE(p_school_email, '')));
  IF v_email = '' THEN
    RETURN QUERY SELECT FALSE, 'School email is required', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF NOT public.is_bulsu_email(v_email) THEN
    RETURN QUERY SELECT FALSE, 'Only @ms.bulsu.edu.ph email addresses are allowed', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users_profiles up
    WHERE up.id <> v_user_id
      AND LOWER(COALESCE(up.school_email, '')) = v_email
      AND up.school_email_verified_at IS NOT NULL
  ) THEN
    RETURN QUERY SELECT FALSE, 'This school email is already linked to another account', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  UPDATE public.school_email_verifications
  SET consumed_at = NOW()
  WHERE user_id = v_user_id
    AND consumed_at IS NULL
    AND expires_at > NOW();

  v_code := LPAD((FLOOR(RANDOM() * 1000000))::INT::TEXT, 6, '0');
  v_expires_at := NOW() + INTERVAL '10 minutes';
  PERFORM set_config('app.school_email_flow', '1', TRUE);

  INSERT INTO public.school_email_verifications (
    user_id,
    school_email,
    code_hash,
    expires_at
  )
  VALUES (
    v_user_id,
    v_email,
    ENCODE(DIGEST(v_code, 'sha256'), 'hex'),
    v_expires_at
  );

  UPDATE public.users_profiles
  SET
    school_email = v_email,
    school_email_pending = TRUE,
    school_email_verified_at = NULL,
    updated_at = NOW()
  WHERE id = v_user_id;

  RETURN QUERY SELECT TRUE, 'Verification code sent', v_expires_at, NULL::TEXT;
END;
$$;

-- ----------------------------------------------------------------------------
-- Ensure confirm flow can pass trigger guard
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_school_email_verification(p_code TEXT)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  verified_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
  v_code TEXT;
  v_code_hash TEXT;
  v_row public.school_email_verifications%ROWTYPE;
  v_verified_at TIMESTAMPTZ;
BEGIN
  v_user_id := (SELECT auth.uid());

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_code := TRIM(COALESCE(p_code, ''));
  IF v_code !~ '^[0-9]{6}$' THEN
    RETURN QUERY SELECT FALSE, 'Invalid verification code format', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_code_hash := ENCODE(DIGEST(v_code, 'sha256'), 'hex');

  SELECT *
  INTO v_row
  FROM public.school_email_verifications sev
  WHERE sev.user_id = v_user_id
    AND sev.consumed_at IS NULL
  ORDER BY sev.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'No active verification request found', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.expires_at <= NOW() THEN
    RETURN QUERY SELECT FALSE, 'Verification code expired. Please request a new code', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.attempts >= 5 THEN
    RETURN QUERY SELECT FALSE, 'Too many failed attempts. Please request a new code', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.code_hash <> v_code_hash THEN
    UPDATE public.school_email_verifications
    SET attempts = attempts + 1
    WHERE id = v_row.id;

    RETURN QUERY SELECT FALSE, 'Incorrect verification code', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users_profiles up
    WHERE up.id <> v_user_id
      AND LOWER(COALESCE(up.school_email, '')) = LOWER(v_row.school_email)
      AND up.school_email_verified_at IS NOT NULL
  ) THEN
    RETURN QUERY SELECT FALSE, 'This school email is already linked to another account', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_verified_at := NOW();
  PERFORM set_config('app.school_email_flow', '1', TRUE);

  UPDATE public.school_email_verifications
  SET consumed_at = v_verified_at,
      attempts = attempts + 1
  WHERE id = v_row.id;

  UPDATE public.users_profiles
  SET
    school_email = LOWER(v_row.school_email),
    school_email_verified_at = v_verified_at,
    school_email_pending = FALSE,
    updated_at = v_verified_at
  WHERE id = v_user_id;

  RETURN QUERY SELECT TRUE, 'School email verified successfully', v_verified_at;
END;
$$;

-- ----------------------------------------------------------------------------
-- Privileges
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.create_school_email_verification_challenge(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_school_email_verification_challenge(UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.get_school_email_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_school_email_status() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.start_school_email_verification(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_school_email_verification(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.confirm_school_email_verification(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_school_email_verification(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.can_user_place_pickup_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_user_place_pickup_order(UUID) TO authenticated, service_role;

DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = TRUE
      AND p.proname IN (
        'can_user_place_pickup_order',
        'get_school_email_status',
        'protect_school_email_columns',
        'create_school_email_verification_challenge',
        'start_school_email_verification',
        'confirm_school_email_verification'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = public, pg_temp',
      fn.signature
    );
  END LOOP;
END
$$;
