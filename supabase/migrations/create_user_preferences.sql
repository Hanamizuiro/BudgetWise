-- Create user_preferences table for cold start solution
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Budget preferences (array of integers 1-4)
    budget_ranges INTEGER[] DEFAULT '{}',
    
    -- Food category preferences (array of strings)
    food_categories TEXT[] DEFAULT '{}',
    
    -- Dining preferences (dine-in, takeout, delivery)
    dining_preferences TEXT[] DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure one preference record per user
    UNIQUE(user_id)
);

-- Create index for faster lookups
CREATE INDEX idx_user_preferences_user_id ON user_preferences(user_id);

-- Enable RLS
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Users can read their own preferences
CREATE POLICY "Users can view own preferences"
    ON user_preferences
    FOR SELECT
    USING (auth.uid() = user_id);

-- Users can insert their own preferences
CREATE POLICY "Users can insert own preferences"
    ON user_preferences
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Users can update their own preferences
CREATE POLICY "Users can update own preferences"
    ON user_preferences
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Users can delete their own preferences
CREATE POLICY "Users can delete own preferences"
    ON user_preferences
    FOR DELETE
    USING (auth.uid() = user_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_user_preferences_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update updated_at
CREATE TRIGGER update_user_preferences_timestamp
    BEFORE UPDATE ON user_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_user_preferences_timestamp();

-- Create function to get personalized restaurant recommendations
CREATE OR REPLACE FUNCTION get_personalized_recommendations(
    user_id_input UUID,
    limit_count INTEGER DEFAULT 10
)
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    address TEXT,
    longitude DOUBLE PRECISION,
    latitude DOUBLE PRECISION,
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
            ds.*,
            ds.average_rating as recommendation_score
        FROM dining_spots ds
        ORDER BY ds.average_rating DESC, ds.total_reviews DESC
        LIMIT limit_count;
        RETURN;
    END IF;
    
    -- Return personalized recommendations based on preferences
    RETURN QUERY
    SELECT 
        ds.*,
        -- Calculate recommendation score based on multiple factors
        (
            -- Budget match (40% weight)
            CASE 
                WHEN ds.price_range = ANY(user_prefs.budget_ranges) THEN 40
                ELSE 0
            END +
            
            -- Category match (30% weight)
            CASE 
                WHEN ds.food_category = ANY(user_prefs.food_categories) THEN 30
                WHEN ds.food_category ILIKE '%' || ANY(user_prefs.food_categories) || '%' THEN 15
                ELSE 0
            END +
            
            -- Rating quality (20% weight)
            (ds.average_rating * 4) +
            
            -- Review popularity (10% weight)
            LEAST(ds.total_reviews / 10.0, 10)
        ) as recommendation_score
    FROM dining_spots ds
    ORDER BY recommendation_score DESC, ds.average_rating DESC
    LIMIT limit_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_personalized_recommendations(UUID, INTEGER) TO authenticated;

COMMENT ON TABLE user_preferences IS 'Stores user preferences for personalized restaurant recommendations (cold start solution)';
COMMENT ON FUNCTION get_personalized_recommendations IS 'Returns personalized restaurant recommendations based on user preferences with weighted scoring algorithm';
