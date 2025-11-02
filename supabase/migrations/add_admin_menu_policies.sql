-- Add RLS policies to allow admins to manage all menus
-- This enables admins to help restaurant owners with menu setup and moderate content

-- Menu Items: Admin policies (separate INSERT, UPDATE, DELETE for clarity)
CREATE POLICY "Admins can view all menu items"
    ON menu_items FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can insert menu items"
    ON menu_items FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can update menu items"
    ON menu_items FOR UPDATE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can delete menu items"
    ON menu_items FOR DELETE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Menu Sections: Admin policies
CREATE POLICY "Admins can view all menu sections"
    ON menu_sections FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can insert menu sections"
    ON menu_sections FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can update menu sections"
    ON menu_sections FOR UPDATE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can delete menu sections"
    ON menu_sections FOR DELETE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Menu Item Variants: Admin policies
CREATE POLICY "Admins can view all menu item variants"
    ON menu_item_variants FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can insert menu item variants"
    ON menu_item_variants FOR INSERT
    WITH CHECK (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can update menu item variants"
    ON menu_item_variants FOR UPDATE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can delete menu item variants"
    ON menu_item_variants FOR DELETE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));
