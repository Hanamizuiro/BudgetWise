-- Fix RLS policies for dining_spots
-- ISSUE: owner_id in dining_spots is auth.users.id, NOT restaurant_owners.id
-- The previous policy incorrectly looked up restaurant_owners.id

-- Drop and recreate the select policy with correct owner check
DROP POLICY IF EXISTS "Anyone can view visible dining spots" ON dining_spots;
CREATE POLICY "Anyone can view visible dining spots" ON dining_spots
    FOR SELECT USING (
        is_visible = true 
        OR 
        -- Owners can see their own spots even if hidden
        -- owner_id IS the user's auth.uid() directly
        owner_id = auth.uid()
        OR
        -- Admins can see all
        EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
    );

-- Fix the owner update policy as well
DROP POLICY IF EXISTS "Owners can update own dining spots" ON dining_spots;
CREATE POLICY "Owners can update own dining spots" ON dining_spots
    FOR UPDATE USING (
        -- owner_id IS the user's auth.uid() directly
        owner_id = auth.uid()
        OR
        -- Admins can update any
        EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
    );

-- Add comment
COMMENT ON TABLE dining_spots IS 
'dining_spots.owner_id references auth.users(id) directly, not restaurant_owners.id';
