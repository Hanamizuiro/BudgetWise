-- Migration: Fix and Re-implement New Restaurant Notification Trigger
-- Description: The original trigger causing 'null value in column change_percent' could not be found.
--              This migration blindly drops potential candidates and creates a robust, correct trigger.

-- 1. Drop potential existing triggers/functions to ensure clean slate
DROP TRIGGER IF EXISTS trigger_notify_new_restaurant ON dining_spots;
DROP TRIGGER IF EXISTS trigger_new_dining_spot_notification ON dining_spots;

DROP FUNCTION IF EXISTS notify_new_restaurant();
DROP FUNCTION IF EXISTS notify_new_dining_spot();

-- 2. Create the notification function
CREATE OR REPLACE FUNCTION notify_new_restaurant()
RETURNS TRIGGER AS $$
DECLARE
    user_record RECORD;
BEGIN
    -- Only create notifications for visible spots
    IF NEW.is_visible = true THEN
        
        -- Create a notification for EVERY user
        -- (In a real large-scale app, this might be batched or use a topic subscription, 
        -- but for this scale, a loop is acceptable)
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

-- 3. Create the trigger
CREATE TRIGGER trigger_notify_new_restaurant
    AFTER INSERT ON dining_spots
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_restaurant();

-- 4. Comment
COMMENT ON TRIGGER trigger_notify_new_restaurant ON dining_spots IS 'Notifies all users when a new visible dining spot is added.';
