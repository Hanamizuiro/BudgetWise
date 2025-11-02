-- Run this to check your current user's status
-- Replace YOUR_USER_ID with your actual auth.users id

-- Check if user is an admin
SELECT 'Admin Status' as check_type, * FROM admin_users WHERE user_id = auth.uid();

-- Check if user is a restaurant owner
SELECT 'Owner Status' as check_type, * FROM restaurant_owners WHERE user_id = auth.uid();

-- Check current user ID
SELECT 'Current User' as check_type, auth.uid() as user_id;

-- List all policies on menu_items
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual
FROM pg_policies 
WHERE tablename = 'menu_items'
ORDER BY policyname;
