-- Expand quality telemetry event types to include realtime reliability signals.

DO $$
DECLARE
  v_constraint RECORD;
BEGIN
  IF to_regclass('public.app_quality_signals') IS NULL THEN
    RAISE NOTICE '[quality-signals] Table public.app_quality_signals not found; skipping event_type constraint update';
    RETURN;
  END IF;

  FOR v_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'app_quality_signals'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%event_type%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.app_quality_signals DROP CONSTRAINT IF EXISTS %I',
      v_constraint.conname
    );
  END LOOP;

  ALTER TABLE public.app_quality_signals
    ADD CONSTRAINT app_quality_signals_event_type_check CHECK (
      event_type IN (
        'navigation_distance_mismatch',
        'search_zero_price_render',
        'offline_banner_collision',
        'realtime_event_lag',
        'realtime_reconcile_refresh',
        'realtime_refresh_error'
      )
    );
END
$$;
