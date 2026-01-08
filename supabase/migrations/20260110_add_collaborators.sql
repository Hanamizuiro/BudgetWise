-- ============================================================================
-- Simple Collaborator System for Small Stores
-- Allows store owners to invite helpers with equal access
-- No role hierarchy - just owner + collaborators
-- ============================================================================

-- Create collaborators table
CREATE TABLE IF NOT EXISTS restaurant_collaborators (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    invited_by UUID NOT NULL REFERENCES auth.users(id),
    invite_code VARCHAR(8) UNIQUE,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    
    -- Each user can only be collaborator once per restaurant
    UNIQUE(dining_spot_id, user_id)
);

-- Index for quick lookups
CREATE INDEX idx_collaborators_user ON restaurant_collaborators(user_id);
CREATE INDEX idx_collaborators_spot ON restaurant_collaborators(dining_spot_id);
CREATE INDEX idx_collaborators_invite_code ON restaurant_collaborators(invite_code) WHERE invite_code IS NOT NULL;

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Check if user has access to a dining spot (owner or accepted collaborator)
CREATE OR REPLACE FUNCTION has_store_access(spot_id UUID, checking_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        -- Is owner
        SELECT 1 FROM dining_spots 
        WHERE id = spot_id AND owner_id = checking_user_id
    ) OR EXISTS (
        -- Is accepted collaborator
        SELECT 1 FROM restaurant_collaborators
        WHERE dining_spot_id = spot_id 
        AND user_id = checking_user_id 
        AND status = 'accepted'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Generate unique invite code
CREATE OR REPLACE FUNCTION generate_invite_code()
RETURNS VARCHAR(8) AS $$
DECLARE
    chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    code VARCHAR(8) := '';
    i INTEGER;
BEGIN
    FOR i IN 1..8 LOOP
        code := code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    RETURN code;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- RLS Policies
-- ============================================================================

ALTER TABLE restaurant_collaborators ENABLE ROW LEVEL SECURITY;

-- Collaborators can view their own records
CREATE POLICY "Users can view their collaborations"
    ON restaurant_collaborators FOR SELECT
    USING (user_id = auth.uid() OR invited_by = auth.uid());

-- Only owners can invite collaborators
CREATE POLICY "Owners can invite collaborators"
    ON restaurant_collaborators FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM dining_spots 
            WHERE id = dining_spot_id AND owner_id = auth.uid()
        )
    );

-- Owners can update (revoke) and collaborators can accept
CREATE POLICY "Owners and collaborators can update"
    ON restaurant_collaborators FOR UPDATE
    USING (
        invited_by = auth.uid() OR user_id = auth.uid()
    );

-- Only owners can delete collaborators
CREATE POLICY "Owners can remove collaborators"
    ON restaurant_collaborators FOR DELETE
    USING (invited_by = auth.uid());

-- ============================================================================
-- View: My accessible stores (owned + collaborating)
-- ============================================================================

CREATE OR REPLACE VIEW my_accessible_stores AS
SELECT 
    ds.*,
    CASE 
        WHEN ds.owner_id = auth.uid() THEN 'owner'
        ELSE 'collaborator'
    END as access_type
FROM dining_spots ds
WHERE ds.owner_id = auth.uid()
   OR EXISTS (
       SELECT 1 FROM restaurant_collaborators rc
       WHERE rc.dining_spot_id = ds.id
       AND rc.user_id = auth.uid()
       AND rc.status = 'accepted'
   );

-- Grant access to view
GRANT SELECT ON my_accessible_stores TO authenticated;
