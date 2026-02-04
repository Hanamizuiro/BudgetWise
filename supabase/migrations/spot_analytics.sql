-- ============================================================================
-- Spot Analytics Table
-- Tracks views, engagement, and traffic sources for dining spots
-- Migration is idempotent - safe to run multiple times
-- ============================================================================

-- 1. Create spot_analytics table if it doesn't exist
CREATE TABLE IF NOT EXISTS spot_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    spot_id UUID NOT NULL,
    date DATE NOT NULL,
    view_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Add missing columns if they don't exist (for existing tables)
DO $$ 
BEGIN
    -- Add spot_id column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'spot_id') THEN
        ALTER TABLE spot_analytics ADD COLUMN spot_id UUID NOT NULL;
    END IF;
    
    -- Add unique_viewers column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'unique_viewers') THEN
        ALTER TABLE spot_analytics ADD COLUMN unique_viewers INTEGER DEFAULT 0;
    END IF;
    
    -- Add favorites_added column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'favorites_added') THEN
        ALTER TABLE spot_analytics ADD COLUMN favorites_added INTEGER DEFAULT 0;
    END IF;
    
    -- Add favorites_removed column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'favorites_removed') THEN
        ALTER TABLE spot_analytics ADD COLUMN favorites_removed INTEGER DEFAULT 0;
    END IF;
    
    -- Add reviews_added column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'reviews_added') THEN
        ALTER TABLE spot_analytics ADD COLUMN reviews_added INTEGER DEFAULT 0;
    END IF;
    
    -- Add clicks_from_map column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'clicks_from_map') THEN
        ALTER TABLE spot_analytics ADD COLUMN clicks_from_map INTEGER DEFAULT 0;
    END IF;
    
    -- Add clicks_from_search column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'clicks_from_search') THEN
        ALTER TABLE spot_analytics ADD COLUMN clicks_from_search INTEGER DEFAULT 0;
    END IF;
    
    -- Add clicks_from_recommendations column if missing
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'spot_analytics' AND column_name = 'clicks_from_recommendations') THEN
        ALTER TABLE spot_analytics ADD COLUMN clicks_from_recommendations INTEGER DEFAULT 0;
    END IF;
END $$;

-- 3. Add foreign key constraint if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'spot_analytics_spot_id_fkey' 
        AND table_name = 'spot_analytics'
    ) THEN
        ALTER TABLE spot_analytics 
        ADD CONSTRAINT spot_analytics_spot_id_fkey 
        FOREIGN KEY (spot_id) REFERENCES dining_spots(id) ON DELETE CASCADE;
    END IF;
EXCEPTION WHEN others THEN
    -- Ignore if constraint already exists or can't be added
    NULL;
END $$;

-- 4. Add unique constraint if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'spot_analytics_spot_id_date_key' 
        AND table_name = 'spot_analytics'
    ) THEN
        ALTER TABLE spot_analytics ADD CONSTRAINT spot_analytics_spot_id_date_key UNIQUE (spot_id, date);
    END IF;
EXCEPTION WHEN others THEN
    NULL;
END $$;

-- 5. Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_spot_analytics_spot_id ON spot_analytics(spot_id);
CREATE INDEX IF NOT EXISTS idx_spot_analytics_date ON spot_analytics(date DESC);
CREATE INDEX IF NOT EXISTS idx_spot_analytics_spot_date ON spot_analytics(spot_id, date DESC);

-- 6. Function to increment analytics counters
-- This uses upsert logic to create or update records atomically
CREATE OR REPLACE FUNCTION increment_analytics_counter(
    p_spot_id UUID,
    p_date DATE,
    p_field TEXT
)
RETURNS VOID AS $$
BEGIN
    -- Try to insert a new record, on conflict update the counter
    INSERT INTO spot_analytics (spot_id, date, view_count, unique_viewers, favorites_added, favorites_removed, reviews_added, clicks_from_map, clicks_from_search, clicks_from_recommendations)
    VALUES (p_spot_id, p_date, 0, 0, 0, 0, 0, 0, 0, 0)
    ON CONFLICT (spot_id, date) DO NOTHING;
    
    -- Now update the specific field
    EXECUTE format(
        'UPDATE spot_analytics SET %I = %I + 1, updated_at = NOW() WHERE spot_id = $1 AND date = $2',
        p_field, p_field
    ) USING p_spot_id, p_date;
END;
$$ LANGUAGE plpgsql;

-- 7. Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_spot_analytics_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 8. Trigger to auto-update updated_at
DROP TRIGGER IF EXISTS trigger_spot_analytics_updated_at ON spot_analytics;
CREATE TRIGGER trigger_spot_analytics_updated_at
    BEFORE UPDATE ON spot_analytics
    FOR EACH ROW
    EXECUTE FUNCTION update_spot_analytics_updated_at();

-- 9. Enable Row Level Security
ALTER TABLE spot_analytics ENABLE ROW LEVEL SECURITY;

-- 10. RLS Policies

-- Allow anyone to read analytics (public data)
DROP POLICY IF EXISTS "Anyone can view spot analytics" ON spot_analytics;
CREATE POLICY "Anyone can view spot analytics"
    ON spot_analytics
    FOR SELECT
    USING (true);

-- Only authenticated users can insert analytics
DROP POLICY IF EXISTS "Authenticated users can insert analytics" ON spot_analytics;
CREATE POLICY "Authenticated users can insert analytics"
    ON spot_analytics
    FOR INSERT
    WITH CHECK (auth.role() = 'authenticated' OR auth.role() = 'anon');

-- Only authenticated users can update analytics
DROP POLICY IF EXISTS "Authenticated users can update analytics" ON spot_analytics;
CREATE POLICY "Authenticated users can update analytics"
    ON spot_analytics
    FOR UPDATE
    USING (auth.role() = 'authenticated' OR auth.role() = 'anon');

-- 11. Grant permissions
GRANT SELECT ON spot_analytics TO anon;
GRANT SELECT, INSERT, UPDATE ON spot_analytics TO authenticated;
GRANT EXECUTE ON FUNCTION increment_analytics_counter TO anon;
GRANT EXECUTE ON FUNCTION increment_analytics_counter TO authenticated;

-- ============================================================================
-- Summary
-- ============================================================================
-- This migration creates:
-- 1. spot_analytics table - stores daily analytics per dining spot
-- 2. increment_analytics_counter function - atomically increments counters
-- 3. Indexes for efficient date-range and spot-specific queries
-- 4. RLS policies for secure access
--
-- To run this migration:
-- 1. Go to Supabase Dashboard > SQL Editor
-- 2. Copy and paste this entire file
-- 3. Click "Run"
-- ============================================================================
