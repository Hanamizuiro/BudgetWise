-- Fix category matching to support comma-separated food_category values
-- Example: dining_spot with food_category = "Coffee, Snacks" should match users who prefer "Coffee" OR "Snacks"

DROP FUNCTION IF EXISTS get_personalized_recommendations(UUID, INTEGER);

CREATE OR REPLACE FUNCTION get_personalized_recommendations(
    user_id_input UUID,
    limit_count INTEGER DEFAULT 10
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    address TEXT,
    longitude NUMERIC,
    latitude NUMERIC,
    price_range INTEGER,
    min_price NUMERIC,
    max_price NUMERIC,
    price_range_text TEXT,
    food_category TEXT,
    image_url TEXT,
    logo_image TEXT,
    phone TEXT,
    website TEXT,
    foodpanda_url TEXT,
    hours TEXT,
    average_rating NUMERIC,
    total_reviews INTEGER,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    recommendation_score NUMERIC
) AS $$
DECLARE
    user_prefs RECORD;
BEGIN
    -- Get user preferences
    SELECT * INTO user_prefs
    FROM user_preferences
    WHERE user_preferences.user_id = user_id_input;
    
    -- If no preferences, return top-rated restaurants
    IF user_prefs IS NULL THEN
        RETURN QUERY
        SELECT 
            ds.id,
            ds.name,
            ds.description,
            ds.address,
            ds.longitude,
            ds.latitude,
            ds.price_range,
            ds.min_price,
            ds.max_price,
            ds.price_range_text,
            ds.food_category,
            ds.image_url,
            ds.logo_image,
            ds.phone,
            ds.website,
            ds.foodpanda_url,
            ds.hours,
            ds.average_rating,
            ds.total_reviews,
            ds.created_at,
            ds.updated_at,
            ds.average_rating as recommendation_score
        FROM dining_spots ds
        ORDER BY ds.average_rating DESC, ds.total_reviews DESC
        LIMIT limit_count;
        RETURN;
    END IF;
    
    -- Return personalized recommendations based on preferences
    -- Supports comma-separated food_category values (e.g., "Coffee, Snacks")
    RETURN QUERY
    SELECT 
        ds.id,
        ds.name,
        ds.description,
        ds.address,
        ds.longitude,
        ds.latitude,
        ds.price_range,
        ds.min_price,
        ds.max_price,
        ds.price_range_text,
        ds.food_category,
        ds.image_url,
        ds.logo_image,
        ds.phone,
        ds.website,
        ds.foodpanda_url,
        ds.hours,
        ds.average_rating,
        ds.total_reviews,
        ds.created_at,
        ds.updated_at,
        -- Calculate recommendation score based on multiple factors
        (
            -- Budget match (40% weight)
            CASE 
                WHEN ds.price_range = ANY(user_prefs.budget_ranges) THEN 40
                ELSE 0
            END +
            
            -- Category match (30% weight)
            -- Split comma-separated food_category and check if ANY tag matches user preferences
            CASE 
                WHEN EXISTS (
                    SELECT 1
                    FROM unnest(string_to_array(ds.food_category, ',')) AS spot_cat
                    WHERE LOWER(TRIM(spot_cat)) = ANY(
                        SELECT LOWER(TRIM(pref_cat))
                        FROM unnest(user_prefs.food_categories) AS pref_cat
                    )
                ) THEN 30
                ELSE 0
            END +
            
            -- Rating quality (20% weight)
            COALESCE(ds.average_rating, 0) * 4 +
            
            -- Review popularity (10% weight)
            LEAST(COALESCE(ds.total_reviews, 0) / 10.0, 10)
        ) as recommendation_score
    FROM dining_spots ds
    -- Only show restaurants that match at least one preferred category
    WHERE EXISTS (
        SELECT 1
        FROM unnest(string_to_array(ds.food_category, ',')) AS spot_cat
        WHERE LOWER(TRIM(spot_cat)) = ANY(
            SELECT LOWER(TRIM(pref_cat))
            FROM unnest(user_prefs.food_categories) AS pref_cat
        )
    )
    -- Also include restaurants matching budget even if category doesn't match perfectly
    OR ds.price_range = ANY(user_prefs.budget_ranges)
    ORDER BY recommendation_score DESC, ds.average_rating DESC
    LIMIT limit_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_personalized_recommendations(UUID, INTEGER) TO authenticated;

COMMENT ON FUNCTION get_personalized_recommendations IS 'Returns personalized restaurant recommendations. Supports comma-separated food_category values (e.g., "Coffee, Snacks" matches users who prefer either category).';
