-- ============================================================================
-- Migration: Add Nutrition Fields to menu_items
-- Date: December 4, 2025
-- Description: Adds comprehensive nutrition data columns for calorie estimation
--              with portion size support via API-Ninjas Nutrition API
--              (migrated from CalorieNinjas in 2025)
-- @see https://api-ninjas.com/api/nutrition
-- ============================================================================

-- Add new nutrition columns to menu_items table
ALTER TABLE menu_items 
ADD COLUMN IF NOT EXISTS protein_g DECIMAL(6,1),
ADD COLUMN IF NOT EXISTS carbs_g DECIMAL(6,1),
ADD COLUMN IF NOT EXISTS fat_g DECIMAL(6,1),
ADD COLUMN IF NOT EXISTS fiber_g DECIMAL(6,1),
ADD COLUMN IF NOT EXISTS sugar_g DECIMAL(6,1),
ADD COLUMN IF NOT EXISTS sodium_mg DECIMAL(8,1),
ADD COLUMN IF NOT EXISTS saturated_fat_g DECIMAL(6,1),
ADD COLUMN IF NOT EXISTS cholesterol_mg DECIMAL(8,1),
ADD COLUMN IF NOT EXISTS serving_size_g DECIMAL(8,1),
ADD COLUMN IF NOT EXISTS nutrition_source TEXT DEFAULT NULL,
ADD COLUMN IF NOT EXISTS nutrition_fetched_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Add constraint for nutrition_source enum values
ALTER TABLE menu_items 
ADD CONSTRAINT chk_nutrition_source 
CHECK (nutrition_source IS NULL OR nutrition_source IN ('api', 'manual', 'estimated'));

-- Add index for filtering by nutrition availability
CREATE INDEX IF NOT EXISTS idx_menu_items_has_nutrition 
ON menu_items (dining_spot_id) 
WHERE calories IS NOT NULL;

-- Add comments for documentation
COMMENT ON COLUMN menu_items.protein_g IS 'Protein content in grams per serving';
COMMENT ON COLUMN menu_items.carbs_g IS 'Total carbohydrates in grams per serving';
COMMENT ON COLUMN menu_items.fat_g IS 'Total fat in grams per serving';
COMMENT ON COLUMN menu_items.fiber_g IS 'Dietary fiber in grams per serving';
COMMENT ON COLUMN menu_items.sugar_g IS 'Sugar content in grams per serving';
COMMENT ON COLUMN menu_items.sodium_mg IS 'Sodium content in milligrams per serving';
COMMENT ON COLUMN menu_items.saturated_fat_g IS 'Saturated fat in grams per serving';
COMMENT ON COLUMN menu_items.cholesterol_mg IS 'Cholesterol in milligrams per serving';
COMMENT ON COLUMN menu_items.serving_size_g IS 'Serving size in grams';
COMMENT ON COLUMN menu_items.nutrition_source IS 'Source of nutrition data: api (API-Ninjas), manual (owner entered), estimated (calculated)';
COMMENT ON COLUMN menu_items.nutrition_fetched_at IS 'Timestamp when nutrition data was last fetched/updated';

-- ============================================================================
-- Portion Size Presets Table (Optional - for dropdown selections)
-- ============================================================================
CREATE TABLE IF NOT EXISTS portion_size_presets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,              -- Display name: "Small", "Regular", "Large"
    size_grams INTEGER NOT NULL,     -- Size in grams: 150, 250, 350
    size_text TEXT NOT NULL,         -- Text for API query: "150g", "1 cup", "1 serving"
    category TEXT NOT NULL,          -- Category: "rice", "meat", "drink", "general"
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert common portion size presets
INSERT INTO portion_size_presets (name, size_grams, size_text, category, display_order) VALUES
-- Rice portions (common in Filipino meals)
('Small Rice', 100, '100g rice', 'rice', 1),
('Regular Rice', 150, '150g rice', 'rice', 2),
('Large Rice', 200, '200g rice', 'rice', 3),
('Extra Rice', 250, '250g rice', 'rice', 4),

-- Meat/Protein portions
('Small Portion', 100, '100g', 'meat', 1),
('Regular Portion', 150, '150g', 'meat', 2),
('Large Portion', 200, '200g', 'meat', 3),
('Family Size', 350, '350g', 'meat', 4),

-- Drink portions
('Small (12oz)', 355, '12oz', 'drink', 1),
('Regular (16oz)', 473, '16oz', 'drink', 2),
('Large (22oz)', 650, '22oz', 'drink', 3),

-- Cup-based portions
('Half Cup', 120, '0.5 cup', 'general', 1),
('1 Cup', 240, '1 cup', 'general', 2),
('1.5 Cups', 360, '1.5 cups', 'general', 3),
('2 Cups', 480, '2 cups', 'general', 4),

-- Serving-based portions
('1 Serving', 200, '1 serving', 'general', 5),
('2 Servings', 400, '2 servings', 'general', 6),

-- Bowl portions (for soups, noodles)
('Small Bowl', 300, '300g', 'bowl', 1),
('Regular Bowl', 450, '450g', 'bowl', 2),
('Large Bowl', 600, '600g', 'bowl', 3)

ON CONFLICT DO NOTHING;

-- Index for quick lookup by category
CREATE INDEX IF NOT EXISTS idx_portion_presets_category 
ON portion_size_presets (category, display_order);

-- ============================================================================
-- View for menu items with nutrition info
-- ============================================================================
CREATE OR REPLACE VIEW menu_items_with_nutrition AS
SELECT 
    mi.*,
    CASE 
        WHEN mi.calories IS NOT NULL THEN TRUE 
        ELSE FALSE 
    END AS has_nutrition,
    CASE
        WHEN mi.calories IS NOT NULL THEN
            ROUND(
                (COALESCE(mi.protein_g, 0) * 4 + 
                 COALESCE(mi.carbs_g, 0) * 4 + 
                 COALESCE(mi.fat_g, 0) * 9)::numeric, 
                0
            )
        ELSE NULL
    END AS calculated_calories
FROM menu_items mi;

COMMENT ON VIEW menu_items_with_nutrition IS 'Menu items with nutrition availability flag and calculated calories from macros';
