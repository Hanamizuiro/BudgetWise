-- Track quality telemetry signals for map/search/offline UX correctness.
-- This table is append-only and intended for aggregate monitoring.

CREATE TABLE IF NOT EXISTS public.app_quality_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'navigation_distance_mismatch',
      'search_zero_price_render',
      'offline_banner_collision'
    )
  ),
  metric_value DOUBLE PRECISION,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_quality_signals_event_occurred
  ON public.app_quality_signals (event_type, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_app_quality_signals_user_occurred
  ON public.app_quality_signals (user_id, occurred_at DESC);

ALTER TABLE public.app_quality_signals ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'app_quality_signals'
      AND policyname = 'Authenticated users can insert their own quality signals'
  ) THEN
    CREATE POLICY "Authenticated users can insert their own quality signals"
      ON public.app_quality_signals
      FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND (user_id IS NULL OR user_id = auth.uid())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'app_quality_signals'
      AND policyname = 'Service role can manage quality signals'
  ) THEN
    CREATE POLICY "Service role can manage quality signals"
      ON public.app_quality_signals
      FOR ALL
      TO service_role
      USING (TRUE)
      WITH CHECK (TRUE);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'app_quality_signals'
      AND policyname = 'Admins can read quality signals'
  ) THEN
    CREATE POLICY "Admins can read quality signals"
      ON public.app_quality_signals
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.admin_users au
          WHERE au.user_id = auth.uid()
        )
      );
  END IF;
END
$$;

GRANT INSERT ON public.app_quality_signals TO authenticated, service_role;
GRANT SELECT ON public.app_quality_signals TO authenticated, service_role;
