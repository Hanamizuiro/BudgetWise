-- Fix RLS policies for sales_transactions and transaction_items
-- The owner_id in dining_spots references restaurant_owners.id, not auth.uid() directly
-- We need to check through the restaurant_owners table

-- Drop existing policies
DROP POLICY IF EXISTS "Owners can view own sales" ON sales_transactions;
DROP POLICY IF EXISTS "Owners can insert own sales" ON sales_transactions;
DROP POLICY IF EXISTS "Owners can update own sales" ON sales_transactions;
DROP POLICY IF EXISTS "Owners can delete own sales" ON sales_transactions;

DROP POLICY IF EXISTS "Owners can view own transaction items" ON transaction_items;
DROP POLICY IF EXISTS "Owners can insert own transaction items" ON transaction_items;
DROP POLICY IF EXISTS "Owners can delete own transaction items" ON transaction_items;

-- Recreate sales_transactions policies with correct owner check
-- Owner check: dining_spots.owner_id -> restaurant_owners.id where restaurant_owners.user_id = auth.uid()

CREATE POLICY "Owners can view own sales" ON sales_transactions
    FOR SELECT USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can insert own sales" ON sales_transactions
    FOR INSERT WITH CHECK (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can update own sales" ON sales_transactions
    FOR UPDATE USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can delete own sales" ON sales_transactions
    FOR DELETE USING (
        dining_spot_id IN (
            SELECT ds.id FROM dining_spots ds
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

-- Recreate transaction_items policies
CREATE POLICY "Owners can view own transaction items" ON transaction_items
    FOR SELECT USING (
        transaction_id IN (
            SELECT st.id FROM sales_transactions st
            JOIN dining_spots ds ON st.dining_spot_id = ds.id
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can insert own transaction items" ON transaction_items
    FOR INSERT WITH CHECK (
        transaction_id IN (
            SELECT st.id FROM sales_transactions st
            JOIN dining_spots ds ON st.dining_spot_id = ds.id
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

CREATE POLICY "Owners can delete own transaction items" ON transaction_items
    FOR DELETE USING (
        transaction_id IN (
            SELECT st.id FROM sales_transactions st
            JOIN dining_spots ds ON st.dining_spot_id = ds.id
            JOIN restaurant_owners ro ON ds.owner_id = ro.id
            WHERE ro.user_id = auth.uid()
        )
    );

-- Also add admin policies so admins can manage all sales
CREATE POLICY "Admins can view all sales" ON sales_transactions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can insert all sales" ON sales_transactions
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can update all sales" ON sales_transactions
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can delete all sales" ON sales_transactions
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

-- Admin policies for transaction items
CREATE POLICY "Admins can view all transaction items" ON transaction_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can insert all transaction items" ON transaction_items
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can delete all transaction items" ON transaction_items
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM admin_users
            WHERE user_id = auth.uid()
        )
    );

-- Add comment
COMMENT ON POLICY "Owners can insert own sales" ON sales_transactions IS 
'Allow restaurant owners to insert sales for their own dining spots. Owner check goes through restaurant_owners table.';
