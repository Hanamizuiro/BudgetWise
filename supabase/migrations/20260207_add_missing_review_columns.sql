-- Migration: Add missing columns to reviews table
-- Created: 2026-02-07
-- Description: Adds photo_urls, visit_date, helpful_count, unhelpful_count, is_hidden, 
--              is_verified, moderation fields, and foreign key constraint

BEGIN;

-- Add missing columns to reviews table
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS photo_urls TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS visit_date DATE,
  ADD COLUMN IF NOT EXISTS helpful_count INTEGER DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS unhelpful_count INTEGER DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT FALSE NOT NULL,
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;

-- Add foreign key constraint for user_id -> profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'reviews_user_id_fkey'
  ) THEN
    ALTER TABLE public.reviews
      ADD CONSTRAINT reviews_user_id_fkey
      FOREIGN KEY (user_id)
      REFERENCES public.profiles(id)
      ON DELETE CASCADE;
    
    RAISE NOTICE 'Foreign key constraint reviews_user_id_fkey created successfully';
  ELSE
    RAISE NOTICE 'Foreign key constraint reviews_user_id_fkey already exists';
  END IF;
END $$;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_reviews_helpful_count ON public.reviews(helpful_count DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_is_hidden ON public.reviews(is_hidden) WHERE is_hidden = TRUE;
CREATE INDEX IF NOT EXISTS idx_reviews_is_verified ON public.reviews(is_verified) WHERE is_verified = TRUE;
CREATE INDEX IF NOT EXISTS idx_reviews_visit_date ON public.reviews(visit_date DESC);

-- Add check constraint to ensure helpful_count and unhelpful_count are non-negative
ALTER TABLE public.reviews
  DROP CONSTRAINT IF EXISTS reviews_helpful_count_check,
  DROP CONSTRAINT IF EXISTS reviews_unhelpful_count_check,
  ADD CONSTRAINT reviews_helpful_count_check CHECK (helpful_count >= 0),
  ADD CONSTRAINT reviews_unhelpful_count_check CHECK (unhelpful_count >= 0);

-- Create review_votes table if it doesn't exist (for tracking who voted)
CREATE TABLE IF NOT EXISTS public.review_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vote_type TEXT NOT NULL CHECK (vote_type IN ('helpful', 'unhelpful')),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(review_id, user_id) -- One vote per user per review
);

-- Add indexes for review_votes
CREATE INDEX IF NOT EXISTS idx_review_votes_review_id ON public.review_votes(review_id);
CREATE INDEX IF NOT EXISTS idx_review_votes_user_id ON public.review_votes(user_id);

-- Enable RLS on review_votes
ALTER TABLE public.review_votes ENABLE ROW LEVEL SECURITY;

-- RLS policies for review_votes
CREATE POLICY "Users can view all review votes" ON public.review_votes
  FOR SELECT USING (TRUE);

CREATE POLICY "Users can insert their own review votes" ON public.review_votes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own review votes" ON public.review_votes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own review votes" ON public.review_votes
  FOR DELETE USING (auth.uid() = user_id);

-- Update existing reviews to have default values
UPDATE public.reviews
SET helpful_count = 0
WHERE helpful_count IS NULL;

UPDATE public.reviews
SET unhelpful_count = 0
WHERE unhelpful_count IS NULL;

UPDATE public.reviews
SET is_hidden = FALSE
WHERE is_hidden IS NULL;

-- Verification query
DO $$
DECLARE
  col_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO col_count
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'reviews'
    AND column_name IN ('photo_urls', 'visit_date', 'helpful_count', 
                        'unhelpful_count', 'is_hidden', 'is_verified',
                        'moderation_reason', 'moderated_at');
  
  IF col_count = 8 THEN
    RAISE NOTICE 'Migration successful: All 8 columns added to reviews table';
  ELSE
    RAISE WARNING 'Migration incomplete: Only % of 8 columns found', col_count;
  END IF;
END $$;

COMMIT;
