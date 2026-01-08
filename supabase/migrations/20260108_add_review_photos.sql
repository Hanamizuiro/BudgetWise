-- Add photo_urls column to reviews table
-- This stores URLs of photos uploaded with reviews

-- Add the column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'photo_urls'
    ) THEN
        ALTER TABLE reviews ADD COLUMN photo_urls TEXT[] DEFAULT NULL;
        COMMENT ON COLUMN reviews.photo_urls IS 'Array of URLs for photos uploaded with the review';
    END IF;
END $$;

-- Note: The reviews_with_profiles view needs to be recreated to include photo_urls
-- Run this query in the Supabase SQL editor to check the current view definition:
-- SELECT pg_get_viewdef('reviews_with_profiles', true);
-- Then recreate it with the photo_urls column included.

-- If you have a profiles table, use:
-- CREATE OR REPLACE VIEW reviews_with_profiles AS
-- SELECT r.*, p.full_name as user_name, p.avatar_url as user_avatar
-- FROM reviews r LEFT JOIN profiles p ON r.user_id = p.id;

-- If using auth.users with raw_user_meta_data, use:
-- CREATE OR REPLACE VIEW reviews_with_profiles AS
-- SELECT 
--     r.id, r.restaurant_id, r.user_id, r.rating, r.title, r.comment,
--     r.visit_date, r.photo_urls, r.created_at, r.updated_at,
--     u.raw_user_meta_data->>'full_name' as user_name,
--     u.raw_user_meta_data->>'avatar_url' as user_avatar
-- FROM reviews r
-- LEFT JOIN auth.users u ON r.user_id = u.id;
