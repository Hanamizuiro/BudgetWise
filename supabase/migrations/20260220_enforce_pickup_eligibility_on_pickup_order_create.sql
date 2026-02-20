-- ============================================================================
-- Enforce school-email pickup eligibility on pickup-order create paths
-- Safe/no-op if pickup tables do not exist yet.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_pickup_order_creator_eligibility()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_user_place_pickup_order((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Pickup ordering requires a verified @ms.bulsu.edu.ph email or linked verified school email';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
DECLARE
  target_table TEXT;
  target_tables TEXT[] := ARRAY[
    'pickup_orders',
    'pickup_order_requests',
    'pickup_transactions'
  ];
BEGIN
  FOREACH target_table IN ARRAY target_tables LOOP
    IF to_regclass(format('public.%s', target_table)) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);

    EXECUTE format('DROP POLICY IF EXISTS "Authenticated can insert eligible %s" ON public.%I', target_table, target_table);
    EXECUTE format(
      'CREATE POLICY "Authenticated can insert eligible %s" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.can_user_place_pickup_order((SELECT auth.uid())))',
      target_table,
      target_table
    );

    EXECUTE format('DROP TRIGGER IF EXISTS trg_enforce_pickup_order_creator_eligibility ON public.%I', target_table);
    EXECUTE format(
      'CREATE TRIGGER trg_enforce_pickup_order_creator_eligibility BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enforce_pickup_order_creator_eligibility()',
      target_table
    );
  END LOOP;
END
$$;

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
        'enforce_pickup_order_creator_eligibility'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = public, pg_temp',
      fn.signature
    );
  END LOOP;
END
$$;
