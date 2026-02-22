-- Persist customer display names on pickup_orders so owner queue can show
-- who placed each order without cross-table profile reads in client queries.

DO $$
BEGIN
  IF to_regclass('public.pickup_orders') IS NULL THEN
    RETURN;
  END IF;

  ALTER TABLE public.pickup_orders
    ADD COLUMN IF NOT EXISTS customer_name TEXT;
END
$$;

DO $$
BEGIN
  IF to_regclass('public.pickup_orders') IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.pickup_orders po
  SET customer_name = COALESCE(
    NULLIF(BTRIM(up.full_name), ''),
    NULLIF(
      BTRIM(
        COALESCE(
          au.raw_user_meta_data->>'full_name',
          au.raw_user_meta_data->>'name'
        )
      ),
      ''
    ),
    NULLIF(BTRIM(split_part(au.email, '@', 1)), ''),
    'Customer'
  )
  FROM auth.users au
  LEFT JOIN public.users_profiles up
    ON up.id = au.id
  WHERE po.user_id = au.id
    AND (po.customer_name IS NULL OR BTRIM(po.customer_name) = '');
END
$$;

CREATE OR REPLACE FUNCTION public.set_pickup_order_customer_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
DECLARE
  v_customer_name TEXT;
BEGIN
  IF NEW.customer_name IS NOT NULL AND BTRIM(NEW.customer_name) <> '' THEN
    NEW.customer_name := BTRIM(NEW.customer_name);
    RETURN NEW;
  END IF;

  SELECT COALESCE(
    NULLIF(BTRIM(up.full_name), ''),
    NULLIF(
      BTRIM(
        COALESCE(
          au.raw_user_meta_data->>'full_name',
          au.raw_user_meta_data->>'name'
        )
      ),
      ''
    ),
    NULLIF(BTRIM(split_part(au.email, '@', 1)), ''),
    'Customer'
  )
  INTO v_customer_name
  FROM auth.users au
  LEFT JOIN public.users_profiles up
    ON up.id = au.id
  WHERE au.id = NEW.user_id;

  NEW.customer_name := COALESCE(NULLIF(BTRIM(v_customer_name), ''), 'Customer');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pickup_orders_customer_name ON public.pickup_orders;
CREATE TRIGGER trg_pickup_orders_customer_name
BEFORE INSERT OR UPDATE OF user_id, customer_name ON public.pickup_orders
FOR EACH ROW
EXECUTE FUNCTION public.set_pickup_order_customer_name();
