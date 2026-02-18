-- ============================================================================
-- Notification quality improvements
-- - category-level preference for price drops
-- - digest mode (instant/daily/weekly)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notification_preferences'
  ) THEN
    ALTER TABLE public.user_notification_preferences
      ADD COLUMN IF NOT EXISTS price_drop_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS digest_mode TEXT DEFAULT 'instant';

    ALTER TABLE public.user_notification_preferences
      DROP CONSTRAINT IF EXISTS user_notification_preferences_digest_mode_check;

    ALTER TABLE public.user_notification_preferences
      ADD CONSTRAINT user_notification_preferences_digest_mode_check
      CHECK (digest_mode IN ('instant', 'daily', 'weekly'));

    UPDATE public.user_notification_preferences
    SET price_drop_alerts = COALESCE(price_drop_alerts, TRUE),
        digest_mode = COALESCE(digest_mode, 'instant')
    WHERE price_drop_alerts IS NULL
       OR digest_mode IS NULL;
  END IF;
END $$;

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
