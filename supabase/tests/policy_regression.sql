-- Policy/RPC regression checks
-- Fails with non-zero exit when least-privilege guarantees regress.

CREATE OR REPLACE FUNCTION public.assert_true(condition boolean, message text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT condition THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', message;
  END IF;
END;
$$;

-- 1) Reports policy must bind inserted reporter_id to auth.uid()
DO $$
DECLARE
  with_check_expr text;
BEGIN
  SELECT pg_get_expr(p.polwithcheck, p.polrelid)
    INTO with_check_expr
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'reports'
    AND p.polname = 'Users can insert reports';

  PERFORM public.assert_true(
    with_check_expr IS NOT NULL,
    'Missing "Users can insert reports" policy'
  );

  PERFORM public.assert_true(
    position('reporter_id' in with_check_expr) > 0,
    'Reports insert policy does not constrain reporter_id'
  );
END
$$;

-- 2) SECURITY DEFINER functions in public must pin search_path
DO $$
DECLARE
  missing_count integer;
BEGIN
  SELECT COUNT(*)
    INTO missing_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND pg_get_userbyid(p.proowner) = current_user
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(coalesce(p.proconfig, '{}'::text[])) cfg
      WHERE cfg ILIKE 'search_path=%public%pg_temp%'
    );

  PERFORM public.assert_true(
    missing_count = 0,
    'One or more SECURITY DEFINER functions are missing pinned search_path'
  );
END
$$;

-- 3) Internal push RPCs should not be callable by anon/authenticated
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.get_pending_push_notifications(integer)', 'EXECUTE'),
  'anon can execute get_pending_push_notifications'
);
SELECT public.assert_true(
  NOT has_function_privilege('authenticated', 'public.get_pending_push_notifications(integer)', 'EXECUTE'),
  'authenticated can execute get_pending_push_notifications'
);
SELECT public.assert_true(
  has_function_privilege('service_role', 'public.get_pending_push_notifications(integer)', 'EXECUTE'),
  'service_role missing execute on get_pending_push_notifications'
);

SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.mark_push_notifications_sent(uuid[])', 'EXECUTE'),
  'anon can execute mark_push_notifications_sent'
);
SELECT public.assert_true(
  NOT has_function_privilege('authenticated', 'public.mark_push_notifications_sent(uuid[])', 'EXECUTE'),
  'authenticated can execute mark_push_notifications_sent'
);
SELECT public.assert_true(
  has_function_privilege('service_role', 'public.mark_push_notifications_sent(uuid[])', 'EXECUTE'),
  'service_role missing execute on mark_push_notifications_sent'
);

-- 4) User-scoped notification RPCs should be callable by authenticated only
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.get_unread_notification_count(uuid)', 'EXECUTE'),
  'authenticated missing execute on get_unread_notification_count'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.mark_all_notifications_read(uuid)', 'EXECUTE'),
  'authenticated missing execute on mark_all_notifications_read'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.upsert_push_token(uuid,text,text,text)', 'EXECUTE'),
  'authenticated missing execute on upsert_push_token'
);

SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.get_unread_notification_count(uuid)', 'EXECUTE'),
  'anon can execute get_unread_notification_count'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.mark_all_notifications_read(uuid)', 'EXECUTE'),
  'anon can execute mark_all_notifications_read'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.upsert_push_token(uuid,text,text,text)', 'EXECUTE'),
  'anon can execute upsert_push_token'
);

DROP FUNCTION public.assert_true(boolean, text);
