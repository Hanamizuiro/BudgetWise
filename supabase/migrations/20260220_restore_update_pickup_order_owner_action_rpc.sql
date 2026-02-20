-- Restores pickup owner action RPC for environments where schema cache/migrations
-- may have drifted and the function is missing at runtime.

CREATE OR REPLACE FUNCTION public.update_pickup_order_owner_action(
  p_order_id UUID,
  p_status TEXT DEFAULT NULL,
  p_owner_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  updated_status TEXT,
  updated_owner_notes TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
  v_current_status TEXT;
  v_dining_spot_id UUID;
  v_allowed BOOLEAN := FALSE;
  v_next_status TEXT;
  v_next_owner_notes TEXT;
BEGIN
  v_user_id := (SELECT auth.uid());

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_order_id IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Order is required', NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  SELECT po.status, po.dining_spot_id
  INTO v_current_status, v_dining_spot_id
  FROM public.pickup_orders po
  WHERE po.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'Pickup order not found', NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  v_allowed := EXISTS (
    SELECT 1
    FROM public.dining_spots ds
    WHERE ds.id = v_dining_spot_id
      AND ds.owner_id = v_user_id
  )
  OR EXISTS (
    SELECT 1
    FROM public.restaurant_collaborators rc
    WHERE rc.dining_spot_id = v_dining_spot_id
      AND rc.user_id = v_user_id
      AND rc.status = 'accepted'
  )
  OR EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.user_id = v_user_id
  );

  IF NOT v_allowed THEN
    RETURN QUERY SELECT FALSE, 'Not allowed to update this pickup order', NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  v_next_status := NULLIF(LOWER(TRIM(COALESCE(p_status, ''))), '');

  IF v_next_status IS NOT NULL THEN
    IF v_next_status NOT IN ('accepted', 'denied', 'ready', 'completed', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Invalid pickup status update', v_current_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_current_status = 'pending' AND v_next_status NOT IN ('accepted', 'denied', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Pending orders can only be accepted, denied, or cancelled', v_current_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_current_status = 'accepted' AND v_next_status NOT IN ('ready', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Accepted orders can only be marked ready or cancelled', v_current_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_current_status = 'ready' AND v_next_status <> 'completed' THEN
      RETURN QUERY SELECT FALSE, 'Ready orders can only be marked completed', v_current_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_current_status IN ('denied', 'completed', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Finalized orders cannot change status', v_current_status, NULL::TEXT;
      RETURN;
    END IF;
  END IF;

  UPDATE public.pickup_orders po
  SET
    status = COALESCE(v_next_status, po.status),
    owner_notes = CASE
      WHEN p_owner_notes IS NULL THEN po.owner_notes
      ELSE NULLIF(TRIM(p_owner_notes), '')
    END,
    updated_at = NOW()
  WHERE po.id = p_order_id
  RETURNING po.status, po.owner_notes
  INTO v_current_status, v_next_owner_notes;

  RETURN QUERY SELECT TRUE, 'Pickup order updated', v_current_status, v_next_owner_notes;
END;
$$;

REVOKE ALL ON FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT) TO authenticated, service_role;

ALTER FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT)
  SET search_path = public, pg_temp;

