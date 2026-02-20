-- ============================================================================
-- Create pickup order tables + RPC used by kiosk checkout flow
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.pickup_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dining_spot_id UUID NOT NULL REFERENCES public.dining_spots(id) ON DELETE CASCADE,
  pickup_date DATE NOT NULL,
  pickup_time TIME NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'denied', 'ready', 'completed', 'cancelled')),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  items_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pickup_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pickup_order_id UUID NOT NULL REFERENCES public.pickup_orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  variant_name TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pickup_orders_user_created_at
  ON public.pickup_orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pickup_orders_spot_status_created_at
  ON public.pickup_orders (dining_spot_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pickup_order_items_order_id
  ON public.pickup_order_items (pickup_order_id);

ALTER TABLE public.pickup_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own pickup orders" ON public.pickup_orders;
CREATE POLICY "Users can view own pickup orders"
  ON public.pickup_orders
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can insert own pickup orders" ON public.pickup_orders;
CREATE POLICY "Users can insert own pickup orders"
  ON public.pickup_orders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.can_user_place_pickup_order((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Users can view own pickup order items" ON public.pickup_order_items;
CREATE POLICY "Users can view own pickup order items"
  ON public.pickup_order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.pickup_orders po
      WHERE po.id = pickup_order_items.pickup_order_id
        AND po.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can insert own pickup order items" ON public.pickup_order_items;
CREATE POLICY "Users can insert own pickup order items"
  ON public.pickup_order_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.pickup_orders po
      WHERE po.id = pickup_order_items.pickup_order_id
        AND po.user_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.set_pickup_orders_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pickup_orders_updated_at ON public.pickup_orders;
CREATE TRIGGER trg_pickup_orders_updated_at
BEFORE UPDATE ON public.pickup_orders
FOR EACH ROW
EXECUTE FUNCTION public.set_pickup_orders_updated_at();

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
  v_menu_item_id UUID;
  v_item_name TEXT;
  v_variant_name TEXT;
  v_quantity INTEGER;
  v_unit_price NUMERIC(12,2);
  v_subtotal NUMERIC(12,2);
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

  IF p_pickup_date IS NULL OR p_pickup_time IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Pickup date and time are required', NULL::UUID;
    RETURN;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN QUERY SELECT FALSE, 'At least one pickup item is required', NULL::UUID;
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_menu_item_id := NULLIF(v_item->>'itemId', '')::UUID;
    v_item_name := COALESCE(NULLIF(v_item->>'itemName', ''), 'Menu Item');
    v_variant_name := NULLIF(v_item->>'variantName', '');
    v_quantity := COALESCE(NULLIF(v_item->>'quantity', '')::INTEGER, 0);
    v_unit_price := COALESCE(NULLIF(v_item->>'unitPrice', '')::NUMERIC, 0);

    IF v_quantity <= 0 OR v_unit_price < 0 THEN
      RETURN QUERY SELECT FALSE, 'Invalid item quantity or unit price', NULL::UUID;
      RETURN;
    END IF;

    v_subtotal := ROUND((v_unit_price * v_quantity)::NUMERIC, 2);
    v_items_count := v_items_count + v_quantity;
    v_total := v_total + v_subtotal;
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

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_menu_item_id := NULLIF(v_item->>'itemId', '')::UUID;
    v_item_name := COALESCE(NULLIF(v_item->>'itemName', ''), 'Menu Item');
    v_variant_name := NULLIF(v_item->>'variantName', '');
    v_quantity := COALESCE(NULLIF(v_item->>'quantity', '')::INTEGER, 0);
    v_unit_price := COALESCE(NULLIF(v_item->>'unitPrice', '')::NUMERIC, 0);
    v_subtotal := ROUND((v_unit_price * v_quantity)::NUMERIC, 2);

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
      v_menu_item_id,
      v_item_name,
      v_variant_name,
      v_quantity,
      ROUND(v_unit_price, 2),
      v_subtotal
    );
  END LOOP;

  RETURN QUERY SELECT TRUE, 'Pickup order created', v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_pickup_order(UUID, DATE, TIME, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_pickup_order(UUID, DATE, TIME, TEXT, JSONB) TO authenticated, service_role;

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
        'create_pickup_order'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = public, pg_temp',
      fn.signature
    );
  END LOOP;
END
$$;
