-- Migration: Fix new restaurant notification trigger columns
-- Description: Updates the dining spot insert trigger to write the current
--              user_notifications schema so admin approvals do not fail.

DROP TRIGGER IF EXISTS trigger_notify_new_restaurant ON dining_spots;
DROP FUNCTION IF EXISTS notify_new_restaurant();

CREATE OR REPLACE FUNCTION notify_new_restaurant()
RETURNS TRIGGER AS $$
DECLARE
    user_record RECORD;
BEGIN
    IF NEW.is_visible = true THEN
        FOR user_record IN SELECT id FROM auth.users LOOP
            INSERT INTO user_notifications (
                user_id,
                restaurant_id,
                restaurant_name,
                notification_type,
                type,
                menu_item_id,
                menu_item_name,
                old_price,
                new_price,
                change_percent,
                change_type,
                is_read,
                event_key,
                collapse_key,
                deep_link,
                image_url,
                priority,
                created_at,
                metadata
            ) VALUES (
                user_record.id,
                NEW.id,
                NEW.name,
                'new_restaurant',
                'new_restaurant',
                NULL,
                NULL,
                NULL,
                NULL,
                NULL,
                NULL,
                FALSE,
                'new_restaurant:' || NEW.id::text,
                'new_restaurant',
                '/restaurant/' || NEW.id::text,
                NEW.image_url,
                'medium',
                NOW(),
                jsonb_build_object(
                    'type', 'new_restaurant',
                    'restaurantId', NEW.id,
                    'restaurantName', NEW.name
                )
            );
        END LOOP;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_notify_new_restaurant
    AFTER INSERT ON dining_spots
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_restaurant();

COMMENT ON TRIGGER trigger_notify_new_restaurant ON dining_spots IS 'Notifies all users when a new visible dining spot is added.';
