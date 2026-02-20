-- ============================================================================
-- Upgrade pickup + school-email hardening after initial 20260220 rollout
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Performance index for active-user pickup counters
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_pickup_orders_user_status_created_at
  ON public.pickup_orders (user_id, status, created_at DESC);

-- ---------------------------------------------------------------------------
-- Force RPC-only pickup order creation paths
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can insert own pickup orders" ON public.pickup_orders;
DROP POLICY IF EXISTS "Users can insert own pickup order items" ON public.pickup_order_items;
DROP POLICY IF EXISTS "Authenticated can insert eligible pickup_orders" ON public.pickup_orders;

-- ---------------------------------------------------------------------------
-- Remove broad direct updates; owner/collab/admin updates must go through RPC
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Owners and collaborators can update pickup orders" ON public.pickup_orders;

-- ---------------------------------------------------------------------------
-- Resilient school-email status RPC (handles missing profile row gracefully)
-- ---------------------------------------------------------------------------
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
    COALESCE((a.email_confirmed_at IS NOT NULL), FALSE),
    COALESCE(public.is_bulsu_email(a.email), FALSE),
    p.school_email,
    p.school_email_verified_at,
    COALESCE(p.school_email_pending, FALSE),
    CASE
      WHEN (SELECT user_id FROM me) IS NULL THEN FALSE
      ELSE public.can_user_place_pickup_order((SELECT user_id FROM me))
    END
  FROM me
  LEFT JOIN a ON TRUE
  LEFT JOIN p ON TRUE;
$$;

-- ---------------------------------------------------------------------------
-- Cooldown helper for school email verification requests (anti-spam)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_request_school_email_verification(
  p_user_id UUID,
  p_window_seconds INTEGER DEFAULT 60
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.school_email_verifications sev
    WHERE sev.user_id = p_user_id
      AND sev.created_at > NOW() - make_interval(secs => GREATEST(COALESCE(p_window_seconds, 60), 1))
  );
$$;

-- ---------------------------------------------------------------------------
-- Internal helper: add cooldown gate
-- ---------------------------------------------------------------------------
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

  IF NOT public.can_request_school_email_verification(p_user_id, 60) THEN
    RETURN QUERY SELECT FALSE, 'Please wait at least 60 seconds before requesting another code', NULL::TIMESTAMPTZ, NULL::TEXT;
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

-- ---------------------------------------------------------------------------
-- Public start RPC: add cooldown gate
-- ---------------------------------------------------------------------------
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

  IF NOT public.can_request_school_email_verification(v_user_id, 60) THEN
    RETURN QUERY SELECT FALSE, 'Please wait at least 60 seconds before requesting another code', NULL::TIMESTAMPTZ, NULL::TEXT;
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

-- ---------------------------------------------------------------------------
-- Pickup create RPC: server-truth item validation + pickup schedule constraints
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_pickup_order(
  p_dining_spot_id UUID,
  p_pickup_date DATE,
  p_pickup_time TIME,
  p_notes TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::JSONB
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  pickup_order_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
  v_order_id UUID;
  v_items_count INTEGER := 0;
  v_total NUMERIC(12,2) := 0;
  v_item JSONB;
  v_normalized_item JSONB;
  v_normalized_items JSONB := '[]'::JSONB;
  v_menu_item_id UUID;
  v_variant_id UUID;
  v_item_name TEXT;
  v_variant_name TEXT;
  v_quantity INTEGER;
  v_unit_price NUMERIC(12,2);
  v_subtotal NUMERIC(12,2);
  v_pickup_at TIMESTAMPTZ;
  v_menu_item_available BOOLEAN;
BEGIN
  v_user_id := (SELECT auth.uid());

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_user_place_pickup_order(v_user_id) THEN
    RETURN QUERY SELECT FALSE, 'Pickup ordering is not unlocked for this account', NULL::UUID;
    RETURN;
  END IF;

  IF p_dining_spot_id IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Dining spot is required', NULL::UUID;
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.dining_spots ds
    WHERE ds.id = p_dining_spot_id
      AND ds.is_visible = TRUE
  ) THEN
    RETURN QUERY SELECT FALSE, 'Dining spot is not available for pickup', NULL::UUID;
    RETURN;
  END IF;

  IF p_pickup_date IS NULL OR p_pickup_time IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Pickup date and time are required', NULL::UUID;
    RETURN;
  END IF;

  v_pickup_at := (p_pickup_date::TEXT || ' ' || p_pickup_time::TEXT)::TIMESTAMP;

  IF v_pickup_at < (NOW() + INTERVAL '10 minutes') THEN
    RETURN QUERY SELECT FALSE, 'Pickup time must be at least 10 minutes from now', NULL::UUID;
    RETURN;
  END IF;

  IF v_pickup_at > (NOW() + INTERVAL '14 days') THEN
    RETURN QUERY SELECT FALSE, 'Pickup time cannot be more than 14 days in advance', NULL::UUID;
    RETURN;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN QUERY SELECT FALSE, 'At least one pickup item is required', NULL::UUID;
    RETURN;
  END IF;

  IF jsonb_array_length(p_items) > 50 THEN
    RETURN QUERY SELECT FALSE, 'Too many line items in one pickup order', NULL::UUID;
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_menu_item_id := NULLIF(v_item->>'itemId', '')::UUID;
    v_variant_id := NULLIF(v_item->>'variantId', '')::UUID;
    v_quantity := COALESCE(NULLIF(v_item->>'quantity', '')::INTEGER, 0);

    IF v_menu_item_id IS NULL THEN
      RETURN QUERY SELECT FALSE, 'Each pickup line must include a valid menu item', NULL::UUID;
      RETURN;
    END IF;

    IF v_quantity <= 0 OR v_quantity > 20 THEN
      RETURN QUERY SELECT FALSE, 'Each pickup line quantity must be between 1 and 20', NULL::UUID;
      RETURN;
    END IF;

    SELECT mi.name, mi.price, mi.is_available
    INTO v_item_name, v_unit_price, v_menu_item_available
    FROM public.menu_items mi
    WHERE mi.id = v_menu_item_id
      AND mi.dining_spot_id = p_dining_spot_id;

    IF NOT FOUND THEN
      RETURN QUERY SELECT FALSE, 'One or more selected items are invalid for this store', NULL::UUID;
      RETURN;
    END IF;

    IF COALESCE(v_menu_item_available, TRUE) = FALSE THEN
      RETURN QUERY SELECT FALSE, 'One or more selected items are currently unavailable', NULL::UUID;
      RETURN;
    END IF;

    v_variant_name := NULL;

    IF v_variant_id IS NOT NULL THEN
      SELECT mv.name, mv.price
      INTO v_variant_name, v_unit_price
      FROM public.menu_item_variants mv
      WHERE mv.id = v_variant_id
        AND mv.menu_item_id = v_menu_item_id;

      IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, 'One or more selected item variants are invalid', NULL::UUID;
        RETURN;
      END IF;
    END IF;

    IF v_unit_price IS NULL OR v_unit_price < 0 THEN
      RETURN QUERY SELECT FALSE, 'One or more selected items have invalid pricing', NULL::UUID;
      RETURN;
    END IF;

    v_subtotal := ROUND((v_unit_price * v_quantity)::NUMERIC, 2);
    v_items_count := v_items_count + v_quantity;

    IF v_items_count > 200 THEN
      RETURN QUERY SELECT FALSE, 'Pickup order exceeds maximum item quantity', NULL::UUID;
      RETURN;
    END IF;

    v_total := v_total + v_subtotal;

    v_normalized_item := jsonb_build_object(
      'menu_item_id', v_menu_item_id,
      'item_name', v_item_name,
      'variant_name', v_variant_name,
      'quantity', v_quantity,
      'unit_price', ROUND(v_unit_price, 2),
      'subtotal', v_subtotal
    );

    v_normalized_items := v_normalized_items || jsonb_build_array(v_normalized_item);
  END LOOP;

  INSERT INTO public.pickup_orders (
    user_id,
    dining_spot_id,
    pickup_date,
    pickup_time,
    notes,
    status,
    total_amount,
    items_count
  )
  VALUES (
    v_user_id,
    p_dining_spot_id,
    p_pickup_date,
    p_pickup_time,
    NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    'pending',
    ROUND(v_total, 2),
    v_items_count
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_normalized_items)
  LOOP
    INSERT INTO public.pickup_order_items (
      pickup_order_id,
      menu_item_id,
      item_name,
      variant_name,
      quantity,
      unit_price,
      subtotal
    )
    VALUES (
      v_order_id,
      (v_item->>'menu_item_id')::UUID,
      v_item->>'item_name',
      NULLIF(v_item->>'variant_name', ''),
      (v_item->>'quantity')::INTEGER,
      (v_item->>'unit_price')::NUMERIC,
      (v_item->>'subtotal')::NUMERIC
    );
  END LOOP;

  RETURN QUERY SELECT TRUE, 'Pickup order created', v_order_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- Owner/collaborator/admin update RPC with status-transition enforcement
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.can_request_school_email_verification(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_request_school_email_verification(UUID, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Pin SECURITY DEFINER search_path
-- ---------------------------------------------------------------------------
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
        'get_school_email_status',
        'can_request_school_email_verification',
        'create_school_email_verification_challenge',
        'start_school_email_verification',
        'create_pickup_order',
        'update_pickup_order_owner_action'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = public, pg_temp',
      fn.signature
    );
  END LOOP;
END
$$;
