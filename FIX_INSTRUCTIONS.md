# 🔧 STEP-BY-STEP FIX INSTRUCTIONS

## Critical Issues Fixed

✅ **Issue 1**: Email verification redirect → Fixed deep link handler with proper session management  
✅ **Issue 2**: Menu not showing → SQL migration script to rename `menu_categories` to `menu_sections`  
✅ **Issue 3**: "Locate on Map" not working → Added button and functionality  
✅ **Issue 4**: Price range showing 1-4 → Now calculates from actual menu prices  

---

## 🚀 EXECUTE THESE STEPS IN ORDER

### Step 1: Run the Database Migration

**Open Supabase SQL Editor and run this:**

```sql
e:\Projects\BudgetWise\supabase\migrations\fix_critical_issues.sql
```

This will:
- Rename `menu_categories` to `menu_sections` (fixes menu display)
- Add `min_price`, `max_price`, `price_range_text` columns
- Create triggers to auto-calculate price ranges from menu items
- Update all existing restaurants with calculated price ranges

**Expected Output:**
```
NOTICE:  Successfully renamed menu_categories to menu_sections
NOTICE:  Price ranges calculated for all restaurants
```

### Step 2: Verify Menu Fix

Run this query in Supabase:

```sql
-- Check that menus are accessible
SELECT 
    ds.name as restaurant_name,
    COUNT(ms.id) as section_count,
    COUNT(mi.id) as item_count
FROM dining_spots ds
LEFT JOIN menu_sections ms ON ds.id = ms.dining_spot_id
LEFT JOIN menu_items mi ON ds.id = mi.dining_spot_id
GROUP BY ds.id, ds.name
ORDER BY ds.name;
```

You should see your restaurants with their menu counts.

### Step 3: Verify Price Range Calculation

```sql
-- Check calculated price ranges
SELECT 
    name,
    price_range as old_range,
    min_price,
    max_price,
    price_range_text
FROM dining_spots
WHERE min_price IS NOT NULL
ORDER BY name;
```

You should see actual price ranges like "₱50 - ₱400" instead of just 1-4.

### Step 4: Clear App Cache and Restart

**In your terminal:**

```powershell
# Stop the running app (Ctrl+C)

# Clear all caches
npx expo start -c
```

### Step 5: Test Each Fix

**Test 1 - Email Verification:**
1. Sign up with a new email
2. Check your email
3. Click the verification link
4. You should see "Email verified successfully!" alert
5. App should navigate to main screen (not "unauthorized routes")

**Test 2 - Menu Display:**
1. Open any restaurant that has menu items
2. Click "Menu" tab
3. You should see menu categories and items
4. If you see "Menu not available yet" but you have menu items → Run Step 1 again

**Test 3 - Locate on Map:**
1. Open any restaurant bottom sheet
2. You should see 3-4 buttons at top: [Foodpanda (if available)] [Location Pin] [Directions] [Heart]
3. Click the Location Pin button (📍)
4. Map should zoom to restaurant location

**Test 4 - Dynamic Price Range:**
1. Open any restaurant with menu items
2. Go to "Overview" tab
3. Under "Price Range" you should see actual prices like "₱50 - ₱400"
4. Below it says "Based on current menu prices"

---

## 🐛 Troubleshooting

### Problem: Menu still not showing

**Solution:**
```sql
-- Check if column was renamed
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'menu_items' 
AND column_name IN ('category_id', 'section_id');
```

If you see `category_id` instead of `section_id`, the migration didn't fully complete. Run:

```sql
-- Manual fix
ALTER TABLE menu_items 
RENAME COLUMN category_id TO section_id;
```

### Problem: "Locate on Map" button missing

Check that these files were updated:
- ✅ `app/(tabs)/Map.tsx` - Has `centerOnLocation` function
- ✅ `app/(tabs)/Map.tsx` - Passes `onLocateOnMap` prop
- ✅ `components/features/restaurant/RestaurantBottomSheet.tsx` - Has button

### Problem: Price range still shows 1-4

Run this to recalculate:

```sql
-- Recalculate all price ranges
DO $$
DECLARE
    spot_record RECORD;
BEGIN
    FOR spot_record IN 
        SELECT DISTINCT dining_spot_id 
        FROM menu_items 
        WHERE is_available = TRUE
    LOOP
        PERFORM calculate_dining_spot_price_range(spot_record.dining_spot_id);
    END LOOP;
END $$;
```

### Problem: Email verification still shows "unauthorized routes"

Check console logs:
```
[Deep Link] Received: ...
[Deep Link] Session set successfully: ...
```

If you don't see these, check:
1. Supabase Email Settings → Confirm URL is set to your app scheme: `budgetwise://`
2. `app.json` → `scheme` should be `"budgetwise"`

---

## 📊 Verification Checklist

After completing all steps, verify:

- [ ] Email verification redirects correctly
- [ ] Menu tab shows categories and items
- [ ] "Locate on Map" button works and zooms to restaurant
- [ ] Price range shows actual prices (e.g., "₱50 - ₱400")
- [ ] No TypeScript errors
- [ ] App doesn't crash on deep links

---

## 📝 What Changed

### Files Modified:
1. `app/_layout.tsx` - Better deep link handling with session management
2. `app/(tabs)/Map.tsx` - Added `centerOnLocation` function and prop
3. `components/features/restaurant/RestaurantBottomSheet.tsx` - Added "Locate on Map" button
4. `components/features/restaurant/tabs/OverviewTab.tsx` - Show dynamic price ranges
5. `services/restaurantService.ts` - Added `min_price`, `max_price`, `price_range_text` fields

### Files Created:
1. `supabase/migrations/fix_critical_issues.sql` - Database migration to fix all issues

### Database Changes:
1. Table `menu_categories` → renamed to `menu_sections`
2. Column `category_id` → renamed to `section_id` (in menu_items)
3. New columns: `min_price`, `max_price`, `price_range_text` (in dining_spots)
4. New function: `calculate_dining_spot_price_range()`
5. New trigger: Auto-updates price range when menu items change

---

## 🎯 Expected Behavior After Fixes

### Email Verification Flow:
```
1. User clicks verification link in email
   ↓
2. App opens with deep link
   ↓
3. Session is set (tokens stored)
   ↓
4. Alert: "Email verified successfully!"
   ↓
5. Navigate to main app (/(tabs))
   ✅ No "unauthorized routes" error
```

### Menu Display Flow:
```
1. User opens restaurant
   ↓
2. Clicks "Menu" tab
   ↓
3. App fetches from menu_sections table
   ↓
4. Shows categories with items
   ✅ No "Menu not available yet" message
```

### Locate on Map Flow:
```
1. User opens restaurant bottom sheet
   ↓
2. Clicks location pin button
   ↓
3. Map camera animates to restaurant
   ↓
4. Zooms to level 17 (close-up view)
   ✅ Restaurant is centered on screen
```

### Dynamic Price Range Flow:
```
1. Restaurant owner adds menu items (₱50, ₱400)
   ↓
2. Trigger calculates: min=50, max=400
   ↓
3. Updates price_range_text = "₱50 - ₱400"
   ↓
4. User sees actual range in Overview tab
   ✅ Not just "1-4" stars
```

---

## 🆘 Still Having Issues?

1. Check console logs for errors
2. Run verification queries in Step 2 & 3
3. Ensure all files were saved
4. Try complete app restart: `npx expo start -c`
5. If menu_sections doesn't exist, you may need to run the restaurantownersadminaccount.sql migration first, then the fix

---

**Ready to execute?** Follow steps 1-5 in order. Each step builds on the previous one.
