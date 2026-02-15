-- ============================================================================
-- Visit Feedback (Visited Survey) for dining spots and campus services
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.visit_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dining_spot_id UUID NOT NULL REFERENCES public.dining_spots(id) ON DELETE CASCADE,
  spot_type TEXT NOT NULL CHECK (spot_type IN ('dining', 'campus_service')),
  enjoyed BOOLEAN NOT NULL,
  visit_date DATE NOT NULL,
  overall_rating INTEGER NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  value_rating INTEGER NOT NULL CHECK (value_rating BETWEEN 1 AND 5),
  service_rating INTEGER NOT NULL CHECK (service_rating BETWEEN 1 AND 5),
  would_recommend BOOLEAN NOT NULL,
  best_part TEXT,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT visit_feedback_unique_user_spot_date UNIQUE (user_id, dining_spot_id, visit_date)
);

CREATE INDEX IF NOT EXISTS idx_visit_feedback_spot_created
  ON public.visit_feedback(dining_spot_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_visit_feedback_user
  ON public.visit_feedback(user_id, created_at DESC);

ALTER TABLE public.visit_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert own visit feedback" ON public.visit_feedback;
CREATE POLICY "Users can insert own visit feedback"
ON public.visit_feedback
FOR INSERT
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own visit feedback" ON public.visit_feedback;
CREATE POLICY "Users can update own visit feedback"
ON public.visit_feedback
FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own visit feedback" ON public.visit_feedback;
CREATE POLICY "Users can view own visit feedback"
ON public.visit_feedback
FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Owners and collaborators can view spot visit feedback" ON public.visit_feedback;
CREATE POLICY "Owners and collaborators can view spot visit feedback"
ON public.visit_feedback
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM public.dining_spots ds
    WHERE ds.id = visit_feedback.dining_spot_id
      AND ds.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.restaurant_collaborators rc
    WHERE rc.dining_spot_id = visit_feedback.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'active'
  )
  OR EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.user_id = auth.uid()
  )
);

DROP TRIGGER IF EXISTS update_visit_feedback_updated_at ON public.visit_feedback;
CREATE TRIGGER update_visit_feedback_updated_at
  BEFORE UPDATE ON public.visit_feedback
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
