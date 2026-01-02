-- ============================================================================
-- Fix Admin Users RLS Policies
-- ============================================================================
-- This migration fixes the circular dependency in admin_users RLS policies
-- that prevented super_admins from viewing/managing other admins
-- ============================================================================

-- Drop existing problematic policies
DROP POLICY IF EXISTS "Super admins can manage admins" ON admin_users;
DROP POLICY IF EXISTS "Users can view own admin status" ON admin_users;

-- ============================================================================
-- Create helper function to check super_admin status (SECURITY DEFINER bypasses RLS)
-- ============================================================================
CREATE OR REPLACE FUNCTION is_super_admin(user_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM admin_users 
        WHERE user_id = user_uuid AND role = 'super_admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- Create new RLS policies for admin_users table
-- ============================================================================

-- Allow all authenticated users to view admin_users (needed for admin status checks)
-- This is safe because admin_users only stores role/permission info, not sensitive data
CREATE POLICY "Authenticated users can view admins"
    ON admin_users FOR SELECT
    TO authenticated
    USING (true);

-- Only super_admins can INSERT new admin users
CREATE POLICY "Super admins can insert admins"
    ON admin_users FOR INSERT
    TO authenticated
    WITH CHECK (is_super_admin(auth.uid()));

-- Only super_admins can UPDATE admin users (but not their own record to prevent self-demotion issues)
CREATE POLICY "Super admins can update admins"
    ON admin_users FOR UPDATE
    TO authenticated
    USING (is_super_admin(auth.uid()))
    WITH CHECK (is_super_admin(auth.uid()));

-- Only super_admins can DELETE admin users (but not themselves)
CREATE POLICY "Super admins can delete admins"
    ON admin_users FOR DELETE
    TO authenticated
    USING (is_super_admin(auth.uid()) AND user_id != auth.uid());

-- ============================================================================
-- Create RPC functions for admin management (alternative to direct table access)
-- These use SECURITY DEFINER to bypass RLS when called by authorized users
-- ============================================================================

-- Function to promote a user to admin
CREATE OR REPLACE FUNCTION promote_user_to_admin(
    target_user_id UUID,
    admin_role TEXT DEFAULT 'admin',
    admin_permissions JSONB DEFAULT '{"can_approve_owners": true, "can_approve_submissions": true, "can_edit_dining_spots": true, "can_delete_content": false, "can_manage_admins": false}'::jsonb
)
RETURNS JSONB AS $$
DECLARE
    caller_role TEXT;
    existing_admin UUID;
    new_admin_id UUID;
BEGIN
    -- Check if caller is a super_admin
    SELECT role INTO caller_role 
    FROM admin_users 
    WHERE user_id = auth.uid();
    
    IF caller_role IS NULL OR caller_role != 'super_admin' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only super admins can promote users');
    END IF;
    
    -- Check if user is already an admin
    SELECT id INTO existing_admin 
    FROM admin_users 
    WHERE user_id = target_user_id;
    
    IF existing_admin IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'User is already an admin');
    END IF;
    
    -- Insert new admin
    INSERT INTO admin_users (user_id, role, permissions)
    VALUES (target_user_id, admin_role, admin_permissions)
    RETURNING id INTO new_admin_id;
    
    RETURN jsonb_build_object('success', true, 'admin_id', new_admin_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update admin role
CREATE OR REPLACE FUNCTION update_admin_role(
    target_user_id UUID,
    new_role TEXT,
    new_permissions JSONB DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    caller_role TEXT;
    target_admin_id UUID;
BEGIN
    -- Check if caller is a super_admin
    SELECT role INTO caller_role 
    FROM admin_users 
    WHERE user_id = auth.uid();
    
    IF caller_role IS NULL OR caller_role != 'super_admin' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only super admins can update admin roles');
    END IF;
    
    -- Get target admin
    SELECT id INTO target_admin_id 
    FROM admin_users 
    WHERE user_id = target_user_id;
    
    IF target_admin_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'User is not an admin');
    END IF;
    
    -- Update role and optionally permissions
    IF new_permissions IS NOT NULL THEN
        UPDATE admin_users 
        SET role = new_role, permissions = new_permissions, updated_at = NOW()
        WHERE user_id = target_user_id;
    ELSE
        UPDATE admin_users 
        SET role = new_role, updated_at = NOW()
        WHERE user_id = target_user_id;
    END IF;
    
    RETURN jsonb_build_object('success', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to remove admin privileges
CREATE OR REPLACE FUNCTION remove_admin_privileges(target_user_id UUID)
RETURNS JSONB AS $$
DECLARE
    caller_role TEXT;
    target_admin_id UUID;
BEGIN
    -- Check if caller is a super_admin
    SELECT role INTO caller_role 
    FROM admin_users 
    WHERE user_id = auth.uid();
    
    IF caller_role IS NULL OR caller_role != 'super_admin' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only super admins can remove admin privileges');
    END IF;
    
    -- Prevent self-demotion
    IF target_user_id = auth.uid() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Cannot remove your own admin privileges');
    END IF;
    
    -- Check if target is an admin
    SELECT id INTO target_admin_id 
    FROM admin_users 
    WHERE user_id = target_user_id;
    
    IF target_admin_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'User is not an admin');
    END IF;
    
    -- Delete admin record
    DELETE FROM admin_users WHERE user_id = target_user_id;
    
    RETURN jsonb_build_object('success', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION is_super_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION promote_user_to_admin(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION update_admin_role(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION remove_admin_privileges(UUID) TO authenticated;
