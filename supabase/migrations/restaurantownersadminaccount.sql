-- Restaurant Owners and Submissions System
-- This migration adds support for restaurant owners to submit and manage their dining spots

-- ============================================================================
-- 1. Restaurant Owners Table
-- ============================================================================
CREATE TABLE IF NOT EXISTS restaurant_owners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    business_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    business_permit_url TEXT, -- URL to uploaded business permit document
    valid_id_url TEXT, -- URL to uploaded valid ID
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
    verified_at TIMESTAMP WITH TIME ZONE,
    verified_by UUID REFERENCES auth.users(id),
    rejection_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

-- Index for quick lookup
CREATE INDEX IF NOT EXISTS idx_restaurant_owners_user_id ON restaurant_owners(user_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_owners_status ON restaurant_owners(verification_status);

-- ============================================================================
-- 2. Restaurant Submissions Table (pending dining spots)
-- ============================================================================
CREATE TABLE IF NOT EXISTS restaurant_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES restaurant_owners(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    address TEXT NOT NULL,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    price_range INTEGER NOT NULL CHECK (price_range BETWEEN 1 AND 4),
    food_category TEXT,
    image_url TEXT,
    logo_image TEXT,
    phone TEXT,
    website TEXT,
    foodpanda_url TEXT,
    hours TEXT,
    submission_status TEXT NOT NULL DEFAULT 'pending' CHECK (submission_status IN ('pending', 'approved', 'rejected', 'changes_requested')),
    reviewed_at TIMESTAMP WITH TIME ZONE,
    reviewed_by UUID REFERENCES auth.users(id),
    admin_notes TEXT,
    rejection_reason TEXT,
    dining_spot_id UUID REFERENCES dining_spots(id), -- Link to approved spot
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_restaurant_submissions_owner ON restaurant_submissions(owner_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_submissions_status ON restaurant_submissions(submission_status);
CREATE INDEX IF NOT EXISTS idx_restaurant_submissions_spot ON restaurant_submissions(dining_spot_id);

-- ============================================================================
-- 3. Link existing dining_spots to owners
-- ============================================================================
ALTER TABLE dining_spots ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES restaurant_owners(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_dining_spots_owner ON dining_spots(owner_id);

-- ============================================================================
-- 4. Menu Categories Table (for restaurant menus)
-- ============================================================================
CREATE TABLE IF NOT EXISTS menu_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    display_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_categories_spot ON menu_categories(dining_spot_id);
CREATE INDEX IF NOT EXISTS idx_menu_categories_order ON menu_categories(dining_spot_id, display_order);

-- ============================================================================
-- 5. Menu Items Table (items within categories)
-- ============================================================================
CREATE TABLE IF NOT EXISTS menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    image_url TEXT,
    is_available BOOLEAN DEFAULT TRUE,
    is_popular BOOLEAN DEFAULT FALSE,
    allergens TEXT[], -- Array of allergen strings
    dietary_tags TEXT[], -- vegetarian, vegan, gluten-free, etc.
    spice_level INTEGER CHECK (spice_level BETWEEN 0 AND 5),
    serving_size TEXT,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_spot ON menu_items(dining_spot_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_popular ON menu_items(dining_spot_id, is_popular) WHERE is_popular = TRUE;

-- ============================================================================
-- 6. Admin Users Table (for admin dashboard access)
-- ============================================================================
CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'moderator' CHECK (role IN ('super_admin', 'admin', 'moderator')),
    permissions JSONB DEFAULT '{"can_approve_owners": true, "can_approve_submissions": true, "can_edit_dining_spots": true, "can_delete_content": false}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_admin_users_user ON admin_users(user_id);

-- ============================================================================
-- 7. Audit Log Table (track all admin actions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS admin_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id UUID NOT NULL REFERENCES admin_users(id),
    action_type TEXT NOT NULL, -- approve_owner, reject_owner, approve_submission, etc.
    target_type TEXT NOT NULL, -- restaurant_owner, restaurant_submission, dining_spot, etc.
    target_id UUID NOT NULL,
    old_values JSONB,
    new_values JSONB,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_admin ON admin_audit_log(admin_user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_target ON admin_audit_log(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON admin_audit_log(created_at DESC);

-- ============================================================================
-- 8. Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS
ALTER TABLE restaurant_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Restaurant Owners: Users can view/edit their own owner profile
CREATE POLICY "Users can view own owner profile"
    ON restaurant_owners FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own owner profile"
    ON restaurant_owners FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own owner profile"
    ON restaurant_owners FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Admins can view/edit all owner profiles
CREATE POLICY "Admins can view all owner profiles"
    ON restaurant_owners FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can update all owner profiles"
    ON restaurant_owners FOR UPDATE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Restaurant Submissions: Owners can view/edit their own submissions
CREATE POLICY "Owners can view own submissions"
    ON restaurant_submissions FOR SELECT
    USING (
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
    );

CREATE POLICY "Owners can insert own submissions"
    ON restaurant_submissions FOR INSERT
    WITH CHECK (
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
    );

CREATE POLICY "Owners can update own submissions"
    ON restaurant_submissions FOR UPDATE
    USING (
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
    );

-- Admins can view/edit all submissions
CREATE POLICY "Admins can view all submissions"
    ON restaurant_submissions FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins can update all submissions"
    ON restaurant_submissions FOR UPDATE
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Menu Categories: Owners can manage menus for their approved restaurants
CREATE POLICY "Owners can view own menus"
    ON menu_categories FOR SELECT
    USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots 
            WHERE owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
        )
    );

CREATE POLICY "Owners can manage own menus"
    ON menu_categories FOR ALL
    USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots 
            WHERE owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
        )
    );

-- Public can view active menus
CREATE POLICY "Public can view active menus"
    ON menu_categories FOR SELECT
    USING (is_active = TRUE);

-- Menu Items: Same as sections
CREATE POLICY "Owners can view own menu items"
    ON menu_items FOR SELECT
    USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots 
            WHERE owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
        )
    );

CREATE POLICY "Owners can manage own menu items"
    ON menu_items FOR ALL
    USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots 
            WHERE owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
        )
    );

-- Public can view available menu items
CREATE POLICY "Public can view available menu items"
    ON menu_items FOR SELECT
    USING (is_available = TRUE);

-- Admin Users: Only super admins can manage admin users
CREATE POLICY "Super admins can manage admins"
    ON admin_users FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM admin_users 
            WHERE user_id = auth.uid() AND role = 'super_admin'
        )
    );

-- Users can view their own admin status
CREATE POLICY "Users can view own admin status"
    ON admin_users FOR SELECT
    USING (user_id = auth.uid());

-- Audit Log: Admins can view audit logs
CREATE POLICY "Admins can view audit logs"
    ON admin_audit_log FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

CREATE POLICY "System can insert audit logs"
    ON admin_audit_log FOR INSERT
    WITH CHECK (TRUE);

-- ============================================================================
-- 9. Helper Functions
-- ============================================================================

-- Function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin(user_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (SELECT 1 FROM admin_users WHERE user_id = user_uuid);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user is restaurant owner
CREATE OR REPLACE FUNCTION is_restaurant_owner(user_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM restaurant_owners 
        WHERE user_id = user_uuid AND verification_status = 'approved'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to approve restaurant owner
CREATE OR REPLACE FUNCTION approve_restaurant_owner(
    owner_uuid UUID,
    admin_uuid UUID
)
RETURNS VOID AS $$
BEGIN
    -- Check if caller is admin
    IF NOT is_admin(admin_uuid) THEN
        RAISE EXCEPTION 'Only admins can approve restaurant owners';
    END IF;
    
    -- Update owner status
    UPDATE restaurant_owners
    SET 
        verification_status = 'approved',
        verified_at = NOW(),
        verified_by = admin_uuid,
        updated_at = NOW()
    WHERE id = owner_uuid;
    
    -- Log action
    INSERT INTO admin_audit_log (admin_user_id, action_type, target_type, target_id, notes)
    SELECT 
        admin_users.id,
        'approve_owner',
        'restaurant_owner',
        owner_uuid,
        'Owner approved'
    FROM admin_users WHERE user_id = admin_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to approve restaurant submission and create dining spot
CREATE OR REPLACE FUNCTION approve_restaurant_submission(
    submission_uuid UUID,
    admin_uuid UUID
)
RETURNS UUID AS $$
DECLARE
    new_spot_id UUID;
    submission_record RECORD;
BEGIN
    -- Check if caller is admin
    IF NOT is_admin(admin_uuid) THEN
        RAISE EXCEPTION 'Only admins can approve restaurant submissions';
    END IF;
    
    -- Get submission details
    SELECT * INTO submission_record
    FROM restaurant_submissions
    WHERE id = submission_uuid;
    
    -- Create dining spot
    INSERT INTO dining_spots (
        name, description, address, latitude, longitude,
        price_range, food_category, image_url, logo_image,
        phone, website, foodpanda_url, hours, owner_id
    )
    SELECT 
        rs.name, rs.description, rs.address, rs.latitude, rs.longitude,
        rs.price_range, rs.food_category, rs.image_url, rs.logo_image,
        rs.phone, rs.website, rs.foodpanda_url, rs.hours, rs.owner_id
    FROM restaurant_submissions rs
    WHERE rs.id = submission_uuid
    RETURNING id INTO new_spot_id;
    
    -- Update submission status
    UPDATE restaurant_submissions
    SET 
        submission_status = 'approved',
        reviewed_at = NOW(),
        reviewed_by = admin_uuid,
        dining_spot_id = new_spot_id,
        updated_at = NOW()
    WHERE id = submission_uuid;
    
    -- Log action
    INSERT INTO admin_audit_log (admin_user_id, action_type, target_type, target_id, notes)
    SELECT 
        admin_users.id,
        'approve_submission',
        'restaurant_submission',
        submission_uuid,
        'Submission approved and dining spot created: ' || new_spot_id
    FROM admin_users WHERE user_id = admin_uuid;
    
    RETURN new_spot_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 10. Triggers for updated_at
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_restaurant_owners_updated_at ON restaurant_owners;
CREATE TRIGGER update_restaurant_owners_updated_at BEFORE UPDATE ON restaurant_owners
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_restaurant_submissions_updated_at ON restaurant_submissions;
CREATE TRIGGER update_restaurant_submissions_updated_at BEFORE UPDATE ON restaurant_submissions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_menu_categories_updated_at ON menu_categories;
CREATE TRIGGER update_menu_categories_updated_at BEFORE UPDATE ON menu_categories
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_menu_items_updated_at ON menu_items;
CREATE TRIGGER update_menu_items_updated_at BEFORE UPDATE ON menu_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_admin_users_updated_at ON admin_users;
CREATE TRIGGER update_admin_users_updated_at BEFORE UPDATE ON admin_users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 11. Initial Data - Create First Super Admin (CHANGE THIS EMAIL!)
-- ============================================================================

-- IMPORTANT: Replace this email with your actual admin email
-- You'll need to sign up with this email first, then run this migration
-- INSERT INTO admin_users (user_id, role, permissions)
-- SELECT 
--     id,
--     'super_admin',
--     '{"can_approve_owners": true, "can_approve_submissions": true, "can_edit_dining_spots": true, "can_delete_content": true, "can_manage_admins": true}'::jsonb
-- FROM auth.users
-- WHERE email = 'your-admin-email@example.com';

COMMENT ON TABLE restaurant_owners IS 'Restaurant owners who can submit and manage their dining spots';
COMMENT ON TABLE restaurant_submissions IS 'Pending restaurant submissions awaiting admin approval';
COMMENT ON TABLE menu_categories IS 'Menu categories (e.g., Appetizers, Main Course, Desserts)';
COMMENT ON TABLE menu_items IS 'Individual menu items within categories';
COMMENT ON TABLE admin_users IS 'Admin users with access to moderation dashboard';
COMMENT ON TABLE admin_audit_log IS 'Audit trail of all admin actions';
