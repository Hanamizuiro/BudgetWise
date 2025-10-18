# How to Set Restaurant Owners for Menu Editing

## Overview

Restaurant owners can edit their menus once they're assigned as the owner. Here's how to set it up.

---

## Prerequisites

1. **Run the owner_id migration** (if not already done):
   - File: `supabase/migrations/20251018_add_owner_id.sql`
   - This adds the `owner_id` column to `dining_spots` table

2. **Have a user account** that will be the restaurant owner
   - User must be signed up in your app
   - You need their user ID from the `auth.users` table

---

## Method 1: Using Supabase Dashboard (Easiest)

### Step 1: Get the User ID

1. Go to Supabase Dashboard → Authentication → Users
2. Find the user who should own the restaurant
3. Copy their **User ID** (UUID format)
   - Example: `8f7e6d5c-4b3a-2918-7e6f-5d4c3b2a1908`

### Step 2: Get the Restaurant ID

1. Go to Table Editor → `dining_spots`
2. Find the restaurant you want to assign
3. Copy the restaurant's **id** (UUID format)

### Step 3: Assign Owner

1. In the `dining_spots` table, find your restaurant row
2. Click on the `owner_id` cell for that restaurant
3. Paste the User ID you copied in Step 1
4. Save the change

**Done!** That user is now the owner and can edit the menu.

---

## Method 2: Using SQL (Faster for Multiple Assignments)

### Assign a Single Restaurant

```sql
-- Replace with actual IDs
UPDATE dining_spots
SET owner_id = 'USER_ID_HERE'
WHERE id = 'RESTAURANT_ID_HERE';
```

**Example**:
```sql
UPDATE dining_spots
SET owner_id = '8f7e6d5c-4b3a-2918-7e6f-5d4c3b2a1908'
WHERE id = '550e8400-e29b-41d4-a716-446655440000';
```

### Assign Multiple Restaurants to One Owner

```sql
-- Assign all "McDonald's" restaurants to one owner
UPDATE dining_spots
SET owner_id = 'USER_ID_HERE'
WHERE name LIKE '%McDonald%';
```

### Assign Based on Email

If you know the owner's email:

```sql
-- First, find the user ID from email
SELECT id FROM auth.users WHERE email = 'owner@example.com';

-- Then assign (replace the subquery user ID)
UPDATE dining_spots
SET owner_id = (
    SELECT id FROM auth.users WHERE email = 'owner@example.com'
)
WHERE id = 'RESTAURANT_ID_HERE';
```

### Assign Based on Restaurant Name

```sql
UPDATE dining_spots
SET owner_id = (
    SELECT id FROM auth.users WHERE email = 'owner@restaurant.com'
)
WHERE name = 'Exact Restaurant Name';
```

---

## Method 3: Owner Claims (Future Feature - Coming Soon)

In the future, you can implement a "Claim Restaurant" feature where:

1. Owner searches for their restaurant
2. Requests ownership
3. Admin approves the request
4. Ownership is automatically assigned

**Not implemented yet** - this is manual for now.

---

## Verify Ownership

### Check Who Owns a Restaurant

```sql
SELECT 
    ds.name as restaurant_name,
    u.email as owner_email,
    ds.owner_id
FROM dining_spots ds
LEFT JOIN auth.users u ON ds.owner_id = u.id
WHERE ds.id = 'RESTAURANT_ID_HERE';
```

### List All Restaurants with Owners

```sql
SELECT 
    ds.name as restaurant,
    u.email as owner,
    ds.owner_id
FROM dining_spots ds
LEFT JOIN auth.users u ON ds.owner_id = u.id
WHERE ds.owner_id IS NOT NULL
ORDER BY ds.name;
```

### List Unowned Restaurants

```sql
SELECT id, name, address
FROM dining_spots
WHERE owner_id IS NULL
ORDER BY name;
```

---

## What Owners Can Do

Once assigned as owner, they can:

### ✅ Create Menu Categories
```sql
INSERT INTO menu_categories (dining_spot_id, name, description, display_order)
VALUES ('RESTAURANT_ID', 'Appetizers', 'Starters', 1);
```

### ✅ Create Menu Items
```sql
INSERT INTO menu_items (category_id, dining_spot_id, name, price, description)
VALUES ('CATEGORY_ID', 'RESTAURANT_ID', 'Spring Rolls', 120, 'Crispy rolls');
```

### ✅ Update Menu Items
```sql
UPDATE menu_items
SET price = 150, description = 'Updated description'
WHERE id = 'ITEM_ID' AND dining_spot_id IN (
    SELECT id FROM dining_spots WHERE owner_id = auth.uid()
);
```

### ✅ Delete Menu Items
```sql
DELETE FROM menu_items
WHERE id = 'ITEM_ID' AND dining_spot_id IN (
    SELECT id FROM dining_spots WHERE owner_id = auth.uid()
);
```

---

## Row Level Security (RLS)

The database has RLS policies that:

1. **Anyone can VIEW** menus (read-only)
2. **Only owners can EDIT** their own restaurant menus
3. **Automatic protection** - owners can't edit other restaurants

### RLS Policies in Effect

```sql
-- Owners can only manage THEIR restaurants' menus
CREATE POLICY "Restaurant owners can manage their menu categories"
    ON menu_categories FOR ALL
    USING (
        dining_spot_id IN (
            SELECT id FROM dining_spots WHERE owner_id = auth.uid()
        )
    );
```

This means:
- ✅ Owner can edit their own menus
- ❌ Owner CANNOT edit other restaurants' menus
- ✅ Everyone can VIEW all menus

---

## Remove Ownership

### Remove Owner from a Restaurant

```sql
UPDATE dining_spots
SET owner_id = NULL
WHERE id = 'RESTAURANT_ID_HERE';
```

### Transfer Ownership

```sql
-- Transfer from one owner to another
UPDATE dining_spots
SET owner_id = 'NEW_OWNER_USER_ID'
WHERE id = 'RESTAURANT_ID_HERE';
```

---

## Testing Ownership

### Test if User Can Edit Menu

1. Sign in as the owner user
2. Try to create a menu item:
   ```sql
   INSERT INTO menu_items (category_id, dining_spot_id, name, price)
   VALUES ('CATEGORY_ID', 'RESTAURANT_ID', 'Test Item', 100);
   ```

3. **Should succeed** if owner is correctly assigned
4. **Should fail** if not the owner

### Test Protection

Try to edit another restaurant's menu:
```sql
-- This should FAIL if you're not the owner
UPDATE menu_items
SET price = 999
WHERE dining_spot_id = 'SOMEONE_ELSES_RESTAURANT_ID';
```

---

## Quick Reference Commands

### Get All Info for Assignment

```sql
-- Find user by email
SELECT id, email FROM auth.users WHERE email LIKE '%search%';

-- Find restaurant by name
SELECT id, name FROM dining_spots WHERE name LIKE '%search%';

-- Assign ownership
UPDATE dining_spots
SET owner_id = 'USER_ID'
WHERE id = 'RESTAURANT_ID';

-- Verify
SELECT 
    ds.name,
    u.email as owner
FROM dining_spots ds
JOIN auth.users u ON ds.owner_id = u.id
WHERE ds.id = 'RESTAURANT_ID';
```

---

## Troubleshooting

### "Permission denied" when creating menu items

**Problem**: User is not set as owner

**Solution**:
```sql
-- Check if owner_id is set
SELECT id, name, owner_id FROM dining_spots WHERE id = 'RESTAURANT_ID';

-- If NULL, assign the user
UPDATE dining_spots SET owner_id = 'USER_ID' WHERE id = 'RESTAURANT_ID';
```

### "Cannot edit this menu"

**Problem**: User trying to edit someone else's restaurant

**Solution**: Users can only edit their own restaurants. Check:
```sql
SELECT id, name, owner_id FROM dining_spots WHERE id = 'RESTAURANT_ID';
```

### Owner policies not working

**Problem**: May not have run the owner policies migration

**Solution**: Run this migration:
```sql
-- See: supabase/migrations/20251018_enable_menu_owner_policies.sql
```

---

## Future: Owner Management UI (Planned)

Future features to implement:

1. **Admin Panel**:
   - View all restaurants
   - Assign/remove owners
   - Approve ownership claims

2. **Owner Dashboard**:
   - See owned restaurants
   - Edit menus directly in app
   - Upload menu item photos
   - View analytics

3. **Ownership Claims**:
   - Owner requests ownership
   - Verification process (business documents)
   - Auto-approval or manual review

4. **Multiple Owners**:
   - Support for restaurant chains
   - Manager roles
   - Permission levels

---

## Summary

**To set a restaurant owner**:

1. Get User ID from `auth.users` table
2. Get Restaurant ID from `dining_spots` table
3. Run: `UPDATE dining_spots SET owner_id = 'USER_ID' WHERE id = 'RESTAURANT_ID'`
4. Owner can now edit their menu!

**Security**: RLS ensures owners can only edit their own restaurants.

**Current State**: Manual assignment via SQL
**Future**: UI-based ownership management system
