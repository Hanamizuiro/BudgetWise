-- ============================================================================
-- Comprehensive notification pipeline for all app notification settings:
-- - price_change
-- - favorite_spot_update
-- - new_menu_item
-- - new_restaurant
-- Plus unified push queue + sent markers on user_notifications.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Harden schema compatibility
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notification_preferences'
  ) THEN
    ALTER TABLE public.user_notification_preferences
      ADD COLUMN IF NOT EXISTS price_change_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS price_drop_only BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS min_price_change_percent NUMERIC(5,2) DEFAULT 5.0,
      ADD COLUMN IF NOT EXISTS favorite_spot_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS new_menu_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS new_restaurant_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS promotion_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS review_replies BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS quiet_hours_start TIME,
      ADD COLUMN IF NOT EXISTS quiet_hours_end TIME;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    ALTER TABLE public.user_notifications
      ADD COLUMN IF NOT EXISTS user_id UUID,
      ADD COLUMN IF NOT EXISTS restaurant_id UUID,
      ADD COLUMN IF NOT EXISTS restaurant_name TEXT,
      ADD COLUMN IF NOT EXISTS menu_item_id UUID,
      ADD COLUMN IF NOT EXISTS menu_item_name TEXT,
      ADD COLUMN IF NOT EXISTS old_price NUMERIC,
      ADD COLUMN IF NOT EXISTS new_price NUMERIC,
      ADD COLUMN IF NOT EXISTS change_percent NUMERIC,
      ADD COLUMN IF NOT EXISTS change_type TEXT,
      ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS notification_type TEXT,
      ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS push_sent BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS push_sent_at TIMESTAMPTZ;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
      AND column_name = 'type'
  ) THEN
    UPDATE public.user_notifications
    SET notification_type = COALESCE(notification_type, "type")
    WHERE notification_type IS NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_notifications_push_pending
  ON public.user_notifications(push_sent, created_at);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
  ON public.user_notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_favorites_user_spot_notifications
  ON public.favorites(user_id, dining_spot_id);

-- ---------------------------------------------------------------------------
-- 2) Emitters: new restaurant
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notify_new_restaurant()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NEW.is_visible IS DISTINCT FROM TRUE THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.user_notifications (
    user_id,
    restaurant_id,
    restaurant_name,
    notification_type,
    is_read,
    push_sent,
    created_at,
    metadata
  )
  SELECT
    u.id,
    NEW.id,
    NEW.name,
    'new_restaurant',
    FALSE,
    FALSE,
    NOW(),
    jsonb_build_object(
      'type', 'new_restaurant',
      'restaurantId', NEW.id,
      'restaurantName', NEW.name
    )
  FROM auth.users u
  LEFT JOIN public.user_notification_preferences p
    ON p.user_id = u.id
  WHERE COALESCE(p.new_restaurant_alerts, TRUE) = TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_notifications un
      WHERE un.user_id = u.id
        AND un.restaurant_id = NEW.id
        AND COALESCE(un.notification_type, '') = 'new_restaurant'
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_new_restaurant ON public.dining_spots;
CREATE TRIGGER trigger_notify_new_restaurant
AFTER INSERT ON public.dining_spots
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_restaurant();

-- ---------------------------------------------------------------------------
-- 3) Emitters: new menu item
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notify_new_menu_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_spot_name TEXT;
BEGIN
  IF NEW.dining_spot_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF COALESCE(NEW.is_available, TRUE) = FALSE THEN
    RETURN NEW;
  END IF;

  SELECT ds.name INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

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
    metadata
  )
  SELECT
    f.user_id,
    NEW.dining_spot_id,
    COALESCE(v_spot_name, 'Store Update'),
    'new_menu_item',
    NEW.id,
    NEW.name,
    FALSE,
    FALSE,
    NOW(),
    jsonb_build_object(
      'type', 'new_menu_item',
      'restaurantId', NEW.dining_spot_id,
      'restaurantName', COALESCE(v_spot_name, 'Store Update'),
      'menuItemId', NEW.id,
      'menuItemName', NEW.name,
      'price', NEW.price
    )
  FROM public.favorites f
  LEFT JOIN public.user_notification_preferences p
    ON p.user_id = f.user_id
  WHERE f.dining_spot_id = NEW.dining_spot_id
    AND COALESCE(p.new_menu_alerts, TRUE) = TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_notifications un
      WHERE un.user_id = f.user_id
        AND un.menu_item_id = NEW.id
        AND COALESCE(un.notification_type, '') = 'new_menu_item'
        AND un.created_at >= NOW() - INTERVAL '24 hours'
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_new_menu_item ON public.menu_items;
CREATE TRIGGER trigger_notify_new_menu_item
AFTER INSERT ON public.menu_items
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_menu_item();

-- ---------------------------------------------------------------------------
-- 4) Emitters: price change
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notify_menu_price_change_user_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_spot_name TEXT;
  v_change_percent NUMERIC;
  v_change_type TEXT;
BEGIN
  IF NEW.dining_spot_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.price IS NULL OR NEW.price IS NULL OR OLD.price = NEW.price THEN
    RETURN NEW;
  END IF;

  SELECT ds.name INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  v_change_percent := ((NEW.price - OLD.price) / NULLIF(OLD.price, 0)) * 100;
  v_change_type := CASE WHEN NEW.price > OLD.price THEN 'increase' ELSE 'decrease' END;

  INSERT INTO public.user_notifications (
    user_id,
    restaurant_id,
    restaurant_name,
    notification_type,
    menu_item_id,
    menu_item_name,
    old_price,
    new_price,
    change_percent,
    change_type,
    is_read,
    push_sent,
    created_at,
    metadata
  )
  SELECT
    f.user_id,
    NEW.dining_spot_id,
    COALESCE(v_spot_name, 'Store Update'),
    'price_change',
    NEW.id,
    NEW.name,
    OLD.price,
    NEW.price,
    v_change_percent,
    v_change_type,
    FALSE,
    FALSE,
    NOW(),
    jsonb_build_object(
      'type', 'price_change',
      'restaurantId', NEW.dining_spot_id,
      'restaurantName', COALESCE(v_spot_name, 'Store Update'),
      'menuItemId', NEW.id,
      'menuItemName', NEW.name,
      'oldPrice', OLD.price,
      'newPrice', NEW.price,
      'changePercent', v_change_percent,
      'changeType', v_change_type
    )
  FROM public.favorites f
  LEFT JOIN public.user_notification_preferences p
    ON p.user_id = f.user_id
  WHERE f.dining_spot_id = NEW.dining_spot_id
    AND COALESCE(p.price_change_alerts, TRUE) = TRUE
    AND (
      COALESCE(p.price_drop_only, FALSE) = FALSE
      OR NEW.price < OLD.price
    )
    AND ABS(COALESCE(v_change_percent, 0)) >= COALESCE(p.min_price_change_percent, 0)
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_notifications un
      WHERE un.user_id = f.user_id
        AND un.menu_item_id = NEW.id
        AND COALESCE(un.notification_type, '') = 'price_change'
        AND un.new_price = NEW.price
        AND un.created_at >= NOW() - INTERVAL '2 hours'
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_menu_price_change_user_notifications ON public.menu_items;
CREATE TRIGGER trigger_notify_menu_price_change_user_notifications
AFTER UPDATE OF price ON public.menu_items
FOR EACH ROW
WHEN (OLD.price IS DISTINCT FROM NEW.price)
EXECUTE FUNCTION public.notify_menu_price_change_user_notifications();

-- ---------------------------------------------------------------------------
-- 5) Emitters: favorite spot updates (from store_updates table if present)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notify_favorite_spot_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_spot_name TEXT;
BEGIN
  SELECT ds.name INTO v_spot_name
  FROM public.dining_spots ds
  WHERE ds.id = NEW.dining_spot_id;

  INSERT INTO public.user_notifications (
    user_id,
    restaurant_id,
    restaurant_name,
    notification_type,
    is_read,
    push_sent,
    created_at,
    metadata
  )
  SELECT
    f.user_id,
    NEW.dining_spot_id,
    COALESCE(v_spot_name, 'Store Update'),
    'favorite_spot_update',
    FALSE,
    FALSE,
    NOW(),
    jsonb_build_object(
      'type', 'favorite_spot_update',
      'restaurantId', NEW.dining_spot_id,
      'restaurantName', COALESCE(v_spot_name, 'Store Update'),
      'store_update_id', NEW.id,
      'update_type', NEW.update_type,
      'title', NEW.title,
      'description', NEW.description
    ) || COALESCE(NEW.metadata, '{}'::jsonb)
  FROM public.favorites f
  LEFT JOIN public.user_notification_preferences p
    ON p.user_id = f.user_id
  WHERE f.dining_spot_id = NEW.dining_spot_id
    AND COALESCE(p.favorite_spot_alerts, TRUE) = TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_notifications un
      WHERE un.user_id = f.user_id
        AND COALESCE(un.notification_type, '') = 'favorite_spot_update'
        AND un.metadata ->> 'store_update_id' = NEW.id::text
    );

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'store_updates'
  ) THEN
    DROP TRIGGER IF EXISTS trigger_notify_favorite_spot_update ON public.store_updates;
    CREATE TRIGGER trigger_notify_favorite_spot_update
    AFTER INSERT ON public.store_updates
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_favorite_spot_update();
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 6) Unified pending push RPC over user_notifications
-- ---------------------------------------------------------------------------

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
AS $$
BEGIN
  RETURN QUERY
  SELECT
    un.id AS notification_id,
    un.user_id,
    upt.push_token,
    upt.platform,
    CASE COALESCE(un.notification_type, un.metadata->>'type', 'new_restaurant')
      WHEN 'price_change' THEN
        CASE
          WHEN COALESCE(un.new_price, 0) > COALESCE(un.old_price, 0) THEN '📈 Price Increase'
          ELSE '📉 Price Drop!'
        END
      WHEN 'new_menu_item' THEN '🍽️ New Menu Item'
      WHEN 'favorite_spot_update' THEN '❤️ Favorite Spot Update'
      WHEN 'review_reply' THEN '💬 New Review Reply'
      WHEN 'promotion' THEN '🎉 New Promotion'
      ELSE '🆕 New Dining Spot!'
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
        WHEN 'price_change' THEN unp.price_change_alerts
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
  ORDER BY un.created_at ASC
  LIMIT batch_size;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_push_notifications_sent(notification_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  UPDATE public.user_notifications
  SET push_sent = TRUE,
      push_sent_at = NOW()
  WHERE id = ANY(notification_ids)
    AND COALESCE(push_sent, FALSE) = FALSE;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;
