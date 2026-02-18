-- Security/RLS hardening:
-- 1) tighten SECURITY DEFINER RPC privileges to least privilege
-- 2) enforce caller identity in user-scoped RPCs
-- 3) ensure security definer functions pin search_path

-- -----------------------------------------------------------------------------
-- Harden user-scoped notification RPCs (prevent user_id spoofing)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_unread_notification_count(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not allowed to access another user''s notifications';
  END IF;

  RETURN (
    SELECT COUNT(*)::INTEGER
    FROM public.price_change_notifications
    WHERE user_id = p_user_id
      AND is_read = FALSE
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not allowed to modify another user''s notifications';
  END IF;

  UPDATE public.price_change_notifications
  SET is_read = TRUE, read_at = NOW()
  WHERE user_id = p_user_id
    AND is_read = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_push_token(
  p_user_id UUID,
  p_push_token TEXT,
  p_platform TEXT,
  p_device_id TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  token_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not allowed to modify another user''s push token';
  END IF;

  INSERT INTO public.user_push_tokens (
    user_id,
    push_token,
    platform,
    device_id,
    is_active,
    last_used_at
  )
  VALUES (p_user_id, p_push_token, p_platform, p_device_id, TRUE, NOW())
  ON CONFLICT (user_id, push_token)
  DO UPDATE
  SET is_active = TRUE,
      platform = EXCLUDED.platform,
      device_id = COALESCE(EXCLUDED.device_id, user_push_tokens.device_id),
      last_used_at = NOW(),
      updated_at = NOW()
  RETURNING id INTO token_id;

  RETURN token_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- Restrict internal batch RPCs to service_role callers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_pending_push_notifications(batch_size INTEGER DEFAULT 100)
RETURNS TABLE (
  notification_id UUID,
  user_id UUID,
  push_token TEXT,
  platform TEXT,
  title TEXT,
  body TEXT,
  data JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Only service_role can fetch pending push notifications';
  END IF;

  RETURN QUERY
  SELECT
    un.id AS notification_id,
    un.user_id,
    upt.push_token,
    upt.platform,
    CASE COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant')
      WHEN 'price_change' THEN
        CASE
          WHEN COALESCE(un.new_price, 0) > COALESCE(un.old_price, 0) THEN 'Price Increase'
          ELSE 'Price Drop!'
        END
      WHEN 'new_menu_item' THEN 'New Menu Item'
      WHEN 'favorite_spot_update' THEN 'Favorite Spot Update'
      WHEN 'review_reply' THEN 'New Review Reply'
      WHEN 'promotion' THEN 'New Promotion'
      ELSE 'New Dining Spot!'
    END AS title,
    CASE COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant')
      WHEN 'price_change' THEN
        COALESCE(un.menu_item_name, 'Menu item') || ' at ' || COALESCE(un.restaurant_name, 'a store')
        || ' is now ₱' || COALESCE(ROUND(un.new_price::numeric, 2)::text, '0')
      WHEN 'new_menu_item' THEN
        COALESCE(un.menu_item_name, 'A new menu item') || ' is now available at '
        || COALESCE(un.restaurant_name, 'a store')
      WHEN 'favorite_spot_update' THEN
        COALESCE(un.metadata->>'description', 'There is an update from your favorite spot')
      WHEN 'review_reply' THEN
        'There is a new reply for your review at ' || COALESCE(un.restaurant_name, 'a store')
      WHEN 'promotion' THEN
        COALESCE(un.restaurant_name, 'A store') || ' has a new promotion'
      ELSE
        'Check out ' || COALESCE(un.restaurant_name, 'a newly opened spot') || ' - now open!'
    END AS body,
    jsonb_strip_nulls(
      jsonb_build_object(
        'type', COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant'),
        'restaurantId', un.restaurant_id,
        'menuItemId', un.menu_item_id,
        'oldPrice', un.old_price,
        'newPrice', un.new_price,
        'changeType', un.change_type
      ) || COALESCE(un.metadata, '{}'::jsonb)
    ) AS data
  FROM public.user_notifications un
  JOIN public.user_push_tokens upt
    ON upt.user_id = un.user_id
   AND upt.is_active = TRUE
  LEFT JOIN public.user_notification_preferences unp
    ON unp.user_id = un.user_id
  WHERE COALESCE(un.push_sent, FALSE) = FALSE
    AND COALESCE(
      CASE COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant')
        WHEN 'price_change' THEN
          CASE
            WHEN COALESCE(un.change_type, un.metadata->>'changeType', '') = 'decrease'
              THEN COALESCE(unp.price_drop_alerts, TRUE)
            ELSE COALESCE(unp.price_change_alerts, TRUE)
                 AND COALESCE(unp.price_drop_only, FALSE) = FALSE
          END
        WHEN 'new_menu_item' THEN unp.new_menu_alerts
        WHEN 'new_restaurant' THEN unp.new_restaurant_alerts
        WHEN 'favorite_spot_update' THEN unp.favorite_spot_alerts
        WHEN 'promotion' THEN unp.promotion_alerts
        WHEN 'review_reply' THEN unp.review_replies
        ELSE TRUE
      END,
      TRUE
    ) = TRUE
    AND (
      unp.quiet_hours_start IS NULL
      OR unp.quiet_hours_end IS NULL
      OR NOT (CURRENT_TIME BETWEEN unp.quiet_hours_start AND unp.quiet_hours_end)
    )
    AND (
      COALESCE(unp.digest_mode, 'instant') = 'instant'
      OR (
        COALESCE(unp.digest_mode, 'instant') = 'daily'
        AND un.created_at <= NOW() - INTERVAL '1 day'
      )
      OR (
        COALESCE(unp.digest_mode, 'instant') = 'weekly'
        AND un.created_at <= NOW() - INTERVAL '7 days'
      )
    )
  ORDER BY un.created_at ASC
  LIMIT batch_size;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_push_notifications_sent(notification_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Only service_role can mark push notifications as sent';
  END IF;

  UPDATE public.price_change_notifications
  SET push_sent = TRUE,
      push_sent_at = NOW()
  WHERE id = ANY(notification_ids)
    AND push_sent = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

-- -----------------------------------------------------------------------------
-- Enforce pinned search_path on all SECURITY DEFINER functions in public schema
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND pg_get_userbyid(p.proowner) = current_user
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = public, pg_temp',
      fn.signature
    );
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- Least privilege grants: targeted revokes/grants for exposed RPCs
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.join_restaurant_team(text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.join_restaurant_team(TEXT) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.join_restaurant_team(TEXT) TO authenticated';
  END IF;

  IF to_regprocedure('public.search_dining_spots(text,integer,numeric,integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.search_dining_spots(TEXT, INTEGER, NUMERIC, INTEGER) FROM PUBLIC';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.search_dining_spots(TEXT, INTEGER, NUMERIC, INTEGER) TO anon, authenticated';
  END IF;

  IF to_regprocedure('public.search_items_by_budget(numeric,integer,boolean)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.search_items_by_budget(NUMERIC, INTEGER, BOOLEAN) FROM PUBLIC';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.search_items_by_budget(NUMERIC, INTEGER, BOOLEAN) TO anon, authenticated';
  END IF;

  IF to_regprocedure('public.search_items_by_budget_cursor(numeric,integer,boolean,numeric,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.search_items_by_budget_cursor(NUMERIC, INTEGER, BOOLEAN, NUMERIC, TEXT) FROM PUBLIC';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.search_items_by_budget_cursor(NUMERIC, INTEGER, BOOLEAN, NUMERIC, TEXT) TO anon, authenticated';
  END IF;

  IF to_regprocedure('public.search_with_menu_items_cursor(text,numeric,integer,text,numeric,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.search_with_menu_items_cursor(TEXT, NUMERIC, INTEGER, TEXT, NUMERIC, TEXT) FROM PUBLIC';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.search_with_menu_items_cursor(TEXT, NUMERIC, INTEGER, TEXT, NUMERIC, TEXT) TO anon, authenticated';
  END IF;

  IF to_regprocedure('public.get_unread_notification_count(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) TO authenticated';
  END IF;

  IF to_regprocedure('public.mark_all_notifications_read(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.mark_all_notifications_read(UUID) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read(UUID) TO authenticated';
  END IF;

  IF to_regprocedure('public.upsert_push_token(uuid,text,text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.upsert_push_token(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.upsert_push_token(UUID, TEXT, TEXT, TEXT) TO authenticated';
  END IF;

  IF to_regprocedure('public.get_pending_push_notifications(integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.get_pending_push_notifications(INTEGER) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_pending_push_notifications(INTEGER) TO service_role';
  END IF;

  IF to_regprocedure('public.mark_push_notifications_sent(uuid[])') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.mark_push_notifications_sent(UUID[]) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.mark_push_notifications_sent(UUID[]) TO service_role';
  END IF;

  IF to_regprocedure('public.notify_new_restaurant()') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.notify_new_restaurant() FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.notify_new_menu_item()') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.notify_new_menu_item() FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.notify_menu_price_change_user_notifications()') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.notify_menu_price_change_user_notifications() FROM PUBLIC, anon, authenticated';
  END IF;
  IF to_regprocedure('public.notify_favorite_spot_update()') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.notify_favorite_spot_update() FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;
