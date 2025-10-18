# How to Manually Create Restaurant Menus

MANG_INASAL ID = 322aa6d9-9395-4c47-a1c5-5db648650fda
KFC ID = 4ee7b705-4782-4aee-9044-27aba3c9e000
MCDONALDS ID = b0556cae-5763-4056-b542-b35ffb3ad39b

## Method 1: Using Supabase Dashboard (Easiest)

### Step 1: Get Your Restaurant ID

1. Go to Supabase Dashboard → Table Editor
2. Open the `dining_spots` table
3. Find your restaurant and copy its `id` (UUID format)
   - Example: `550e8400-e29b-41d4-a716-446655440000`

### Step 2: Create Menu Categories

1. In Supabase Dashboard → Table Editor, open `menu_categories` table
2. Click "Insert" → "Insert row"
3. Fill in the fields:
   ```
   dining_spot_id: [paste your restaurant ID]
   name: "Appetizers"
   description: "Start your meal with our delicious starters"
   display_order: 1
   is_active: true (checked)
   ```
4. Click "Save"
5. Repeat for other categories:
   - **Main Course** (display_order: 2)
   - **Desserts** (display_order: 3)
   - **Beverages** (display_order: 4)

### Step 3: Get Category IDs

1. In the `menu_categories` table, find the categories you just created
2. Copy the `id` for each category (you'll need these for menu items)

### Step 4: Create Menu Items

1. Open `menu_items` table
2. Click "Insert" → "Insert row"
3. Fill in the fields:
   ```
   category_id: [paste Appetizers category ID]
   dining_spot_id: [paste your restaurant ID]
   name: "Spring Rolls"
   description: "Crispy vegetable spring rolls with sweet chili sauce"
   price: 120
   is_available: true (checked)
   is_popular: false
   display_order: 1
   ```
4. Click "Save"
5. Repeat for all menu items in each category

### Example Menu Items Structure:

**Appetizers:**
- Spring Rolls - ₱120
- Calamari - ₱180
- Soup of the Day - ₱100

**Main Course:**
- Grilled Chicken - ₱250 (mark as popular)
- Beef Steak - ₱350 (mark as popular)
- Fish Fillet - ₱280
- Pasta Carbonara - ₱220

**Desserts:**
- Chocolate Cake - ₱150
- Fruit Salad - ₱100
- Ice Cream - ₱80

**Beverages:**
- Fresh Juice - ₱80
- Iced Coffee - ₱120
- Soft Drinks - ₱50
- Bottled Water - ₱30

---

## Method 2: Using SQL (Faster for Multiple Items)

### Step 1: Find Your Restaurant ID

```sql
SELECT id, name FROM dining_spots WHERE name LIKE '%YourRestaurantName%';
```

Copy the `id` from the result.

### Step 2: Run This SQL Template

Replace `YOUR_RESTAURANT_ID_HERE` with your actual restaurant ID:

```sql
-- Start transaction
BEGIN;

-- Variables (replace with your restaurant ID)
DO $$
DECLARE
    restaurant_id UUID := 'YOUR_RESTAURANT_ID_HERE'; -- REPLACE THIS!
    appetizers_id UUID;
    main_course_id UUID;
    desserts_id UUID;
    beverages_id UUID;
BEGIN
    -- Create Categories
    INSERT INTO menu_categories (dining_spot_id, name, description, display_order)
    VALUES 
        (restaurant_id, 'Appetizers', 'Start your meal with our delicious starters', 1)
    RETURNING id INTO appetizers_id;
    
    INSERT INTO menu_categories (dining_spot_id, name, description, display_order)
    VALUES 
        (restaurant_id, 'Main Course', 'Our signature main dishes', 2)
    RETURNING id INTO main_course_id;
    
    INSERT INTO menu_categories (dining_spot_id, name, description, display_order)
    VALUES 
        (restaurant_id, 'Desserts', 'Sweet endings to your meal', 3)
    RETURNING id INTO desserts_id;
    
    INSERT INTO menu_categories (dining_spot_id, name, description, display_order)
    VALUES 
        (restaurant_id, 'Beverages', 'Refreshing drinks to complement your meal', 4)
    RETURNING id INTO beverages_id;
    
    -- Create Appetizers
    INSERT INTO menu_items (category_id, dining_spot_id, name, description, price, display_order, is_available)
    VALUES 
        (appetizers_id, restaurant_id, 'Spring Rolls', 'Crispy vegetable spring rolls with sweet chili sauce', 120, 1, true),
        (appetizers_id, restaurant_id, 'Calamari', 'Fried squid rings with garlic aioli', 180, 2, true),
        (appetizers_id, restaurant_id, 'Soup of the Day', 'Ask your server for today''s special soup', 100, 3, true);
    
    -- Create Main Course
    INSERT INTO menu_items (category_id, dining_spot_id, name, description, price, display_order, is_available, is_popular)
    VALUES 
        (main_course_id, restaurant_id, 'Grilled Chicken', 'Herb-marinated grilled chicken with vegetables', 250, 1, true, true),
        (main_course_id, restaurant_id, 'Beef Steak', 'Premium beef steak with mashed potatoes', 350, 2, true, true),
        (main_course_id, restaurant_id, 'Fish Fillet', 'Pan-seared fish with lemon butter sauce', 280, 3, true, false),
        (main_course_id, restaurant_id, 'Pasta Carbonara', 'Creamy pasta with bacon and parmesan', 220, 4, true, false);
    
    -- Create Desserts
    INSERT INTO menu_items (category_id, dining_spot_id, name, description, price, display_order, is_available)
    VALUES 
        (desserts_id, restaurant_id, 'Chocolate Cake', 'Rich chocolate cake with vanilla ice cream', 150, 1, true),
        (desserts_id, restaurant_id, 'Fruit Salad', 'Fresh seasonal fruits with cream', 100, 2, true),
        (desserts_id, restaurant_id, 'Ice Cream', 'Choice of vanilla, chocolate, or strawberry', 80, 3, true);
    
    -- Create Beverages
    INSERT INTO menu_items (category_id, dining_spot_id, name, description, price, display_order, is_available)
    VALUES 
        (beverages_id, restaurant_id, 'Fresh Juice', 'Choice of orange, mango, or pineapple', 80, 1, true),
        (beverages_id, restaurant_id, 'Iced Coffee', 'Cold brew coffee with milk', 120, 2, true),
        (beverages_id, restaurant_id, 'Soft Drinks', 'Assorted soft drinks', 50, 3, true),
        (beverages_id, restaurant_id, 'Bottled Water', 'Purified bottled water', 30, 4, true);
    
END $$;

-- Commit transaction
COMMIT;
```

### Step 3: Verify Your Menu

```sql
-- Check categories
SELECT * FROM menu_categories WHERE dining_spot_id = 'YOUR_RESTAURANT_ID_HERE';

-- Check menu items
SELECT 
    mc.name as category,
    mi.name as item,
    mi.price,
    mi.is_popular
FROM menu_items mi
JOIN menu_categories mc ON mi.category_id = mc.id
WHERE mi.dining_spot_id = 'YOUR_RESTAURANT_ID_HERE'
ORDER BY mc.display_order, mi.display_order;
```

---

## Method 3: Using the Sample Data Migration

If you just want to test with sample data:

### Step 1: Run the sample data migration

In Supabase SQL Editor, run:
```sql
-- This will add menu to the FIRST restaurant in your database
-- See: supabase/migrations/20251018_insert_sample_menu_data.sql
```

Copy and paste the contents of `20251018_insert_sample_menu_data.sql` into SQL Editor and run it.

---

## Advanced Features

### Adding Dietary Tags

```sql
UPDATE menu_items
SET dietary_tags = ARRAY['vegetarian', 'vegan']
WHERE name = 'Spring Rolls';

UPDATE menu_items
SET dietary_tags = ARRAY['gluten-free']
WHERE name = 'Grilled Chicken';
```

Common tags: `vegetarian`, `vegan`, `gluten-free`, `halal`, `kosher`, `dairy-free`, `nut-free`

### Adding Spice Level

```sql
UPDATE menu_items
SET spice_level = 3  -- Scale of 0-5 (0 = not spicy, 5 = very spicy)
WHERE name = 'Spicy Chicken Wings';
```

### Adding Serving Size

```sql
UPDATE menu_items
SET serving_size = 'Serves 2'
WHERE name = 'Sharing Platter';

UPDATE menu_items
SET serving_size = '250g'
WHERE name = 'Beef Steak';
```

### Mark Items as Popular

```sql
UPDATE menu_items
SET is_popular = true
WHERE name IN ('Grilled Chicken', 'Beef Steak');
```

### Temporarily Out of Stock

```sql
UPDATE menu_items
SET is_available = false
WHERE name = 'Fish Fillet';

-- Make it available again
UPDATE menu_items
SET is_available = true
WHERE name = 'Fish Fillet';
```

---

## Testing Your Menu

1. Open your app
2. Navigate to any restaurant that has a menu
3. Click on the restaurant marker
4. Go to the **Menu** tab (second tab)
5. You should see all categories and items you created

---

## Bulk Insert Template (Copy-Paste Ready)

Use this template to quickly add multiple items. Just change the values:

```sql
-- Get your category ID first
SELECT id FROM menu_categories WHERE name = 'Main Course' AND dining_spot_id = 'YOUR_RESTAURANT_ID';

-- Then insert multiple items
INSERT INTO menu_items (category_id, dining_spot_id, name, description, price, display_order, is_available, is_popular)
VALUES 
    ('CATEGORY_ID_HERE', 'RESTAURANT_ID_HERE', 'Item 1', 'Description 1', 100, 1, true, false),
    ('CATEGORY_ID_HERE', 'RESTAURANT_ID_HERE', 'Item 2', 'Description 2', 150, 2, true, false),
    ('CATEGORY_ID_HERE', 'RESTAURANT_ID_HERE', 'Item 3', 'Description 3', 200, 3, true, true);
```

---

## Troubleshooting

### Error: "foreign key violation"
- Make sure the `dining_spot_id` exists in `dining_spots` table
- Make sure the `category_id` exists in `menu_categories` table

### Menu not showing in app
- Check `is_active = true` for categories
- Check `is_available = true` for menu items
- Make sure you're looking at the correct restaurant

### Items showing in wrong order
- Update the `display_order` field (lower numbers appear first)
```sql
UPDATE menu_items SET display_order = 1 WHERE name = 'Item to show first';
```

---

## Quick Reference: Field Types

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| name | text | ✅ | Item name |
| description | text | ❌ | Item description |
| price | numeric | ✅ | Price in pesos (e.g., 120.50) |
| image_url | text | ❌ | URL to item image |
| is_available | boolean | ❌ | Default: true |
| is_popular | boolean | ❌ | Default: false |
| dietary_tags | text[] | ❌ | Array of tags |
| spice_level | integer | ❌ | 0-5 scale |
| serving_size | text | ❌ | e.g., "Serves 2" |
| display_order | integer | ❌ | Default: 0 |

---

## Next Steps

After creating your menu:
1. Test it in the app
2. Add images to popular items
3. Update prices seasonally
4. Mark bestsellers as popular
5. Add dietary information for customers with restrictions
