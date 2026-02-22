-- Fix schema drift where sales_transactions.updated_at is missing and
-- harden owner pickup completion upsert to not depend on that column.

DO $$
BEGIN
  IF to_regclass('public.sales_transactions') IS NOT NULL THEN
    ALTER TABLE public.sales_transactions
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.update_sales_transactions_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.sales_transactions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trigger_update_sales_transactions_updated_at ON public.sales_transactions;
    CREATE TRIGGER trigger_update_sales_transactions_updated_at
      BEFORE UPDATE ON public.sales_transactions
      FOR EACH ROW
      EXECUTE FUNCTION public.update_sales_transactions_updated_at();
  END IF;
END
$$;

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
  v_previous_status TEXT;
  v_current_status TEXT;
  v_dining_spot_id UUID;
  v_allowed BOOLEAN := FALSE;
  v_next_status TEXT;
  v_next_owner_notes TEXT;
  v_order_total NUMERIC(12, 2);
  v_order_items_count INTEGER;
  v_sale_local_id TEXT;
  v_sales_transaction_id UUID;
BEGIN
  v_user_id := (SELECT auth.uid());

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_order_id IS NULL THEN
    RETURN QUERY SELECT FALSE, 'Order is required', NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  SELECT po.status, po.dining_spot_id, po.total_amount, po.items_count
  INTO v_previous_status, v_dining_spot_id, v_order_total, v_order_items_count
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
      RETURN QUERY SELECT FALSE, 'Invalid pickup status update', v_previous_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_previous_status = 'pending' AND v_next_status NOT IN ('accepted', 'denied', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Pending orders can only be accepted, denied, or cancelled', v_previous_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_previous_status = 'accepted' AND v_next_status NOT IN ('ready', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Accepted orders can only be marked ready or cancelled', v_previous_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_previous_status = 'ready' AND v_next_status <> 'completed' THEN
      RETURN QUERY SELECT FALSE, 'Ready orders can only be marked completed', v_previous_status, NULL::TEXT;
      RETURN;
    END IF;

    IF v_previous_status IN ('denied', 'completed', 'cancelled') THEN
      RETURN QUERY SELECT FALSE, 'Finalized orders cannot change status', v_previous_status, NULL::TEXT;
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

  IF v_previous_status <> 'completed' AND v_current_status = 'completed' THEN
    v_sale_local_id := CONCAT('pickup-order-', p_order_id::TEXT);

    INSERT INTO public.sales_transactions (
      dining_spot_id,
      total_amount,
      items_count,
      notes,
      local_id,
      sold_at,
      synced_at
    )
    VALUES (
      v_dining_spot_id,
      COALESCE(v_order_total, 0),
      COALESCE(v_order_items_count, 0),
      CONCAT('Pickup order #', LEFT(p_order_id::TEXT, 8)),
      v_sale_local_id,
      NOW(),
      NOW()
    )
    ON CONFLICT (local_id) DO UPDATE
      SET
        total_amount = EXCLUDED.total_amount,
        items_count = EXCLUDED.items_count,
        notes = EXCLUDED.notes,
        sold_at = EXCLUDED.sold_at,
        synced_at = NOW()
    RETURNING id INTO v_sales_transaction_id;

    DELETE FROM public.transaction_items
    WHERE transaction_id = v_sales_transaction_id;

    INSERT INTO public.transaction_items (
      transaction_id,
      menu_item_id,
      menu_item_name,
      quantity,
      unit_price,
      subtotal
    )
    SELECT
      v_sales_transaction_id,
      poi.menu_item_id,
      CASE
        WHEN poi.variant_name IS NULL OR TRIM(poi.variant_name) = '' THEN poi.item_name
        ELSE poi.item_name || ' (' || poi.variant_name || ')'
      END,
      poi.quantity,
      poi.unit_price,
      poi.subtotal
    FROM public.pickup_order_items poi
    WHERE poi.pickup_order_id = p_order_id;
  END IF;

  RETURN QUERY SELECT TRUE, 'Pickup order updated', v_current_status, v_next_owner_notes;
END;
$$;

REVOKE ALL ON FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT) TO authenticated, service_role;

ALTER FUNCTION public.update_pickup_order_owner_action(UUID, TEXT, TEXT)
  SET search_path = public, pg_temp;
