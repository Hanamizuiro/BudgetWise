-- ============================================================================
-- Notification reliability + idempotency + order lifecycle alerts
-- - Event-key dedupe and richer notification metadata
-- - Retry/backoff + dead-letter style state for push delivery
-- - Quiet-hours handling that supports overnight ranges
-- - Priority/category preference controls
-- - Pickup order status notifications
-- - Notification interaction analytics RPC
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    ALTER TABLE public.user_notifications
      ADD COLUMN IF NOT EXISTS event_key TEXT,
      ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'normal',
      ADD COLUMN IF NOT EXISTS collapse_key TEXT,
      ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS max_retry INTEGER DEFAULT 6,
      ADD COLUMN IF NOT EXISTS first_attempt_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS last_error TEXT,
      ADD COLUMN IF NOT EXISTS failed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS delivery_state TEXT DEFAULT 'queued',
      ADD COLUMN IF NOT EXISTS send_after TIMESTAMPTZ DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS deep_link TEXT,
      ADD COLUMN IF NOT EXISTS image_url TEXT,
      ADD COLUMN IF NOT EXISTS template_key TEXT,
      ADD COLUMN IF NOT EXISTS template_params JSONB DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS experiment_variant TEXT DEFAULT 'control';

    UPDATE public.user_notifications
    SET
      priority = COALESCE(priority, 'normal'),
      retry_count = COALESCE(retry_count, 0),
      max_retry = COALESCE(max_retry, 6),
      next_retry_at = COALESCE(next_retry_at, created_at, NOW()),
      delivery_state = COALESCE(
        delivery_state,
        CASE
          WHEN COALESCE(push_sent, FALSE) = TRUE THEN 'sent'
          ELSE 'queued'
        END
      ),
      send_after = COALESCE(send_after, created_at, NOW()),
      template_params = COALESCE(template_params, '{}'::jsonb),
      experiment_variant = COALESCE(experiment_variant, 'control')
    WHERE
      priority IS NULL
      OR retry_count IS NULL
      OR max_retry IS NULL
      OR next_retry_at IS NULL
      OR delivery_state IS NULL
      OR send_after IS NULL
      OR template_params IS NULL
      OR experiment_variant IS NULL;

    ALTER TABLE public.user_notifications
      DROP CONSTRAINT IF EXISTS user_notifications_priority_check;
    ALTER TABLE public.user_notifications
      ADD CONSTRAINT user_notifications_priority_check
      CHECK (priority IN  ('critical', 'high', 'normal', 'low'));

    ALTER TABLE public.user_notifications
      DROP CONSTRAINT IF EXISTS user_notifications_delivery_state_check;
    ALTER TABLE public.user_notifications
      ADD CONSTRAINT user_notifications_delivery_state_check
      CHECK (delivery_state IN ('queued', 'sent', 'failed'));
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notifications_user_event_key_unique
  ON public.user_notifications (user_id, event_key)
  WHERE event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_notifications_delivery_queue
  ON public.user_notifications (delivery_state, next_retry_at, send_after, created_at)
  WHERE COALESCE(push_sent, FALSE) = FALSE;

CREATE INDEX IF NOT EXISTS idx_user_notifications_collapse_key
  ON public.user_notifications (collapse_key, created_at DESC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notification_preferences'
  ) THEN
    ALTER TABLE public.user_notification_preferences
      ADD COLUMN IF NOT EXISTS order_status_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS allow_low_priority BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS allow_medium_priority BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS allow_high_priority BOOLEAN DEFAULT TRUE;

    UPDATE public.user_notification_preferences
    SET
      order_status_alerts = COALESCE(order_status_alerts, TRUE),
      allow_low_priority = COALESCE(allow_low_priority, TRUE),
      allow_medium_priority = COALESCE(allow_medium_priority, TRUE),
      allow_high_priority = COALESCE(allow_high_priority, TRUE)
    WHERE
      order_status_alerts IS NULL
      OR allow_low_priority IS NULL
      OR allow_medium_priority IS NULL
      OR allow_high_priority IS NULL;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.is_notification_within_quiet_hours(
  p_start TIME,
  p_end TIME,
  p_now TIME DEFAULT CURRENT_TIME
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF p_start IS NULL OR p_end IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_start = p_end THEN
    RETURN TRUE;
  END IF;

  IF p_start < p_end THEN
    RETURN p_now BETWEEN p_start AND p_end;
  END IF;

  -- Overnight quiet hours, e.g. 22:00 -> 06:00
  RETURN p_now >= p_start OR p_now <= p_end;
END;
$$;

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
    FROM public.user_notifications
    WHERE user_id = p_user_id
      AND COALESCE(is_read, FALSE) = FALSE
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

  UPDATE public.user_notifications
  SET is_read = TRUE,
      read_at = NOW()
  WHERE user_id = p_user_id
    AND COALESCE(is_read, FALSE) = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

CREATE TABLE IF NOT EXISTS public.notification_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_id UUID REFERENCES public.user_notifications(id) ON DELETE CASCADE,
  interaction_type TEXT NOT NULL CHECK (
    interaction_type IN ('open', 'dismiss', 'mark_read', 'mark_all_read', 'action_click')
  ),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_interactions_user_created
  ON public.notification_interactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notification_interactions_notification
  ON public.notification_interactions (notification_id, created_at DESC);

ALTER TABLE public.notification_interactions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notification_interactions'
      AND policyname = 'Users can view their own notification interactions'
  ) THEN
    CREATE POLICY "Users can view their own notification interactions"
      ON public.notification_interactions
      FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notification_interactions'
      AND policyname = 'Users can insert their own notification interactions'
  ) THEN
    CREATE POLICY "Users can insert their own notification interactions"
      ON public.notification_interactions
      FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.log_notification_interaction(
  p_user_id UUID,
  p_notification_id UUID,
  p_interaction_type TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Not allowed to write another user''s notification interaction';
  END IF;

  INSERT INTO public.notification_interactions (
    user_id,
    notification_id,
    interaction_type,
    metadata
  )
  VALUES (
    p_user_id,
    p_notification_id,
    p_interaction_type,
    COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_user_notification_event(
  p_user_id UUID,
  p_notification_type TEXT,
  p_title TEXT,
  p_body TEXT,
  p_priority TEXT DEFAULT 'normal',
  p_event_key TEXT DEFAULT NULL,
  p_collapse_key TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_restaurant_id UUID DEFAULT NULL,
  p_restaurant_name TEXT DEFAULT NULL,
  p_menu_item_id UUID DEFAULT NULL,
  p_menu_item_name TEXT DEFAULT NULL,
  p_deep_link TEXT DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_template_key TEXT DEFAULT NULL,
  p_template_params JSONB DEFAULT '{}'::jsonb,
  p_experiment_variant TEXT DEFAULT 'control'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_existing_id UUID;
  v_priority TEXT;
  v_notification_id UUID;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  v_priority := CASE LOWER(COALESCE(p_priority, 'normal'))
    WHEN 'critical' THEN 'critical'
    WHEN 'high' THEN 'high'
    WHEN 'normal' THEN 'normal'
    WHEN 'low' THEN 'low'
    ELSE 'normal'
  END;

  IF p_event_key IS NOT NULL THEN
    SELECT id
    INTO v_existing_id
    FROM public.user_notifications
    WHERE user_id = p_user_id
      AND event_key = p_event_key
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  INSERT INTO public.user_notifications (
    user_id,
    restaurant_id,
    restaurant_name,
    notification_type,
    menu_item_id,
    menu_item_name,
    is_read,
    push_sent,
    created_at,
    metadata,
    event_key,
    priority,
    collapse_key,
    retry_count,
    max_retry,
    next_retry_at,
    delivery_state,
    send_after,
    deep_link,
    image_url,
    template_key,
    template_params,
    experiment_variant
  )
  VALUES (
    p_user_id,
    p_restaurant_id,
    p_restaurant_name,
    COALESCE(NULLIF(p_notification_type, ''), 'new_restaurant'),
    p_menu_item_id,
    p_menu_item_name,
    FALSE,
    FALSE,
    NOW(),
    jsonb_strip_nulls(
      COALESCE(p_metadata, '{}'::jsonb) ||
      jsonb_build_object(
        'type', COALESCE(NULLIF(p_notification_type, ''), 'new_restaurant'),
        'title', COALESCE(p_title, ''),
        'description', COALESCE(p_body, ''),
        'restaurantId', p_restaurant_id,
        'restaurantName', p_restaurant_name,
        'menuItemId', p_menu_item_id,
        'menuItemName', p_menu_item_name,
        'deepLink', p_deep_link
      )
    ),
    p_event_key,
    v_priority,
    p_collapse_key,
    0,
    6,
    NOW(),
    'queued',
    NOW(),
    p_deep_link,
    p_image_url,
    p_template_key,
    COALESCE(p_template_params, '{}'::jsonb),
    COALESCE(p_experiment_variant, 'control')
  )
  RETURNING id INTO v_notification_id;

  RETURN v_notification_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_new_restaurant()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user_id UUID;
BEGIN
  IF NEW.is_visible IS DISTINCT FROM TRUE THEN
    RETURN NEW;
  END IF;

  FOR v_user_id IN
    SELECT u.id
    FROM auth.users u
    LEFT JOIN public.user_notification_preferences p
      ON p.user_id = u.id
    WHERE COALESCE(p.new_restaurant_alerts, TRUE) = TRUE
  LOOP
    PERFORM public.create_user_notification_event(
      p_user_id := v_user_id,
      p_notification_type := 'new_restaurant',
      p_title := 'New Stall Open!',
      p_body := COALESCE(NEW.name, 'A new spot') || ' is now visible.',
      p_priority := 'normal',
      p_event_key := 'new-restaurant:' || NEW.id::TEXT,
      p_collapse_key := 'new-restaurant',
      p_metadata := jsonb_build_object(
        'restaurantId', NEW.id,
        'restaurantName', NEW.name
      ),
      p_restaurant_id := NEW.id,
      p_restaurant_name := NEW.name,
      p_deep_link := '/(tabs)/map?spotId=' || NEW.id::TEXT,
      p_template_key := 'new_restaurant_opened'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_new_restaurant] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_new_menu_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_spot_name TEXT;
  v_user_id UUID;
BEGIN
  IF NEW.dining_spot_id IS NULL OR COALESCE(NEW.is_available, TRUE) = FALSE THEN
    RETURN NEW;
  END IF;

  SELECT ds.name
  INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  FOR v_user_id IN
    SELECT f.user_id
    FROM public.favorites f
    LEFT JOIN public.user_notification_preferences p
      ON p.user_id = f.user_id
    WHERE f.dining_spot_id = NEW.dining_spot_id
      AND COALESCE(p.new_menu_alerts, TRUE) = TRUE
  LOOP
    PERFORM public.create_user_notification_event(
      p_user_id := v_user_id,
      p_notification_type := 'new_menu_item',
      p_title := 'New Menu Item',
      p_body := COALESCE(NEW.name, 'A new menu item') || ' is now available at ' ||
        COALESCE(v_spot_name, 'a store') || '.',
      p_priority := 'normal',
      p_event_key := 'new-menu-item:' || v_user_id::TEXT || ':' || NEW.id::TEXT,
      p_collapse_key := 'new-menu-item:' || NEW.dining_spot_id::TEXT,
      p_metadata := jsonb_build_object(
        'restaurantId', NEW.dining_spot_id,
        'restaurantName', COALESCE(v_spot_name, 'Store Update'),
        'menuItemId', NEW.id,
        'menuItemName', NEW.name,
        'price', NEW.price
      ),
      p_restaurant_id := NEW.dining_spot_id,
      p_restaurant_name := COALESCE(v_spot_name, 'Store Update'),
      p_menu_item_id := NEW.id,
      p_menu_item_name := NEW.name,
      p_deep_link := '/(tabs)/map?spotId=' || NEW.dining_spot_id::TEXT,
      p_template_key := 'new_menu_item'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_new_menu_item] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_menu_price_change_user_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_spot_name TEXT;
  v_change_percent NUMERIC;
  v_change_type TEXT;
  v_user_id UUID;
  v_priority TEXT;
BEGIN
  IF NEW.dining_spot_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.price IS NULL OR NEW.price IS NULL OR OLD.price = NEW.price THEN
    RETURN NEW;
  END IF;

  SELECT ds.name
  INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  v_change_percent := ((NEW.price - OLD.price) / NULLIF(OLD.price, 0)) * 100;
  v_change_type := CASE WHEN NEW.price > OLD.price THEN 'increase' ELSE 'decrease' END;
  v_priority := CASE
    WHEN ABS(COALESCE(v_change_percent, 0)) >= 30 THEN 'high'
    ELSE 'normal'
  END;

  FOR v_user_id IN
    SELECT f.user_id
    FROM public.favorites f
    LEFT JOIN public.user_notification_preferences p
      ON p.user_id = f.user_id
    WHERE f.dining_spot_id = NEW.dining_spot_id
      AND (
        CASE
          WHEN v_change_type = 'decrease'
            THEN COALESCE(p.price_drop_alerts, TRUE)
          ELSE COALESCE(p.price_change_alerts, TRUE)
               AND COALESCE(p.price_drop_only, FALSE) = FALSE
        END
      )
  LOOP
    PERFORM public.create_user_notification_event(
      p_user_id := v_user_id,
      p_notification_type := 'price_change',
      p_title := CASE WHEN v_change_type = 'decrease' THEN 'Price Drop!' ELSE 'Price Increase' END,
      p_body := COALESCE(NEW.name, 'Menu item') || ' at ' || COALESCE(v_spot_name, 'a store') ||
        ' is now ₱' || COALESCE(ROUND(NEW.price::numeric, 2)::TEXT, '0'),
      p_priority := v_priority,
      p_event_key := 'price-change:' || v_user_id::TEXT || ':' || NEW.id::TEXT || ':' || NEW.price::TEXT,
      p_collapse_key := 'price-change:' || NEW.dining_spot_id::TEXT || ':' || NEW.id::TEXT,
      p_metadata := jsonb_build_object(
        'restaurantId', NEW.dining_spot_id,
        'restaurantName', COALESCE(v_spot_name, 'Store Update'),
        'menuItemId', NEW.id,
        'menuItemName', NEW.name,
        'oldPrice', OLD.price,
        'newPrice', NEW.price,
        'changePercent', v_change_percent,
        'changeType', v_change_type
      ),
      p_restaurant_id := NEW.dining_spot_id,
      p_restaurant_name := COALESCE(v_spot_name, 'Store Update'),
      p_menu_item_id := NEW.id,
      p_menu_item_name := NEW.name,
      p_deep_link := '/(tabs)/map?spotId=' || NEW.dining_spot_id::TEXT,
      p_template_key := 'menu_price_change'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_menu_price_change_user_notifications] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_favorite_spot_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_spot_name TEXT;
  v_user_id UUID;
BEGIN
  SELECT ds.name
  INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  FOR v_user_id IN
    SELECT f.user_id
    FROM public.favorites f
    LEFT JOIN public.user_notification_preferences p
      ON p.user_id = f.user_id
    WHERE f.dining_spot_id = NEW.dining_spot_id
      AND COALESCE(p.favorite_spot_alerts, TRUE) = TRUE
  LOOP
    PERFORM public.create_user_notification_event(
      p_user_id := v_user_id,
      p_notification_type := 'favorite_spot_update',
      p_title := COALESCE(NEW.title, 'Favorite Spot Update'),
      p_body := COALESCE(NEW.description, 'There is an update from your favorite spot.'),
      p_priority := 'normal',
      p_event_key := 'favorite-update:' || v_user_id::TEXT || ':' || NEW.id::TEXT,
      p_collapse_key := 'favorite-update:' || NEW.dining_spot_id::TEXT,
      p_metadata := jsonb_build_object(
        'restaurantId', NEW.dining_spot_id,
        'restaurantName', COALESCE(v_spot_name, 'Store Update'),
        'store_update_id', NEW.id,
        'title', COALESCE(NEW.title, 'Favorite Spot Update'),
        'description', COALESCE(NEW.description, 'There is an update from your favorite spot.')
      ),
      p_restaurant_id := NEW.dining_spot_id,
      p_restaurant_name := COALESCE(v_spot_name, 'Store Update'),
      p_deep_link := '/(tabs)/map?spotId=' || NEW.dining_spot_id::TEXT,
      p_template_key := 'favorite_spot_update'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_favorite_spot_update] Non-blocking notification error: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_pickup_order_status_user_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_spot_name TEXT;
  v_title TEXT;
  v_body TEXT;
  v_priority TEXT;
  v_event_key TEXT;
  v_enabled BOOLEAN := TRUE;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status NOT IN ('accepted', 'denied', 'ready', 'completed', 'cancelled') THEN
    RETURN NEW;
  END IF;

  SELECT ds.name
  INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  SELECT COALESCE(p.order_status_alerts, TRUE)
  INTO v_enabled
  FROM public.user_notification_preferences p
  WHERE p.user_id = NEW.user_id;

  IF v_enabled IS FALSE THEN
    RETURN NEW;
  END IF;

  v_title := CASE NEW.status
    WHEN 'accepted' THEN 'Pickup Order Accepted'
    WHEN 'denied' THEN 'Pickup Order Denied'
    WHEN 'ready' THEN 'Pickup Order Ready'
    WHEN 'completed' THEN 'Pickup Order Completed'
    WHEN 'cancelled' THEN 'Pickup Order Cancelled'
    ELSE 'Pickup Order Update'
  END;

  v_body := CASE NEW.status
    WHEN 'accepted' THEN 'Your pickup order at ' || COALESCE(v_spot_name, 'the store') || ' has been accepted.'
    WHEN 'denied' THEN 'Your pickup order at ' || COALESCE(v_spot_name, 'the store') || ' was denied.'
    WHEN 'ready' THEN 'Your pickup order at ' || COALESCE(v_spot_name, 'the store') || ' is ready for pickup.'
    WHEN 'completed' THEN 'Your pickup order at ' || COALESCE(v_spot_name, 'the store') || ' is marked completed.'
    WHEN 'cancelled' THEN 'Your pickup order at ' || COALESCE(v_spot_name, 'the store') || ' was cancelled.'
    ELSE 'Your pickup order status has changed.'
  END;

  v_priority := CASE NEW.status
    WHEN 'denied' THEN 'high'
    WHEN 'ready' THEN 'high'
    ELSE 'normal'
  END;

  v_event_key := 'pickup-order:' || NEW.id::TEXT || ':' || NEW.status;

  PERFORM public.create_user_notification_event(
    p_user_id := NEW.user_id,
    p_notification_type := 'order_status',
    p_title := v_title,
    p_body := v_body,
    p_priority := v_priority,
    p_event_key := v_event_key,
    p_collapse_key := 'pickup-order:' || NEW.id::TEXT,
    p_metadata := jsonb_build_object(
      'orderId', NEW.id,
      'status', NEW.status,
      'pickupDate', NEW.pickup_date,
      'pickupTime', NEW.pickup_time
    ),
    p_restaurant_id := NEW.dining_spot_id,
    p_restaurant_name := COALESCE(v_spot_name, 'Pickup Store'),
    p_deep_link := '/pickup-orders',
    p_template_key := 'pickup_order_status_' || NEW.status
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notify_pickup_order_status_user_notification] Non-blocking notification error: %', SQLERRM;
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
      ELSE COALESCE(un.metadata->>'title', 'New Dining Spot!')
    END AS title,
    CASE COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant')
      WHEN 'price_change' THEN
        COALESCE(un.menu_item_name, 'Menu item') || ' at ' || COALESCE(un.restaurant_name, 'a store')
        || ' is now ₱' || COALESCE(ROUND(un.new_price::numeric, 2)::TEXT, '0')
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
      ELSE
        'Check out ' || COALESCE(un.restaurant_name, 'a newly opened spot') || ' - now open!'
    END AS body,
    jsonb_strip_nulls(
      jsonb_build_object(
        'type', COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant'),
        'restaurantId', un.restaurant_id,
        'menuItemId', un.menu_item_id,
        'orderId', un.metadata->>'orderId',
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

  UPDATE public.user_notifications
  SET push_sent = TRUE,
      push_sent_at = NOW(),
      delivery_state = 'sent',
      first_attempt_at = COALESCE(first_attempt_at, NOW()),
      last_attempt_at = NOW(),
      retry_count = COALESCE(retry_count, 0) + 1,
      last_error = NULL
  WHERE id = ANY(notification_ids)
    AND COALESCE(push_sent, FALSE) = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_push_notifications_failed(
  notification_ids UUID[],
  failure_reason TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Only service_role can mark push notifications as failed';
  END IF;

  UPDATE public.user_notifications
  SET retry_count = COALESCE(retry_count, 0) + 1,
      first_attempt_at = COALESCE(first_attempt_at, NOW()),
      last_attempt_at = NOW(),
      last_error = COALESCE(failure_reason, 'Push delivery failed'),
      delivery_state = CASE
        WHEN COALESCE(retry_count, 0) + 1 >= COALESCE(max_retry, 6)
          THEN 'failed'
        ELSE 'queued'
      END,
      failed_at = CASE
        WHEN COALESCE(retry_count, 0) + 1 >= COALESCE(max_retry, 6)
          THEN NOW()
        ELSE failed_at
      END,
      next_retry_at = CASE
        WHEN COALESCE(retry_count, 0) + 1 >= COALESCE(max_retry, 6)
          THEN NULL
        ELSE NOW() + make_interval(
          secs => LEAST(
            3600,
            GREATEST(
              30,
              (POWER(2, GREATEST(COALESCE(retry_count, 0), 0))::INTEGER * 30)
            )
          )
        )
      END
  WHERE id = ANY(notification_ids)
    AND COALESCE(push_sent, FALSE) = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.store_updates') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trigger_notify_favorite_spot_update ON public.store_updates;
    CREATE TRIGGER trigger_notify_favorite_spot_update
      AFTER INSERT ON public.store_updates
      FOR EACH ROW
      EXECUTE FUNCTION public.notify_favorite_spot_update();
  END IF;
END
$$;

DROP TRIGGER IF EXISTS trigger_notify_pickup_order_status_user_notification
  ON public.pickup_orders;
CREATE TRIGGER trigger_notify_pickup_order_status_user_notification
AFTER UPDATE OF status ON public.pickup_orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.notify_pickup_order_status_user_notification();

DROP TRIGGER IF EXISTS trigger_notify_new_restaurant ON public.dining_spots;
CREATE TRIGGER trigger_notify_new_restaurant
AFTER INSERT ON public.dining_spots
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_restaurant();

DROP TRIGGER IF EXISTS trigger_notify_new_menu_item ON public.menu_items;
CREATE TRIGGER trigger_notify_new_menu_item
AFTER INSERT ON public.menu_items
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_menu_item();

DROP TRIGGER IF EXISTS trigger_notify_menu_price_change_user_notifications ON public.menu_items;
CREATE TRIGGER trigger_notify_menu_price_change_user_notifications
AFTER UPDATE OF price ON public.menu_items
FOR EACH ROW
WHEN (OLD.price IS DISTINCT FROM NEW.price)
EXECUTE FUNCTION public.notify_menu_price_change_user_notifications();

DO $$
BEGIN
  IF to_regprocedure('public.get_unread_notification_count(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) TO authenticated, service_role';
  END IF;

  IF to_regprocedure('public.mark_all_notifications_read(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.mark_all_notifications_read(UUID) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read(UUID) TO authenticated, service_role';
  END IF;

  IF to_regprocedure('public.log_notification_interaction(uuid,uuid,text,jsonb)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.log_notification_interaction(UUID, UUID, TEXT, JSONB) FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.log_notification_interaction(UUID, UUID, TEXT, JSONB) TO authenticated, service_role';
  END IF;

  IF to_regprocedure('public.get_pending_push_notifications(integer)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.get_pending_push_notifications(INTEGER) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.get_pending_push_notifications(INTEGER) TO service_role';
  END IF;

  IF to_regprocedure('public.mark_push_notifications_sent(uuid[])') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.mark_push_notifications_sent(UUID[]) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.mark_push_notifications_sent(UUID[]) TO service_role';
  END IF;

  IF to_regprocedure('public.mark_push_notifications_failed(uuid[],text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.mark_push_notifications_failed(UUID[], TEXT) FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.mark_push_notifications_failed(UUID[], TEXT) TO service_role';
  END IF;
END
$$;
