-- ============================================================================
-- Add legacy restaurant image payload columns to user_notifications
-- Fixes errors from triggers/functions inserting `restaurant_image`.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    ALTER TABLE public.user_notifications
      ADD COLUMN IF NOT EXISTS restaurant_image TEXT,
      ADD COLUMN IF NOT EXISTS image_url TEXT,
      ADD COLUMN IF NOT EXISTS restaurant_logo TEXT;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    UPDATE public.user_notifications
    SET image_url = restaurant_image
    WHERE image_url IS NULL
      AND restaurant_image IS NOT NULL;

    UPDATE public.user_notifications
    SET restaurant_image = image_url
    WHERE restaurant_image IS NULL
      AND image_url IS NOT NULL;
  END IF;
END $$;

