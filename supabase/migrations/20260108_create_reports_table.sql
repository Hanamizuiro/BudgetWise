-- Migration: Create reports table for content moderation
-- Purpose: Allow users to report reviews, restaurants, users for community moderation
-- Industry Standard: Instagram, TikTok, Google Maps pattern

-- Create reports table
CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('review', 'restaurant', 'user', 'menu_item')),
    target_id UUID NOT NULL,
    category VARCHAR(30) NOT NULL CHECK (category IN (
        'spam',
        'inappropriate', 
        'fake_review',
        'incorrect_info',
        'closed_permanently',
        'offensive_content',
        'harassment',
        'other'
    )),
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'resolved', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    resolution_notes TEXT
);

-- Add indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at DESC);

-- Unique constraint: one pending report per user per target
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_unique_pending 
ON reports(reporter_id, target_type, target_id) 
WHERE status = 'pending';

-- Enable RLS
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

-- Policy: Users can create reports
CREATE POLICY "Users can create reports"
ON reports FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = reporter_id);

-- Policy: Users can view their own reports
CREATE POLICY "Users can view own reports"
ON reports FOR SELECT
TO authenticated
USING (auth.uid() = reporter_id);

-- Policy: Admins can view all reports
CREATE POLICY "Admins can view all reports"
ON reports FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM admin_users 
        WHERE user_id = auth.uid() 
        AND role IN ('super_admin', 'admin')
    )
);

-- Policy: Admins can update reports
CREATE POLICY "Admins can update reports"
ON reports FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM admin_users 
        WHERE user_id = auth.uid() 
        AND role IN ('super_admin', 'admin')
    )
);

-- Function to auto-update updated_at
CREATE OR REPLACE FUNCTION update_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_reports_updated_at ON reports;
CREATE TRIGGER trigger_reports_updated_at
    BEFORE UPDATE ON reports
    FOR EACH ROW
    EXECUTE FUNCTION update_reports_updated_at();

-- Create view for admin dashboard with reporter info
-- Note: Using auth.users with raw_user_meta_data since there's no separate profiles table
CREATE OR REPLACE VIEW reports_with_details AS
SELECT 
    r.*,
    u.raw_user_meta_data->>'full_name' AS reporter_name,
    u.raw_user_meta_data->>'avatar_url' AS reporter_avatar,
    CASE 
        WHEN r.target_type = 'review' THEN (SELECT comment FROM reviews WHERE id = r.target_id)
        WHEN r.target_type = 'restaurant' THEN (SELECT name FROM dining_spots WHERE id = r.target_id)
        ELSE NULL
    END AS target_preview
FROM reports r
LEFT JOIN auth.users u ON r.reporter_id = u.id;

-- Grant access to the view
GRANT SELECT ON reports_with_details TO authenticated;

-- Add comment
COMMENT ON TABLE reports IS 'User reports for content moderation - reviews, restaurants, users';

-- ============================================================================
-- Admin Review Moderation
-- Allow admins to delete or edit reviews for content moderation
-- ============================================================================

-- Policy: Admins can delete any review
DROP POLICY IF EXISTS "Admins can delete reviews" ON reviews;
CREATE POLICY "Admins can delete reviews"
ON reviews FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM admin_users 
        WHERE user_id = auth.uid() 
        AND role IN ('super_admin', 'admin')
    )
);

-- Policy: Admins can update any review (for moderation - hide/edit inappropriate content)
DROP POLICY IF EXISTS "Admins can update reviews" ON reviews;
CREATE POLICY "Admins can update reviews"
ON reviews FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM admin_users 
        WHERE user_id = auth.uid() 
        AND role IN ('super_admin', 'admin')
    )
);

-- Add moderation columns to reviews if they don't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'is_hidden'
    ) THEN
        ALTER TABLE reviews ADD COLUMN is_hidden BOOLEAN DEFAULT FALSE;
        COMMENT ON COLUMN reviews.is_hidden IS 'Hidden by admin for moderation';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'moderation_reason'
    ) THEN
        ALTER TABLE reviews ADD COLUMN moderation_reason TEXT DEFAULT NULL;
        COMMENT ON COLUMN reviews.moderation_reason IS 'Reason for moderation action';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'moderated_by'
    ) THEN
        ALTER TABLE reviews ADD COLUMN moderated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
        COMMENT ON COLUMN reviews.moderated_by IS 'Admin who moderated this review';
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'reviews' AND column_name = 'moderated_at'
    ) THEN
        ALTER TABLE reviews ADD COLUMN moderated_at TIMESTAMPTZ DEFAULT NULL;
        COMMENT ON COLUMN reviews.moderated_at IS 'When the review was moderated';
    END IF;
END $$;

-- Update reviews_with_profiles view to exclude hidden reviews for regular users
-- Admins still see all reviews through admin queries
-- Must DROP first since we're changing column structure
DROP VIEW IF EXISTS reviews_with_profiles;
CREATE VIEW reviews_with_profiles AS
SELECT 
    r.id, 
    r.restaurant_id, 
    r.user_id, 
    r.rating, 
    r.title, 
    r.comment,
    r.visit_date, 
    r.photo_urls, 
    r.created_at, 
    r.updated_at,
    r.is_hidden,
    r.moderation_reason,
    u.raw_user_meta_data->>'full_name' AS user_name,
    u.raw_user_meta_data->>'avatar_url' AS user_avatar
FROM reviews r
LEFT JOIN auth.users u ON r.user_id = u.id
WHERE r.is_hidden = FALSE OR r.is_hidden IS NULL;

-- Grant access to the view
GRANT SELECT ON reviews_with_profiles TO authenticated;
