-- Backfill legacy phone/hours values so rows comply with newly enforced checks.
-- This prevents unrelated updates (e.g. visibility toggles) from failing.

-- Normalize helper: convert common PH formats to strict E.164 (+63XXXXXXXXXX)
CREATE OR REPLACE FUNCTION public.normalize_ph_phone_for_constraints(raw_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  digits TEXT;
BEGIN
  IF raw_phone IS NULL OR btrim(raw_phone) = '' THEN
    RETURN NULL;
  END IF;

  digits := regexp_replace(raw_phone, '\D', '', 'g');

  -- +63XXXXXXXXXX or 63XXXXXXXXXX
  IF digits ~ '^63\d{10}$' THEN
    RETURN '+' || digits;
  END IF;

  -- 09XXXXXXXXX
  IF digits ~ '^09\d{9}$' THEN
    RETURN '+63' || substring(digits FROM 2);
  END IF;

  -- 9XXXXXXXXX
  IF digits ~ '^9\d{9}$' THEN
    RETURN '+63' || digits;
  END IF;

  -- Keep only values that satisfy strict constraint; drop legacy placeholders.
  RETURN NULL;
END;
$$;

-- Dining spots cleanup
UPDATE public.dining_spots
SET
  phone = public.normalize_ph_phone_for_constraints(phone),
  hours = CASE
    WHEN hours IS NULL OR btrim(hours) = '' THEN NULL
    ELSE btrim(hours)
  END,
  updated_at = NOW()
WHERE
  phone IS DISTINCT FROM public.normalize_ph_phone_for_constraints(phone)
  OR (hours IS NOT NULL AND btrim(hours) = '');

-- Submissions cleanup
UPDATE public.restaurant_submissions
SET
  phone = public.normalize_ph_phone_for_constraints(phone),
  hours = CASE
    WHEN hours IS NULL OR btrim(hours) = '' THEN NULL
    ELSE btrim(hours)
  END,
  updated_at = NOW()
WHERE
  phone IS DISTINCT FROM public.normalize_ph_phone_for_constraints(phone)
  OR (hours IS NOT NULL AND btrim(hours) = '');
