-- Migration: Fix duplicate submission name trigger
-- Description: The prevent_duplicate_submission_name trigger on restaurant_submissions
--              was erroneously throwing "A stall with a similar name already exists" 
--              during the approval process. The approval RPC first creates a row in 
--              dining_spots and then updates the submission status. The trigger saw
--              the newly created dining spot and incorrectly flagged it as a duplicate.

CREATE OR REPLACE FUNCTION public.prevent_duplicate_submission_name()
RETURNS TRIGGER AS $$
DECLARE
  normalized_new_name TEXT;
  existing_spot_id UUID;
BEGIN
  normalized_new_name := public.normalized_name(NEW.name);

  IF normalized_new_name = '' THEN
    RAISE EXCEPTION 'Stall name is required';
  END IF;

  -- If it's rejected or deleted, we don't care about duplicates
  IF NEW.submission_status IN ('rejected', 'deleted') THEN
    RETURN NEW;
  END IF;

  -- Check if a dining spot with the same name exists.
  -- BUT skip this check if the submission is being approved and is linking
  -- TO that exact dining spot!
  SELECT id INTO existing_spot_id
  FROM public.dining_spots ds
  WHERE public.normalized_name(ds.name) = normalized_new_name
  LIMIT 1;

  IF existing_spot_id IS NOT NULL THEN
    -- If we are approving the submission and linking it to THIS exact spot, it's fine.
    IF NEW.submission_status = 'approved' AND NEW.dining_spot_id = existing_spot_id THEN
      -- Proceed normally
      NULL;
    ELSE
      RAISE EXCEPTION 'A stall with a similar name already exists';
    END IF;
  END IF;

  -- Check other submissions to prevent duplicate pending/approved submissions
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
