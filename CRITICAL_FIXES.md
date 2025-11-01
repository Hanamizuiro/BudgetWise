# 🚨 Critical Issues & Fixes

## Issues Identified

### 1. ❌ Email Verification Redirect (Unauthorized Routes)
**Problem**: After clicking email verification link, user sees "unauthorized routes" error
**Root Cause**: The deep link handler tries to navigate to routes before authentication completes

### 2. ❌ Menu Not Showing After SQL Migration
**Problem**: Menu tab shows "Menu not available yet" even though menus exist
**Root Cause**: SQL migration creates `menu_categories` table, but code expects `menu_sections` table

### 3. ❌ "Locate on Map" Button Not Working
**Problem**: Button exists but function not implemented
**Root Cause**: `onLocateOnMap` prop is missing in RestaurantBottomSheet

### 4. ❌ Price Range Display Issue
**Problem**: Shows 1-4 stars instead of actual min-max prices
**Root Cause**: `price_range` is stored as integer (1-4) instead of calculating from actual menu item prices

---

## Solutions

### Fix 1: Email Verification Deep Link Handler

**File**: `app/_layout.tsx`

**Issue**: Navigation happens before session is fully established
**Solution**: Add proper loading state and delay navigation

### Fix 2: Menu Database Schema Mismatch

**CRITICAL**: Your SQL migration file has a naming conflict!

**In `restaurantownersadminaccount.sql`**:
- Line 56: Creates table `menu_categories` ❌
- But your code uses `menu_sections` ✅

**Two options**:
1. **Option A**: Rename table in SQL (RECOMMENDED if not in production)
2. **Option B**: Update all code to use `menu_categories`

### Fix 3: Add "Locate on Map" Functionality

**Files to update**:
- `app/(tabs)/Map.tsx` - Add `centerOnLocation` function
- `components/features/restaurant/RestaurantBottomSheet.tsx` - Add button

### Fix 4: Dynamic Price Range Calculation

**Files to update**:
- Create trigger to auto-calculate price range from menu items
- Update `dining_spots` display logic

---

## Immediate Action Required

### Step 1: Check Your Database

Run this query in Supabase SQL Editor:

```sql
-- Check which table exists
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('menu_sections', 'menu_categories', 'menu_items');
```

### Step 2: Choose Your Path

**If `menu_categories` exists** → Rename it to `menu_sections`
**If `menu_sections` exists** → Your migration didn't run properly
**If neither exists** → You need to run a migration

---

## Files I Will Create/Update

1. ✅ Migration fix script
2. ✅ Updated Map.tsx with locate function
3. ✅ Updated RestaurantBottomSheet with locate button
4. ✅ Updated _layout.tsx with better deep link handling
5. ✅ Price range calculation trigger

Ready to proceed with fixes?
