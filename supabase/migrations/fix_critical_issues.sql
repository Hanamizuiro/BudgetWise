-- ============================================================================
-- CRITICAL FIX: Menu Schema Correction
-- This fixes the table naming mismatch between SQL and code
-- ============================================================================

-- Check if menu_categories exists and rename to menu_sections
DO $$ 
BEGIN
    -- If menu_categories exists, rename it
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'menu_categories'
    ) THEN
        -- Rename the table
        ALTER TABLE menu_categories RENAME TO menu_sections;
        
        -- Rename indexes
        ALTER INDEX IF EXISTS idx_menu_categories_spot RENAME TO idx_menu_sections_spot;
        ALTER INDEX IF EXISTS idx_menu_categories_order RENAME TO idx_menu_sections_order;
        
        -- Update foreign key reference in menu_items
        ALTER TABLE menu_items 
        DROP CONSTRAINT IF EXISTS menu_items_category_id_fkey;
        
        ALTER TABLE menu_items 
        ADD CONSTRAINT menu_items_section_id_fkey 
        FOREIGN KEY (category_id) REFERENCES menu_sections(id) ON DELETE CASCADE;
        
        -- Rename column for consistency (optional but recommended)
        ALTER TABLE menu_items 
        RENAME COLUMN category_id TO section_id;
        
        RAISE NOTICE 'Successfully renamed menu_categories to menu_sections';
    ELSE
        RAISE NOTICE 'menu_categories table does not exist, skipping rename';
    END IF;
END $$;

-- ============================================================================
-- FIX: Dynamic Price Range Calculation
-- Auto-calculate price range from actual menu item prices
-- ============================================================================

-- Add computed price range columns to dining_spots
ALTER TABLE dining_spots 
ADD COLUMN IF NOT EXISTS min_price DECIMAL(10, 2),
ADD COLUMN IF NOT EXISTS max_price DECIMAL(10, 2),
ADD COLUMN IF NOT EXISTS price_range_text TEXT;

-- Create function to calculate price range
CREATE OR REPLACE FUNCTION calculate_dining_spot_price_range(spot_id UUID)
RETURNS VOID AS $$
DECLARE
    min_val DECIMAL(10, 2);
    max_val DECIMAL(10, 2);
    range_category INTEGER;
BEGIN
    -- Get min and max prices from menu items
    SELECT 
        MIN(price),
        MAX(price)
    INTO min_val, max_val
    FROM menu_items
    WHERE dining_spot_id = spot_id 
    AND is_available = TRUE;
    
    -- Update dining_spots with calculated values
    IF min_val IS NOT NULL AND max_val IS NOT NULL THEN
        -- Calculate price range category (1-4) based on average price
        DECLARE
            avg_price DECIMAL(10, 2);
        BEGIN
            avg_price := (min_val + max_val) / 2;
            
            -- Price range categories:
            -- 1: ₱0-100 (Budget)
            -- 2: ₱101-300 (Moderate)
            -- 3: ₱301-600 (Expensive)
            -- 4: ₱601+ (Premium)
            IF avg_price <= 100 THEN
                range_category := 1;
            ELSIF avg_price <= 300 THEN
                range_category := 2;
            ELSIF avg_price <= 600 THEN
                range_category := 3;
            ELSE
                range_category := 4;
            END IF;
        END;
        
        UPDATE dining_spots
        SET 
            min_price = min_val,
            max_price = max_val,
            price_range = range_category,
            price_range_text = '₱' || min_val::INTEGER || ' - ₱' || max_val::INTEGER
        WHERE id = spot_id;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-update price range when menu items change
CREATE OR REPLACE FUNCTION update_price_range_on_menu_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Update for INSERT or UPDATE
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        PERFORM calculate_dining_spot_price_range(NEW.dining_spot_id);
        RETURN NEW;
    -- Update for DELETE
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM calculate_dining_spot_price_range(OLD.dining_spot_id);
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Drop existing trigger if exists
DROP TRIGGER IF EXISTS menu_items_price_range_trigger ON menu_items;

-- Create trigger
CREATE TRIGGER menu_items_price_range_trigger
    AFTER INSERT OR UPDATE OR DELETE ON menu_items
    FOR EACH ROW
    EXECUTE FUNCTION update_price_range_on_menu_change();

-- Calculate price ranges for all existing restaurants with menus
DO $$
DECLARE
    spot_record RECORD;
BEGIN
    FOR spot_record IN 
        SELECT DISTINCT dining_spot_id 
        FROM menu_items 
        WHERE is_available = TRUE
    LOOP
        PERFORM calculate_dining_spot_price_range(spot_record.dining_spot_id);
    END LOOP;
    
    RAISE NOTICE 'Price ranges calculated for all restaurants';
END $$;

-- ============================================================================
-- Add helpful comments
-- ============================================================================

COMMENT ON COLUMN dining_spots.min_price IS 'Minimum menu item price (auto-calculated)';
COMMENT ON COLUMN dining_spots.max_price IS 'Maximum menu item price (auto-calculated)';
COMMENT ON COLUMN dining_spots.price_range_text IS 'Human-readable price range (e.g., "₱50 - ₱400")';
COMMENT ON FUNCTION calculate_dining_spot_price_range IS 'Calculates and updates price range for a restaurant based on menu items';

-- ============================================================================
-- Verification Query
-- ============================================================================

-- Run this to verify the fix worked:
-- SELECT 
--     name,
--     price_range,
--     price_range_text,
--     min_price,
--     max_price
-- FROM dining_spots
-- WHERE min_price IS NOT NULL
-- ORDER BY name;
