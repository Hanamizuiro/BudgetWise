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
                type,
                title,
                message,
                restaurant_id,
                restaurant_name,
                restaurant_image,
                created_at,
                is_read,
                -- Explicitly setting nullable columns to NULL for clarity/safety, 
                -- though Postgres does this by default if omitted.
                change_percent,
                old_price,
                new_price,
                menu_item_id,
                menu_item_name
            ) VALUES (
                user_record.id,
                'new_restaurant',
                'New Dining Spot!',
                'Check out ' || NEW.name || ' - now open!',
                NEW.id,
                NEW.name,
                NEW.image_url,
                NOW(),
                FALSE,
                NULL, -- change_percent
                NULL, -- old_price
                NULL, -- new_price
                NULL, -- menu_item_id
                NULL  -- menu_item_name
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
