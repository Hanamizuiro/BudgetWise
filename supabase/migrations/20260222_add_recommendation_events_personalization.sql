-- ============================================================================
-- Personalization events for For You ranking
-- - Idempotent user-scoped event keys
-- - Tracks impression/click/save/order interactions
-- - Supports decay-based scoring in app layer
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.recommendation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('impression', 'click', 'save', 'order')),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('menu_item', 'dining_spot')),
  entity_id UUID NOT NULL,
  spot_id UUID REFERENCES public.dining_spots(id) ON DELETE SET NULL,
  category TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_recommendation_events_user_event_key_unique
  ON public.recommendation_events (user_id, event_key);

CREATE INDEX IF NOT EXISTS idx_recommendation_events_user_occurred
  ON public.recommendation_events (user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_recommendation_events_entity
  ON public.recommendation_events (entity_type, entity_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_recommendation_events_spot
  ON public.recommendation_events (spot_id, occurred_at DESC)
  WHERE spot_id IS NOT NULL;

ALTER TABLE public.recommendation_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'recommendation_events'
      AND policyname = 'Users can view their own recommendation events'
  ) THEN
    CREATE POLICY "Users can view their own recommendation events"
      ON public.recommendation_events
      FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'recommendation_events'
      AND policyname = 'Users can insert their own recommendation events'
  ) THEN
    CREATE POLICY "Users can insert their own recommendation events"
      ON public.recommendation_events
      FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;
END
$$;

DO $$
BEGIN
  EXECUTE 'REVOKE ALL ON TABLE public.recommendation_events FROM PUBLIC, anon';
  EXECUTE 'GRANT SELECT, INSERT ON TABLE public.recommendation_events TO authenticated, service_role';
END
$$;
