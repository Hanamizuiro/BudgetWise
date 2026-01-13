-- Migration: Add service_items table for campus services
-- Date: 2026-01-13
-- Description: Create a table for items/services offered by campus service spots

-- Create service_items table (similar to menu_items but for campus services)
CREATE TABLE IF NOT EXISTS service_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    price DECIMAL(10, 2),
    category TEXT, -- e.g., "Printing", "Binding", "Laminating" for a print shop
    is_available BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_service_items_dining_spot ON service_items(dining_spot_id);
CREATE INDEX IF NOT EXISTS idx_service_items_category ON service_items(category);
CREATE INDEX IF NOT EXISTS idx_service_items_available ON service_items(is_available);

-- Enable RLS
ALTER TABLE service_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for service_items
-- Everyone can read service items for visible spots
CREATE POLICY "service_items_select" ON service_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM dining_spots 
            WHERE id = service_items.dining_spot_id 
            AND is_visible = true
        )
        OR
        -- Admins can see all
        EXISTS (
            SELECT 1 FROM admin_users 
            WHERE user_id = auth.uid()
        )
    );

-- Only admins can insert/update/delete service items
CREATE POLICY "service_items_insert" ON service_items
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM admin_users 
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "service_items_update" ON service_items
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM admin_users 
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "service_items_delete" ON service_items
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM admin_users 
            WHERE user_id = auth.uid()
        )
    );

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_service_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER service_items_updated_at
    BEFORE UPDATE ON service_items
    FOR EACH ROW
    EXECUTE FUNCTION update_service_items_updated_at();

-- Add comments
COMMENT ON TABLE service_items IS 'Items/services offered by campus service spots (e.g., printing prices, products)';
COMMENT ON COLUMN service_items.dining_spot_id IS 'Reference to the campus service spot';
COMMENT ON COLUMN service_items.name IS 'Name of the item or service';
COMMENT ON COLUMN service_items.description IS 'Optional description or details';
COMMENT ON COLUMN service_items.price IS 'Price of the item/service (optional)';
COMMENT ON COLUMN service_items.category IS 'Category grouping for the item';
COMMENT ON COLUMN service_items.is_available IS 'Whether this item is currently available';
COMMENT ON COLUMN service_items.sort_order IS 'Display order within category';
