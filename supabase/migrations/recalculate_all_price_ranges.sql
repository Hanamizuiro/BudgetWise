-- Manually recalculate all price ranges for restaurants with menu items
-- Run this to fix price ranges that are showing incorrect values

DO $$
DECLARE
    spot_record RECORD;
    recalculated_count INTEGER := 0;
BEGIN
    -- Loop through all restaurants that have menu items
    FOR spot_record IN 
        SELECT DISTINCT dining_spot_id 
        FROM menu_items 
        WHERE is_available = TRUE
    LOOP
        -- Call the price range calculation function
        PERFORM calculate_dining_spot_price_range(spot_record.dining_spot_id);
        recalculated_count := recalculated_count + 1;
    END LOOP;
    
    RAISE NOTICE 'Successfully recalculated price ranges for % restaurants', recalculated_count;
END $$;

-- Verify the results
SELECT 
    name,
    price_range,
    price_range_text,
    min_price,
    max_price,
    (min_price + max_price) / 2 as avg_price
FROM dining_spots
WHERE price_range_text IS NOT NULL
ORDER BY name;
