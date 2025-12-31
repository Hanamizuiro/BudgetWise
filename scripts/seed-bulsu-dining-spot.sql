-- =============================================================================
-- Test Dining Spot: Kusina ni Aling Nena (Near Bulacan State University)
-- =============================================================================
-- Run this script in Supabase SQL Editor to create test data
-- Includes: 1 dining spot, 6 categories, 32 menu items with full nutrition data
-- Location: Near BulSU Main Gate, Malolos, Bulacan
-- =============================================================================

-- Generate unique IDs with timestamp
DO $$
DECLARE
    dining_spot_id UUID := gen_random_uuid();
    cat_silog_id UUID := gen_random_uuid();
    cat_rice_id UUID := gen_random_uuid();
    cat_merienda_id UUID := gen_random_uuid();
    cat_soup_id UUID := gen_random_uuid();
    cat_beverages_id UUID := gen_random_uuid();
    cat_desserts_id UUID := gen_random_uuid();
BEGIN

-- 1. Insert Dining Spot
INSERT INTO dining_spots (
    id, name, description, address, longitude, latitude, 
    price_range, food_category, image_url, logo_image, 
    phone, website, foodpanda_url, hours, average_rating, total_reviews
) VALUES (
    dining_spot_id,
    'Kusina ni Aling Nena',
    'A cozy Filipino eatery serving authentic home-cooked meals near BulSU. Famous for our affordable silog meals, hearty lugaw, and refreshing halo-halo. Perfect hangout spot for students looking for delicious budget-friendly food!',
    '123 McArthur Highway, Brgy. Sumapang Matanda, Malolos, Bulacan (Near BulSU Main Gate)',
    120.8103 + (random() - 0.5) * 0.005,  -- Slight random offset
    14.8527 + (random() - 0.5) * 0.005,   -- Near BulSU coordinates
    1,  -- Budget-friendly
    'Filipino',
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800',
    'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=200',
    '+63 44 123 4567',
    NULL,
    NULL,
    'Mon-Sat: 6:00 AM - 9:00 PM, Sun: 7:00 AM - 8:00 PM',
    4.5,
    127
);

-- 2. Insert Menu Categories
INSERT INTO menu_sections (id, dining_spot_id, name, description, display_order, is_active) VALUES
    (cat_silog_id, dining_spot_id, 'Silog Meals', 'Classic Filipino breakfast meals with garlic rice and egg', 1, true),
    (cat_rice_id, dining_spot_id, 'Rice Meals', 'Hearty rice meals to fill you up', 2, true),
    (cat_merienda_id, dining_spot_id, 'Merienda', 'Perfect snacks for any time of the day', 3, true),
    (cat_soup_id, dining_spot_id, 'Lugaw & Soup', 'Warm and comforting bowls', 4, true),
    (cat_beverages_id, dining_spot_id, 'Beverages', 'Refreshing drinks to beat the heat', 5, true),
    (cat_desserts_id, dining_spot_id, 'Desserts', 'Sweet treats to end your meal', 6, true);

-- 3. Insert Menu Items

-- === SILOG MEALS ===
INSERT INTO menu_items (
    dining_spot_id, section_id, name, description, price, base_price,
    is_available, is_popular, allergens, dietary_tags, spice_level,
    serving_size, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g,
    sodium_mg, saturated_fat_g, cholesterol_mg, serving_size_g,
    nutrition_source, display_order, has_variants
) VALUES
-- Tapsilog
(dining_spot_id, cat_silog_id, 'Tapsilog', 
 'Tender beef tapa marinated in special sauce, served with garlic rice and sunny-side up egg',
 85, 85, true, true, ARRAY['soy'], NULL, 0, '1 plate (350g)',
 650, 32, 58, 28, 2, 4, 980, 8, 245, 350, 'manual', 1, false),

-- Longsilog
(dining_spot_id, cat_silog_id, 'Longsilog',
 'Sweet Filipino longganisa sausage with garlic rice and egg',
 75, 75, true, true, NULL, NULL, 0, '1 plate (320g)',
 580, 24, 52, 26, 1, 8, 890, 10, 220, 320, 'manual', 2, false),

-- Tocilog
(dining_spot_id, cat_silog_id, 'Tocilog',
 'Sweet cured pork tocino with garlic rice and egg',
 70, 70, true, true, NULL, NULL, 0, '1 plate (310g)',
 620, 22, 54, 30, 1, 12, 750, 12, 195, 310, 'manual', 3, false),

-- Bangsilog
(dining_spot_id, cat_silog_id, 'Bangsilog',
 'Crispy fried milkfish (bangus) with garlic rice and egg',
 90, 90, true, false, ARRAY['fish'], ARRAY['pescatarian'], 0, '1 plate (330g)',
 520, 35, 48, 18, 1, 2, 680, 4, 180, 330, 'manual', 4, false),

-- Cornsilog
(dining_spot_id, cat_silog_id, 'Cornsilog',
 'Crispy corned beef hash with garlic rice and egg',
 65, 65, true, false, NULL, NULL, 0, '1 plate (300g)',
 590, 20, 50, 32, 2, 3, 1100, 14, 210, 300, 'manual', 5, false),

-- Spamsilog
(dining_spot_id, cat_silog_id, 'Spamsilog',
 'Grilled spam slices with garlic rice and egg',
 95, 95, true, false, NULL, NULL, 0, '1 plate (310g)',
 640, 18, 52, 38, 1, 4, 1350, 14, 225, 310, 'manual', 6, false),

-- === RICE MEALS ===
-- Adobo Rice Bowl
(dining_spot_id, cat_rice_id, 'Adobo Rice Bowl',
 'Classic chicken and pork adobo simmered in soy sauce and vinegar, served over steamed rice',
 75, 75, true, true, ARRAY['soy'], NULL, 1, '1 bowl (400g)',
 580, 28, 62, 22, 2, 5, 1200, 6, 95, 400, 'manual', 1, false),

-- Sinigang na Baboy Rice
(dining_spot_id, cat_rice_id, 'Sinigang na Baboy Rice',
 'Sour pork soup with vegetables served with steamed rice',
 85, 85, true, true, NULL, NULL, 0, '1 meal (450g)',
 520, 26, 58, 18, 4, 6, 890, 5, 75, 450, 'manual', 2, false),

-- Kare-Kare
(dining_spot_id, cat_rice_id, 'Kare-Kare',
 'Traditional oxtail stew in rich peanut sauce with vegetables, served with bagoong',
 120, 120, true, false, ARRAY['peanuts'], NULL, 0, '1 meal (480g)',
 720, 35, 55, 38, 5, 8, 1050, 12, 110, 480, 'manual', 3, false),

-- Bicol Express Rice
(dining_spot_id, cat_rice_id, 'Bicol Express Rice',
 'Spicy pork belly in coconut milk with chili, served with rice',
 90, 90, true, false, NULL, NULL, 4, '1 meal (380g)',
 680, 24, 52, 40, 2, 4, 920, 22, 85, 380, 'manual', 4, false),

-- Lechon Kawali Rice
(dining_spot_id, cat_rice_id, 'Lechon Kawali Rice',
 'Crispy deep-fried pork belly served with lechon sauce and rice',
 95, 95, true, true, NULL, NULL, 0, '1 meal (370g)',
 750, 28, 48, 48, 1, 5, 850, 18, 120, 370, 'manual', 5, false),

-- === MERIENDA ===
-- Lumpiang Shanghai
(dining_spot_id, cat_merienda_id, 'Lumpiang Shanghai',
 'Crispy fried spring rolls filled with seasoned ground pork (6 pcs)',
 45, 45, true, true, ARRAY['wheat', 'soy'], NULL, 0, '6 pieces (150g)',
 320, 12, 28, 18, 1, 2, 520, 5, 45, 150, 'manual', 1, false),

-- Tokwa''t Baboy
(dining_spot_id, cat_merienda_id, 'Tokwa''t Baboy',
 'Crispy fried tofu and pork ears in spiced vinegar dip',
 55, 55, true, false, ARRAY['soy'], NULL, 2, '1 plate (180g)',
 280, 18, 12, 18, 2, 3, 680, 5, 55, 180, 'manual', 2, false),

-- Kwek-Kwek
(dining_spot_id, cat_merienda_id, 'Kwek-Kwek',
 'Deep-fried battered quail eggs with sweet and spicy sauce (8 pcs)',
 25, 25, true, true, ARRAY['eggs', 'wheat'], ARRAY['vegetarian'], 2, '8 pieces (120g)',
 220, 10, 18, 12, 0, 4, 380, 3, 280, 120, 'manual', 3, false),

-- Turon
(dining_spot_id, cat_merienda_id, 'Turon',
 'Caramelized banana spring roll with jackfruit (2 pcs)',
 20, 20, true, true, ARRAY['wheat'], ARRAY['vegetarian', 'vegan'], 0, '2 pieces (100g)',
 240, 2, 42, 8, 2, 24, 85, 2, 0, 100, 'manual', 4, false),

-- Puto
(dining_spot_id, cat_merienda_id, 'Puto',
 'Soft steamed rice cakes (4 pcs)',
 20, 20, true, false, ARRAY['eggs'], ARRAY['vegetarian'], 0, '4 pieces (80g)',
 180, 4, 36, 2, 0, 12, 120, 1, 25, 80, 'manual', 5, false),

-- Pancit Canton
(dining_spot_id, cat_merienda_id, 'Pancit Canton',
 'Stir-fried egg noodles with vegetables, meat, and savory sauce',
 55, 55, true, true, ARRAY['wheat', 'soy', 'eggs'], NULL, 0, '1 plate (280g)',
 420, 15, 52, 16, 3, 6, 980, 4, 65, 280, 'manual', 6, false),

-- === LUGAW & SOUP ===
-- Lugaw Special
(dining_spot_id, cat_soup_id, 'Lugaw Special',
 'Comforting rice porridge topped with tokwa, egg, chicken, and crispy garlic',
 45, 45, true, true, ARRAY['soy', 'eggs'], NULL, 0, '1 bowl (350g)',
 320, 18, 42, 8, 1, 2, 720, 2, 145, 350, 'manual', 1, false),

-- Plain Lugaw
(dining_spot_id, cat_soup_id, 'Plain Lugaw',
 'Simple rice porridge with ginger and green onions',
 25, 25, true, false, NULL, ARRAY['vegetarian', 'vegan', 'gluten-free'], 0, '1 bowl (300g)',
 180, 4, 38, 1, 1, 0, 380, 0, 0, 300, 'manual', 2, false),

-- Arroz Caldo
(dining_spot_id, cat_soup_id, 'Arroz Caldo',
 'Chicken rice porridge with ginger, safflower, and boiled egg',
 55, 55, true, true, ARRAY['eggs'], NULL, 0, '1 bowl (380g)',
 380, 22, 45, 12, 1, 2, 850, 3, 165, 380, 'manual', 3, false),

-- Bulalo Soup
(dining_spot_id, cat_soup_id, 'Bulalo Soup',
 'Rich beef shank and bone marrow soup with corn and vegetables',
 150, 150, true, false, NULL, ARRAY['gluten-free'], 0, '1 bowl (450g)',
 480, 32, 18, 32, 3, 5, 920, 14, 95, 450, 'manual', 4, false),

-- Mami Bola-Bola
(dining_spot_id, cat_soup_id, 'Mami Bola-Bola',
 'Egg noodle soup with pork meatballs and vegetables',
 50, 50, true, false, ARRAY['wheat', 'eggs'], NULL, 0, '1 bowl (400g)',
 350, 18, 38, 14, 2, 3, 1100, 5, 75, 400, 'manual', 5, false),

-- === BEVERAGES ===
-- Sago''t Gulaman
(dining_spot_id, cat_beverages_id, 'Sago''t Gulaman',
 'Sweet brown sugar drink with tapioca pearls and grass jelly',
 25, 20, true, true, NULL, ARRAY['vegetarian', 'vegan'], 0, '16oz (480ml)',
 180, 0, 45, 0, 1, 38, 15, 0, 0, 480, 'manual', 1, true),

-- Calamansi Juice
(dining_spot_id, cat_beverages_id, 'Calamansi Juice',
 'Fresh squeezed Philippine lime juice, sweetened to taste',
 20, 15, true, false, NULL, ARRAY['vegetarian', 'vegan', 'gluten-free'], 0, '12oz (350ml)',
 80, 0, 20, 0, 0, 18, 5, 0, 0, 350, 'manual', 2, true),

-- Buko Juice
(dining_spot_id, cat_beverages_id, 'Buko Juice',
 'Fresh young coconut water served in a coconut shell',
 35, 35, true, true, NULL, ARRAY['vegetarian', 'vegan', 'gluten-free'], 0, '1 buko (400ml)',
 95, 2, 22, 0, 3, 12, 250, 0, 0, 400, 'manual', 3, false),

-- Iced Coffee
(dining_spot_id, cat_beverages_id, 'Iced Coffee',
 'Strong brewed coffee over ice with condensed milk',
 30, 25, true, true, ARRAY['milk'], ARRAY['vegetarian'], 0, '16oz (480ml)',
 150, 3, 28, 3, 0, 26, 45, 2, 10, 480, 'manual', 4, true),

-- Melon Juice
(dining_spot_id, cat_beverages_id, 'Melon Juice',
 'Sweet cantaloupe melon juice blended with milk',
 30, 25, true, false, ARRAY['milk'], ARRAY['vegetarian'], 0, '16oz (480ml)',
 140, 4, 28, 2, 1, 24, 65, 1, 8, 480, 'manual', 5, true),

-- Bottled Water
(dining_spot_id, cat_beverages_id, 'Bottled Water',
 '500ml purified drinking water',
 15, 15, true, false, NULL, ARRAY['vegetarian', 'vegan', 'gluten-free'], 0, '500ml',
 0, 0, 0, 0, 0, 0, 0, 0, 0, 500, 'manual', 6, false),

-- === DESSERTS ===
-- Halo-Halo Special
(dining_spot_id, cat_desserts_id, 'Halo-Halo Special',
 'Classic shaved ice dessert with beans, jellies, fruits, ube ice cream, and leche flan',
 65, 45, true, true, ARRAY['milk', 'eggs'], ARRAY['vegetarian'], 0, '1 tall glass (350g)',
 420, 8, 82, 8, 4, 58, 180, 4, 85, 350, 'manual', 1, true),

-- Leche Flan
(dining_spot_id, cat_desserts_id, 'Leche Flan',
 'Creamy caramel custard made with egg yolks and condensed milk',
 35, 35, true, true, ARRAY['milk', 'eggs'], ARRAY['vegetarian', 'gluten-free'], 0, '1 slice (80g)',
 280, 6, 38, 12, 0, 34, 95, 6, 185, 80, 'manual', 2, false),

-- Mais con Yelo
(dining_spot_id, cat_desserts_id, 'Mais con Yelo',
 'Shaved ice with sweet corn kernels and evaporated milk',
 40, 40, true, false, ARRAY['milk'], ARRAY['vegetarian', 'gluten-free'], 0, '1 glass (280g)',
 220, 5, 42, 4, 2, 28, 85, 2, 15, 280, 'manual', 3, false),

-- Buko Pandan
(dining_spot_id, cat_desserts_id, 'Buko Pandan',
 'Coconut and pandan-flavored gelatin in sweet cream',
 45, 45, true, false, ARRAY['milk'], ARRAY['vegetarian'], 0, '1 cup (200g)',
 280, 4, 45, 10, 2, 32, 75, 8, 20, 200, 'manual', 4, false),

-- Ube Halaya
(dining_spot_id, cat_desserts_id, 'Ube Halaya',
 'Purple yam jam, rich and creamy (homemade)',
 30, 30, true, false, ARRAY['milk'], ARRAY['vegetarian', 'gluten-free'], 0, '1 serving (100g)',
 180, 2, 35, 4, 2, 22, 45, 2, 10, 100, 'manual', 5, false);

-- 4. Update price range for the dining spot
UPDATE dining_spots 
SET 
    min_price = 15,
    max_price = 150,
    price_range_text = '₱15 - ₱150'
WHERE id = dining_spot_id;

-- Output success message
RAISE NOTICE '✅ Successfully created dining spot: Kusina ni Aling Nena';
RAISE NOTICE '📍 Location: Near Bulacan State University, Malolos';
RAISE NOTICE '🆔 Dining Spot ID: %', dining_spot_id;

END $$;

-- =============================================================================
-- Verification Query (Run after insertion)
-- =============================================================================
-- SELECT 
--     ds.name as restaurant,
--     ds.address,
--     ds.price_range_text,
--     COUNT(DISTINCT ms.id) as categories,
--     COUNT(mi.id) as menu_items
-- FROM dining_spots ds
-- LEFT JOIN menu_sections ms ON ms.dining_spot_id = ds.id
-- LEFT JOIN menu_items mi ON mi.dining_spot_id = ds.id
-- WHERE ds.name = 'Kusina ni Aling Nena'
-- GROUP BY ds.id;
