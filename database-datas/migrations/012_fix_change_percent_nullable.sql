-- Migration: Fix user_notifications change_percent nullable constraint
-- Description: The change_percent column must be nullable because notification types
--              like 'new_restaurant' don't have an associated percentage change.
--              This fixes the error: "null value in column 'change_percent' of relation
--              'user_notifications' violates not-null constraint"

ALTER TABLE IF EXISTS public.user_notifications 
  ALTER COLUMN change_percent DROP NOT NULL;
