-- Sales Tracking System for Restaurant Owners
-- Enables simple order logging and daily sales reports

-- Each completed sale/transaction
CREATE TABLE IF NOT EXISTS sales_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
    total_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    items_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    -- For offline sync tracking
    local_id TEXT, -- Client-generated ID for offline transactions
    synced_at TIMESTAMPTZ, -- When this was synced from offline
    sold_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Items in each sale (for best-seller tracking)
CREATE TABLE IF NOT EXISTS transaction_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),  
    transaction_id UUID NOT NULL REFERENCES sales_transactions(id) ON DELETE CASCADE,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
    menu_item_name TEXT NOT NULL, -- Denormalized for speed and offline
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price DECIMAL(10,2) NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast daily queries
CREATE INDEX IF NOT EXISTS idx_sales_by_spot_date ON sales_transactions(dining_spot_id, sold_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_by_date ON sales_transactions(sold_at DESC);
CREATE INDEX IF NOT EXISTS idx_transaction_items_by_transaction ON transaction_items(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_by_menu_item ON transaction_items(menu_item_id);
CREATE INDEX IF NOT EXISTS idx_sales_local_id ON sales_transactions(local_id) WHERE local_id IS NOT NULL;

-- RLS Policies
ALTER TABLE sales_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_items ENABLE ROW LEVEL SECURITY;

-- Owners can manage their own sales
CREATE POLICY "Owners can view own sales" ON sales_transactions
    FOR SELECT USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Owners can insert own sales" ON sales_transactions
    FOR INSERT WITH CHECK (
        dining_spot_id IN (
            SELECT id FROM dining_spots WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Owners can update own sales" ON sales_transactions
    FOR UPDATE USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots WHERE owner_id = auth.uid()
        )
    );

CREATE POLICY "Owners can delete own sales" ON sales_transactions
    FOR DELETE USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots WHERE owner_id = auth.uid()
        )
    );

-- Transaction items follow parent transaction
CREATE POLICY "Owners can view own transaction items" ON transaction_items
    FOR SELECT USING (
        transaction_id IN (
            SELECT id FROM sales_transactions WHERE dining_spot_id IN (
                SELECT id FROM dining_spots WHERE owner_id = auth.uid()
            )
        )
    );

CREATE POLICY "Owners can insert own transaction items" ON transaction_items
    FOR INSERT WITH CHECK (
        transaction_id IN (
            SELECT id FROM sales_transactions WHERE dining_spot_id IN (
                SELECT id FROM dining_spots WHERE owner_id = auth.uid()
            )
        )
    );

CREATE POLICY "Owners can delete own transaction items" ON transaction_items
    FOR DELETE USING (
        transaction_id IN (
            SELECT id FROM sales_transactions WHERE dining_spot_id IN (
                SELECT id FROM dining_spots WHERE owner_id = auth.uid()
            )
        )
    );

-- View for daily summaries (pre-aggregated for performance)
CREATE OR REPLACE VIEW daily_sales_summary AS
SELECT 
    dining_spot_id,
    DATE(sold_at) as sale_date,
    COUNT(*) as total_transactions,
    SUM(total_amount) as total_revenue,
    SUM(items_count) as total_items_sold,
    AVG(total_amount) as average_order_value
FROM sales_transactions
GROUP BY dining_spot_id, DATE(sold_at);

-- View for top sellers
CREATE OR REPLACE VIEW top_selling_items AS
SELECT 
    ti.menu_item_id,
    ti.menu_item_name,
    st.dining_spot_id,
    DATE(st.sold_at) as sale_date,
    SUM(ti.quantity) as total_quantity,
    SUM(ti.subtotal) as total_revenue
FROM transaction_items ti
JOIN sales_transactions st ON ti.transaction_id = st.id
GROUP BY ti.menu_item_id, ti.menu_item_name, st.dining_spot_id, DATE(st.sold_at);

-- Function to get hourly breakdown for a specific day
CREATE OR REPLACE FUNCTION get_hourly_sales(
    p_dining_spot_id UUID,
    p_date DATE
)
RETURNS TABLE (
    hour INTEGER,
    transaction_count BIGINT,
    revenue DECIMAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        EXTRACT(HOUR FROM sold_at)::INTEGER as hour,
        COUNT(*) as transaction_count,
        COALESCE(SUM(total_amount), 0) as revenue
    FROM sales_transactions
    WHERE dining_spot_id = p_dining_spot_id
      AND DATE(sold_at) = p_date
    GROUP BY EXTRACT(HOUR FROM sold_at)
    ORDER BY hour;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
