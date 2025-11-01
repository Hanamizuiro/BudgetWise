# Database Migration Instructions

## Issues Fixed

1. **Personalized Recommendations Type Mismatch** - Fixed column type mismatches in SQL function (UPDATED - uses explicit column selection)
2. **Price Range Display** - Updated all price range display logic to prioritize calculated values from menu items
3. **"Locate on Map" Navigation** - Fixed pathname to directly navigate to Map tab with coordinates

## Files to Run in Supabase SQL Editor

Run these SQL files in order:

### 1. Fix Personalized Recommendations Function (CRITICAL - UPDATED)

**File:** `supabase/migrations/fix_personalized_recommendations_type.sql`

**What it does:**

- Fixes the type mismatch error: "structure of query does not match function result type"
- Uses explicit column selection instead of `ds.*` to match RETURNS TABLE exactly
- Changes `longitude` and `latitude` from `DOUBLE PRECISION` to `NUMERIC` to match the actual table schema
- Ensures all columns match the expected TypeScript DiningSpot interface

**How to run:**

1. Open Supabase Dashboard
2. Go to SQL Editor
3. Copy and paste the entire contents of `fix_personalized_recommendations_type.sql`
4. Click "Run"
5. **IMPORTANT:** Make sure to run this updated version that explicitly lists all columns

### 2. Recalculate All Price Ranges (RECOMMENDED)

**File:** `supabase/migrations/recalculate_all_price_ranges.sql`

**What it does:**

- Manually recalculates price ranges for all restaurants with menu items
- Updates `min_price`, `max_price`, and `price_range_text` columns
- Shows a verification query to confirm the updates

**How to run:**

1. Open Supabase Dashboard
2. Go to SQL Editor
3. Copy and paste the entire contents of `recalculate_all_price_ranges.sql`
4. Click "Run"
5. Check the results table to verify price ranges are correct

## Expected Results

After running both migrations:

1. **"For You" screen should work without errors**
   - No more "structure of query does not match function result type" error
   - Top 3 most reviewed restaurants will display

2. **Price ranges should show actual values**
   - Before: "₱200-400" (static fallback)
   - After: "₱40-252" (calculated from menu items)

## Frontend Changes Made

Updated price range display logic in all components:

- `app/(tabs)/FavoriteScreen.tsx`
- `app/(tabs)/RecommendedScreen.tsx`
- `components/features/restaurant/RestaurantDetailScreen.tsx`
- `components/features/restaurant/tabs/OverviewTab.tsx`

**New Logic:**

1. First priority: Use `price_range_text` if available (e.g., "₱40 - ₱252")
2. Second priority: Format from `min_price` and `max_price` if available
3. Fallback: Use static mapping based on `price_range` category (1-4)

**Updated Static Mappings:**

- Category 1: ₱0-100 (Budget)
- Category 2: ₱101-300 (Moderate)
- Category 3: ₱301-600 (Expensive)
- Category 4: ₱601+ (Premium)

## Testing

After running the migrations:

1. **Test Personalized Recommendations:**
   - Open the "For You" tab
   - Should show top 3 most reviewed restaurants without errors
   - Check console - no more type mismatch errors

2. **Test Price Range Display:**
   - Open any restaurant with menu items
   - Price range should show actual min-max (e.g., "₱40 - ₱252")
   - Not the old static values (e.g., "₱200-400")

3. **Test in Multiple Screens:**
   - Map screen (bottom sheet)
   - Favorites screen
   - For You screen
   - Restaurant detail screen

## Troubleshooting

**If price ranges still show old values:**

1. Make sure you ran `recalculate_all_price_ranges.sql`
2. Close and restart the app (clear cache)
3. Pull to refresh on the screen showing old data

**If "For You" still shows errors:**

1. Make sure you ran `fix_personalized_recommendations_type.sql`
2. Check if the function was created successfully in Supabase
3. Verify the function signature matches the DiningSpot type in TypeScript

**If some restaurants still don't have price_range_text:**

- They might not have menu items yet
- The fallback logic will show the static category mapping
- Add menu items through the admin panel to get actual price ranges
