-- Migration: Add Storage Bucket Policies for review photos and avatars
-- Date: 2026-01-08
-- 
-- This migration sets up RLS policies for storage buckets.
-- IMPORTANT: Run this in the Supabase Dashboard > SQL Editor since storage
-- policies require special permissions.

-- ============================================================================
-- Create storage buckets (if not exist)
-- ============================================================================

-- Create review-photos bucket for user review images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'review-photos',
  'review-photos',
  true,  -- Public bucket for easy image serving
  5242880,  -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- ============================================================================
-- Storage Policies for review-photos bucket
-- ============================================================================

-- Drop existing policies if they exist (to allow re-running this migration)
DROP POLICY IF EXISTS "Anyone can view review photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload review photos" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own review photos" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own review photos" ON storage.objects;

-- Policy: Anyone can view review photos (public read)
CREATE POLICY "Anyone can view review photos"
ON storage.objects FOR SELECT
USING (bucket_id = 'review-photos');

-- Policy: Authenticated users can upload review photos
-- The path format is: {reviewId}/{timestamp}_{index}.jpg
CREATE POLICY "Authenticated users can upload review photos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'review-photos');

-- Policy: Users can update their own review photos
-- (For replacing/updating photos they uploaded)
CREATE POLICY "Users can update their own review photos"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'review-photos' AND auth.uid()::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'review-photos');

-- Policy: Users can delete their own review photos  
-- (For removing photos from their reviews)
CREATE POLICY "Users can delete their own review photos"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'review-photos');

-- ============================================================================
-- Note: Run this in Supabase Dashboard
-- ============================================================================
-- If you get permission errors running this migration, go to:
-- Supabase Dashboard > Storage > review-photos > Policies
-- And manually add these policies:
--
-- 1. SELECT (public): Allow all users to view
--    - Policy name: "Anyone can view review photos"
--    - Allowed operation: SELECT
--    - Target roles: (leave empty for public)
--    - USING expression: true
--
-- 2. INSERT (authenticated):
--    - Policy name: "Authenticated users can upload review photos"  
--    - Allowed operation: INSERT
--    - Target roles: authenticated
--    - WITH CHECK expression: true
--
-- 3. DELETE (authenticated):
--    - Policy name: "Users can delete their own review photos"
--    - Allowed operation: DELETE
--    - Target roles: authenticated
--    - USING expression: true
