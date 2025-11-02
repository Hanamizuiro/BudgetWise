-- Comprehensive test to ensure all menu management operations work

-- 1. Check if you're an admin
SELECT 'Admin Check' as test, 
       CASE WHEN EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
            THEN 'YES - You are an admin'
            ELSE 'NO - You are NOT an admin'
       END as result;

-- 2. List all RLS policies on menu_items
SELECT 'Menu Items Policies' as test, policyname, cmd, qual 
FROM pg_policies 
WHERE tablename = 'menu_items'
ORDER BY policyname;

-- 3. List all RLS policies on menu_sections
SELECT 'Menu Sections Policies' as test, policyname, cmd, qual 
FROM pg_policies 
WHERE tablename = 'menu_sections'
ORDER BY policyname;

-- 4. Test if you can view menu items (should work for everyone)
SELECT 'Can View Menu Items' as test,
       COUNT(*) as total_items
FROM menu_items;

-- 5. Test if you can view menu sections (should work for everyone)
SELECT 'Can View Menu Sections' as test,
       COUNT(*) as total_sections  
FROM menu_sections;

-- 6. Check foreign key constraints on menu_items
SELECT 'Menu Items FK' as test,
       conname as constraint_name,
       confupdtype as on_update,
       confdeltype as on_delete
FROM pg_constraint
WHERE conrelid = 'menu_items'::regclass
AND contype = 'f';

-- 7. Check if menu_sections has proper CASCADE delete
SELECT 'Menu Sections FK' as test,
       conname as constraint_name,
       confupdtype as on_update,
       confdeltype as on_delete
FROM pg_constraint
WHERE conrelid = 'menu_sections'::regclass
AND contype = 'f';
