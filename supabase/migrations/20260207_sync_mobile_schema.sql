-- Migration to sync missing mobile components and optimize review fetching
-- Created: 2026-02-07

-- 1. Document/Restore delete_user RPC
-- This RPC safely deletes all user-related data across multiple tables
CREATE OR REPLACE FUNCTION public.delete_user()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  -- Note: This is handled by the auth system in Supabase
  DELETE FROM auth.users WHERE id = current_user_id;
  
END;
$function$;

-- 2. Create reviews_with_profiles view
-- This view simplifies the common pattern of fetching reviews with user details
-- and eliminates the need for expensive client-side joins.
CREATE OR REPLACE VIEW public.reviews_with_profiles AS
SELECT 
    r.*,
    p.full_name as user_name,
    p.avatar_url as user_avatar,
    p.avatar_url as user_avatar_url -- For backward compatibility
FROM 
    public.reviews r
LEFT JOIN 
    public.users_profiles p ON r.user_id = p.id;

-- 3. Add Helpful Comment to the view
COMMENT ON VIEW public.reviews_with_profiles IS 'Helper view to join reviews with user profile information (full_name and avatar_url).';

-- 4. Audit/Sync RLS for the new view
-- Since it is a view, it inherits RLS from the underlying tables (reviews and users_profiles).
-- However, we ensure that the underlying tables have proper RLS.
ALTER TABLE public.users_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
