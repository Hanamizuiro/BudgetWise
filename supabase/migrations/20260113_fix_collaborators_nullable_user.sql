-- ============================================================================
-- Fix: Allow NULL user_id for pending invites
-- This allows the invite code system to create pending entries 
-- before a user accepts the invite
-- ============================================================================

-- Drop the existing constraint and recreate column as nullable
ALTER TABLE restaurant_collaborators ALTER COLUMN user_id DROP NOT NULL;

-- Update the unique constraint to only apply when user_id is not null
-- First, drop the existing unique constraint
ALTER TABLE restaurant_collaborators DROP CONSTRAINT IF EXISTS restaurant_collaborators_dining_spot_id_user_id_key;

-- Add a partial unique constraint that only applies when user_id is not null
-- This prevents duplicate accepted collaborators but allows multiple pending invites
CREATE UNIQUE INDEX IF NOT EXISTS idx_collaborators_unique_user_spot 
ON restaurant_collaborators(dining_spot_id, user_id) 
WHERE user_id IS NOT NULL;

-- Update RLS policies to handle null user_id for pending invites
DROP POLICY IF EXISTS "collaborators_select" ON restaurant_collaborators;
DROP POLICY IF EXISTS "collaborators_insert" ON restaurant_collaborators;
DROP POLICY IF EXISTS "collaborators_update" ON restaurant_collaborators;
DROP POLICY IF EXISTS "collaborators_delete" ON restaurant_collaborators;

-- Select: Users can see their own collaborations + pending invites for spots they own
CREATE POLICY "collaborators_select" ON restaurant_collaborators
    FOR SELECT USING (
        user_id = auth.uid() 
        OR invited_by = auth.uid()
        OR EXISTS (
            SELECT 1 FROM dining_spots 
            WHERE id = restaurant_collaborators.dining_spot_id 
            AND owner_id = auth.uid()
        )
    );

-- Insert: Only spot owners can create invites
CREATE POLICY "collaborators_insert" ON restaurant_collaborators
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM dining_spots 
            WHERE id = dining_spot_id 
            AND owner_id = auth.uid()
        )
    );

-- Update: Owners can update invites, users can accept their own invites
CREATE POLICY "collaborators_update" ON restaurant_collaborators
    FOR UPDATE USING (
        -- Owner can update
        EXISTS (
            SELECT 1 FROM dining_spots 
            WHERE id = restaurant_collaborators.dining_spot_id 
            AND owner_id = auth.uid()
        )
        -- Or user accepting their own invite (setting user_id to their id)
        OR (status = 'pending' AND invite_code IS NOT NULL)
    );

-- Delete: Only owners can remove collaborators
CREATE POLICY "collaborators_delete" ON restaurant_collaborators
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM dining_spots 
            WHERE id = restaurant_collaborators.dining_spot_id 
            AND owner_id = auth.uid()
        )
    );
