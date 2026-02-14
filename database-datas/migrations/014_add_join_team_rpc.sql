-- Migration: Add Secure Join Team Function
-- Description: Adds a SECURITY DEFINER function to allow users to join a team using an invite code.
--              This bypasses RLS restrictions that prevent users from seeing pending invites.

CREATE OR REPLACE FUNCTION join_restaurant_team(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER -- Runs with privileges of the creator (postgres), bypassing RLS
SET search_path = public -- Secure search path
AS $$
DECLARE
    v_user_id UUID;
    v_invite_record RECORD;
    v_restaurant_name TEXT;
    v_owner_id UUID;
    v_existing_collaborator UUID;
BEGIN
    -- Get current user ID
    v_user_id := auth.uid();
    
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    -- Clean invite code
    p_invite_code := UPPER(TRIM(p_invite_code));

    -- Find the pending invite
    SELECT 
        rc.id, 
        rc.dining_spot_id, 
        rc.invited_by,
        ds.name as restaurant_name,
        ds.owner_id
    INTO v_invite_record
    FROM restaurant_collaborators rc
    JOIN dining_spots ds ON ds.id = rc.dining_spot_id
    WHERE rc.invite_code = p_invite_code
    AND rc.status = 'pending';

    IF v_invite_record IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired invite code');
    END IF;

    -- Check if user is the owner
    IF v_invite_record.owner_id = v_user_id THEN
        RETURN jsonb_build_object('success', false, 'error', 'You already own this restaurant');
    END IF;

    -- Check if user is already a collaborator
    SELECT id INTO v_existing_collaborator
    FROM restaurant_collaborators
    WHERE dining_spot_id = v_invite_record.dining_spot_id
    AND user_id = v_user_id
    AND status = 'accepted';

    IF v_existing_collaborator IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'You are already a collaborator');
    END IF;

    -- Update the invite
    UPDATE restaurant_collaborators
    SET 
        user_id = v_user_id,
        status = 'accepted',
        accepted_at = NOW(),
        invite_code = NULL -- Clear code so it can't be reused
    WHERE id = v_invite_record.id;

    RETURN jsonb_build_object(
        'success', true, 
        'restaurant_name', v_invite_record.restaurant_name
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
