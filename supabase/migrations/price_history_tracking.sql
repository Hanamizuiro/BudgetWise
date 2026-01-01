-- ============================================================================
-- 3. Price History Tracking
-- ============================================================================

-- Drop existing table if it exists (for clean migration)
DROP TABLE IF EXISTS menu_item_price_history CASCADE;

-- Drop any existing triggers that might conflict
DROP TRIGGER IF EXISTS trigger_log_price_change ON menu_items;
DROP TRIGGER IF EXISTS track_menu_item_price_changes ON menu_items;

-- Drop any existing conflicting functions
DROP FUNCTION IF EXISTS log_price_change() CASCADE;
DROP FUNCTION IF EXISTS log_menu_item_price_change() CASCADE;

-- Create price history table
CREATE TABLE menu_item_price_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    old_price DECIMAL(10, 2) NOT NULL,
    new_price DECIMAL(10, 2) NOT NULL,
    changed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE menu_item_price_history IS 'Tracks price changes for menu items over time';

-- Create indexes for faster queries
CREATE INDEX idx_price_history_menu_item 
ON menu_item_price_history(menu_item_id, changed_at DESC);

CREATE INDEX idx_price_history_changed_at 
ON menu_item_price_history(changed_at DESC);

-- Function to log price changes
CREATE OR REPLACE FUNCTION log_price_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Only log if price actually changed
    IF OLD.price IS DISTINCT FROM NEW.price THEN
        INSERT INTO menu_item_price_history (
            menu_item_id,
            old_price,
            new_price,
            changed_by
        ) VALUES (
            NEW.id,
            OLD.price,
            NEW.price,
            auth.uid()
        );
        
        -- Print to PostgreSQL logs for debugging
        RAISE NOTICE 'Price changed for menu item % ("%"): ₱% -> ₱%', 
            NEW.id, NEW.name, OLD.price, NEW.price;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to automatically log price changes
DROP TRIGGER IF EXISTS trigger_log_price_change ON menu_items;
CREATE TRIGGER trigger_log_price_change
    AFTER UPDATE ON menu_items
    FOR EACH ROW
    EXECUTE FUNCTION log_price_change();

-- Enable RLS on price history table
ALTER TABLE menu_item_price_history ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can view price history
CREATE POLICY "Anyone can view price history"
    ON menu_item_price_history FOR SELECT
    USING (true);

-- Policy: System can insert price history (handled by trigger)
CREATE POLICY "System can insert price history"
    ON menu_item_price_history FOR INSERT
    WITH CHECK (true);



-- Check price history table
-- SELECT * FROM menu_item_price_history ORDER BY changed_at DESC LIMIT 10;

-- Get price history for a specific menu item
-- SELECT mph.*, mi.name as item_name
-- FROM menu_item_price_history mph
-- JOIN menu_items mi ON mph.menu_item_id = mi.id
-- WHERE mph.menu_item_id = 'YOUR-MENU-ITEM-ID'
-- ORDER BY mph.changed_at DESC;