-- =============================================================================
-- Sales Transactions, Transaction Items, and Admin Audit Logs Tables
-- 
-- This migration creates the missing tables for sales tracking and admin auditing.
-- Run this BEFORE the comprehensive_rls_policies.sql migration.
-- =============================================================================

-- =============================================================================
-- sales_transactions - Records of sales made at dining spots
-- =============================================================================
CREATE TABLE IF NOT EXISTS sales_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    items_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    local_id TEXT UNIQUE, -- For offline sync deduplication
    sold_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster queries by dining spot and date
CREATE INDEX IF NOT EXISTS idx_sales_transactions_dining_spot_id 
    ON sales_transactions(dining_spot_id);
CREATE INDEX IF NOT EXISTS idx_sales_transactions_sold_at 
    ON sales_transactions(sold_at);
CREATE INDEX IF NOT EXISTS idx_sales_transactions_dining_spot_sold_at 
    ON sales_transactions(dining_spot_id, sold_at);

-- Enable RLS
ALTER TABLE sales_transactions ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- transaction_items - Individual items in a sales transaction
-- =============================================================================
CREATE TABLE IF NOT EXISTS transaction_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES sales_transactions(id) ON DELETE CASCADE,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
    menu_item_name TEXT NOT NULL, -- Stored separately in case menu item is deleted
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0,
    subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster queries by transaction
CREATE INDEX IF NOT EXISTS idx_transaction_items_transaction_id 
    ON transaction_items(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_menu_item_id 
    ON transaction_items(menu_item_id);

-- Enable RLS
ALTER TABLE transaction_items ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- admin_audit_logs - Audit trail for admin actions
-- =============================================================================
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL, -- e.g., 'approve_submission', 'reject_submission', 'delete_spot'
    target_type TEXT NOT NULL, -- e.g., 'restaurant_submission', 'dining_spot', 'user'
    target_id TEXT, -- The ID of the affected resource
    old_values JSONB, -- Previous state (for updates)
    new_values JSONB, -- New state (for inserts/updates)
    notes TEXT, -- Human-readable description
    ip_address INET, -- Optional: IP address of the admin
    user_agent TEXT, -- Optional: Browser/client info
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster queries
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_user_id 
    ON admin_audit_logs(admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action_type 
    ON admin_audit_logs(action_type);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_type 
    ON admin_audit_logs(target_type);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at 
    ON admin_audit_logs(created_at);

-- Enable RLS
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- RLS Policies for sales_transactions
-- =============================================================================

-- Owners and collaborators can view sales for their dining spots
DROP POLICY IF EXISTS "Owners can view sales transactions" ON sales_transactions;
CREATE POLICY "Owners can view sales transactions" ON sales_transactions
FOR SELECT USING (
    auth.uid() IS NOT NULL
    AND (
        EXISTS (
            SELECT 1 FROM dining_spots ds
            WHERE ds.id = sales_transactions.dining_spot_id
            AND ds.owner_id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM restaurant_collaborators rc
            WHERE rc.dining_spot_id = sales_transactions.dining_spot_id
            AND rc.user_id = auth.uid()
            AND rc.status = 'accepted'
        )
        OR EXISTS (
            SELECT 1 FROM admin_users WHERE user_id = auth.uid()
        )
    )
);

-- Owners and collaborators can insert sales
DROP POLICY IF EXISTS "Owners can insert sales transactions" ON sales_transactions;
CREATE POLICY "Owners can insert sales transactions" ON sales_transactions
FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
        EXISTS (
            SELECT 1 FROM dining_spots ds
            WHERE ds.id = sales_transactions.dining_spot_id
            AND ds.owner_id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM restaurant_collaborators rc
            WHERE rc.dining_spot_id = sales_transactions.dining_spot_id
            AND rc.user_id = auth.uid()
            AND rc.status = 'accepted'
        )
        OR EXISTS (
            SELECT 1 FROM admin_users WHERE user_id = auth.uid()
        )
    )
);

-- Owners can delete their sales
DROP POLICY IF EXISTS "Owners can delete sales transactions" ON sales_transactions;
CREATE POLICY "Owners can delete sales transactions" ON sales_transactions
FOR DELETE USING (
    auth.uid() IS NOT NULL
    AND (
        EXISTS (
            SELECT 1 FROM dining_spots ds
            WHERE ds.id = sales_transactions.dining_spot_id
            AND ds.owner_id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM admin_users WHERE user_id = auth.uid()
        )
    )
);

-- =============================================================================
-- RLS Policies for transaction_items
-- =============================================================================

-- Users can view transaction items if they can view the parent transaction
DROP POLICY IF EXISTS "Owners can view transaction items" ON transaction_items;
CREATE POLICY "Owners can view transaction items" ON transaction_items
FOR SELECT USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
        SELECT 1 FROM sales_transactions st
        JOIN dining_spots ds ON ds.id = st.dining_spot_id
        WHERE st.id = transaction_items.transaction_id
        AND (
            ds.owner_id = auth.uid()
            OR EXISTS (
                SELECT 1 FROM restaurant_collaborators rc
                WHERE rc.dining_spot_id = ds.id
                AND rc.user_id = auth.uid()
                AND rc.status = 'accepted'
            )
            OR EXISTS (
                SELECT 1 FROM admin_users WHERE user_id = auth.uid()
            )
        )
    )
);

-- Users can insert transaction items if they can insert into the parent transaction
DROP POLICY IF EXISTS "Owners can insert transaction items" ON transaction_items;
CREATE POLICY "Owners can insert transaction items" ON transaction_items
FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
        SELECT 1 FROM sales_transactions st
        JOIN dining_spots ds ON ds.id = st.dining_spot_id
        WHERE st.id = transaction_items.transaction_id
        AND (
            ds.owner_id = auth.uid()
            OR EXISTS (
                SELECT 1 FROM restaurant_collaborators rc
                WHERE rc.dining_spot_id = ds.id
                AND rc.user_id = auth.uid()
                AND rc.status = 'accepted'
            )
            OR EXISTS (
                SELECT 1 FROM admin_users WHERE user_id = auth.uid()
            )
        )
    )
);

-- =============================================================================
-- RLS Policies for admin_audit_logs
-- =============================================================================

-- Only admins can view audit logs
DROP POLICY IF EXISTS "Admins can view audit logs" ON admin_audit_logs;
CREATE POLICY "Admins can view audit logs" ON admin_audit_logs
FOR SELECT USING (
    EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- Only admins can insert audit logs
DROP POLICY IF EXISTS "Admins can insert audit logs" ON admin_audit_logs;
CREATE POLICY "Admins can insert audit logs" ON admin_audit_logs
FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- =============================================================================
-- Updated_at trigger for sales_transactions
-- =============================================================================
CREATE OR REPLACE FUNCTION update_sales_transactions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_sales_transactions_updated_at ON sales_transactions;
CREATE TRIGGER trigger_update_sales_transactions_updated_at
    BEFORE UPDATE ON sales_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_sales_transactions_updated_at();

-- =============================================================================
-- daily_sales_summary - Aggregated view for quick sales reporting
-- =============================================================================
DROP VIEW IF EXISTS daily_sales_summary;

CREATE VIEW daily_sales_summary AS
SELECT 
    st.dining_spot_id,
    DATE(st.sold_at) AS sale_date,
    COUNT(*)::INTEGER AS total_transactions,
    COALESCE(SUM(st.total_amount), 0) AS total_revenue,
    COALESCE(SUM(st.items_count), 0)::INTEGER AS total_items_sold,
    CASE 
        WHEN COUNT(*) > 0 THEN ROUND(SUM(st.total_amount) / COUNT(*), 2)
        ELSE 0 
    END AS average_order_value
FROM sales_transactions st
GROUP BY st.dining_spot_id, DATE(st.sold_at);
