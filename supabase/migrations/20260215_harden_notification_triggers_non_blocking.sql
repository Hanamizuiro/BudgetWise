-- Ensure notification trigger failures never block core business actions
-- (creating stalls, adding menu items, updating prices, store updates).

CREATE OR REPLACE FUNCTION public.notify_new_restaurant()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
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
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[notify_new_restaurant] Non-blocking notification error: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_new_menu_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_spot_name TEXT;
BEGIN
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
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[notify_new_menu_item] Non-blocking notification error: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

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
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[notify_menu_price_change_user_notifications] Non-blocking notification error: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_favorite_spot_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_spot_name TEXT;
BEGIN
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
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[notify_favorite_spot_update] Non-blocking notification error: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;
