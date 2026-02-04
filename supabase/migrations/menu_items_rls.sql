-- =============================================================================
-- Menu Items RLS Policies for INSERT, UPDATE, DELETE
-- 
-- This migration adds missing RLS policies for menu_items table.
-- Owners and collaborators can manage menu items for their restaurants.
-- Admins can manage all menu items.
-- =============================================================================

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Allow owners to insert menu items" ON menu_items;
DROP POLICY IF EXISTS "Allow owners to update menu items" ON menu_items;
DROP POLICY IF EXISTS "Allow owners to delete menu items" ON menu_items;
DROP POLICY IF EXISTS "Allow admins to manage menu items" ON menu_items;

-- =============================================================================
-- INSERT Policy: Restaurant owners and collaborators can add menu items
-- =============================================================================
CREATE POLICY "Allow owners to insert menu items" ON menu_items
FOR INSERT WITH CHECK (
  -- User is authenticated
  auth.uid() IS NOT NULL
  AND (
    -- User is the owner of the dining spot
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_items.dining_spot_id 
      AND ds.owner_id = auth.uid()
    )
    -- OR user is a collaborator with accepted status
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_items.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    -- OR user is an admin
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = auth.uid()
    )
  )
);

-- =============================================================================
-- UPDATE Policy: Restaurant owners and collaborators can update menu items
-- =============================================================================
CREATE POLICY "Allow owners to update menu items" ON menu_items
FOR UPDATE USING (
  -- User is authenticated
  auth.uid() IS NOT NULL
  AND (
    -- User is the owner of the dining spot
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_items.dining_spot_id 
      AND ds.owner_id = auth.uid()
    )
    -- OR user is a collaborator with accepted status
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_items.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    -- OR user is an admin
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = auth.uid()
    )
  )
);

-- =============================================================================
-- DELETE Policy: Restaurant owners and collaborators can delete menu items
-- =============================================================================
CREATE POLICY "Allow owners to delete menu items" ON menu_items
FOR DELETE USING (
  -- User is authenticated
  auth.uid() IS NOT NULL
  AND (
    -- User is the owner of the dining spot
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_items.dining_spot_id 
      AND ds.owner_id = auth.uid()
    )
    -- OR user is a collaborator with accepted status
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_items.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    -- OR user is an admin
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = auth.uid()
    )
  )
);

-- =============================================================================
-- Also add policies for menu_sections if missing
-- =============================================================================

DROP POLICY IF EXISTS "Allow owners to insert menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Allow owners to update menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Allow owners to delete menu sections" ON menu_sections;

CREATE POLICY "Allow owners to insert menu sections" ON menu_sections
FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_sections.dining_spot_id 
      AND ds.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_sections.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = auth.uid()
    )
  )
);

CREATE POLICY "Allow owners to update menu sections" ON menu_sections
FOR UPDATE USING (
  auth.uid() IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_sections.dining_spot_id 
      AND ds.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_sections.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = auth.uid()
    )
  )
);

CREATE POLICY "Allow owners to delete menu sections" ON menu_sections
FOR DELETE USING (
  auth.uid() IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_sections.dining_spot_id 
      AND ds.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_sections.dining_spot_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = auth.uid()
    )
  )
);

-- =============================================================================
-- Add policies for menu_item_variants if the table exists
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'menu_item_variants') THEN
    -- Drop existing policies
    DROP POLICY IF EXISTS "Allow public read access" ON menu_item_variants;
    DROP POLICY IF EXISTS "Allow owners to manage variants" ON menu_item_variants;
    
    -- Create read policy
    CREATE POLICY "Allow public read access" ON menu_item_variants
    FOR SELECT USING (true);
    
    -- Create write policy (INSERT, UPDATE, DELETE)
    CREATE POLICY "Allow owners to manage variants" ON menu_item_variants
    FOR ALL USING (
      auth.uid() IS NOT NULL
      AND (
        EXISTS (
          SELECT 1 FROM menu_items mi
          JOIN dining_spots ds ON ds.id = mi.dining_spot_id
          WHERE mi.id = menu_item_variants.menu_item_id 
          AND ds.owner_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM menu_items mi
          JOIN restaurant_collaborators rc ON rc.dining_spot_id = mi.dining_spot_id
          WHERE mi.id = menu_item_variants.menu_item_id
          AND rc.user_id = auth.uid()
          AND rc.status = 'accepted'
        )
        OR EXISTS (
          SELECT 1 FROM admin_users au
          WHERE au.user_id = auth.uid()
        )
      )
    );
  END IF;
END $$;
