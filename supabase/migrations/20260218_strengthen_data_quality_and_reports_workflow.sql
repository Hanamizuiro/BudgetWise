-- Strengthen owner-entered data quality and ensure moderation/report workflow exists.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Reports table (lightweight moderation workflow for stalls/reviews/menu/users)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (
    target_type IN ('review', 'restaurant', 'user', 'menu_item')
  ),
  target_id UUID NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'spam',
      'inappropriate',
      'fake_review',
      'incorrect_info',
      'closed_permanently',
      'offensive_content',
      'harassment',
      'other'
    )
  ),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'under_review', 'resolved', 'dismissed')
  ),
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_reporter_id ON public.reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status_created_at ON public.reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_target ON public.reports(target_type, target_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_one_pending_per_target
  ON public.reports(reporter_id, target_type, target_id)
  WHERE status = 'pending';

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own reports" ON public.reports;
DROP POLICY IF EXISTS "Users can insert reports" ON public.reports;
DROP POLICY IF EXISTS "Admins can manage reports" ON public.reports;

CREATE POLICY "Users can view own reports" ON public.reports
FOR SELECT USING ((SELECT auth.uid()) = reporter_id);

CREATE POLICY "Users can insert reports" ON public.reports
FOR INSERT WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND (SELECT auth.uid()) = reporter_id);

CREATE POLICY "Admins can manage reports" ON public.reports
FOR ALL USING (
  EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid()))
);

CREATE OR REPLACE FUNCTION public.set_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reports_set_updated_at ON public.reports;
CREATE TRIGGER trg_reports_set_updated_at
BEFORE UPDATE ON public.reports
FOR EACH ROW
EXECUTE FUNCTION public.set_reports_updated_at();

-- ---------------------------------------------------------------------------
-- Data quality: phone + hours checks for dining_spots and submissions
-- NOT VALID keeps existing legacy rows, but enforces new writes immediately.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'dining_spots_phone_ph_format_chk'
  ) THEN
    ALTER TABLE public.dining_spots
      ADD CONSTRAINT dining_spots_phone_ph_format_chk
      CHECK (
        phone IS NULL
        OR phone ~ '^\+63\d{10}$'
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'dining_spots_hours_length_chk'
  ) THEN
    ALTER TABLE public.dining_spots
      ADD CONSTRAINT dining_spots_hours_length_chk
      CHECK (
        hours IS NULL OR char_length(trim(hours)) BETWEEN 3 AND 200
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'restaurant_submissions_phone_ph_format_chk'
  ) THEN
    ALTER TABLE public.restaurant_submissions
      ADD CONSTRAINT restaurant_submissions_phone_ph_format_chk
      CHECK (
        phone IS NULL
        OR phone ~ '^\+63\d{10}$'
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'restaurant_submissions_hours_length_chk'
  ) THEN
    ALTER TABLE public.restaurant_submissions
      ADD CONSTRAINT restaurant_submissions_hours_length_chk
      CHECK (
        hours IS NULL OR char_length(trim(hours)) BETWEEN 3 AND 200
      ) NOT VALID;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Data quality: prevent duplicate stall names after normalization
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalized_name(value TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(lower(trim(coalesce(value, ''))), '\s+', ' ', 'g');
$$;

CREATE OR REPLACE FUNCTION public.prevent_duplicate_dining_spot_name()
RETURNS TRIGGER AS $$
DECLARE
  normalized_new_name TEXT;
BEGIN
  normalized_new_name := public.normalized_name(NEW.name);

  IF normalized_new_name = '' THEN
    RAISE EXCEPTION 'Stall name is required';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.dining_spots ds
    WHERE ds.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND public.normalized_name(ds.name) = normalized_new_name
  ) THEN
    RAISE EXCEPTION 'A stall with a similar name already exists';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_dining_spot_name ON public.dining_spots;
CREATE TRIGGER trg_prevent_duplicate_dining_spot_name
BEFORE INSERT OR UPDATE OF name
ON public.dining_spots
FOR EACH ROW
EXECUTE FUNCTION public.prevent_duplicate_dining_spot_name();

CREATE OR REPLACE FUNCTION public.prevent_duplicate_submission_name()
RETURNS TRIGGER AS $$
DECLARE
  normalized_new_name TEXT;
BEGIN
  normalized_new_name := public.normalized_name(NEW.name);

  IF normalized_new_name = '' THEN
    RAISE EXCEPTION 'Stall name is required';
  END IF;

  IF NEW.submission_status IN ('rejected', 'deleted') THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.dining_spots ds
    WHERE public.normalized_name(ds.name) = normalized_new_name
  ) THEN
    RAISE EXCEPTION 'A stall with a similar name already exists';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.restaurant_submissions rs
    WHERE rs.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND rs.submission_status NOT IN ('rejected', 'deleted')
      AND public.normalized_name(rs.name) = normalized_new_name
  ) THEN
    RAISE EXCEPTION 'A similar stall submission already exists';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_submission_name ON public.restaurant_submissions;
CREATE TRIGGER trg_prevent_duplicate_submission_name
BEFORE INSERT OR UPDATE OF name, submission_status
ON public.restaurant_submissions
FOR EACH ROW
EXECUTE FUNCTION public.prevent_duplicate_submission_name();
