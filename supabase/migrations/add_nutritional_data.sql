-- ============================================================================
-- Nutritional Intelligence Feature
-- Add calorie tracking and allergen information to menu items
-- ============================================================================

-- ============================================================================
-- 1. Add calories column to menu_items table
-- ============================================================================
ALTER TABLE menu_items 
ADD COLUMN IF NOT EXISTS calories INTEGER DEFAULT NULL;

COMMENT ON COLUMN menu_items.calories IS 'Calorie count for the menu item';

-- Create index for faster filtering on calories
CREATE INDEX IF NOT EXISTS idx_menu_items_calories 
ON menu_items (calories) 
WHERE calories IS NOT NULL;

-- ============================================================================
-- 2. Enhanced dietary_tags and allergens on menu_items (ensure proper indexing)
-- ============================================================================
-- Note: allergens and dietary_tags columns should already exist from main schema
-- Only create indexes if columns exist

-- Create GIN index for dietary_tags array searching
DO $$ 
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'menu_items' AND column_name = 'dietary_tags'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_menu_items_dietary_tags 
        ON menu_items USING GIN (dietary_tags) 
        WHERE dietary_tags IS NOT NULL;
    END IF;
END $$;

-- Create GIN index for allergens array searching
DO $$ 
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'menu_items' AND column_name = 'allergens'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_menu_items_allergens 
        ON menu_items USING GIN (allergens) 
        WHERE allergens IS NOT NULL;
    END IF;
END $$;


-- ============================================================================
-- Verification Queries
-- ============================================================================

-- Check calories column
-- SELECT column_name, data_type FROM information_schema.columns 
-- WHERE table_name = 'menu_items' AND column_name = 'calories';

-- Check indexes
-- SELECT indexname, indexdef FROM pg_indexes 
-- WHERE tablename = 'menu_items' AND (indexname LIKE '%calories%' OR indexname LIKE '%allergens%' OR indexname LIKE '%dietary%');
