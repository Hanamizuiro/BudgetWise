-- =============================================================================
-- Fix Reviews-Profiles Foreign Key Relationship
-- Date: 2026-02-07
-- 
-- This migration adds the missing foreign key constraint between reviews.user_id
-- and profiles.id, which is required for Supabase join queries to work properly.
--
-- Error being fixed:
-- "Could not find a relationship between 'reviews' and 'profiles' in the schema cache"
-- =============================================================================

-- Add foreign key constraint from reviews.user_id to profiles.id
-- This enables Supabase to automatically join reviews with profiles in queries
DO $$ 
BEGIN
    -- Check if the foreign key already exists
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'reviews_user_id_fkey'
        AND table_name = 'reviews'
    ) THEN
        -- Add the foreign key constraint
        ALTER TABLE public.reviews
        ADD CONSTRAINT reviews_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.profiles(id)
        ON DELETE CASCADE;
        
        RAISE NOTICE 'Added foreign key constraint reviews_user_id_fkey';
    ELSE
        RAISE NOTICE 'Foreign key constraint reviews_user_id_fkey already exists';
    END IF;
END $$;

-- Verify the constraint exists
DO $$
DECLARE
    fk_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'reviews_user_id_fkey'
        AND table_name = 'reviews'
    ) INTO fk_exists;
    
    IF fk_exists THEN
        RAISE NOTICE '✓ Foreign key reviews_user_id_fkey verified successfully';
    ELSE
        RAISE EXCEPTION '✗ Foreign key reviews_user_id_fkey not found after migration';
    END IF;
END $$;

-- Comment for documentation
COMMENT ON CONSTRAINT reviews_user_id_fkey ON public.reviews IS 
'Foreign key linking reviews to user profiles. Required for Supabase join queries.';
