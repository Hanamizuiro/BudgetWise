-- =============================================================================
-- Comprehensive RLS Policies Migration
-- 
-- This migration adds missing RLS policies for all tables that need them.
-- Run this in Supabase SQL Editor to fix 42501 RLS policy violation errors.
-- =============================================================================

-- =============================================================================
-- users_profiles - Users can manage their own profile
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own profile" ON users_profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON users_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON users_profiles;

CREATE POLICY "Users can view own profile" ON users_profiles
FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON users_profiles
FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON users_profiles
FOR UPDATE USING (auth.uid() = id);

-- =============================================================================
-- restaurant_owners - Users can manage their own owner record
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own owner record" ON restaurant_owners;
DROP POLICY IF EXISTS "Users can insert own owner record" ON restaurant_owners;
DROP POLICY IF EXISTS "Users can update own owner record" ON restaurant_owners;
DROP POLICY IF EXISTS "Admins can manage all owner records" ON restaurant_owners;

CREATE POLICY "Users can view own owner record" ON restaurant_owners
FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own owner record" ON restaurant_owners
FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own owner record" ON restaurant_owners
FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Admins can manage all owner records" ON restaurant_owners
FOR ALL USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- restaurant_collaborators - Owners can manage collaborators for their spots
-- =============================================================================
DROP POLICY IF EXISTS "View collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Owners can insert collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Owners can update collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Owners can delete collaborators" ON restaurant_collaborators;
DROP POLICY IF EXISTS "Users can manage own collaboration" ON restaurant_collaborators;

-- Anyone can view collaborators for spots they own or collaborate on
CREATE POLICY "View collaborators" ON restaurant_collaborators
FOR SELECT USING (
  auth.uid() IS NOT NULL
  AND (
    -- User is the one who was invited
    user_id = auth.uid()
    -- OR user owns the dining spot
    OR EXISTS (
      SELECT 1 FROM dining_spots ds
      WHERE ds.id = restaurant_collaborators.dining_spot_id
      AND ds.owner_id = auth.uid()
    )
  )
);

-- Owners can invite collaborators
CREATE POLICY "Owners can insert collaborators" ON restaurant_collaborators
FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM dining_spots ds
    WHERE ds.id = restaurant_collaborators.dining_spot_id
    AND ds.owner_id = auth.uid()
  )
);

-- Owners and the collaborator themselves can update
CREATE POLICY "Owners can update collaborators" ON restaurant_collaborators
FOR UPDATE USING (
  auth.uid() IS NOT NULL
  AND (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM dining_spots ds
      WHERE ds.id = restaurant_collaborators.dining_spot_id
      AND ds.owner_id = auth.uid()
    )
  )
);

-- Owners can remove collaborators, collaborators can remove themselves
CREATE POLICY "Owners can delete collaborators" ON restaurant_collaborators
FOR DELETE USING (
  auth.uid() IS NOT NULL
  AND (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM dining_spots ds
      WHERE ds.id = restaurant_collaborators.dining_spot_id
      AND ds.owner_id = auth.uid()
    )
  )
);

-- =============================================================================
-- transaction_items - See 20260204_create_sales_and_audit_tables.sql
-- =============================================================================

-- =============================================================================
-- sales_transactions - See 20260204_create_sales_and_audit_tables.sql
-- =============================================================================

-- =============================================================================
-- reports - Users can create reports, admins can manage all
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own reports" ON reports;
DROP POLICY IF EXISTS "Users can insert reports" ON reports;
DROP POLICY IF EXISTS "Admins can manage reports" ON reports;

CREATE POLICY "Users can view own reports" ON reports
FOR SELECT USING (auth.uid() = reporter_id);

CREATE POLICY "Users can insert reports" ON reports
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage reports" ON reports
FOR ALL USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- support_messages - Users can create support messages, admins can manage
-- =============================================================================
DROP POLICY IF EXISTS "Users can view own messages" ON support_messages;
DROP POLICY IF EXISTS "Users can insert messages" ON support_messages;
DROP POLICY IF EXISTS "Admins can manage messages" ON support_messages;

CREATE POLICY "Users can view own messages" ON support_messages
FOR SELECT USING (
  auth.uid() IS NOT NULL
  AND (user_id = auth.uid() OR user_id IS NULL)
);

CREATE POLICY "Users can insert messages" ON support_messages
FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage messages" ON support_messages
FOR ALL USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- admin_audit_logs - See 20260204_create_sales_and_audit_tables.sql
-- =============================================================================

-- =============================================================================
-- campus_services - Admins can manage, public can read
-- =============================================================================
DROP POLICY IF EXISTS "Admins can insert campus services" ON campus_services;
DROP POLICY IF EXISTS "Admins can update campus services" ON campus_services;
DROP POLICY IF EXISTS "Admins can delete campus services" ON campus_services;

CREATE POLICY "Admins can insert campus services" ON campus_services
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

CREATE POLICY "Admins can update campus services" ON campus_services
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

CREATE POLICY "Admins can delete campus services" ON campus_services
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- service_items - Admins can manage, public can read
-- =============================================================================
DROP POLICY IF EXISTS "Admins can insert service items" ON service_items;
DROP POLICY IF EXISTS "Admins can update service items" ON service_items;
DROP POLICY IF EXISTS "Admins can delete service items" ON service_items;

CREATE POLICY "Admins can insert service items" ON service_items
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

CREATE POLICY "Admins can update service items" ON service_items
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

CREATE POLICY "Admins can delete service items" ON service_items
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- menu_item_price_history - Owners can insert price history for their items
-- =============================================================================
DROP POLICY IF EXISTS "Anyone can view price history" ON menu_item_price_history;
DROP POLICY IF EXISTS "Owners can insert price history" ON menu_item_price_history;

CREATE POLICY "Anyone can view price history" ON menu_item_price_history
FOR SELECT USING (true);

CREATE POLICY "Owners can insert price history" ON menu_item_price_history
FOR INSERT WITH CHECK (
  auth.uid() IS NOT NULL
  AND (
    EXISTS (
      SELECT 1 FROM menu_items mi
      JOIN dining_spots ds ON ds.id = mi.dining_spot_id
      WHERE mi.id = menu_item_price_history.menu_item_id
      AND ds.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM menu_items mi
      JOIN restaurant_collaborators rc ON rc.dining_spot_id = mi.dining_spot_id
      WHERE mi.id = menu_item_price_history.menu_item_id
      AND rc.user_id = auth.uid()
      AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1 FROM admin_users WHERE user_id = auth.uid()
    )
  )
);

-- =============================================================================
-- dining_spots - Add missing INSERT and DELETE policies
-- =============================================================================
DROP POLICY IF EXISTS "Admins can insert dining spots" ON dining_spots;
DROP POLICY IF EXISTS "Admins can delete dining spots" ON dining_spots;

CREATE POLICY "Admins can insert dining spots" ON dining_spots
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

CREATE POLICY "Admins can delete dining spots" ON dining_spots
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- reviews - Add missing DELETE policy
-- =============================================================================
DROP POLICY IF EXISTS "Users can delete own reviews" ON reviews;
DROP POLICY IF EXISTS "Admins can delete any review" ON reviews;

CREATE POLICY "Users can delete own reviews" ON reviews
FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Admins can delete any review" ON reviews
FOR DELETE USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);
