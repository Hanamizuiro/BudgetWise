# RLS Policy Migrations - Installation Instructions

## Overview

This document explains how to run the RLS policy migrations to fix 42501 "row violates row-level security policy" errors in the BudgetWise app.

## Migration Files

Three migration files have been prepared (run in this order):

1. **20260204_create_sales_and_audit_tables.sql** - Creates missing tables + their RLS policies
   - `sales_transactions` - Records of sales made at dining spots
   - `transaction_items` - Individual items in each sale
   - `admin_audit_logs` - Audit trail for admin actions
   - Includes all RLS policies for these tables

2. **menu_items_rls.sql** - RLS policies for menu_items, menu_sections, menu_item_variants
   - INSERT policy: Owners/collaborators/admins can create menu items
   - UPDATE policy: Owners/collaborators/admins can edit menu items
   - DELETE policy: Owners/collaborators/admins can delete menu items

3. **comprehensive_rls_policies.sql** - RLS policies for all other tables
   - users_profiles: Users can manage their own profile
   - restaurant_owners: Users manage their own owner record
   - restaurant_collaborators: Owners invite collaborators
   - reports: Users create reports, admins manage all
   - support_messages: Users create messages, admins manage
   - campus_services: Admins manage campus services
   - service_items: Admins manage service items
   - menu_item_price_history: Owners can track price history
   - dining_spots: Additional INSERT/DELETE policies for admins
   - reviews: Added DELETE policies

**Note:** The sales and audit tables are now created in `20260204_create_sales_and_audit_tables.sql`.

## How to Run the Migrations

### Step 1: Go to Supabase Dashboard

1. Go to https://supabase.com and log in
2. Select your BudgetWise project

### Step 2: Access SQL Editor

1. Click **SQL Editor** in the left sidebar
2. Click **+ New Query** to create a new query

### Step 3: Run 20260204_create_sales_and_audit_tables.sql First

1. Copy the entire contents of `supabase/migrations/20260204_create_sales_and_audit_tables.sql`
2. Paste it into the SQL Editor
3. Click **Run** button
4. Wait for the query to complete (should show "Success" with no errors)

### Step 4: Run menu_items_rls.sql Second

1. Click **+ New Query** to create another query
2. Copy the entire contents of `supabase/migrations/menu_items_rls.sql`
3. Paste it into the SQL Editor
4. Click **Run** button
5. Wait for the query to complete (should show "Success" with no errors)

### Step 5: Run comprehensive_rls_policies.sql Third

1. Click **+ New Query** to create another query
2. Copy the entire contents of `supabase/migrations/comprehensive_rls_policies.sql`
3. Paste it into the SQL Editor
4. Click **Run** button
5. Wait for the query to complete (should show "Success" with no errors)

## Verification

After running both migrations, the following should work without 42501 errors:

✅ **Restaurant owners can:**

- Create menu items for their restaurants
- Edit menu items
- Delete menu items
- Invite collaborators
- Update collaborator permissions
- Remove collaborators

✅ **Collaborators can:**

- Create/edit/delete menu items for their assigned restaurants (when status = 'accepted')
- Update their acceptance status
- Remove themselves from collaboration

✅ **Admins can:**

- Manage all menu items, dining spots, and other resources
- Create/edit/delete campus services
- Manage reports and support messages

✅ **Regular users can:**

- Manage their own profile
- Submit reports
- Create reviews

## Troubleshooting

### Error: "relation 'X' does not exist"

- This means table X doesn't exist in your database
- DO NOT run the migration if you see this error
- Contact the development team to ensure your database is properly set up

### Error: "42809: 'X' is not a table"

- This indicates you ran a migration against a table that doesn't exist
- Re-check that you're using the correct Supabase project
- Verify all tables are created by checking the Schema view in Supabase

### Migration runs but app still gets 42501 errors

- Ensure RLS is enabled on all affected tables
- Verify the auth context is being passed correctly from the client
- Check that `admin_users` table has entries for admin users
- Review policy conditions to ensure they match your authentication flow

## What These Migrations Do

### RLS (Row-Level Security) Policies

- Restrict database access based on the authenticated user
- Prevent unauthorized INSERT, UPDATE, DELETE operations
- Use `auth.uid()` to check the current user's ID
- Use `EXISTS` subqueries to verify ownership/permissions

### Policy Logic

- **Owner Check**: `EXISTS (SELECT 1 FROM dining_spots WHERE id = X AND owner_id = auth.uid())`
- **Collaborator Check**: `EXISTS (SELECT 1 FROM restaurant_collaborators WHERE ... AND status = 'accepted')`
- **Admin Check**: `EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())`

## Related Code Changes

The following code changes were made in parallel to ensure proper error handling:

- Converted `.single()` to `.maybeSingle()` in 35+ locations to handle empty result sets gracefully
- Added null checks after `.maybeSingle()` queries
- Improved error logging in nutrition API integration

These migrations complete the database security setup for the BudgetWise app.
