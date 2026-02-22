-- Allow customers to cancel their own pickup orders while still pending/accepted.

CREATE OR REPLACE FUNCTION public.cancel_my_pickup_order(
  p_order_id UUID
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  updated_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
  v_order_user_id UUID;
  v_current_status TEXT;
BEGIN
  v_user_id := (SELECT auth.uid());

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_order_id IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Order is required', NULL::TEXT;
    RETURN;
  END IF;

  SELECT po.user_id, po.status
  INTO v_order_user_id, v_current_status
  FROM public.pickup_orders po
  WHERE po.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'Pickup order not found', NULL::TEXT;
    RETURN;
  END IF;

  IF v_order_user_id <> v_user_id THEN
    RETURN QUERY SELECT FALSE, 'Not allowed to cancel this pickup order', NULL::TEXT;
    RETURN;
  END IF;

  IF v_current_status = 'ready' THEN
    RETURN QUERY SELECT FALSE, 'Ready orders can no longer be cancelled', v_current_status;
    RETURN;
  END IF;

  IF v_current_status IN ('completed', 'denied', 'cancelled') THEN
    RETURN QUERY SELECT FALSE, 'Finalized orders cannot be cancelled', v_current_status;
    RETURN;
  END IF;

  IF v_current_status NOT IN ('pending', 'accepted') THEN
    RETURN QUERY SELECT FALSE, 'This order cannot be cancelled now', v_current_status;
    RETURN;
  END IF;

  UPDATE public.pickup_orders po
  SET
    status = 'cancelled',
    updated_at = NOW()
  WHERE po.id = p_order_id
  RETURNING po.status INTO v_current_status;

  RETURN QUERY SELECT TRUE, 'Pickup order cancelled', v_current_status;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_my_pickup_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_pickup_order(UUID) TO authenticated, service_role;

ALTER FUNCTION public.cancel_my_pickup_order(UUID)
  SET search_path = public, pg_temp;
