-- =====================================================
-- INSERT New BulSU Dining Spots & Campus Services
-- Generated from: GPS Coordinates BulSU Stalls.pdf
-- =====================================================

-- Note: Coordinates are in format (latitude, longitude)
-- PLACEHOLDER coordinates use campus center: 14.8575, 120.8145
-- Search for "PLACEHOLDER" to find entries that need actual GPS data

-- =====================================================
-- MAIN CAMPUS STALLS (WITH COORDINATES)
-- =====================================================

-- University Canteen - Valencia Hall
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('University Canteen - Valencia Hall', 14.8582619, 120.8156418, 'dining', true, 'Valencia Hall, BulSU Main Campus');

-- Mommy's Variety Store
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Mommy''s Variety Store', 14.857874, 120.8149993, 'dining', true, 'BulSU Main Campus');

-- Jigz2go
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Jigz2go', 14.8589396, 120.8150217, 'dining', true, 'BulSU Main Campus');

-- Tri-A's Food House
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Tri-A''s Food House', 14.858946, 120.815019, 'dining', true, 'BulSU Main Campus');

-- CSSP Printing Services
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('CSSP Printing Services', 14.8589416, 120.8150197, 'campus_service', 'Printing', true, 'CSSP Building, BulSU Main Campus');

-- GJ Photocopy Services
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('GJ Photocopy Services', 14.790352, 120.879141, 'campus_service', 'Photocopy', true, 'BulSU Main Campus');

-- Kuya Buddy's Shawarma & Quesadillas
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Kuya Buddy''s Shawarma & Quesadillas', 14.790352, 120.879141, 'dining', 'Shawarma, Mexican', true, 'BulSU Main Campus');

-- Riona Photocopy Services
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('Riona Photocopy Services', 14.790352, 120.879139, 'campus_service', 'Photocopy', true, 'BulSU Main Campus');

-- 1st Choice Office Depot
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('1st Choice Office Depot', 14.857713444805672, 120.81461815196246, 'campus_service', 'Office Supplies', true, 'BulSU Main Campus');

-- CNETCENTRONET
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('CNETCENTRONET', 14.8578941, 120.8148123, 'campus_service', 'Internet Cafe', true, 'BulSU Main Campus');

-- Kiampong Bowl Express
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Kiampong Bowl Express', 14.790352, 120.879137, 'dining', 'Rice Bowls', true, 'BulSU Main Campus');

-- Mig's Bread House
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Mig''s Bread House', 14.790352, 120.879136, 'dining', 'Bakery', true, 'BulSU Main Campus');

-- 4GD Food House Flying Saucer
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('4GD Food House Flying Saucer', 14.790352, 120.879135, 'dining', 'Filipino', true, 'BulSU Main Campus');

-- Dean's Variety Store
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Dean''s Variety Store', 14.790352, 120.879134, 'dining', true, 'BulSU Main Campus');

-- BulSU MPC Coop Store
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('BulSU MPC Coop Store', 14.857876, 120.8146898, 'campus_service', 'Cooperative Store', true, 'BulSU Main Campus');

-- Boss Kape
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Boss Kape', 14.8578941, 120.8148123, 'dining', 'Coffee, Beverages', true, 'BulSU Main Campus');

-- Cesilya's Kitchenette x Barrio Alimentos
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Cesilya''s Kitchenette x Barrio Alimentos', 14.790352, 120.879133, 'dining', 'Filipino', true, 'BulSU Main Campus');

-- KNB Shake and Fries Station
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('KNB Shake and Fries Station', 14.790352, 120.879131, 'dining', 'Shakes, Fries', true, 'BulSU Main Campus');

-- Potato Corner
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Potato Corner', 14.790352, 120.87913, 'dining', 'Fries, Snacks', true, 'BulSU Main Campus');

-- Munchies Take Out Eating Place
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Munchies Take Out Eating Place', 14.790352, 120.879129, 'dining', 'Filipino', true, 'BulSU Main Campus');

-- Arabiya
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Arabiya', 14.857431, 120.813629, 'dining', 'Middle Eastern', true, 'BulSU Main Campus');

-- =====================================================
-- FOOD COURT ROW (Left to Right - Front Row)
-- Base coordinate: 14.8573916, 120.8135582 (Alonbee's)
-- =====================================================

-- Alonbee's Chicken Wings (1st) - HAS COORDINATES
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Alonbee''s Chicken Wings', 14.8573916, 120.8135582, 'dining', 'Chicken Wings', true, 'Food Court, BulSU Main Campus');

-- Waffle Time (2nd) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Waffle Time', 14.8575, 120.8145, 'dining', 'Waffles, Desserts', true, 'Food Court, BulSU Main Campus');

-- J-J's Siomai (3rd) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('J-J''s Siomai', 14.8575, 120.8145, 'dining', 'Siomai, Dimsum', true, 'Food Court, BulSU Main Campus');

-- Shawtime (4th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Shawtime', 14.8575, 120.8145, 'dining', 'Shawarma', true, 'Food Court, BulSU Main Campus');

-- Takoyumyum (5th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Takoyumyum', 14.8575, 120.8145, 'dining', 'Takoyaki, Japanese', true, 'Food Court, BulSU Main Campus');

-- =====================================================
-- FOOD COURT ROW (Left to Right - Back Row)
-- PLACEHOLDER: No coordinates provided for back row stalls
-- =====================================================

-- TJ Hotdog (1st) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('TJ Hotdog', 14.8575, 120.8145, 'dining', 'Hotdog, Snacks', true, 'Food Court, BulSU Main Campus');

-- Leroy's Food Stall (2nd) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Leroy''s Food Stall', 14.8575, 120.8145, 'dining', 'Filipino', true, 'Food Court, BulSU Main Campus');

-- Nono's Food Stall (3rd) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Nono''s Food Stall', 14.8575, 120.8145, 'dining', 'Filipino', true, 'Food Court, BulSU Main Campus');

-- Noodle House (4th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Noodle House', 14.8575, 120.8145, 'dining', 'Noodles', true, 'Food Court, BulSU Main Campus');

-- =====================================================
-- PHOTOCOPY & PRINTING SERVICES
-- =====================================================

-- Mon's Photocopy (Carpio Hall - 1st Floor)
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('Mon''s Photocopy', 14.857761, 120.813749, 'campus_service', 'Photocopy', true, 'Carpio Hall 1st Floor, BulSU Main Campus');

-- Roxas Hall 3rd Floor Printing Service
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('Roxas Hall Printing Service', 14.8574854, 120.8139886, 'campus_service', 'Printing', true, 'Roxas Hall 3rd Floor (Near COED Faculty), BulSU Main Campus');

-- NSTP Building Photocopy - 1st Floor
INSERT INTO dining_spots (name, latitude, longitude, spot_type, service_category, is_visible, address)
VALUES ('NSTP Building Photocopy', 14.857013, 120.813627, 'campus_service', 'Photocopy', true, 'NSTP Building 1st Floor, BulSU Main Campus');

-- =====================================================
-- UNIVERSITY RESTAURANT / CHTM AREA
-- =====================================================

-- BulSU Restaurant (University Restaurant - Near Hostel; CHTM 1st Floor)
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('BulSU Restaurant', 14.858449, 120.813374, 'dining', 'Filipino', true, 'CHTM 1st Floor (Near Hostel), BulSU Main Campus');

-- =====================================================
-- CON AREA - RIGHT SIDE
-- =====================================================

-- Merienda Place
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Merienda Place', 14.857315, 120.813702, 'dining', 'Snacks, Merienda', true, 'CON Area, BulSU Main Campus');

-- Goto My Love
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Goto My Love', 14.857303, 120.813712, 'dining', 'Goto, Lugaw', true, 'CON Area, BulSU Main Campus');

-- Mother & Son Food Hub By: Gado
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Mother & Son Food Hub By: Gado', 14.857203, 120.813729, 'dining', 'Filipino', true, 'CON Area, BulSU Main Campus');

-- Hwaiting K-Mart
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Hwaiting K-Mart', 14.857207, 120.813762, 'dining', 'Korean, Snacks', true, 'CON Area, BulSU Main Campus');

-- Maiba Con Yelo
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Maiba Con Yelo', 14.857198, 120.813751, 'dining', 'Halo-Halo, Desserts', true, 'CON Area, BulSU Main Campus');

-- Jerelle's Food and Beverage House
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Jerelle''s Food and Beverage House', 14.857193, 120.813763, 'dining', 'Filipino, Beverages', true, 'CON Area, BulSU Main Campus');

-- E-Keri E-Tusok
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('E-Keri E-Tusok', 14.85711, 120.813822, 'dining', 'Street Food, Tusok-Tusok', true, 'CON Area, BulSU Main Campus');

-- Bibim Yummy
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Bibim Yummy', 14.857099, 120.813839, 'dining', 'Korean', true, 'CON Area, BulSU Main Campus');

-- Mommy Ali Snack Kiosk
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Mommy Ali Snack Kiosk', 14.857109, 120.813847, 'dining', 'Snacks', true, 'CON Area, BulSU Main Campus');

-- Neng's Food Stall
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Neng''s Food Stall', 14.857068, 120.813873, 'dining', 'Filipino', true, 'CON Area, BulSU Main Campus');

-- Sonny & Mila Cuisine
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Sonny & Mila Cuisine', 14.857083, 120.813867, 'dining', 'Filipino', true, 'CON Area, BulSU Main Campus');

-- =====================================================
-- CON AREA - LEFT SIDE (Right to Left from the end)
-- Only Señora Carolina has coordinates; others are PLACEHOLDER
-- =====================================================

-- Señora Carolina (1st - at the end) - HAS COORDINATES
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Señora Carolina', 14.8570981, 120.8138306, 'dining', 'Filipino', true, 'CON Area, BulSU Main Campus');

-- E.N.D Diner (2nd) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('E.N.D Diner', 14.8575, 120.8145, 'dining', 'Filipino', true, 'CON Area, BulSU Main Campus');

-- Kuya Rolly's BJ Buko Juice Stall (3rd) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Kuya Rolly''s BJ Buko Juice Stall', 14.8575, 120.8145, 'dining', 'Buko Juice, Beverages', true, 'CON Area, BulSU Main Campus');

-- Corita Food Hub (4th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Corita Food Hub', 14.8575, 120.8145, 'dining', 'Filipino', true, 'CON Area, BulSU Main Campus');

-- Campus Chicken (5th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Campus Chicken', 14.8575, 120.8145, 'dining', 'Fried Chicken', true, 'CON Area, BulSU Main Campus');

-- Ka Ek Ek Everything Store (6th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Ka Ek Ek Everything Store', 14.8575, 120.8145, 'dining', true, 'CON Area, BulSU Main Campus');

-- Bong's Sizzling Sizzler Food House (7th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Bong''s Sizzling Sizzler Food House', 14.8575, 120.8145, 'dining', 'Sizzling, Filipino', true, 'CON Area, BulSU Main Campus');

-- Bench Warmer Cafe (8th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('Bench Warmer Cafe', 14.8575, 120.8145, 'dining', 'Coffee, Cafe', true, 'CON Area, BulSU Main Campus');

-- Store (Candy Store) (9th) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Candy Store (CON Area)', 14.8575, 120.8145, 'dining', true, 'CON Area, BulSU Main Campus');

-- =====================================================
-- ADDITIONAL STALLS
-- =====================================================

-- Analyn Caraig Store (near KNB) - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Analyn Caraig Store', 14.8575, 120.8145, 'dining', true, 'Near KNB, BulSU Main Campus');

-- Katabi ng Kuya Buddy's - HAS COORDINATES
INSERT INTO dining_spots (name, latitude, longitude, spot_type, is_visible, address)
VALUES ('Katabi ng Kuya Buddy''s', 14.8580192, 120.81431166666667, 'dining', true, 'Near Kuya Buddy''s, BulSU Main Campus');

-- E-Library Cafe - PLACEHOLDER
INSERT INTO dining_spots (name, latitude, longitude, spot_type, food_category, is_visible, address)
VALUES ('E-Library Cafe', 14.8575, 120.8145, 'dining', 'Coffee, Cafe', true, 'E-Library, BulSU Main Campus');

-- =====================================================
-- VERIFICATION QUERIES
-- Run these after inserts to check new records
-- =====================================================

-- Check all newly inserted records
-- SELECT id, name, latitude, longitude, spot_type, food_category, service_category
-- FROM dining_spots 
-- WHERE created_at >= NOW() - INTERVAL '1 hour'
-- ORDER BY name;

-- Find stalls with PLACEHOLDER coordinates that need real GPS data
-- SELECT id, name, address
-- FROM dining_spots 
-- WHERE latitude = 14.8575 AND longitude = 120.8145
-- ORDER BY name;

-- Count by spot_type
-- SELECT spot_type, COUNT(*) as count
-- FROM dining_spots 
-- WHERE created_at >= NOW() - INTERVAL '1 hour'
-- GROUP BY spot_type;
