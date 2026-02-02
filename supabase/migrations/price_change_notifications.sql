-- ============================================================================
-- Price Change User Notifications
-- Notifies users when menu prices change at their favorite restaurants
-- Migration is idempotent - safe to run multiple times
-- ============================================================================

-- 1. User Push Tokens Table
-- Stores Expo push tokens for each user
CREATE TABLE IF NOT EXISTS user_push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    push_token TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
    device_id TEXT, -- Optional device identifier for multi-device support
    is_active BOOLEAN DEFAULT TRUE,
    last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, push_token) -- Allow multiple tokens per user (multi-device)
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_push_tokens_active ON user_push_tokens(user_id, is_active);

-- 2. User Notification Preferences Table
CREATE TABLE IF NOT EXISTS user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    price_change_alerts BOOLEAN DEFAULT TRUE,
    price_drop_only BOOLEAN DEFAULT FALSE, -- Only notify on price drops, not increases
    min_price_change_percent DECIMAL(5,2) DEFAULT 5.0, -- Minimum % change to notify
    favorite_spot_alerts BOOLEAN DEFAULT TRUE,
    promotion_alerts BOOLEAN DEFAULT TRUE,
    review_replies BOOLEAN DEFAULT TRUE,
    quiet_hours_start TIME, -- Don't send push during quiet hours
    quiet_hours_end TIME,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_notification_prefs_user ON user_notification_preferences(user_id);

-- 3. Price Change Notifications Table
-- Stores notifications to be displayed in-app and sent as push
CREATE TABLE IF NOT EXISTS price_change_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    menu_item_name TEXT NOT NULL,
    restaurant_name TEXT NOT NULL,
    old_price DECIMAL(10, 2) NOT NULL,
    new_price DECIMAL(10, 2) NOT NULL,
    change_percent DECIMAL(5, 2) NOT NULL,
    change_type TEXT NOT NULL DEFAULT 'decrease', -- 'increase' or 'decrease'
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    push_sent BOOLEAN DEFAULT FALSE,
    push_sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_notifications_user ON price_change_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_price_notifications_unread ON price_change_notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_price_notifications_date ON price_change_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_notifications_pending_push ON price_change_notifications(push_sent, created_at);

-- 4. Function to create price change notifications for all users
-- This is called by a trigger when menu_items prices change
CREATE OR REPLACE FUNCTION notify_price_change()
RETURNS TRIGGER AS $$
DECLARE
    spot_name TEXT;
    item_name TEXT;
    pct_change DECIMAL(5,2);
    is_decrease BOOLEAN;
    user_record RECORD;
BEGIN
    -- Only process if price actually changed
    IF OLD.price IS NOT DISTINCT FROM NEW.price THEN
        RETURN NEW;
    END IF;

    -- Get restaurant name
    SELECT name INTO spot_name FROM dining_spots WHERE id = NEW.dining_spot_id;
    
    -- Get item name (it's already in NEW)
    item_name := NEW.name;
    
    -- Calculate percentage change
    IF OLD.price > 0 THEN
        pct_change := ((NEW.price - OLD.price) / OLD.price) * 100;
    ELSE
        pct_change := 100;
    END IF;
    
    is_decrease := NEW.price < OLD.price;

    -- Create notifications for users who:
    -- 1. Have favorited this restaurant
    -- 2. Have price_change_alerts enabled
    -- 3. Meet the minimum change threshold
    -- 4. Want this type of notification (increase vs decrease)
    FOR user_record IN 
        SELECT DISTINCT u.id as user_id
        FROM auth.users u
        INNER JOIN user_favorites uf ON uf.user_id = u.id AND uf.restaurant_id = NEW.dining_spot_id
        LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
        WHERE 
            -- User has price change alerts enabled (default true)
            COALESCE(unp.price_change_alerts, TRUE) = TRUE
            -- Check if user only wants drops and this is a drop (or they want all)
            AND (COALESCE(unp.price_drop_only, FALSE) = FALSE OR is_decrease = TRUE)
            -- Check minimum change threshold
            AND ABS(pct_change) >= COALESCE(unp.min_price_change_percent, 5.0)
            -- Don't notify the user who made the change (if it's an owner)
            AND u.id != COALESCE(NEW.updated_by, '00000000-0000-0000-0000-000000000000'::uuid)
            -- Avoid duplicate notifications for same item within 24 hours
            AND NOT EXISTS (
                SELECT 1 FROM price_change_notifications pcn
                WHERE pcn.user_id = u.id
                AND pcn.menu_item_id = NEW.id
                AND pcn.created_at > NOW() - INTERVAL '24 hours'
            )
    LOOP
        INSERT INTO price_change_notifications (
            user_id,
            restaurant_id,
            menu_item_id,
            menu_item_name,
            restaurant_name,
            old_price,
            new_price,
            change_percent,
            change_type
        ) VALUES (
            user_record.user_id,
            NEW.dining_spot_id,
            NEW.id,
            item_name,
            spot_name,
            OLD.price,
            NEW.price,
            pct_change,
            CASE WHEN pct_change > 0 THEN 'increase' ELSE 'decrease' END
        );
    END LOOP;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Create trigger for price change notifications
DROP TRIGGER IF EXISTS trigger_notify_price_change ON menu_items;
CREATE TRIGGER trigger_notify_price_change
    AFTER UPDATE OF price ON menu_items
    FOR EACH ROW
    WHEN (OLD.price IS DISTINCT FROM NEW.price)
    EXECUTE FUNCTION notify_price_change();

-- 6. Function to get pending push notifications (for edge function to send)
CREATE OR REPLACE FUNCTION get_pending_push_notifications(batch_size INTEGER DEFAULT 100)
RETURNS TABLE (
    notification_id UUID,
    user_id UUID,
    push_token TEXT,
    platform TEXT,
    title TEXT,
    body TEXT,
    data JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pcn.id as notification_id,
        pcn.user_id,
        upt.push_token,
        upt.platform,
        CASE 
            WHEN pcn.new_price > pcn.old_price THEN '📈 Price Increase'
            ELSE '📉 Price Drop!'
        END as title,
        pcn.menu_item_name || ' at ' || pcn.restaurant_name || ' is now ₱' || 
            ROUND(pcn.new_price::numeric, 2)::text || ' (' ||
            CASE WHEN pcn.change_percent >= 0 THEN '+' ELSE '' END ||
            ROUND(pcn.change_percent::numeric, 1)::text || '%)' as body,
        jsonb_build_object(
            'type', 'price_change',
            'restaurantId', pcn.restaurant_id,
            'menuItemId', pcn.menu_item_id,
            'oldPrice', pcn.old_price,
            'newPrice', pcn.new_price,
            'changeType', pcn.change_type
        ) as data
    FROM price_change_notifications pcn
    JOIN user_push_tokens upt ON upt.user_id = pcn.user_id AND upt.is_active = TRUE
    LEFT JOIN user_notification_preferences unp ON unp.user_id = pcn.user_id
    WHERE pcn.push_sent = FALSE
        AND COALESCE(unp.price_change_alerts, TRUE) = TRUE
        -- Respect quiet hours
        AND (
            unp.quiet_hours_start IS NULL 
            OR unp.quiet_hours_end IS NULL
            OR NOT (CURRENT_TIME BETWEEN unp.quiet_hours_start AND unp.quiet_hours_end)
        )
    ORDER BY pcn.created_at ASC
    LIMIT batch_size;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Function to mark push notifications as sent
CREATE OR REPLACE FUNCTION mark_push_notifications_sent(notification_ids UUID[])
RETURNS INTEGER AS $$
DECLARE
    updated_count INTEGER;
BEGIN
    UPDATE price_change_notifications
    SET push_sent = TRUE, push_sent_at = NOW()
    WHERE id = ANY(notification_ids)
    AND push_sent = FALSE;
    
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    RETURN updated_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. RLS Policies
ALTER TABLE user_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_change_notifications ENABLE ROW LEVEL SECURITY;

-- Push tokens: Users can only manage their own
DROP POLICY IF EXISTS "Users can view their own push tokens" ON user_push_tokens;
CREATE POLICY "Users can view their own push tokens"
    ON user_push_tokens FOR SELECT
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own push tokens" ON user_push_tokens;
CREATE POLICY "Users can insert their own push tokens"
    ON user_push_tokens FOR INSERT
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own push tokens" ON user_push_tokens;
CREATE POLICY "Users can update their own push tokens"
    ON user_push_tokens FOR UPDATE
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own push tokens" ON user_push_tokens;
CREATE POLICY "Users can delete their own push tokens"
    ON user_push_tokens FOR DELETE
    USING (user_id = auth.uid());

-- Notification preferences: Users can only manage their own
DROP POLICY IF EXISTS "Users can view their notification preferences" ON user_notification_preferences;
CREATE POLICY "Users can view their notification preferences"
    ON user_notification_preferences FOR SELECT
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their notification preferences" ON user_notification_preferences;
CREATE POLICY "Users can insert their notification preferences"
    ON user_notification_preferences FOR INSERT
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their notification preferences" ON user_notification_preferences;
CREATE POLICY "Users can update their notification preferences"
    ON user_notification_preferences FOR UPDATE
    USING (user_id = auth.uid());

-- Price change notifications: Users can only see their own
DROP POLICY IF EXISTS "Users can view their price notifications" ON price_change_notifications;
CREATE POLICY "Users can view their price notifications"
    ON price_change_notifications FOR SELECT
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their price notifications" ON price_change_notifications;
CREATE POLICY "Users can update their price notifications"
    ON price_change_notifications FOR UPDATE
    USING (user_id = auth.uid());

-- System can insert notifications (for the trigger)
DROP POLICY IF EXISTS "System can create price notifications" ON price_change_notifications;
CREATE POLICY "System can create price notifications"
    ON price_change_notifications FOR INSERT
    WITH CHECK (TRUE);

-- 9. Cleanup function for old notifications (run periodically)
CREATE OR REPLACE FUNCTION cleanup_old_notifications()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    -- Delete read notifications older than 30 days
    DELETE FROM price_change_notifications
    WHERE is_read = TRUE AND created_at < NOW() - INTERVAL '30 days';
    
    -- Delete unread notifications older than 90 days
    DELETE FROM price_change_notifications
    WHERE is_read = FALSE AND created_at < NOW() - INTERVAL '90 days';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_push_tokens_updated_at ON user_push_tokens;
CREATE TRIGGER update_push_tokens_updated_at
    BEFORE UPDATE ON user_push_tokens
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_notification_prefs_updated_at ON user_notification_preferences;
CREATE TRIGGER update_notification_prefs_updated_at
    BEFORE UPDATE ON user_notification_preferences
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 11. Get unread notification count for a user
CREATE OR REPLACE FUNCTION get_unread_notification_count(p_user_id UUID)
RETURNS INTEGER AS $$
BEGIN
    RETURN (
        SELECT COUNT(*)::INTEGER
        FROM price_change_notifications
        WHERE user_id = p_user_id AND is_read = FALSE
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 12. Mark all notifications as read for a user
CREATE OR REPLACE FUNCTION mark_all_notifications_read(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
    updated_count INTEGER;
BEGIN
    UPDATE price_change_notifications
    SET is_read = TRUE, read_at = NOW()
    WHERE user_id = p_user_id AND is_read = FALSE;
    
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    RETURN updated_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 13. Upsert push token (handles device changes gracefully)
CREATE OR REPLACE FUNCTION upsert_push_token(
    p_user_id UUID,
    p_push_token TEXT,
    p_platform TEXT,
    p_device_id TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    token_id UUID;
BEGIN
    INSERT INTO user_push_tokens (user_id, push_token, platform, device_id, is_active, last_used_at)
    VALUES (p_user_id, p_push_token, p_platform, p_device_id, TRUE, NOW())
    ON CONFLICT (user_id, push_token) 
    DO UPDATE SET 
        is_active = TRUE,
        platform = EXCLUDED.platform,
        device_id = COALESCE(EXCLUDED.device_id, user_push_tokens.device_id),
        last_used_at = NOW(),
        updated_at = NOW()
    RETURNING id INTO token_id;
    
    RETURN token_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 14. Initialize default notification preferences for new users
CREATE OR REPLACE FUNCTION initialize_notification_preferences()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO user_notification_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- This trigger creates default preferences when a user signs up
-- Note: You may need to adjust based on your auth setup
-- CREATE TRIGGER on_auth_user_created
--     AFTER INSERT ON auth.users
--     FOR EACH ROW EXECUTE FUNCTION initialize_notification_preferences();

-- Comments
COMMENT ON TABLE user_push_tokens IS 'Stores Expo push tokens for sending push notifications to users';
COMMENT ON TABLE user_notification_preferences IS 'User preferences for which notifications to receive';
COMMENT ON TABLE price_change_notifications IS 'Price change notifications for users to view in-app';
COMMENT ON FUNCTION notify_price_change IS 'Trigger function to create notifications when menu prices change';
COMMENT ON FUNCTION get_pending_push_notifications IS 'Gets batch of notifications to send via push (for edge function)';
