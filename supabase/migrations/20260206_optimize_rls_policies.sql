-- =============================================================================
-- RLS Policy Performance Optimization Migration
-- 
-- This migration updates all RLS policies to use the optimized (select auth.uid())
-- pattern instead of directly calling auth.uid(). This ensures the function is
-- called once and cached, rather than being called for every row in the table.
-- 
-- Reference: https://supabase.com/docs/guides/database/postgres/row-level-security#rls-performance-recommendations
-- Impact: 5-10x faster RLS queries on large tables
-- =============================================================================

-- =============================================================================
-- users_profiles - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own profile" ON users_profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON users_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON users_profiles;

CREATE POLICY "Users can view own profile" ON users_profiles
FOR SELECT USING ((select auth.uid()) = id);

CREATE POLICY "Users can insert own profile" ON users_profiles
FOR INSERT WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users can update own profile" ON users_profiles
FOR UPDATE USING ((select auth.uid()) = id);

-- =============================================================================
-- restaurant_owners - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own owner record" ON restaurant_owners;
DROP POLICY IF EXISTS "Users can insert own owner record" ON restaurant_owners;
DROP POLICY IF EXISTS "Users can update own owner record" ON restaurant_owners;
DROP POLICY IF EXISTS "Admins can manage all owner records" ON restaurant_owners;

CREATE POLICY "Users can view own owner record" ON restaurant_owners
FOR SELECT USING ((select auth.uid()) = user_id);

CREATE POLICY "Users can insert own owner record" ON restaurant_owners
FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can update own owner record" ON restaurant_owners
FOR UPDATE USING ((select auth.uid()) = user_id);

CREATE POLICY "Admins can manage all owner records" ON restaurant_owners
FOR ALL USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- restaurant_collaborators - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "View collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Owners can insert collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Owners can update collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Owners can delete collaborators" ON restaurant_collaborators;

CREATE POLICY "View collaborators" ON restaurant_collaborators
FOR SELECT USING (
  (select auth.uid()) IS NOT NULL
  AND (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM dining_spots ds
      WHERE ds.id = restaurant_collaborators.dining_spot_id
      AND ds.owner_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Owners can insert collaborators" ON restaurant_collaborators
FOR INSERT WITH CHECK (
  (select auth.uid()) IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM dining_spots ds
    WHERE ds.id = restaurant_collaborators.dining_spot_id
    AND ds.owner_id = (select auth.uid())
  )
);

CREATE POLICY "Owners can update collaborators" ON restaurant_collaborators
FOR UPDATE USING (
  (select auth.uid()) IS NOT NULL
  AND (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM dining_spots ds
      WHERE ds.id = restaurant_collaborators.dining_spot_id
      AND ds.owner_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Owners can delete collaborators" ON restaurant_collaborators
FOR DELETE USING (
  (select auth.uid()) IS NOT NULL
  AND (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM dining_spots ds
      WHERE ds.id = restaurant_collaborators.dining_spot_id
      AND ds.owner_id = (select auth.uid())
    )
  )
);

-- =============================================================================
-- reports - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own reports" ON reports;
DROP POLICY IF EXISTS "Users can insert reports" ON reports;
DROP POLICY IF EXISTS "Admins can manage reports" ON reports;

CREATE POLICY "Users can view own reports" ON reports
FOR SELECT USING ((select auth.uid()) = reporter_id);

CREATE POLICY "Users can insert reports" ON reports
FOR INSERT WITH CHECK ((select auth.uid()) IS NOT NULL);

CREATE POLICY "Admins can manage reports" ON reports
FOR ALL USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- support_messages - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own messages" ON support_messages;
DROP POLICY IF EXISTS "Users can insert messages" ON support_messages;
DROP POLICY IF EXISTS "Admins can manage messages" ON support_messages;

CREATE POLICY "Users can view own messages" ON support_messages
FOR SELECT USING (
  (select auth.uid()) IS NOT NULL
  AND (user_id = (select auth.uid()) OR user_id IS NULL)
);

CREATE POLICY "Users can insert messages" ON support_messages
FOR INSERT WITH CHECK ((select auth.uid()) IS NOT NULL);

CREATE POLICY "Admins can manage messages" ON support_messages
FOR ALL USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- campus_services - Optimized admin policies
-- =============================================================================
DROP POLICY IF EXISTS "Admins can insert campus services" ON campus_services;
DROP POLICY IF EXISTS "Admins can update campus services" ON campus_services;
DROP POLICY IF EXISTS "Admins can delete campus services" ON campus_services;

CREATE POLICY "Admins can insert campus services" ON campus_services
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

CREATE POLICY "Admins can update campus services" ON campus_services
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

CREATE POLICY "Admins can delete campus services" ON campus_services
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- service_items - Optimized admin policies
-- =============================================================================
DROP POLICY IF EXISTS "Admins can insert service items" ON service_items;
DROP POLICY IF EXISTS "Admins can update service items" ON service_items;
DROP POLICY IF EXISTS "Admins can delete service items" ON service_items;

CREATE POLICY "Admins can insert service items" ON service_items
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

CREATE POLICY "Admins can update service items" ON service_items
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

CREATE POLICY "Admins can delete service items" ON service_items
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- menu_item_price_history - Optimized policies
-- =============================================================================
DROP POLICY IF EXISTS "Anyone can view price history" ON menu_item_price_history;
DROP POLICY IF EXISTS "Owners can insert price history" ON menu_item_price_history;

CREATE POLICY "Anyone can view price history" ON menu_item_price_history
FOR SELECT USING (true);

CREATE POLICY "Owners can insert price history" ON menu_item_price_history
FOR INSERT WITH CHECK (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM menu_items mi
      JOIN dining_spots ds ON ds.id = mi.dining_spot_id
      WHERE mi.id = menu_item_price_history.menu_item_id
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM menu_items mi
      JOIN restaurant_collaborators rc ON rc.dining_spot_id = mi.dining_spot_id
      WHERE mi.id = menu_item_price_history.menu_item_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users WHERE user_id = (select auth.uid())
    )
  )
);

-- =============================================================================
-- dining_spots - Optimized admin policies
-- =============================================================================
DROP POLICY IF EXISTS "Admins can insert dining spots" ON dining_spots;
DROP POLICY IF EXISTS "Admins can delete dining spots" ON dining_spots;

CREATE POLICY "Admins can insert dining spots" ON dining_spots
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

CREATE POLICY "Admins can delete dining spots" ON dining_spots
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- reviews - Optimized user and admin policies
-- =============================================================================
DROP POLICY IF EXISTS "Users can delete own reviews" ON reviews;
DROP POLICY IF EXISTS "Admins can delete any review" ON reviews;

CREATE POLICY "Users can delete own reviews" ON reviews
FOR DELETE USING ((select auth.uid()) = user_id);

CREATE POLICY "Admins can delete any review" ON reviews
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = (select auth.uid()))
);

-- =============================================================================
-- menu_items - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "Allow owners to insert menu items" ON menu_items;
DROP POLICY IF EXISTS "Allow owners to update menu items" ON menu_items;
DROP POLICY IF EXISTS "Allow owners to delete menu items" ON menu_items;

CREATE POLICY "Allow owners to insert menu items" ON menu_items
FOR INSERT WITH CHECK (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_items.dining_spot_id 
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_items.dining_spot_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Allow owners to update menu items" ON menu_items
FOR UPDATE USING (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_items.dining_spot_id 
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_items.dining_spot_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Allow owners to delete menu items" ON menu_items
FOR DELETE USING (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_items.dining_spot_id 
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_items.dining_spot_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = (select auth.uid())
    )
  )
);

-- =============================================================================
-- menu_sections - Optimized RLS policies
-- =============================================================================
DROP POLICY IF EXISTS "Allow owners to insert menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Allow owners to update menu sections" ON menu_sections;
DROP POLICY IF EXISTS "Allow owners to delete menu sections" ON menu_sections;

CREATE POLICY "Allow owners to insert menu sections" ON menu_sections
FOR INSERT WITH CHECK (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_sections.dining_spot_id 
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_sections.dining_spot_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Allow owners to update menu sections" ON menu_sections
FOR UPDATE USING (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_sections.dining_spot_id 
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_sections.dining_spot_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = (select auth.uid())
    )
  )
);

CREATE POLICY "Allow owners to delete menu sections" ON menu_sections
FOR DELETE USING (
  (select auth.uid()) IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM dining_spots ds 
      WHERE ds.id = menu_sections.dining_spot_id 
      AND ds.owner_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM restaurant_collaborators rc
      WHERE rc.dining_spot_id = menu_sections.dining_spot_id
      AND rc.user_id = (select auth.uid())
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.user_id = (select auth.uid())
    )
  )
);
