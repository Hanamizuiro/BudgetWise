-- Harden join_restaurant_team against concurrent acceptance races and stale-code reuse.
-- This migration keeps the same function signature while enforcing atomic pending-state checks.

CREATE OR REPLACE FUNCTION public.join_restaurant_team(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_invite_record RECORD;
  v_existing_collaborator UUID;
  v_normalized_code TEXT;
  v_updated_id UUID;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  v_normalized_code := UPPER(REGEXP_REPLACE(COALESCE(p_invite_code, ''), '[^A-Za-z0-9]', '', 'g'));

  IF LENGTH(v_normalized_code) <> 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid invite code format');
  END IF;

  -- Lock a matching pending invite row to avoid concurrent claim races.
  SELECT
    rc.id,
    rc.dining_spot_id,
    ds.name AS restaurant_name,
    ds.owner_id
  INTO v_invite_record
  FROM public.restaurant_collaborators rc
  JOIN public.dining_spots ds ON ds.id = rc.dining_spot_id
  WHERE rc.invite_code = v_normalized_code
    AND rc.status = 'pending'
    AND rc.user_id IS NULL
  ORDER BY rc.created_at DESC NULLS LAST, rc.id DESC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_invite_record IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired invite code');
  END IF;

  IF v_invite_record.owner_id = v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You already own this restaurant');
  END IF;

  SELECT rc.id
  INTO v_existing_collaborator
  FROM public.restaurant_collaborators rc
  WHERE rc.dining_spot_id = v_invite_record.dining_spot_id
    AND rc.user_id = v_user_id
    AND rc.status = 'accepted'
  LIMIT 1;

  IF v_existing_collaborator IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are already a collaborator');
  END IF;

  -- Conditional update ensures row is still pending and code is still valid.
  UPDATE public.restaurant_collaborators
  SET
    user_id = v_user_id,
    status = 'accepted',
    accepted_at = NOW(),
    invite_code = NULL
  WHERE id = v_invite_record.id
    AND status = 'pending'
    AND user_id IS NULL
    AND invite_code = v_normalized_code
  RETURNING id INTO v_updated_id;

  IF v_updated_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invite code was just used. Ask for a new code.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'restaurant_name', v_invite_record.restaurant_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_restaurant_team(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_restaurant_team(TEXT) TO authenticated;
