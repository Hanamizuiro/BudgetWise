-- Fix ambiguous column references inside start_school_email_verification().
-- In PL/pgSQL, RETURNS TABLE output columns behave like variables, so the
-- unqualified `expires_at` reference can collide with the table column name.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.can_request_school_email_verification(
  p_user_id UUID,
  p_window_seconds INTEGER DEFAULT 60
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.school_email_verifications AS sev
    WHERE sev.user_id = p_user_id
      AND sev.created_at > NOW()
        - make_interval(secs => GREATEST(COALESCE(p_window_seconds, 60), 1))
  );
$$;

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
    RETURN QUERY
    SELECT FALSE, 'User is required', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF NOT public.can_request_school_email_verification(p_user_id, 60) THEN
    RETURN QUERY
    SELECT
      FALSE,
      'Please wait at least 60 seconds before requesting another code',
      NULL::TIMESTAMPTZ,
      NULL::TEXT;
    RETURN;
  END IF;

  v_email := LOWER(TRIM(COALESCE(p_school_email, '')));
  IF v_email = '' THEN
    RETURN QUERY
    SELECT FALSE, 'School email is required', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF NOT public.is_bulsu_email(v_email) THEN
    RETURN QUERY
    SELECT
      FALSE,
      'Only @ms.bulsu.edu.ph email addresses are allowed',
      NULL::TIMESTAMPTZ,
      NULL::TEXT;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users_profiles AS up
    WHERE up.id <> p_user_id
      AND LOWER(COALESCE(up.school_email, '')) = v_email
      AND up.school_email_verified_at IS NOT NULL
  ) THEN
    RETURN QUERY
    SELECT
      FALSE,
      'This school email is already linked to another account',
      NULL::TIMESTAMPTZ,
      NULL::TEXT;
    RETURN;
  END IF;

  UPDATE public.school_email_verifications AS sev
  SET consumed_at = NOW()
  WHERE sev.user_id = p_user_id
    AND sev.consumed_at IS NULL
    AND sev.expires_at > NOW();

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
    ENCODE(extensions.digest(v_code, 'sha256'), 'hex'),
    v_expires_at
  );

  UPDATE public.users_profiles AS up
  SET
    school_email = v_email,
    school_email_pending = TRUE,
    school_email_verified_at = NULL,
    updated_at = NOW()
  WHERE up.id = p_user_id;

  RETURN QUERY
  SELECT TRUE, 'Verification code generated', v_expires_at, v_code;
END;
$$;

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
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_request_school_email_verification(v_user_id, 60) THEN
    RETURN QUERY
    SELECT
      FALSE,
      'Please wait at least 60 seconds before requesting another code',
      NULL::TIMESTAMPTZ,
      NULL::TEXT;
    RETURN;
  END IF;

  v_email := LOWER(TRIM(COALESCE(p_school_email, '')));
  IF v_email = '' THEN
    RETURN QUERY
    SELECT FALSE, 'School email is required', NULL::TIMESTAMPTZ, NULL::TEXT;
    RETURN;
  END IF;

  IF NOT public.is_bulsu_email(v_email) THEN
    RETURN QUERY
    SELECT
      FALSE,
      'Only @ms.bulsu.edu.ph email addresses are allowed',
      NULL::TIMESTAMPTZ,
      NULL::TEXT;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users_profiles AS up
    WHERE up.id <> v_user_id
      AND LOWER(COALESCE(up.school_email, '')) = v_email
      AND up.school_email_verified_at IS NOT NULL
  ) THEN
    RETURN QUERY
    SELECT
      FALSE,
      'This school email is already linked to another account',
      NULL::TIMESTAMPTZ,
      NULL::TEXT;
    RETURN;
  END IF;

  UPDATE public.school_email_verifications AS sev
  SET consumed_at = NOW()
  WHERE sev.user_id = v_user_id
    AND sev.consumed_at IS NULL
    AND sev.expires_at > NOW();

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
    ENCODE(extensions.digest(v_code, 'sha256'), 'hex'),
    v_expires_at
  );

  UPDATE public.users_profiles AS up
  SET
    school_email = v_email,
    school_email_pending = TRUE,
    school_email_verified_at = NULL,
    updated_at = NOW()
  WHERE up.id = v_user_id;

  RETURN QUERY
  SELECT TRUE, 'Verification code sent', v_expires_at, NULL::TEXT;
END;
$$;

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
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_code := TRIM(COALESCE(p_code, ''));
  IF v_code !~ '^[0-9]{6}$' THEN
    RETURN QUERY
    SELECT FALSE, 'Invalid verification code format', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_code_hash := ENCODE(extensions.digest(v_code, 'sha256'), 'hex');

  SELECT *
  INTO v_row
  FROM public.school_email_verifications AS sev
  WHERE sev.user_id = v_user_id
    AND sev.consumed_at IS NULL
  ORDER BY sev.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY
    SELECT FALSE, 'No active verification request found', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.expires_at <= NOW() THEN
    RETURN QUERY
    SELECT FALSE, 'Verification code expired. Please request a new code', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.attempts >= 5 THEN
    RETURN QUERY
    SELECT FALSE, 'Too many failed attempts. Please request a new code', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.code_hash <> v_code_hash THEN
    UPDATE public.school_email_verifications
    SET attempts = attempts + 1
    WHERE id = v_row.id;

    RETURN QUERY
    SELECT FALSE, 'Incorrect verification code', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users_profiles AS up
    WHERE up.id <> v_user_id
      AND LOWER(COALESCE(up.school_email, '')) = LOWER(v_row.school_email)
      AND up.school_email_verified_at IS NOT NULL
  ) THEN
    RETURN QUERY
    SELECT FALSE, 'This school email is already linked to another account', NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_verified_at := NOW();
  PERFORM set_config('app.school_email_flow', '1', TRUE);

  UPDATE public.school_email_verifications
  SET
    consumed_at = v_verified_at,
    attempts = attempts + 1
  WHERE id = v_row.id;

  UPDATE public.users_profiles
  SET
    school_email = LOWER(v_row.school_email),
    school_email_verified_at = v_verified_at,
    school_email_pending = FALSE,
    updated_at = v_verified_at
  WHERE id = v_user_id;

  RETURN QUERY
  SELECT TRUE, 'School email verified successfully', v_verified_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.unlink_school_email_verification()
RETURNS TABLE (
  success BOOLEAN,
  message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  PERFORM set_config('app.school_email_flow', '1', TRUE);

  UPDATE public.school_email_verifications
  SET consumed_at = COALESCE(consumed_at, NOW())
  WHERE user_id = v_user_id
    AND consumed_at IS NULL;

  UPDATE public.users_profiles
  SET
    school_email = NULL,
    school_email_verified_at = NULL,
    school_email_pending = FALSE,
    updated_at = NOW()
  WHERE id = v_user_id
    AND (
      school_email IS NOT NULL
      OR school_email_verified_at IS NOT NULL
      OR COALESCE(school_email_pending, FALSE) = TRUE
    );

  RETURN QUERY
  SELECT TRUE, 'School email unlinked successfully';
END;
$$;

REVOKE ALL ON FUNCTION public.can_request_school_email_verification(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_request_school_email_verification(UUID, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.create_school_email_verification_challenge(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_school_email_verification_challenge(UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.start_school_email_verification(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_school_email_verification(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.confirm_school_email_verification(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_school_email_verification(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.unlink_school_email_verification() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlink_school_email_verification() TO authenticated, service_role;
