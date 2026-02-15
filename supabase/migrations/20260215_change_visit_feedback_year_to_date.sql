-- Convert visit_feedback from visit_year to visit_date for existing databases.
-- This migration is safe to run even if visit_date already exists.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'visit_feedback'
      AND column_name = 'visit_year'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'visit_feedback'
      AND column_name = 'visit_date'
  ) THEN
    ALTER TABLE public.visit_feedback
      ADD COLUMN visit_date DATE;

    UPDATE public.visit_feedback
    SET visit_date = make_date(visit_year, 1, 1)
    WHERE visit_date IS NULL;

    ALTER TABLE public.visit_feedback
      ALTER COLUMN visit_date SET NOT NULL;

    ALTER TABLE public.visit_feedback
      DROP CONSTRAINT IF EXISTS visit_feedback_unique_user_spot_year;

    ALTER TABLE public.visit_feedback
      DROP COLUMN visit_year;

    ALTER TABLE public.visit_feedback
      ADD CONSTRAINT visit_feedback_unique_user_spot_date
      UNIQUE (user_id, dining_spot_id, visit_date);
  END IF;
END $$;
