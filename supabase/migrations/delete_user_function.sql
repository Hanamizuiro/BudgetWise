-- Function to allow users to delete their own account
-- This function must be run as a database migration

CREATE OR REPLACE FUNCTION delete_user()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid;
BEGIN
  -- Get the current authenticated user's ID
  current_user_id := auth.uid();
  
  -- Check if user is authenticated
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Delete user data in order (respecting foreign key constraints)
  
  -- Delete user preferences
  DELETE FROM user_preferences WHERE user_id = current_user_id;
  
  -- Delete favorites
  DELETE FROM favorites WHERE user_id = current_user_id;
  
  -- Delete reviews
  DELETE FROM reviews WHERE user_id = current_user_id;
  
  -- Delete user profile
  DELETE FROM users_profiles WHERE id = current_user_id;
  
  -- Check if user is a restaurant owner
  DELETE FROM restaurant_owners WHERE user_id = current_user_id;
  
  -- Check if user is an admin
  DELETE FROM admin_users WHERE user_id = current_user_id;
  
  -- Finally, delete the auth user
  -- Note: This requires the auth.users table to be accessible
  -- In Supabase, this is handled by the auth system
  DELETE FROM auth.users WHERE id = current_user_id;
  
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION delete_user() TO authenticated;

-- Add comment
COMMENT ON FUNCTION delete_user() IS 'Allows authenticated users to delete their own account and all associated data';
