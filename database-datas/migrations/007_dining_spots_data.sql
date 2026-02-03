-- Migration: 007_dining_spots_data
-- Description: Insert dining spots and their menu items (from second.json)
-- Date: 2026-02-03
-- Requires: 005_separate_spots_tables.sql
-- Source: GPS Coordinates BulSU Stalls_2.pdf - Food Menus and Prices

-- =============================================================================
-- STEP 1: INSERT ALL DINING SPOTS
-- =============================================================================

INSERT INTO dining_spots (
  name, description, address, latitude, longitude,
  food_category, price_range, min_price, max_price, price_range_text,
  phone, hours, accepts_gcash, is_visible, has_menu
) VALUES

-- VALENCIA HALL AREA
('University Canteen', 'Main university canteen. Coffee, street food, sizzling meals, and Filipino dishes.', 
 'Valencia Hall, BulSU Campus', 14.858282093625027, 120.81550321574254,
 'Filipino', 2, 15.00, 139.00, '₱15 - ₱139', NULL, 'Monday-Saturday', true, true, true),

('Kuya Buddy''s Shawarma & Quesadillas', 'Silog meals, shawarma, quesadillas, and burgers.',
 'Near CSSP Building, BulSU Campus', 14.858103335097475, 120.8143617607618,
 'Shawarma', 2, 15.00, 120.00, '₱15 - ₱120', NULL, 'Monday-Saturday', true, true, true),

('Tri-A''s Food House', 'Siomai, rice meals, fries, and shakes.',
 'Valencia Hall, BulSU Campus', 14.858946, 120.815019,
 'Filipino', 2, 25.00, 70.00, '₱25 - ₱70', NULL, 'Monday-Saturday', false, true, true),

('Jigz 2 Go', 'Japanese cake, fries, silog meals, and refreshing drinks.',
 'Valencia Hall, BulSU Campus', 14.8589396, 120.8150217,
 'Snacks', 1, 15.00, 65.00, '₱15 - ₱65', NULL, 'Monday-Saturday', false, true, true),

('Mommy''s Variety Store', 'Coffee, burgers, sandwiches, fries, and Korean noodles.',
 'Valencia Hall, BulSU Campus', 14.858952285487272, 120.8149986628961,
 'Coffee & Snacks', 2, 20.00, 110.00, '₱20 - ₱110', NULL, 'Monday-Saturday', true, true, true),

('Cesilya Kitchenette x Barrio Alimentos', 'Silog meals, Filipino dishes, golden twists, and specialty coffee.',
 'Valencia Hall, BulSU Campus', 14.858238995871957, 120.81423341740319,
 'Coffee & Filipino', 2, 40.00, 114.00, '₱40 - ₱114', NULL, 'Monday-Saturday', true, true, true),

('Show Mai Luv', 'Siomai rice, hotdog rice, shanghai rice, ulam rice, and yakisoba.',
 'Beside Barrio Alimentos, BulSU Campus', 14.858274711605254, 120.8142167158866,
 'Filipino', 2, 40.00, 85.00, '₱40 - ₱85', NULL, 'Monday-Saturday', false, true, true),

('Mig''s Breadhouse', 'Fresh bread, pastries, empanadas, baked mac, and sandwiches.',
 'Valencia Hall, BulSU Campus', 14.858178694797719, 120.81428767166763,
 'Bakery', 1, 8.00, 50.00, '₱8 - ₱50', NULL, 'Monday-Saturday', false, true, true),

('4GD Food House Flying Saucer', 'Flying saucer wraps, rice toppings, Korean-style dishes, and siomai.',
 'Valencia Hall, BulSU Campus', 14.85819718211056, 120.81427057253457,
 'Korean & Filipino', 2, 15.00, 100.00, '₱15 - ₱100', NULL, 'Monday-Saturday', true, true, true),

('Dean''s Variety Store', 'Sopas, pasta, sandwiches, noodles, and ice cream.',
 'Valencia Hall, BulSU Campus', 14.858203139416814, 120.81426457994125,
 'Snacks', 1, 16.00, 50.00, '₱16 - ₱50', NULL, 'Monday-Saturday', false, true, true),

('Potato Corner', 'Famous flavored fries, chicken pops, and combo meals.',
 'Valencia Hall, BulSU Campus', 14.858006018171343, 120.81449357233603,
 'Snacks', 2, 41.00, 228.00, '₱41 - ₱228', NULL, 'Monday-Saturday', true, true, true),

('Kiampong Bowl', 'Famous bowls with kiampong rice, ramen, and dimsums.',
 'Valencia Hall, BulSU Campus', 14.858190602327692, 120.81427559217603,
 'Chinese', 2, 20.00, 65.00, '₱20 - ₱65', NULL, 'Monday-Saturday', false, true, true),

('Boss Kape', 'Hot and iced coffee, frappe, cheesecake series, and pasta.',
 'Valencia Hall, BulSU Campus', 14.857919280438662, 120.81458659945127,
 'Coffee', 2, 49.00, 109.00, '₱49 - ₱109', NULL, 'Monday-Saturday', true, true, true),

('Munchies Take Out Eating Place', 'Rice meals with various viands.',
 'Valencia Hall, BulSU Campus', 14.858021711564701, 120.81446593312977,
 'Filipino', 1, 11.00, 70.00, '₱11 - ₱70', NULL, 'Monday-Saturday', false, true, true),

('FED Store (Near Boss Kape)', 'Burgers, rice meals, fries, and chicken poppers.',
 'Near Boss Kape, BulSU Campus', 14.857955112972727, 120.81454565231584,
 'Snacks', 1, 15.00, 70.00, '₱15 - ₱70', NULL, 'Monday-Saturday', true, true, true),

('FED Store (Near Potato Corner)', 'Drinks, fries, street food, shakes, and snacks.',
 'Near Potato Corner, BulSU Campus', 14.85798687472128, 120.81451601193012,
 'Street Food', 1, 15.00, 60.00, '₱15 - ₱60', NULL, 'Monday-Saturday', false, true, true),

('Noodle House', 'Fried noodles with various toppings.',
 'BulSU Campus', 14.857800, 120.814500,
 'Noodles', 1, 18.00, 65.00, '₱18 - ₱65', NULL, 'Monday-Saturday', true, true, true),

('Nono''s Food Stall', 'Rice meals with egg, silog, and chao fan.',
 'BulSU Campus', 14.857850, 120.814600,
 'Filipino', 2, 25.00, 85.00, '₱25 - ₱85', NULL, 'Monday-Saturday', true, true, true),

('TJ Hotdog Sandwich', 'TJ hotdog on stick and sandwiches in various sizes.',
 'BulSU Campus', 14.857900, 120.814700,
 'Street Food', 1, 25.00, 55.00, '₱25 - ₱55', NULL, 'Monday-Saturday', true, true, true),

('Leroy''s Food Stall', 'Specialty coffee, refreshments, and flavored fries.',
 'BulSU Campus', 14.857750, 120.814800,
 'Coffee & Snacks', 2, 35.00, 95.00, '₱35 - ₱95', NULL, 'Monday-Saturday', true, true, true),

('Bibimyummy by Wok-n-Run', 'Korean food - bibimbap, samgyup, donkaseu, and K-street foods.',
 'BulSU Campus', 14.857700, 120.814900,
 'Korean', 2, 29.00, 129.00, '₱29 - ₱129', NULL, 'Monday-Saturday', false, true, true),

('Mommy Ali Snack Kiosk', 'Sandwiches, fries, and chowpan.',
 'BulSU Campus', 14.857650, 120.815000,
 'Snacks', 1, 20.00, 50.00, '₱20 - ₱50', NULL, 'Monday-Saturday', false, true, true),

('Neng''s Food Stall', 'Budget-friendly rice and ulam combos.',
 'BulSU Campus', 14.857600, 120.815100,
 'Filipino', 1, 15.00, 120.00, '₱15 - ₱120', NULL, 'Monday-Saturday', false, true, true),

('Sonny & Mila Cuisine', 'Filipino ulam with rice, lugaw, goto, and carbonara.',
 'BulSU Campus', 14.857550, 120.815200,
 'Filipino', 1, 12.00, 85.00, '₱12 - ₱85', NULL, 'Monday-Saturday', false, true, true),

('Campus Chicken', 'Fried chicken with java rice, BBQ, and specialty sauces.',
 'BulSU Campus', 14.857500, 120.815300,
 'Chicken', 2, 75.00, 125.00, '₱75 - ₱125', NULL, 'Monday-Saturday', false, true, true),

('Maiba Con Yelo', 'Shakes, halo-halo, and refreshing drinks.',
 'BulSU Campus', 14.857450, 120.815400,
 'Drinks', 1, 40.00, 70.00, '₱40 - ₱70', NULL, 'Monday-Saturday', false, true, true),

('Jerelle''s Food and Beverage House', 'Shakes, fries, coffee, donuts, and fruit tea.',
 'BulSU Campus', 14.857400, 120.815500,
 'Coffee & Snacks', 2, 13.00, 75.00, '₱13 - ₱75', NULL, 'Monday-Saturday', false, true, true),

('Takoyumyum', 'Takoyaki, tuna pasta, and lemonade.',
 'BulSU Campus', 14.857350, 120.815600,
 'Japanese', 1, 15.00, 75.00, '₱15 - ₱75', NULL, 'Monday-Saturday', false, true, true),

('Shawtime', 'Shawarma rice, siomai rice, sisig rice, and siomai.',
 'BulSU Campus', 14.857300, 120.815700,
 'Shawarma', 2, 35.00, 70.00, '₱35 - ₱70', NULL, 'Monday-Saturday', true, true, true),

('Waffle Time', 'Various waffle flavors with different fillings.',
 'BulSU Campus', 14.857250, 120.815800,
 'Snacks', 1, 25.00, 35.00, '₱25 - ₱35', NULL, 'Monday-Saturday', true, true, true),

('JJ''s Siomai', 'Various siomai, chicken pastil combos, and drinks.',
 'BulSU Campus', 14.857200, 120.815900,
 'Siomai', 1, 10.00, 60.00, '₱10 - ₱60', NULL, 'Monday-Saturday', false, true, true),

('Dong''s Sizzling Sizzler Foodhouse', 'Silog meals, pork and chicken meals, and vegetable meals.',
 'BulSU Campus', 14.857150, 120.816000,
 'Filipino', 2, 50.00, 70.00, '₱50 - ₱70', NULL, 'Monday-Saturday', true, true, true),

('Bench Warmer Cafe', 'Sandwiches, burgers, and pancit canton.',
 'BulSU Campus', 14.857100, 120.816100,
 'Snacks', 1, 22.00, 55.00, '₱22 - ₱55', NULL, 'Monday-Saturday', false, true, true),

('Mother & Son by Gado', 'Biryani, steak, chicken meals, and various sauces.',
 'BulSU Campus', 14.857050, 120.816200,
 'Filipino', 2, 65.00, 110.00, '₱65 - ₱110', NULL, 'Monday-Saturday', false, true, true),

('Goto My Love', 'Coffee, shakes, street food, rice meals, and snacks.',
 'BulSU Campus', 14.857000, 120.816300,
 'Filipino', 2, 15.00, 120.00, '₱15 - ₱120', NULL, 'Monday-Saturday', false, true, true),

('Señora Carolina', 'Filipino viands with rice, various ulam options.',
 'BulSU Campus', 14.856950, 120.816400,
 'Filipino', 2, 60.00, 120.00, '₱60 - ₱120', NULL, 'Monday-Saturday', false, true, true),

('E.N.D Diner', 'Filipino viands with rice combos.',
 'BulSU Campus', 14.856900, 120.816500,
 'Filipino', 2, 60.00, 120.00, '₱60 - ₱120', NULL, 'Monday-Saturday', false, true, true),

('Kuya Rolly''s BJ Buko Juice Stall', 'Buko juice and Filipino viands with rice.',
 'BulSU Campus', 14.856850, 120.816600,
 'Filipino', 2, 60.00, 120.00, '₱60 - ₱120', NULL, 'Monday-Saturday', false, true, true),

('Corita Food Hub', 'Filipino viands, breakfast meals, and rice combos.',
 'BulSU Campus', 14.856800, 120.816700,
 'Filipino', 1, 30.00, 70.00, '₱30 - ₱70', NULL, 'Monday-Saturday', false, true, true),

-- CON BUILDING AREA
('Alonbee''s Chicken Wings', 'Chicken wings, tenders, calamares with various sauces.',
 'Near Arabiya, BulSU Campus', 14.8573916, 120.8135582,
 'Chicken', 2, 25.00, 75.00, '₱25 - ₱75', NULL, 'Monday-Saturday', false, true, true),

('Arabiya', 'Shawarma, kebab, rice meals, milktea, street food.',
 'Near CON Building, BulSU Campus', 14.857374894777868, 120.81348405595054,
 'Shawarma', 2, 20.00, 195.00, '₱20 - ₱195', NULL, 'Monday-Saturday', true, true, true),

('Breadhouse sa CON', 'Fresh bread and pastries.',
 'CON Building, BulSU Campus', 14.857320, 120.813600,
 'Bakery', 1, 10.00, 30.00, '₱10 - ₱30', NULL, 'Monday-Saturday', false, true, true),

('BulSU MPC Coop Store', 'Korean food - samgyupsal, woosamgyup, chicken bulgogi.',
 'Valencia Hall, BulSU Campus', 14.857962812982459, 120.81462533643264,
 'Korean', 2, 69.00, 198.00, '₱69 - ₱198', NULL, 'Monday-Saturday', false, true, true),

('Ka Ek Ek Store', 'Various food items (near Bench Warmer Cafe).',
 'BulSU Campus', 14.857080, 120.816150,
 'Filipino', 1, 20.00, 50.00, '₱20 - ₱50', NULL, 'Monday-Saturday', false, true, false);
