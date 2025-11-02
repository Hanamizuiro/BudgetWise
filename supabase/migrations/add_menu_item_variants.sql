-- Migration: Add Menu Item Variants Support
-- Date: November 2, 2025
-- Description: Adds support for menu items with multiple sizes/variants (e.g., Small, Medium, Large coffee)

-- ============================================================================
-- Step 1: Create menu_item_variants table
-- ============================================================================

CREATE TABLE IF NOT EXISTS menu_item_variants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    name VARCHAR(50) NOT NULL,                  -- e.g., "Small", "Regular", "Large", "75ml", "100ml"
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    size_value VARCHAR(20),                     -- e.g., "75ml", "100ml", "8oz", "12oz" (optional display value)
    is_default BOOLEAN DEFAULT false,           -- Mark the default size/variant
    sort_order INTEGER DEFAULT 0,               -- For display ordering (0 = first)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT menu_item_variants_name_check CHECK (LENGTH(TRIM(name)) > 0),
    CONSTRAINT menu_item_variants_price_positive CHECK (price >= 0)
);

-- Add indexes for better query performance
CREATE INDEX idx_menu_item_variants_menu_item_id ON menu_item_variants(menu_item_id);
CREATE INDEX idx_menu_item_variants_sort_order ON menu_item_variants(menu_item_id, sort_order);

-- Add comment for documentation
COMMENT ON TABLE menu_item_variants IS 'Stores different sizes/variants for menu items (e.g., Small, Medium, Large coffee with different prices)';
COMMENT ON COLUMN menu_item_variants.name IS 'Display name for the variant (e.g., "Small", "Regular", "Large")';
COMMENT ON COLUMN menu_item_variants.size_value IS 'Optional size indicator (e.g., "75ml", "100ml", "8oz") for display';
COMMENT ON COLUMN menu_item_variants.is_default IS 'Indicates if this is the default variant to show';
COMMENT ON COLUMN menu_item_variants.sort_order IS 'Display order (0 = first, higher numbers = later)';

-- ============================================================================
-- Step 2: Update menu_items table to support variants
-- ============================================================================

-- Add columns to track if item has variants
ALTER TABLE menu_items 
    ADD COLUMN IF NOT EXISTS has_variants BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS base_price DECIMAL(10, 2);

-- Add comments
COMMENT ON COLUMN menu_items.has_variants IS 'Indicates if this menu item has multiple size/variant options';
COMMENT ON COLUMN menu_items.base_price IS 'Base/starting price for display (typically the lowest variant price)';

-- Migrate existing data: set base_price = price for all existing items
UPDATE menu_items 
SET base_price = price 
WHERE base_price IS NULL;

-- Make base_price NOT NULL after migration
ALTER TABLE menu_items 
    ALTER COLUMN base_price SET NOT NULL;

-- ============================================================================
-- Step 3: Create trigger to update base_price automatically
-- ============================================================================

-- Function to update base_price when variants change
CREATE OR REPLACE FUNCTION update_menu_item_base_price()
RETURNS TRIGGER AS $$
BEGIN
    -- Update the base_price to the minimum variant price
    UPDATE menu_items
    SET base_price = (
        SELECT COALESCE(MIN(price), base_price)
        FROM menu_item_variants
        WHERE menu_item_id = COALESCE(NEW.menu_item_id, OLD.menu_item_id)
    )
    WHERE id = COALESCE(NEW.menu_item_id, OLD.menu_item_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger for INSERT, UPDATE, DELETE on variants
DROP TRIGGER IF EXISTS trigger_update_base_price ON menu_item_variants;
CREATE TRIGGER trigger_update_base_price
    AFTER INSERT OR UPDATE OR DELETE ON menu_item_variants
    FOR EACH ROW
    EXECUTE FUNCTION update_menu_item_base_price();

-- ============================================================================
-- Step 4: Create trigger to update updated_at timestamp
-- ============================================================================

CREATE OR REPLACE FUNCTION update_menu_item_variants_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_menu_item_variants_timestamp ON menu_item_variants;
CREATE TRIGGER trigger_update_menu_item_variants_timestamp
    BEFORE UPDATE ON menu_item_variants
    FOR EACH ROW
    EXECUTE FUNCTION update_menu_item_variants_updated_at();

-- ============================================================================
-- Step 5: Create function to ensure only one default variant per item
-- ============================================================================

CREATE OR REPLACE FUNCTION ensure_single_default_variant()
RETURNS TRIGGER AS $$
BEGIN
    -- If setting this variant as default, unset all other defaults for this item
    IF NEW.is_default = true THEN
        UPDATE menu_item_variants
        SET is_default = false
        WHERE menu_item_id = NEW.menu_item_id
          AND id != NEW.id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_ensure_single_default ON menu_item_variants;
CREATE TRIGGER trigger_ensure_single_default
    BEFORE INSERT OR UPDATE ON menu_item_variants
    FOR EACH ROW
    WHEN (NEW.is_default = true)
    EXECUTE FUNCTION ensure_single_default_variant();

-- ============================================================================
-- Step 6: Enable Row Level Security (RLS)
-- ============================================================================

-- Enable RLS on menu_item_variants
ALTER TABLE menu_item_variants ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can view menu item variants
CREATE POLICY "Menu item variants are viewable by everyone"
    ON menu_item_variants
    FOR SELECT
    USING (true);

-- Policy: Only authenticated admin users can insert variants
CREATE POLICY "Admin users can insert menu item variants"
    ON menu_item_variants
    FOR INSERT
    WITH CHECK (
        auth.role() = 'authenticated' AND
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

-- Policy: Only authenticated admin users can update variants
CREATE POLICY "Admin users can update menu item variants"
    ON menu_item_variants
    FOR UPDATE
    USING (
        auth.role() = 'authenticated' AND
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

-- Policy: Only authenticated admin users can delete variants
CREATE POLICY "Admin users can delete menu item variants"
    ON menu_item_variants
    FOR DELETE
    USING (
        auth.role() = 'authenticated' AND
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

-- ============================================================================
-- Step 7: Grant permissions
-- ============================================================================

-- Grant permissions to authenticated users
GRANT SELECT ON menu_item_variants TO authenticated;
GRANT INSERT, UPDATE, DELETE ON menu_item_variants TO authenticated;

-- Grant permissions to anon users (read-only)
GRANT SELECT ON menu_item_variants TO anon;

-- ============================================================================
-- Step 8: Create helpful views (optional)
-- ============================================================================

-- View to get menu items with their variants count
CREATE OR REPLACE VIEW menu_items_with_variant_info AS
SELECT 
    mi.*,
    COUNT(miv.id) as variant_count,
    ARRAY_AGG(
        jsonb_build_object(
            'id', miv.id,
            'name', miv.name,
            'price', miv.price,
            'size_value', miv.size_value,
            'is_default', miv.is_default,
            'sort_order', miv.sort_order
        ) ORDER BY miv.sort_order
    ) FILTER (WHERE miv.id IS NOT NULL) as variants
FROM menu_items mi
LEFT JOIN menu_item_variants miv ON mi.id = miv.menu_item_id
GROUP BY mi.id;

COMMENT ON VIEW menu_items_with_variant_info IS 'Convenient view showing menu items with their variants as JSON array';

-- ============================================================================
-- Migration complete!
-- ============================================================================

-- Verification queries (run these to verify migration success):
-- 
-- 1. Check if table was created:
--    SELECT * FROM menu_item_variants LIMIT 1;
--
-- 2. Check if columns were added to menu_items:
--    SELECT has_variants, base_price FROM menu_items LIMIT 1;
--
-- 3. Check if triggers were created:
--    SELECT trigger_name FROM information_schema.triggers 
--    WHERE event_object_table = 'menu_item_variants';
--
-- 4. Check RLS policies:
--    SELECT * FROM pg_policies WHERE tablename = 'menu_item_variants';
