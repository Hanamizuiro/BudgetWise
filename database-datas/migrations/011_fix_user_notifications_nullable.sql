-- Migration: Fix user_notifications menu_item_id nullable constraint
-- Description: The menu_item_id column must be nullable because notification types
--              like 'new_restaurant' don't have an associated menu item.
--              This fixes the error: "null value in column 'menu_item_id' of relation
--              'user_notifications' violates not-null constraint"

-- Make menu_item_id nullable
ALTER TABLE IF EXISTS public.user_notifications 
  ALTER COLUMN menu_item_id DROP NOT NULL;

-- Make menu_item_name nullable (if it has a NOT NULL constraint)
ALTER TABLE IF EXISTS public.user_notifications 
  ALTER COLUMN menu_item_name DROP NOT NULL;

-- Make old_price and new_price nullable (not relevant for new_restaurant notifications)
ALTER TABLE IF EXISTS public.user_notifications 
  ALTER COLUMN old_price DROP NOT NULL;

ALTER TABLE IF EXISTS public.user_notifications 
  ALTER COLUMN new_price DROP NOT NULL;
