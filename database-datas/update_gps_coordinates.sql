-- =====================================================
-- GPS Coordinates Update for BulSU Dining Spots
-- Generated from: GPS Coordinates BulSU Stalls.pdf
-- =====================================================

-- Note: Coordinates are in format (latitude, longitude)
-- Use ILIKE for case-insensitive matching
-- PLACEHOLDER coordinates use campus center: 14.8575, 120.8145
-- Search for "PLACEHOLDER" to find entries that need actual GPS data

-- =====================================================
-- MAIN CAMPUS STALLS (WITH COORDINATES)
-- =====================================================

-- University Canteen - Valencia Hall
UPDATE dining_spots 
SET latitude = 14.8582619, longitude = 120.8156418, updated_at = NOW()
WHERE LOWER(name) LIKE '%university canteen%' OR LOWER(name) LIKE '%valencia hall%';

-- Mommy's Variety Store
UPDATE dining_spots 
SET latitude = 14.857874, longitude = 120.8149993, updated_at = NOW()
WHERE LOWER(name) LIKE '%mommy%variety%';

-- Jigz2go
UPDATE dining_spots 
SET latitude = 14.8589396, longitude = 120.8150217, updated_at = NOW()
WHERE LOWER(name) LIKE '%jigz2go%' OR LOWER(name) LIKE '%jigz 2 go%';

-- Tri-A's Food House
UPDATE dining_spots 
SET latitude = 14.858946, longitude = 120.815019, updated_at = NOW()
WHERE LOWER(name) LIKE '%tri-a%' OR LOWER(name) LIKE '%tri a%food%';

-- CSSP Printing Services
UPDATE dining_spots 
SET latitude = 14.8589416, longitude = 120.8150197, updated_at = NOW()
WHERE LOWER(name) LIKE '%cssp%printing%';

-- GJ Photocopy Services
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879141, updated_at = NOW()
WHERE LOWER(name) LIKE '%gj photocopy%';

-- Kuya Buddy's Shawarma & Quesadillas
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879141, updated_at = NOW()
WHERE LOWER(name) LIKE '%kuya buddy%' OR LOWER(name) LIKE '%buddy%shawarma%';

-- Riona Photocopy Services
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879139, updated_at = NOW()
WHERE LOWER(name) LIKE '%riona%photocopy%';

-- 1st Choice Office Depot
UPDATE dining_spots 
SET latitude = 14.857713444805672, longitude = 120.81461815196246, updated_at = NOW()
WHERE LOWER(name) LIKE '%1st choice%' OR LOWER(name) LIKE '%first choice%office%';

-- CNETCENTRONET
UPDATE dining_spots 
SET latitude = 14.8578941, longitude = 120.8148123, updated_at = NOW()
WHERE LOWER(name) LIKE '%cnetcentronet%' OR LOWER(name) LIKE '%centronet%';

-- Kiampong Bowl Express
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879137, updated_at = NOW()
WHERE LOWER(name) LIKE '%kiampong%';

-- Mig's Bread House
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879136, updated_at = NOW()
WHERE LOWER(name) LIKE '%mig%bread%';

-- 4GD Food House Flying Saucer
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879135, updated_at = NOW()
WHERE LOWER(name) LIKE '%4gd%' OR LOWER(name) LIKE '%flying saucer%';

-- Dean's Variety Store
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879134, updated_at = NOW()
WHERE LOWER(name) LIKE '%dean%variety%';

-- BulSU MPC Coop Store
UPDATE dining_spots 
SET latitude = 14.857876, longitude = 120.8146898, updated_at = NOW()
WHERE LOWER(name) LIKE '%bulsu mpc%' OR LOWER(name) LIKE '%mpc coop%';

-- Boss Kape
UPDATE dining_spots 
SET latitude = 14.8578941, longitude = 120.8148123, updated_at = NOW()
WHERE LOWER(name) LIKE '%boss kape%';

-- Cesilya's Kitchenette x Barrio Alimentos
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879133, updated_at = NOW()
WHERE LOWER(name) LIKE '%cesilya%' OR LOWER(name) LIKE '%barrio alimentos%';

-- KNB Shake and Fries Station
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879131, updated_at = NOW()
WHERE LOWER(name) LIKE '%knb%shake%' OR LOWER(name) LIKE '%knb shake%';

-- Potato Corner
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.87913, updated_at = NOW()
WHERE LOWER(name) LIKE '%potato corner%';

-- Munchies Take Out Eating Place
UPDATE dining_spots 
SET latitude = 14.790352, longitude = 120.879129, updated_at = NOW()
WHERE LOWER(name) LIKE '%munchies%take out%' OR LOWER(name) LIKE '%munchies eating%';

-- Arabiya
UPDATE dining_spots 
SET latitude = 14.857431, longitude = 120.813629, updated_at = NOW()
WHERE LOWER(name) LIKE '%arabiya%';

-- =====================================================
-- FOOD COURT ROW (Left to Right - Front Row)
-- Base coordinate: 14.8573916, 120.8135582 (Alonbee's)
-- =====================================================

-- Alonbee's Chicken Wings (1st) - HAS COORDINATES
UPDATE dining_spots 
SET latitude = 14.8573916, longitude = 120.8135582, updated_at = NOW()
WHERE LOWER(name) LIKE '%alonbee%';

-- Waffle Time (2nd) - PLACEHOLDER: No specific coordinates in source
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%waffle time%';

-- J-J's Siomai (3rd) - PLACEHOLDER: No specific coordinates in source
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%j-j%siomai%' OR LOWER(name) LIKE '%jj%siomai%';

-- Shawtime (4th) - PLACEHOLDER: No specific coordinates in source
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%shawtime%';

-- Takoyumyum (5th) - PLACEHOLDER: No specific coordinates in source
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%takoyumyum%';

-- =====================================================
-- FOOD COURT ROW (Left to Right - Back Row)
-- PLACEHOLDER: No coordinates provided for back row stalls
-- =====================================================

-- TJ Hotdog (1st) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%tj hotdog%' OR LOWER(name) LIKE '%tj%hotdog%';

-- Leroy's Food Stall (2nd) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%leroy%food%';

-- Nono's Food Stall (3rd) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%nono%food%';

-- Noodle House (4th) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%noodle house%';

-- =====================================================
-- PHOTOCOPY & PRINTING SERVICES
-- =====================================================

-- Mon's Photocopy (Carpio Hall - 1st Floor)
UPDATE dining_spots 
SET latitude = 14.857761, longitude = 120.813749, updated_at = NOW()
WHERE LOWER(name) LIKE '%mon%photocopy%';

-- Roxas Hall 3rd Floor Printing Service
UPDATE dining_spots 
SET latitude = 14.8574854, longitude = 120.8139886, updated_at = NOW()
WHERE LOWER(name) LIKE '%roxas hall%printing%' OR LOWER(name) LIKE '%roxas%printing%';

-- NSTP Building Photocopy - 1st Floor
UPDATE dining_spots 
SET latitude = 14.857013, longitude = 120.813627, updated_at = NOW()
WHERE LOWER(name) LIKE '%nstp%photocopy%';

-- =====================================================
-- UNIVERSITY RESTAURANT / CHTM AREA
-- =====================================================

-- BulSU Restaurant (University Restaurant - Near Hostel; CHTM 1st Floor)
UPDATE dining_spots 
SET latitude = 14.858449, longitude = 120.813374, updated_at = NOW()
WHERE LOWER(name) LIKE '%bulsu restaurant%' OR LOWER(name) LIKE '%university restaurant%';

-- =====================================================
-- CON AREA - RIGHT SIDE
-- =====================================================

-- Merienda Place
UPDATE dining_spots 
SET latitude = 14.857315, longitude = 120.813702, updated_at = NOW()
WHERE LOWER(name) LIKE '%merienda place%';

-- Goto My Love
UPDATE dining_spots 
SET latitude = 14.857303, longitude = 120.813712, updated_at = NOW()
WHERE LOWER(name) LIKE '%goto my love%';

-- Mother & Son Food Hub By: Gado
UPDATE dining_spots 
SET latitude = 14.857203, longitude = 120.813729, updated_at = NOW()
WHERE LOWER(name) LIKE '%mother%son%' OR LOWER(name) LIKE '%gado%';

-- Hwaiting K-Mart
UPDATE dining_spots 
SET latitude = 14.857207, longitude = 120.813762, updated_at = NOW()
WHERE LOWER(name) LIKE '%hwaiting%' OR LOWER(name) LIKE '%k-mart%';

-- Maiba Con Yelo
UPDATE dining_spots 
SET latitude = 14.857198, longitude = 120.813751, updated_at = NOW()
WHERE LOWER(name) LIKE '%maiba%' OR LOWER(name) LIKE '%con yelo%';

-- Jerelle's Food and Beverage House
UPDATE dining_spots 
SET latitude = 14.857193, longitude = 120.813763, updated_at = NOW()
WHERE LOWER(name) LIKE '%jerelle%';

-- E-Keri E-Tusok
UPDATE dining_spots 
SET latitude = 14.85711, longitude = 120.813822, updated_at = NOW()
WHERE LOWER(name) LIKE '%e-keri%' OR LOWER(name) LIKE '%ekeri%' OR LOWER(name) LIKE '%e-tusok%';

-- Bibim Yummy
UPDATE dining_spots 
SET latitude = 14.857099, longitude = 120.813839, updated_at = NOW()
WHERE LOWER(name) LIKE '%bibim yummy%' OR LOWER(name) LIKE '%bibimyummy%';

-- Mommy Ali Snack Kiosk
UPDATE dining_spots 
SET latitude = 14.857109, longitude = 120.813847, updated_at = NOW()
WHERE LOWER(name) LIKE '%mommy ali%';

-- Neng's Food Stall
UPDATE dining_spots 
SET latitude = 14.857068, longitude = 120.813873, updated_at = NOW()
WHERE LOWER(name) LIKE '%neng%food%';

-- Sonny & Mila Cuisine
UPDATE dining_spots 
SET latitude = 14.857083, longitude = 120.813867, updated_at = NOW()
WHERE LOWER(name) LIKE '%sonny%mila%';

-- =====================================================
-- CON AREA - LEFT SIDE (Right to Left from the end)
-- Only Señora Carolina has coordinates; others are PLACEHOLDER
-- =====================================================

-- Señora Carolina (1st - at the end) - HAS COORDINATES
UPDATE dining_spots 
SET latitude = 14.8570981, longitude = 120.8138306, updated_at = NOW()
WHERE LOWER(name) LIKE '%señora carolina%' OR LOWER(name) LIKE '%senora carolina%';

-- E.N.D Diner (2nd) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%e.n.d%diner%' OR LOWER(name) LIKE '%end diner%';

-- Kuya Rolly's BJ Buko Juice Stall (3rd) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%kuya rolly%' OR LOWER(name) LIKE '%bj buko%';

-- Corita Food Hub (4th) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%corita%';

-- Campus Chicken (5th) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%campus chicken%';

-- Ka Ek Ek Everything Store (6th) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%ka ek ek%' OR LOWER(name) LIKE '%kaekek%';

-- Bong's Sizzling Sizzler Food House (7th) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%bong%sizzl%';

-- Bench Warmer Cafe (8th) - PLACEHOLDER
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%bench warmer%';

-- =====================================================
-- ADDITIONAL STALLS
-- =====================================================

-- Analyn Caraig Store (near KNB) - PLACEHOLDER: No specific coordinates
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%analyn caraig%';

-- Katabi ng Kuya Buddy's - HAS COORDINATES
UPDATE dining_spots 
SET latitude = 14.8580192, longitude = 120.81431166666667, updated_at = NOW()
WHERE LOWER(name) LIKE '%katabi%kuya buddy%';

-- E-Library Cafe - PLACEHOLDER: No specific coordinates
UPDATE dining_spots 
SET latitude = 14.8575, longitude = 120.8145, updated_at = NOW()
WHERE LOWER(name) LIKE '%e-library%cafe%' OR LOWER(name) LIKE '%elibrary%';

-- =====================================================
-- VERIFICATION QUERIES
-- Run these after updates to check affected rows
-- =====================================================

-- Check all updated records
-- SELECT name, latitude, longitude, updated_at 
-- FROM dining_spots 
-- WHERE updated_at >= NOW() - INTERVAL '1 minute'
-- ORDER BY name;

-- Find stalls with PLACEHOLDER coordinates that need real GPS data
-- SELECT name, latitude, longitude 
-- FROM dining_spots 
-- WHERE latitude = 14.8575 AND longitude = 120.8145
-- ORDER BY name;
