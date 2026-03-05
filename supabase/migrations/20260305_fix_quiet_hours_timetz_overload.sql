-- Fix: is_notification_within_quiet_hours is defined with p_now TIME,
-- but callers pass CURRENT_TIME which returns TIMETZ (time with time zone).
-- PostgreSQL function resolution does not implicitly cast TIMETZ → TIME,
-- so add an overload that accepts TIMETZ and casts internally.

CREATE OR REPLACE FUNCTION public.is_notification_within_quiet_hours(
  p_start TIME,
  p_end TIME,
  p_now TIMETZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_now TIME := p_now::TIME;
BEGIN
  IF p_start IS NULL OR p_end IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_start = p_end THEN
    RETURN TRUE;
  END IF;

  IF p_start < p_end THEN
    RETURN v_now BETWEEN p_start AND p_end;
  END IF;

  -- Overnight quiet hours, e.g. 22:00 -> 06:00
  RETURN v_now >= p_start OR v_now <= p_end;
END;
$$;
