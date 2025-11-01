-- ============================================================================
-- FIX: Infinite Recursion in RLS Policies
-- The issue: Policies reference admin_users which has its own policies causing recursion
-- Solution: Simplify policies and remove circular dependencies
-- ============================================================================

-- Drop all existing problematic policies
DROP POLICY IF EXISTS "Owners can view own menus" ON menu_sections;
DROP POLICY IF EXISTS "Owners can manage own menus" ON menu_sections;
DROP POLICY IF EXISTS "Public can view active menus" ON menu_sections;
DROP POLICY IF EXISTS "Admins can view all owner profiles" ON restaurant_owners;
DROP POLICY IF EXISTS "Admins can update all owner profiles" ON restaurant_owners;
DROP POLICY IF EXISTS "Admins can view all submissions" ON restaurant_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON restaurant_submissions;
DROP POLICY IF EXISTS "Admins can view audit logs" ON admin_audit_log;

-- Drop menu_items policies that reference admin
DROP POLICY IF EXISTS "Owners can view own menu items" ON menu_items;
DROP POLICY IF EXISTS "Owners can manage own menu items" ON menu_items;
DROP POLICY IF EXISTS "Public can view available menu items" ON menu_items;

-- ============================================================================
-- SIMPLIFY: Make menus publicly readable for now
-- ============================================================================

-- Menu Sections: Public can read all, owners can manage their own
CREATE POLICY "Anyone can view menu sections"
    ON menu_sections FOR SELECT
    USING (TRUE);

CREATE POLICY "Owners can insert their menu sections"
    ON menu_sections FOR INSERT
    WITH CHECK (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can update their menu sections"
    ON menu_sections FOR UPDATE
    USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can delete their menu sections"
    ON menu_sections FOR DELETE
    USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

-- Menu Items: Public can read all, owners can manage their own
CREATE POLICY "Anyone can view menu items"
    ON menu_items FOR SELECT
    USING (TRUE);

CREATE POLICY "Owners can insert their menu items"
    ON menu_items FOR INSERT
    WITH CHECK (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can update their menu items"
    ON menu_items FOR UPDATE
    USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can delete their menu items"
    ON menu_items FOR DELETE
    USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

-- ============================================================================
-- FIX: Admin Users - Remove circular dependency
-- ============================================================================

-- Simplify admin_users policies - don't reference themselves!
DROP POLICY IF EXISTS "Super admins can manage admins" ON admin_users;
DROP POLICY IF EXISTS "Users can view own admin status" ON admin_users;

CREATE POLICY "Users can view own admin record"
    ON admin_users FOR SELECT
    USING (user_id = auth.uid());

-- Only allow INSERT through service role (no RLS for insert)
CREATE POLICY "Service role can manage admins"
    ON admin_users FOR ALL
    USING (auth.jwt()->>'role' = 'service_role');

-- ============================================================================
-- FIX: Restaurant Owners - Simplify admin access
-- ============================================================================

DROP POLICY IF EXISTS "Admins can view all owner profiles" ON restaurant_owners;
DROP POLICY IF EXISTS "Admins can update all owner profiles" ON restaurant_owners;

-- Users manage their own profiles
-- (Keep existing user policies)

-- For admin access, use service role or direct SQL queries
-- RLS won't block admin dashboard queries if you use service role key

-- ============================================================================
-- FIX: Restaurant Submissions - Simplify
-- ============================================================================

DROP POLICY IF EXISTS "Admins can view all submissions" ON restaurant_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON restaurant_submissions;

-- (Keep existing owner policies)
-- For admin dashboard, use service role key to bypass RLS

-- ============================================================================
-- FIX: Audit Log - Simplify
-- ============================================================================

DROP POLICY IF EXISTS "Admins can view audit logs" ON admin_audit_log;

CREATE POLICY "Service role can access audit logs"
    ON admin_audit_log FOR ALL
    USING (auth.jwt()->>'role' = 'service_role');

-- ============================================================================
-- UPDATE: Helper functions to NOT use RLS-protected tables
-- ============================================================================

-- Updated is_admin function - direct check without triggering RLS
CREATE OR REPLACE FUNCTION is_admin(user_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
    is_admin_user BOOLEAN;
BEGIN
    -- Direct query, bypassing RLS
    SELECT EXISTS (
        SELECT 1 FROM admin_users 
        WHERE user_id = user_uuid
    ) INTO is_admin_user;
    
    RETURN COALESCE(is_admin_user, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION is_admin TO authenticated;
GRANT EXECUTE ON FUNCTION is_admin TO anon;

-- ============================================================================
-- VERIFICATION QUERY
-- ============================================================================

-- Run this to verify policies are working:
-- SELECT schemaname, tablename, policyname 
-- FROM pg_policies 
-- WHERE tablename IN ('menu_sections', 'menu_items', 'admin_users')
-- ORDER BY tablename, policyname;

COMMENT ON POLICY "Anyone can view menu sections" ON menu_sections IS 'Public read access - no recursion risk';
COMMENT ON POLICY "Anyone can view menu items" ON menu_items IS 'Public read access - no recursion risk';
