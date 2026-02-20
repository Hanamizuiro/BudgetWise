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

-- 5) School email RPC privileges should be authenticated-only (except helper callable by service_role)
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.get_school_email_status()', 'EXECUTE'),
  'authenticated missing execute on get_school_email_status'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.start_school_email_verification(text)', 'EXECUTE'),
  'authenticated missing execute on start_school_email_verification'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.confirm_school_email_verification(text)', 'EXECUTE'),
  'authenticated missing execute on confirm_school_email_verification'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.can_user_place_pickup_order(uuid)', 'EXECUTE'),
  'authenticated missing execute on can_user_place_pickup_order'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.create_pickup_order(uuid,date,time without time zone,text,jsonb)', 'EXECUTE'),
  'authenticated missing execute on create_pickup_order'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.update_pickup_order_owner_action(uuid,text,text)', 'EXECUTE'),
  'authenticated missing execute on update_pickup_order_owner_action'
);
SELECT public.assert_true(
  has_function_privilege('authenticated', 'public.can_request_school_email_verification(uuid,integer)', 'EXECUTE'),
  'authenticated missing execute on can_request_school_email_verification'
);

SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.get_school_email_status()', 'EXECUTE'),
  'anon can execute get_school_email_status'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.start_school_email_verification(text)', 'EXECUTE'),
  'anon can execute start_school_email_verification'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.confirm_school_email_verification(text)', 'EXECUTE'),
  'anon can execute confirm_school_email_verification'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.can_user_place_pickup_order(uuid)', 'EXECUTE'),
  'anon can execute can_user_place_pickup_order'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.create_pickup_order(uuid,date,time without time zone,text,jsonb)', 'EXECUTE'),
  'anon can execute create_pickup_order'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.update_pickup_order_owner_action(uuid,text,text)', 'EXECUTE'),
  'anon can execute update_pickup_order_owner_action'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.can_request_school_email_verification(uuid,integer)', 'EXECUTE'),
  'anon can execute can_request_school_email_verification'
);
SELECT public.assert_true(
  has_function_privilege('service_role', 'public.create_school_email_verification_challenge(uuid,text)', 'EXECUTE'),
  'service_role missing execute on create_school_email_verification_challenge'
);
SELECT public.assert_true(
  NOT has_function_privilege('authenticated', 'public.create_school_email_verification_challenge(uuid,text)', 'EXECUTE'),
  'authenticated can execute create_school_email_verification_challenge'
);
SELECT public.assert_true(
  NOT has_function_privilege('anon', 'public.create_school_email_verification_challenge(uuid,text)', 'EXECUTE'),
  'anon can execute create_school_email_verification_challenge'
);

-- 6) Pickup writes should be RPC-only (no direct authenticated insert/update policies)
DO $$
DECLARE
  direct_insert_policies integer;
  direct_update_policies integer;
BEGIN
  SELECT COUNT(*)
    INTO direct_insert_policies
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'pickup_orders'
    AND p.polcmd = 'a';

  PERFORM public.assert_true(
    direct_insert_policies = 0,
    'pickup_orders still has direct INSERT policies; expected RPC-only inserts'
  );

  SELECT COUNT(*)
    INTO direct_update_policies
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'pickup_orders'
    AND p.polcmd = 'w'
    AND p.polname = 'Owners and collaborators can update pickup orders';

  PERFORM public.assert_true(
    direct_update_policies = 0,
    'pickup_orders still allows broad direct owner/collaborator updates'
  );
END
$$;

DROP FUNCTION public.assert_true(boolean, text);
