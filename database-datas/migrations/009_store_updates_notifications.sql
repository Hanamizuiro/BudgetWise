-- Migration: Store Updates Notification System
-- Description: Tables for tracking store owner updates (price changes, new items) 
--              to notify users who have favorited those stores

-- ============================================================================
-- store_updates table
-- Records updates made by store owners that should be shown to users
-- ============================================================================
CREATE TABLE IF NOT EXISTS store_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
  update_type VARCHAR(50) NOT NULL CHECK (update_type IN ('price_change', 'new_item', 'item_removed', 'menu_update')),
  description TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Index for efficient querying by dining spot
  CONSTRAINT fk_dining_spot FOREIGN KEY (dining_spot_id) 
    REFERENCES dining_spots(id) ON DELETE CASCADE
);

-- Index for querying updates by dining spot and time
CREATE INDEX IF NOT EXISTS idx_store_updates_dining_spot_id 
  ON store_updates(dining_spot_id);

CREATE INDEX IF NOT EXISTS idx_store_updates_created_at 
  ON store_updates(created_at DESC);

-- Combined index for common query pattern
CREATE INDEX IF NOT EXISTS idx_store_updates_spot_created 
  ON store_updates(dining_spot_id, created_at DESC);


-- ============================================================================
-- user_read_updates table
-- Tracks which updates each user has read
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_read_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  update_id UUID NOT NULL REFERENCES store_updates(id) ON DELETE CASCADE,
  read_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique combination of user and update
  CONSTRAINT unique_user_update UNIQUE (user_id, update_id)
);

-- Index for efficient querying by user
CREATE INDEX IF NOT EXISTS idx_user_read_updates_user_id 
  ON user_read_updates(user_id);

-- Index for cleanup operations
CREATE INDEX IF NOT EXISTS idx_user_read_updates_read_at 
  ON user_read_updates(read_at);


-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on both tables
ALTER TABLE store_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_read_updates ENABLE ROW LEVEL SECURITY;

-- Store updates: Anyone can read, only authenticated users can insert (via service)
CREATE POLICY "Store updates are viewable by everyone" 
  ON store_updates FOR SELECT 
  USING (true);

CREATE POLICY "Authenticated users can insert store updates" 
  ON store_updates FOR INSERT 
  WITH CHECK (auth.role() = 'authenticated');

-- User read updates: Users can only see/manage their own records
CREATE POLICY "Users can view their own read updates" 
  ON user_read_updates FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own read updates" 
  ON user_read_updates FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own read updates" 
  ON user_read_updates FOR DELETE 
  USING (auth.uid() = user_id);


-- ============================================================================
-- Cleanup function to remove old updates (older than 30 days)
-- ============================================================================
CREATE OR REPLACE FUNCTION cleanup_old_store_updates()
RETURNS void AS $$
BEGIN
  -- Delete updates older than 30 days
  DELETE FROM store_updates 
  WHERE created_at < NOW() - INTERVAL '30 days';
  
  -- Also clean up orphaned read records
  DELETE FROM user_read_updates 
  WHERE update_id NOT IN (SELECT id FROM store_updates);
END;
$$ LANGUAGE plpgsql;

-- Note: Schedule this function to run daily using pg_cron or similar:
-- SELECT cron.schedule('0 3 * * *', 'SELECT cleanup_old_store_updates()');


-- ============================================================================
-- Comments for documentation
-- ============================================================================
COMMENT ON TABLE store_updates IS 'Records of store updates (price changes, new items) for user notifications';
COMMENT ON COLUMN store_updates.update_type IS 'Type of update: price_change, new_item, item_removed, menu_update';
COMMENT ON COLUMN store_updates.metadata IS 'Additional data like old_price, new_price, item_name stored as JSON';

COMMENT ON TABLE user_read_updates IS 'Tracks which store updates each user has marked as read';
