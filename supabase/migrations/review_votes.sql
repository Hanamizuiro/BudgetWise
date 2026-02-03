-- Review Votes Table Migration
-- Allows users to vote reviews as helpful or unhelpful

-- Create the review_votes table
CREATE TABLE IF NOT EXISTS public.review_votes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    review_id UUID NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    vote_type TEXT NOT NULL CHECK (vote_type IN ('helpful', 'unhelpful')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure one vote per user per review
    UNIQUE(review_id, user_id)
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_review_votes_review_id ON public.review_votes(review_id);
CREATE INDEX IF NOT EXISTS idx_review_votes_user_id ON public.review_votes(user_id);
CREATE INDEX IF NOT EXISTS idx_review_votes_vote_type ON public.review_votes(vote_type);

-- Add helpful_count and unhelpful_count columns to reviews table if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'helpful_count'
    ) THEN
        ALTER TABLE public.reviews ADD COLUMN helpful_count INTEGER DEFAULT 0;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'unhelpful_count'
    ) THEN
        ALTER TABLE public.reviews ADD COLUMN unhelpful_count INTEGER DEFAULT 0;
    END IF;
END $$;

-- Enable Row Level Security
ALTER TABLE public.review_votes ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view all votes (for counting purposes)
CREATE POLICY "Anyone can view review votes"
    ON public.review_votes
    FOR SELECT
    USING (true);

-- Policy: Authenticated users can insert their own votes
CREATE POLICY "Users can insert their own votes"
    ON public.review_votes
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own votes
CREATE POLICY "Users can update their own votes"
    ON public.review_votes
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own votes
CREATE POLICY "Users can delete their own votes"
    ON public.review_votes
    FOR DELETE
    USING (auth.uid() = user_id);

-- Function to update vote counts on a review
CREATE OR REPLACE FUNCTION update_review_vote_counts()
RETURNS TRIGGER AS $$
BEGIN
    -- Update the review's vote counts
    IF TG_OP = 'DELETE' THEN
        UPDATE public.reviews
        SET 
            helpful_count = (
                SELECT COUNT(*) FROM public.review_votes 
                WHERE review_id = OLD.review_id AND vote_type = 'helpful'
            ),
            unhelpful_count = (
                SELECT COUNT(*) FROM public.review_votes 
                WHERE review_id = OLD.review_id AND vote_type = 'unhelpful'
            )
        WHERE id = OLD.review_id;
        RETURN OLD;
    ELSE
        UPDATE public.reviews
        SET 
            helpful_count = (
                SELECT COUNT(*) FROM public.review_votes 
                WHERE review_id = NEW.review_id AND vote_type = 'helpful'
            ),
            unhelpful_count = (
                SELECT COUNT(*) FROM public.review_votes 
                WHERE review_id = NEW.review_id AND vote_type = 'unhelpful'
            )
        WHERE id = NEW.review_id;
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing trigger if exists and recreate
DROP TRIGGER IF EXISTS on_review_vote_change ON public.review_votes;

-- Trigger to automatically update vote counts
CREATE TRIGGER on_review_vote_change
    AFTER INSERT OR UPDATE OR DELETE ON public.review_votes
    FOR EACH ROW
    EXECUTE FUNCTION update_review_vote_counts();

-- Grant necessary permissions
GRANT SELECT ON public.review_votes TO authenticated;
GRANT INSERT ON public.review_votes TO authenticated;
GRANT UPDATE ON public.review_votes TO authenticated;
GRANT DELETE ON public.review_votes TO authenticated;
GRANT SELECT ON public.review_votes TO anon;

-- Add comment for documentation
COMMENT ON TABLE public.review_votes IS 'Stores user votes (helpful/unhelpful) for reviews';
COMMENT ON COLUMN public.review_votes.vote_type IS 'Type of vote: helpful or unhelpful';
