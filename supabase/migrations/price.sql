-- Price Monitoring System Migration
-- This adds price tracking, staleness detection, and crowdsourced verification

-- ============================================================================
-- 1. Enhance menu_items table with price tracking
-- ============================================================================

ALTER TABLE menu_items 
ADD COLUMN IF NOT EXISTS price_last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS price_verified_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS price_update_frequency TEXT DEFAULT 'monthly' 
    CHECK (price_update_frequency IN ('weekly', 'monthly', 'quarterly', 'yearly'));

-- Create index for quick staleness queries
CREATE INDEX IF NOT EXISTS idx_menu_items_price_updated ON menu_items(price_last_updated);

-- ============================================================================
-- 2. Price History Table (Track all price changes)
-- ============================================================================

CREATE TABLE IF NOT EXISTS menu_item_price_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    old_price DECIMAL(10, 2) NOT NULL,
    new_price DECIMAL(10, 2) NOT NULL,
    change_percentage DECIMAL(5, 2),
    change_reason TEXT, -- 'owner_update', 'admin_correction', 'user_report', 'seasonal_promo'
    changed_by UUID REFERENCES auth.users(id),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_price_history_item ON menu_item_price_history(menu_item_id);
CREATE INDEX idx_price_history_spot ON menu_item_price_history(dining_spot_id);
CREATE INDEX idx_price_history_date ON menu_item_price_history(created_at DESC);

-- ============================================================================
-- 3. Price Reports Table (User-reported price discrepancies)
-- ============================================================================

CREATE TABLE IF NOT EXISTS price_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE CASCADE,
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    reported_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    expected_price DECIMAL(10, 2) NOT NULL, -- Price shown in app
    reported_price DECIMAL(10, 2) NOT NULL, -- Actual price user saw
    price_difference DECIMAL(10, 2),
    report_type TEXT NOT NULL CHECK (report_type IN ('price_higher', 'price_lower', 'item_unavailable', 'item_removed')),
    evidence_photo_url TEXT, -- URL to receipt/menu photo
    user_notes TEXT,
    visit_date DATE,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'resolved')),
    reviewed_by UUID REFERENCES auth.users(id),
    review_notes TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_price_reports_item ON price_reports(menu_item_id);
CREATE INDEX idx_price_reports_spot ON price_reports(dining_spot_id);
CREATE INDEX idx_price_reports_status ON price_reports(status);
CREATE INDEX idx_price_reports_reporter ON price_reports(reported_by);

-- ============================================================================
-- 4. Owner Notifications Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS owner_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES restaurant_owners(id) ON DELETE CASCADE,
    dining_spot_id UUID REFERENCES dining_spots(id) ON DELETE CASCADE,
    notification_type TEXT NOT NULL CHECK (notification_type IN (
        'price_review_needed',
        'price_report_received',
        'stale_menu_items',
        'submission_approved',
        'submission_rejected'
    )),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT, -- Deep link to relevant page
    priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_owner_notifications_owner ON owner_notifications(owner_id);
CREATE INDEX idx_owner_notifications_unread ON owner_notifications(owner_id, is_read) WHERE is_read = FALSE;
CREATE INDEX idx_owner_notifications_date ON owner_notifications(created_at DESC);

-- ============================================================================
-- 5. Trigger to Log Price Changes Automatically
-- ============================================================================

CREATE OR REPLACE FUNCTION log_menu_item_price_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Only log if price actually changed
    IF NEW.price IS DISTINCT FROM OLD.price THEN
        -- Calculate percentage change
        DECLARE
            pct_change DECIMAL(5,2);
        BEGIN
            IF OLD.price > 0 THEN
                pct_change := ((NEW.price - OLD.price) / OLD.price) * 100;
            ELSE
                pct_change := 100; -- If old price was 0, it's a new price
            END IF;
            
            -- Insert into history
            INSERT INTO menu_item_price_history (
                menu_item_id,
                dining_spot_id,
                old_price,
                new_price,
                change_percentage,
                change_reason,
                changed_by
            ) VALUES (
                NEW.id,
                NEW.dining_spot_id,
                OLD.price,
                NEW.price,
                pct_change,
                COALESCE(NEW.price_change_reason, 'owner_update'),
                COALESCE(NEW.updated_by, OLD.updated_by)
            );
        END;
        
        -- Update the price_last_updated timestamp
        NEW.price_last_updated := NOW();
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER track_menu_item_price_changes
    BEFORE UPDATE ON menu_items
    FOR EACH ROW
    EXECUTE FUNCTION log_menu_item_price_change();

-- ============================================================================
-- 6. Helper Functions
-- ============================================================================

-- Get days since price was last updated
CREATE OR REPLACE FUNCTION get_price_staleness_days(item_id UUID)
RETURNS INTEGER AS $$
DECLARE
    days_stale INTEGER;
BEGIN
    SELECT EXTRACT(DAY FROM NOW() - price_last_updated)::INTEGER
    INTO days_stale
    FROM menu_items
    WHERE id = item_id;
    
    RETURN COALESCE(days_stale, 0);
END;
$$ LANGUAGE plpgsql;

-- Get stale menu items for a restaurant
CREATE OR REPLACE FUNCTION get_stale_menu_items(spot_id UUID, days_threshold INTEGER DEFAULT 90)
RETURNS TABLE (
    item_id UUID,
    item_name TEXT,
    current_price DECIMAL(10,2),
    days_since_update INTEGER,
    last_updated TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        mi.id,
        mi.name,
        mi.price,
        EXTRACT(DAY FROM NOW() - mi.price_last_updated)::INTEGER,
        mi.price_last_updated
    FROM menu_items mi
    WHERE mi.dining_spot_id = spot_id
        AND EXTRACT(DAY FROM NOW() - mi.price_last_updated) >= days_threshold
        AND mi.is_available = TRUE
    ORDER BY mi.price_last_updated ASC;
END;
$$ LANGUAGE plpgsql;

-- Get price health statistics for a restaurant
CREATE OR REPLACE FUNCTION get_price_health_stats(spot_id UUID)
RETURNS JSON AS $$
DECLARE
    result JSON;
BEGIN
    SELECT json_build_object(
        'total_items', COUNT(*),
        'fresh_items', COUNT(*) FILTER (WHERE EXTRACT(DAY FROM NOW() - price_last_updated) < 30),
        'aging_items', COUNT(*) FILTER (WHERE EXTRACT(DAY FROM NOW() - price_last_updated) BETWEEN 30 AND 90),
        'stale_items', COUNT(*) FILTER (WHERE EXTRACT(DAY FROM NOW() - price_last_updated) >= 90),
        'critical_items', COUNT(*) FILTER (WHERE EXTRACT(DAY FROM NOW() - price_last_updated) >= 180),
        'avg_days_since_update', ROUND(AVG(EXTRACT(DAY FROM NOW() - price_last_updated))),
        'oldest_update_days', MAX(EXTRACT(DAY FROM NOW() - price_last_updated)::INTEGER),
        'pending_reports', (
            SELECT COUNT(*) FROM price_reports 
            WHERE dining_spot_id = spot_id AND status = 'pending'
        )
    )
    INTO result
    FROM menu_items
    WHERE dining_spot_id = spot_id AND is_available = TRUE;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Get price accuracy score (based on user reports)
CREATE OR REPLACE FUNCTION get_price_accuracy_score(spot_id UUID)
RETURNS DECIMAL(5,2) AS $$
DECLARE
    total_reports INTEGER;
    accurate_reports INTEGER;
    score DECIMAL(5,2);
BEGIN
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE status = 'rejected' OR ABS(price_difference) < 10)
    INTO total_reports, accurate_reports
    FROM price_reports
    WHERE dining_spot_id = spot_id
        AND created_at > NOW() - INTERVAL '90 days';
    
    IF total_reports = 0 THEN
        RETURN 100.0; -- No reports = assume accurate
    END IF;
    
    score := (accurate_reports::DECIMAL / total_reports) * 100;
    RETURN ROUND(score, 2);
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 7. Row Level Security Policies
-- ============================================================================

ALTER TABLE menu_item_price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_notifications ENABLE ROW LEVEL SECURITY;

-- Price History: Public can view, only system/owners can insert
CREATE POLICY "Public can view price history"
    ON menu_item_price_history FOR SELECT
    USING (TRUE);

CREATE POLICY "System can insert price history"
    ON menu_item_price_history FOR INSERT
    WITH CHECK (TRUE);

-- Price Reports: Users can insert their own, owners can view their restaurant's reports
CREATE POLICY "Users can submit price reports"
    ON price_reports FOR INSERT
    WITH CHECK (auth.uid() = reported_by);

CREATE POLICY "Users can view their own reports"
    ON price_reports FOR SELECT
    USING (auth.uid() = reported_by);

CREATE POLICY "Owners can view reports for their restaurants"
    ON price_reports FOR SELECT
    USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can update reports for their restaurants"
    ON price_reports FOR UPDATE
    USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

-- Admins can view and manage all reports
CREATE POLICY "Admins can manage all price reports"
    ON price_reports FOR ALL
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- Owner Notifications: Owners can only see their own
CREATE POLICY "Owners can view their notifications"
    ON owner_notifications FOR SELECT
    USING (
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
    );

CREATE POLICY "Owners can update their notifications"
    ON owner_notifications FOR UPDATE
    USING (
        owner_id IN (SELECT id FROM restaurant_owners WHERE user_id = auth.uid())
    );

CREATE POLICY "System can create notifications"
    ON owner_notifications FOR INSERT
    WITH CHECK (TRUE);

-- Admins can view all notifications
CREATE POLICY "Admins can view all notifications"
    ON owner_notifications FOR SELECT
    USING (EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()));

-- ============================================================================
-- 8. Scheduled Notification Function (to be called by cron job)
-- ============================================================================

CREATE OR REPLACE FUNCTION send_stale_price_notifications()
RETURNS TABLE (
    owner_id UUID,
    restaurant_name TEXT,
    stale_items_count INTEGER,
    notification_sent BOOLEAN
) AS $$
DECLARE
    owner_record RECORD;
    stale_count INTEGER;
BEGIN
    -- Loop through all restaurant owners
    FOR owner_record IN 
        SELECT DISTINCT
            ro.id as owner_id,
            ro.user_id,
            ds.id as spot_id,
            ds.name as restaurant_name
        FROM restaurant_owners ro
        JOIN dining_spots ds ON ds.owner_id = ro.id
        WHERE ro.verification_status = 'approved'
    LOOP
        -- Count stale items
        SELECT COUNT(*)::INTEGER INTO stale_count
        FROM menu_items mi
        WHERE mi.dining_spot_id = owner_record.spot_id
            AND EXTRACT(DAY FROM NOW() - mi.price_last_updated) >= 90
            AND mi.is_available = TRUE;
        
        -- If there are stale items, send notification
        IF stale_count > 0 THEN
            INSERT INTO owner_notifications (
                owner_id,
                dining_spot_id,
                notification_type,
                title,
                message,
                link,
                priority
            ) VALUES (
                owner_record.owner_id,
                owner_record.spot_id,
                'price_review_needed',
                'Time to Review Your Menu Prices',
                format('You have %s menu items with prices that haven''t been updated in over 90 days. Please review and update to ensure accuracy for your customers.', stale_count),
                '/owner/menu-editor',
                'high'
            );
            
            RETURN QUERY SELECT 
                owner_record.owner_id,
                owner_record.restaurant_name,
                stale_count,
                TRUE;
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 9. Comments
-- ============================================================================

COMMENT ON TABLE menu_item_price_history IS 'Tracks all price changes for menu items over time';
COMMENT ON TABLE price_reports IS 'User-submitted reports of price discrepancies';
COMMENT ON TABLE owner_notifications IS 'Notifications sent to restaurant owners';
COMMENT ON FUNCTION get_price_staleness_days IS 'Returns number of days since a menu item price was last updated';
COMMENT ON FUNCTION get_stale_menu_items IS 'Returns all menu items for a restaurant that need price review';
COMMENT ON FUNCTION get_price_health_stats IS 'Returns comprehensive price health metrics for a restaurant';
COMMENT ON FUNCTION get_price_accuracy_score IS 'Calculates price accuracy score based on user reports (0-100)';
COMMENT ON FUNCTION send_stale_price_notifications IS 'Scheduled function to notify owners of stale prices';
