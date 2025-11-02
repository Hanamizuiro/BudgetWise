-- Drop old admin policies before re-creating them with proper syntax

-- Drop menu_items policies
DROP POLICY IF EXISTS "Admins can view all menu items" ON menu_items;
DROP POLICY IF EXISTS "Admins can manage all menu items" ON menu_items;
DROP POLICY IF EXISTS "Admins can insert menu items" ON menu_items;
DROP POLICY IF EXISTS "Admins can update menu items" ON menu_items;
DROP POLICY IF EXISTS "Admins can delete menu items" ON menu_items;

-- Drop menu_sections policies
DROP POLICY IF EXISTS "Admins can view all menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Admins can manage all menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Admins can insert menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Admins can update menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Admins can delete menu sections" ON menu_sections;

-- Drop menu_item_variants policies
DROP POLICY IF EXISTS "Admins can view all menu item variants" ON menu_item_variants;
DROP POLICY IF EXISTS "Admins can manage all menu item variants" ON menu_item_variants;
DROP POLICY IF EXISTS "Admins can insert menu item variants" ON menu_item_variants;
DROP POLICY IF EXISTS "Admins can update menu item variants" ON menu_item_variants;
DROP POLICY IF EXISTS "Admins can delete menu item variants" ON menu_item_variants;
