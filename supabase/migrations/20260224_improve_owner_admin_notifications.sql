-- Improve owner/admin notification coverage:
-- 1) Notify owners/collaborators when a new pickup order is created
-- 2) Notify admins for new reports and support messages
-- 3) Teach pending push RPC how to title/body the new notification types

CREATE OR REPLACE FUNCTION public.notify_pickup_order_created_owner_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_spot_name TEXT;
  v_customer_name TEXT;
  v_title TEXT := 'New Pickup Order';
  v_body TEXT;
  v_priority TEXT := 'high';
  v_items_label TEXT;
  v_total_label TEXT;
  v_recipient RECORD;
BEGIN
  IF NEW.dining_spot_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF COALESCE(NEW.status, 'pending') <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT ds.name
  INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  v_customer_name := COALESCE(NULLIF(BTRIM(NEW.customer_name), ''), 'A customer');
  v_items_label := CASE
    WHEN NEW.items_count IS NULL OR NEW.items_count <= 0 THEN 'a new order'
    WHEN NEW.items_count = 1 THEN '1 item order'
    ELSE NEW.items_count::TEXT || ' item order'
  END;
  v_total_label := CASE
    WHEN NEW.total_amount IS NULL THEN ''
    ELSE ' totaling PHP ' || TO_CHAR(NEW.total_amount, 'FM999999990.00')
  END;
  v_body := v_customer_name || ' placed ' || v_items_label || v_total_label || ' at ' ||
    COALESCE(v_spot_name, 'your stall') || '.';

  FOR v_recipient IN
    SELECT DISTINCT recipient_user_id
    FROM (
      SELECT ds.owner_id AS recipient_user_id
      FROM public.dining_spots ds
      WHERE ds.id = NEW.dining_spot_id
        AND ds.owner_id IS NOT NULL

      UNION ALL

      SELECT rc.user_id AS recipient_user_id
      FROM public.restaurant_collaborators rc
      WHERE rc.dining_spot_id = NEW.dining_spot_id
        AND rc.status = 'accepted'
        AND rc.user_id IS NOT NULL
    ) recipients
  LOOP
    IF v_recipient.recipient_user_id IS NULL THEN
      CONTINUE;
    END IF;

    IF NEW.user_id IS NOT NULL AND v_recipient.recipient_user_id = NEW.user_id THEN
      CONTINUE;
    END IF;

    PERFORM public.create_user_notification_event(
      p_user_id := v_recipient.recipient_user_id,
      p_notification_type := 'owner_new_order',
      p_title := v_title,
      p_body := v_body,
      p_priority := v_priority,
      p_event_key := 'pickup-owner:' || v_recipient.recipient_user_id::TEXT || ':' || NEW.id::TEXT || ':created',
      p_collapse_key := 'pickup-owner:' || NEW.id::TEXT,
      p_metadata := jsonb_build_object(
        'orderId', NEW.id,
        'status', NEW.status,
        'pickupDate', NEW.pickup_date,
        'pickupTime', NEW.pickup_time,
        'diningSpotId', NEW.dining_spot_id,
        'itemsCount', NEW.items_count,
        'totalAmount', NEW.total_amount,
        'customerName', v_customer_name,
        'title', v_title,
        'description', v_body,
        'audience', 'owner'
      ),
      p_restaurant_id := NEW.dining_spot_id,
      p_restaurant_name := COALESCE(v_spot_name, 'Pickup Store'),
      p_deep_link := '/(owner)/pickup-orders?focusOrderId=' || NEW.id::TEXT,
      p_template_key := 'owner_new_pickup_order'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_pickup_order_created_owner_notification] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_report_created_admin_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_title TEXT := 'New User Report';
  v_body TEXT;
  v_priority TEXT := 'normal';
  v_admin_user_id UUID;
BEGIN
  IF NEW.id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.category IN ('harassment', 'offensive_content') THEN
    v_priority := 'high';
  END IF;

  v_body := 'New ' || COALESCE(NEW.category, 'general') || ' report on ' ||
    COALESCE(NEW.target_type, 'content') || ' is waiting for review.';

  FOR v_admin_user_id IN
    SELECT au.user_id
    FROM public.admin_users au
    WHERE au.user_id IS NOT NULL
  LOOP
    IF NEW.reporter_id IS NOT NULL AND v_admin_user_id = NEW.reporter_id THEN
      CONTINUE;
    END IF;

    PERFORM public.create_user_notification_event(
      p_user_id := v_admin_user_id,
      p_notification_type := 'admin_report',
      p_title := v_title,
      p_body := v_body,
      p_priority := v_priority,
      p_event_key := 'admin-report:' || v_admin_user_id::TEXT || ':' || NEW.id::TEXT,
      p_collapse_key := 'admin-report',
      p_metadata := jsonb_build_object(
        'reportId', NEW.id,
        'reporterId', NEW.reporter_id,
        'targetType', NEW.target_type,
        'targetId', NEW.target_id,
        'category', NEW.category,
        'status', NEW.status,
        'title', v_title,
        'description', v_body,
        'audience', 'admin'
      ),
      p_deep_link := '/admin/reports',
      p_template_key := 'admin_report_created'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_report_created_admin_notification] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_support_created_admin_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_title TEXT;
  v_body TEXT;
  v_priority TEXT := 'normal';
  v_admin_user_id UUID;
BEGIN
  IF NEW.id IS NULL THEN
    RETURN NEW;
  END IF;

  v_title := CASE NEW.message_type
    WHEN 'bug' THEN 'New Bug Report'
    WHEN 'feedback' THEN 'New User Feedback'
    WHEN 'question' THEN 'New Support Question'
    ELSE 'New Support Message'
  END;

  IF NEW.message_type = 'bug' THEN
    v_priority := 'high';
  END IF;

  v_body := COALESCE(
    NULLIF(BTRIM(NEW.subject), ''),
    'A new support message was submitted by ' || COALESCE(NULLIF(BTRIM(NEW.user_email), ''), 'a user') || '.'
  );

  FOR v_admin_user_id IN
    SELECT au.user_id
    FROM public.admin_users au
    WHERE au.user_id IS NOT NULL
  LOOP
    IF NEW.user_id IS NOT NULL AND v_admin_user_id = NEW.user_id THEN
      CONTINUE;
    END IF;

    PERFORM public.create_user_notification_event(
      p_user_id := v_admin_user_id,
      p_notification_type := 'admin_support',
      p_title := v_title,
      p_body := v_body,
      p_priority := v_priority,
      p_event_key := 'admin-support:' || v_admin_user_id::TEXT || ':' || NEW.id::TEXT,
      p_collapse_key := 'admin-support',
      p_metadata := jsonb_build_object(
        'supportMessageId', NEW.id,
        'senderUserId', NEW.user_id,
        'userEmail', NEW.user_email,
        'messageType', NEW.message_type,
        'status', NEW.status,
        'title', v_title,
        'description', v_body,
        'audience', 'admin'
      ),
      p_deep_link := '/admin/support-messages',
      p_template_key := 'admin_support_created'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_support_created_admin_notification] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS public.get_pending_push_notifications(INTEGER);

CREATE FUNCTION public.get_pending_push_notifications(batch_size INTEGER DEFAULT 100)
RETURNS TABLE (
  notification_id UUID,
  user_id UUID,
  push_token TEXT,
  platform TEXT,
  title TEXT,
  body TEXT,
  data JSONB,
  created_at TIMESTAMPTZ,
  notification_priority TEXT,
  collapse_key TEXT,
  event_key TEXT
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
      WHEN 'favorite_spot_update' THEN COALESCE(un.metadata->>'title', 'Favorite Spot Update')
      WHEN 'review_reply' THEN 'New Review Reply'
      WHEN 'promotion' THEN 'New Promotion'
      WHEN 'order_status' THEN COALESCE(un.metadata->>'title', 'Pickup Order Update')
      WHEN 'owner_new_order' THEN COALESCE(un.metadata->>'title', 'New Pickup Order')
      WHEN 'admin_report' THEN COALESCE(un.metadata->>'title', 'New User Report')
      WHEN 'admin_support' THEN COALESCE(un.metadata->>'title', 'New Support Message')
      ELSE COALESCE(un.metadata->>'title', 'New Dining Spot!')
    END AS title,
    CASE COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant')
      WHEN 'price_change' THEN
        COALESCE(un.menu_item_name, 'Menu item') || ' at ' || COALESCE(un.restaurant_name, 'a store')
        || ' is now PHP ' || COALESCE(ROUND(un.new_price::numeric, 2)::TEXT, '0')
      WHEN 'new_menu_item' THEN
        COALESCE(un.menu_item_name, 'A new menu item') || ' is now available at '
        || COALESCE(un.restaurant_name, 'a store')
      WHEN 'favorite_spot_update' THEN
        COALESCE(un.metadata->>'description', 'There is an update from your favorite spot')
      WHEN 'review_reply' THEN
        'There is a new reply for your review at ' || COALESCE(un.restaurant_name, 'a store')
      WHEN 'promotion' THEN
        COALESCE(un.restaurant_name, 'A store') || ' has a new promotion'
      WHEN 'order_status' THEN
        COALESCE(un.metadata->>'description', 'Your pickup order has been updated.')
      WHEN 'owner_new_order' THEN
        COALESCE(un.metadata->>'description', 'A new pickup order needs your attention.')
      WHEN 'admin_report' THEN
        COALESCE(un.metadata->>'description', 'A new report was submitted for review.')
      WHEN 'admin_support' THEN
        COALESCE(un.metadata->>'description', 'A new support message was submitted.')
      ELSE
        'Check out ' || COALESCE(un.restaurant_name, 'a newly opened spot') || ' - now open!'
    END AS body,
    jsonb_strip_nulls(
      jsonb_build_object(
        'type', COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant'),
        'restaurantId', un.restaurant_id,
        'menuItemId', un.menu_item_id,
        'orderId', un.metadata->>'orderId',
        'reportId', un.metadata->>'reportId',
        'supportMessageId', un.metadata->>'supportMessageId',
        'oldPrice', un.old_price,
        'newPrice', un.new_price,
        'changeType', un.change_type,
        'deepLink', COALESCE(un.deep_link, un.metadata->>'deepLink'),
        'priority', COALESCE(un.priority, 'normal')
      ) || COALESCE(un.metadata, '{}'::jsonb)
    ) AS data,
    un.created_at,
    COALESCE(un.priority, 'normal') AS notification_priority,
    un.collapse_key,
    un.event_key
  FROM public.user_notifications un
  JOIN public.user_push_tokens upt
    ON upt.user_id = un.user_id
   AND upt.is_active = TRUE
  LEFT JOIN public.user_notification_preferences unp
    ON unp.user_id = un.user_id
  WHERE COALESCE(un.push_sent, FALSE) = FALSE
    AND COALESCE(un.delivery_state, 'queued') = 'queued'
    AND COALESCE(un.retry_count, 0) < COALESCE(un.max_retry, 6)
    AND COALESCE(un.next_retry_at, un.created_at, NOW()) <= NOW()
    AND COALESCE(un.send_after, un.created_at, NOW()) <= NOW()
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
        WHEN 'order_status' THEN unp.order_status_alerts
        ELSE TRUE
      END,
      TRUE
    ) = TRUE
    AND COALESCE(
      CASE COALESCE(un.priority, 'normal')
        WHEN 'low' THEN unp.allow_low_priority
        WHEN 'normal' THEN unp.allow_medium_priority
        WHEN 'high' THEN unp.allow_high_priority
        WHEN 'critical' THEN TRUE
        ELSE TRUE
      END,
      TRUE
    ) = TRUE
    AND NOT public.is_notification_within_quiet_hours(
      unp.quiet_hours_start,
      unp.quiet_hours_end,
      CURRENT_TIME
    )
    AND (
      COALESCE(un.priority, 'normal') IN ('critical', 'high')
      OR COALESCE(unp.digest_mode, 'instant') = 'instant'
      OR (
        COALESCE(unp.digest_mode, 'instant') = 'daily'
        AND un.created_at <= NOW() - INTERVAL '1 day'
      )
      OR (
        COALESCE(unp.digest_mode, 'instant') = 'weekly'
        AND un.created_at <= NOW() - INTERVAL '7 days'
      )
    )
  ORDER BY
    COALESCE(un.priority, 'normal') = 'critical' DESC,
    COALESCE(un.priority, 'normal') = 'high' DESC,
    un.created_at ASC
  LIMIT batch_size;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.pickup_orders') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trigger_notify_pickup_order_created_owner_notification
      ON public.pickup_orders;
    CREATE TRIGGER trigger_notify_pickup_order_created_owner_notification
      AFTER INSERT ON public.pickup_orders
      FOR EACH ROW
      WHEN (COALESCE(NEW.status, 'pending') = 'pending')
      EXECUTE FUNCTION public.notify_pickup_order_created_owner_notification();
  END IF;

  IF to_regclass('public.reports') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trigger_notify_report_created_admin_notification
      ON public.reports;
    CREATE TRIGGER trigger_notify_report_created_admin_notification
      AFTER INSERT ON public.reports
      FOR EACH ROW
      EXECUTE FUNCTION public.notify_report_created_admin_notification();
  END IF;

  IF to_regclass('public.support_messages') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trigger_notify_support_created_admin_notification
      ON public.support_messages;
    CREATE TRIGGER trigger_notify_support_created_admin_notification
      AFTER INSERT ON public.support_messages
      FOR EACH ROW
      EXECUTE FUNCTION public.notify_support_created_admin_notification();
  END IF;
END
$$;

DO $$
BEGIN
  IF to_regprocedure('public.get_pending_push_notifications(integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.get_pending_push_notifications(INTEGER) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_pending_push_notifications(INTEGER) TO service_role';
  END IF;
END
$$;
