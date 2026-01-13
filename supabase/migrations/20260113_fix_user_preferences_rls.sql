-- Fix RLS policies for user_preferences table
-- Issue: "new row violates row-level security policy for table user_preferences"
-- This migration recreates the RLS policies with proper handling for authenticated users

-- First, drop existing policies to avoid conflicts
DROP POLICY IF EXISTS "Users can view own preferences" ON user_preferences;
DROP POLICY IF EXISTS "Users can insert own preferences" ON user_preferences;
DROP POLICY IF EXISTS "Users can update own preferences" ON user_preferences;
DROP POLICY IF EXISTS "Users can delete own preferences" ON user_preferences;

-- Recreate RLS policies with proper authentication checks
-- Users can read their own preferences
CREATE POLICY "Users can view own preferences"
    ON user_preferences
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- Users can insert their own preferences
-- The key fix: explicitly specify the role and ensure the check matches
CREATE POLICY "Users can insert own preferences"
    ON user_preferences
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- Users can update their own preferences
CREATE POLICY "Users can update own preferences"
    ON user_preferences
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Users can delete their own preferences
CREATE POLICY "Users can delete own preferences"
    ON user_preferences
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- Grant table permissions to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON user_preferences TO authenticated;

-- Add comment for documentation
COMMENT ON POLICY "Users can insert own preferences" ON user_preferences IS 
    'Allows authenticated users to insert their own preferences. The user_id must match auth.uid().';
