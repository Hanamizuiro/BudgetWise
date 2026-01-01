-- Fix RLS policies for dining_spots to allow admin deletion
-- This ensures admins can delete dining spots from the admin panel

-- First, ensure RLS is enabled on dining_spots (it may already be enabled in Supabase)
ALTER TABLE dining_spots ENABLE ROW LEVEL SECURITY;

-- Drop existing admin policies if they exist
DROP POLICY IF EXISTS "Admins can view all dining spots" ON dining_spots;
DROP POLICY IF EXISTS "Admins can insert dining spots" ON dining_spots;
DROP POLICY IF EXISTS "Admins can update dining spots" ON dining_spots;
DROP POLICY IF EXISTS "Admins can delete dining spots" ON dining_spots;

-- Allow everyone to view dining spots (public data)
DROP POLICY IF EXISTS "Anyone can view visible dining spots" ON dining_spots;
CREATE POLICY "Anyone can view visible dining spots" ON dining_spots
    FOR SELECT USING (
        is_visible = true 
        OR 
        -- Owners can see their own spots even if hidden
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
        OR
        -- Admins can see all
        EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
    );

-- Admins can do everything on dining_spots
CREATE POLICY "Admins can insert dining spots" ON dining_spots
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
    );

CREATE POLICY "Admins can update dining spots" ON dining_spots
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
    );

CREATE POLICY "Admins can delete dining spots" ON dining_spots
    FOR DELETE USING (
        EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
    );

-- Owners can update their own dining spots (for visibility toggle, etc.)
DROP POLICY IF EXISTS "Owners can update own dining spots" ON dining_spots;
CREATE POLICY "Owners can update own dining spots" ON dining_spots
    FOR UPDATE USING (
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
    );

-- Add comment
COMMENT ON POLICY "Admins can delete dining spots" ON dining_spots IS 
'Allow admins to delete dining spots from the admin panel.';
