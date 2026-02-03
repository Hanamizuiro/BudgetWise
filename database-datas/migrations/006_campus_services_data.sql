-- Migration: 006_campus_services_data
-- Description: Insert campus services and their service items (from first.json)
-- Date: 2026-02-03
-- Requires: 005_separate_spots_tables.sql
-- Source: GPS Coordinates BulSU Stalls_3.pdf - Services and Menus data

-- =============================================================================
-- STEP 1: INSERT CAMPUS SERVICES
-- =============================================================================

INSERT INTO campus_services (
  name, description, address, latitude, longitude,
  service_category, price_range, min_price, max_price, price_range_text,
  phone, email, hours, accepts_gcash, is_visible, has_items
) VALUES

-- GJ Photocopy Services
(
  'GJ Photocopy Services',
  'Photocopy & printing services. Short/Long 2 PHP/page. Printing B&W: 3 PHP/page, Colored: 4-5 PHP/page. Scan services available.',
  'Bulacan State University, City of Malolos, Bulacan',
  14.858084999509828, 120.81438544613351,
  'photocopy', 1, 2.00, 5.00, '₱2 - ₱5',
  '09273990413, 09070647442', 'callscprintingservices@gmail.com',
  'Monday-Saturday 6:30 AM - 5:00 PM', false, true, true
),

-- Mon's Print and Photocopy
(
  'Mon''s Print and Photocopy',
  'Professional printing & photocopy services. B&W: 3-7 PHP/page, Colored: 8-13 PHP/page. GCash available. File transfer via email/messenger.',
  'Bulacan State University, City of Malolos, Bulacan',
  14.857728172030901, 120.81370899270605,
  'photocopy', 1, 2.00, 13.00, '₱2 - ₱13',
  NULL, 'monsantos.1007@gmail.com',
  'Monday-Saturday', true, true, true
),

-- Printing with Computers (Near COE)
(
  'Printing with Computers (Near COE)',
  'Comprehensive printing services. Bookbind, Xerox, Scan, Research printing, CD-Burn, Typing job services available.',
  'Bulacan State University, City of Malolos, Bulacan',
  14.857364611589928, 120.8141145412143,
  'printing', 1, 2.00, 50.00, '₱2 - ₱50',
  NULL, NULL,
  'Monday-Saturday', false, true, true
),

-- Riona Photocopy Services
(
  'Riona Photocopy Services',
  'Photocopy services and binding options. Hard bind, Soft bind, Plastic bind, Ring bind available.',
  'Bulacan State University, City of Malolos, Bulacan',
  14.85809362685843, 120.81437236711541,
  'photocopy', 1, 2.00, 50.00, '₱2 - ₱50',
  '09225637317', NULL,
  'Monday-Saturday 6:30 AM - 5:00 PM', false, true, true
),

-- University Shop
(
  'University Shop',
  'Official BulSU merchandise shop. ALAB shirts, jackets, bags, school supplies, books, food items, and novelty items. Includes Hope''s Anik Anik products.',
  'Bulacan State University, City of Malolos, Bulacan',
  14.858275732855995, 120.81342097677786,
  'souvenir', 2, 5.00, 662.00, '₱5 - ₱662',
  NULL, NULL,
  'Monday-Saturday', false, true, true
);

-- =============================================================================
-- STEP 2: INSERT SERVICE ITEMS FOR GJ PHOTOCOPY SERVICES
-- =============================================================================

INSERT INTO service_items (campus_service_id, name, description, price, category, is_available, sort_order)
SELECT cs.id, items.name, items.description, items.price, items.category, true, items.sort_order
FROM campus_services cs
CROSS JOIN (VALUES
  ('Photocopy (Short/Long)', '2.00 PHP per page', 2.00, 'Photocopy', 1),
  ('Printing B&W Short', 'Black and White printing - Short bond paper', 3.00, 'Printing', 2),
  ('Printing B&W A4', 'Black and White printing - A4 paper', 3.00, 'Printing', 3),
  ('Printing B&W Long', 'Black and White printing - Long bond paper', 3.00, 'Printing', 4),
  ('Printing Colored Short', 'Colored printing - Short bond paper', 4.00, 'Printing', 5),
  ('Printing Colored A4', 'Colored printing - A4 paper', 4.00, 'Printing', 6),
  ('Printing Colored Long', 'Colored printing - Full color', 5.00, 'Printing', 7),
  ('Own Paper Long', 'Printing with customer-provided long paper', 3.00, 'Printing', 8),
  ('Scan (Short/A4/Long)', 'Scanning services', 3.00, 'Scanning', 9),
  ('Scan Own Paper', 'Scanning with customer-provided paper (A4/Short/Long)', 2.00, 'Scanning', 10)
) AS items(name, description, price, category, sort_order)
WHERE cs.name = 'GJ Photocopy Services';

-- =============================================================================
-- STEP 3: INSERT SERVICE ITEMS FOR MON'S PRINT AND PHOTOCOPY
-- =============================================================================

INSERT INTO service_items (campus_service_id, name, description, price, category, is_available, sort_order)
SELECT cs.id, items.name, items.description, items.price, items.category, true, items.sort_order
FROM campus_services cs
CROSS JOIN (VALUES
  ('B&W Short', 'Black and White - Short bond paper', 3.00, 'Black and White', 1),
  ('B&W Short with Photo', 'Black and White - Short with photo element', 5.00, 'Black and White', 2),
  ('B&W A4', 'Black and White - A4 paper', 5.00, 'Black and White', 3),
  ('B&W A4 with Photo', 'Black and White - A4 with photo element', 7.00, 'Black and White', 4),
  ('B&W Long', 'Black and White - Long bond paper', 5.00, 'Black and White', 5),
  ('B&W Long with Photo', 'Black and White - Long with photo element', 7.00, 'Black and White', 6),
  ('Full Photo Short', 'Full photo printing - Short', 5.00, 'Full Photo', 7),
  ('Full Photo A4/Long', 'Full photo printing - A4 or Long', 8.00, 'Full Photo', 8),
  ('Partially Colored Short', 'Partial color printing - Short', 8.00, 'Partially Colored', 9),
  ('Partially Colored A4', 'Partial color printing - A4', 10.00, 'Partially Colored', 10),
  ('Partially Colored Long', 'Partial color printing - Long', 10.00, 'Partially Colored', 11),
  ('Fully Colored Short', 'Full color printing - Short', 10.00, 'Fully Colored', 12),
  ('Fully Colored A4', 'Full color printing - A4', 13.00, 'Fully Colored', 13),
  ('Fully Colored Long', 'Full color printing - Long', 13.00, 'Fully Colored', 14),
  ('Photocopy (Short/Long)', 'Basic photocopy service', 2.00, 'Photocopy', 15)
) AS items(name, description, price, category, sort_order)
WHERE cs.name = 'Mon''s Print and Photocopy';

-- =============================================================================
-- STEP 4: INSERT SERVICE ITEMS FOR PRINTING WITH COMPUTERS (NEAR COE)
-- =============================================================================

INSERT INTO service_items (campus_service_id, name, description, price, category, is_available, sort_order)
SELECT cs.id, items.name, items.description, items.price, items.category, true, items.sort_order
FROM campus_services cs
CROSS JOIN (VALUES
  ('Bookbind', 'Book binding service', NULL::numeric, 'Binding', 1),
  ('Xerox', 'Xerox/Photocopy service', NULL::numeric, 'Photocopy', 2),
  ('Scan', 'Document scanning service', NULL::numeric, 'Scanning', 3),
  ('Research', 'Research printing service', NULL::numeric, 'Printing', 4),
  ('Printing (Colored)', 'Colored printing', NULL::numeric, 'Printing', 5),
  ('Printing (Black)', 'Black and white printing', NULL::numeric, 'Printing', 6),
  ('CD-Burn', 'CD burning service', NULL::numeric, 'Other Services', 7),
  ('Typing Job', 'Document typing service', NULL::numeric, 'Other Services', 8)
) AS items(name, description, price, category, sort_order)
WHERE cs.name = 'Printing with Computers (Near COE)';

-- =============================================================================
-- STEP 5: INSERT SERVICE ITEMS FOR RIONA PHOTOCOPY SERVICES
-- =============================================================================

INSERT INTO service_items (campus_service_id, name, description, price, category, is_available, sort_order)
SELECT cs.id, items.name, items.description, items.price, items.category, true, items.sort_order
FROM campus_services cs
CROSS JOIN (VALUES
  ('Photocopy (Short/Long)', 'Basic photocopy service', 2.00, 'Photocopy', 1),
  ('Hard Bind', 'Hard binding service', NULL::numeric, 'Binding', 2),
  ('Soft Bind', 'Soft binding service', NULL::numeric, 'Binding', 3),
  ('Plastic Bind', 'Plastic comb binding', NULL::numeric, 'Binding', 4),
  ('Ring Bind', 'Ring binding service', NULL::numeric, 'Binding', 5)
) AS items(name, description, price, category, sort_order)
WHERE cs.name = 'Riona Photocopy Services';

-- =============================================================================
-- STEP 6: INSERT SERVICE ITEMS FOR UNIVERSITY SHOP
-- =============================================================================

INSERT INTO service_items (campus_service_id, name, description, price, category, is_available, sort_order)
SELECT cs.id, items.name, items.description, items.price, items.category, true, items.sort_order
FROM campus_services cs
CROSS JOIN (VALUES
  -- APPAREL AND ACCESSORIES
  ('ALAB Shirt (White)', 'BulSU ALAB shirt - White', 255.00, 'Apparel and Accessories', 1),
  ('ALAB Shirt (Black)', 'BulSU ALAB shirt - Black', 255.00, 'Apparel and Accessories', 2),
  ('ALAB Shirt (Maroon)', 'BulSU ALAB shirt - Maroon', 255.00, 'Apparel and Accessories', 3),
  ('Bucket Hat', 'BulSU bucket hat', 115.00, 'Apparel and Accessories', 4),
  ('Jacket (Black)', 'BulSU jacket - Black', 662.00, 'Apparel and Accessories', 5),
  ('Jacket (Maroon)', 'BulSU jacket - Maroon', 374.00, 'Apparel and Accessories', 6),
  ('Pouch (Large)', 'BulSU pouch - Large', 212.75, 'Apparel and Accessories', 7),
  ('Pouch (Small)', 'BulSU pouch - Small', 103.50, 'Apparel and Accessories', 8),
  ('Totebag (Abacca Big)', 'Abacca totebag - Big', 145.00, 'Apparel and Accessories', 9),
  ('Totebag (Abacca Small)', 'Abacca totebag - Small', 130.00, 'Apparel and Accessories', 10),
  ('Totebag (Black)', 'Totebag - Black', 150.00, 'Apparel and Accessories', 11),
  ('Totebag (White)', 'Totebag - White', 92.00, 'Apparel and Accessories', 12),
  ('Umbrella (Big)', 'BulSU umbrella - Big size', 368.00, 'Apparel and Accessories', 13),
  ('Umbrella (Small)', 'BulSU umbrella - Small size', 184.00, 'Apparel and Accessories', 14),
  ('Gucci Bag', 'Gucci-style bag', 500.00, 'Apparel and Accessories', 15),
  ('Backpack', 'BulSU backpack', 250.00, 'Apparel and Accessories', 16),
  ('Hair Brush with Mirror', 'Set of 8 pieces', 40.00, 'Apparel and Accessories', 17),
  
  -- HOME AND LIFESTYLE
  ('Ceramic Mug', 'BulSU ceramic mug', NULL::numeric, 'Home and Lifestyle', 18),
  ('Clock (Premium)', 'BulSU clock - Premium', 287.50, 'Home and Lifestyle', 19),
  ('Clock (Basic)', 'BulSU clock - Basic', 103.50, 'Home and Lifestyle', 20),
  ('Cord Organizer', 'Cable/cord organizer', 250.00, 'Home and Lifestyle', 21),
  ('Double Wall Mug', 'Insulated double wall mug', 356.50, 'Home and Lifestyle', 22),
  ('Laptop Mat', 'BulSU laptop mat', 276.00, 'Home and Lifestyle', 23),
  ('Leather Tray', 'Leather desk tray', 126.50, 'Home and Lifestyle', 24),
  ('Pen Holder with Clock', 'Pen holder with built-in clock', 517.50, 'Home and Lifestyle', 25),
  ('Phone Stand', 'Mobile phone stand', NULL::numeric, 'Home and Lifestyle', 26),
  ('Spoon and Fork', 'BulSU spoon and fork set', 230.00, 'Home and Lifestyle', 27),
  ('Tumbler (Big)', 'BulSU tumbler - Big size', 426.00, 'Home and Lifestyle', 28),
  ('Tumbler (Small)', 'BulSU tumbler - Small size', 345.00, 'Home and Lifestyle', 29),
  ('Perfume', 'Perfume bottle', 650.00, 'Home and Lifestyle', 30),
  ('Victoria''s Secret Mist', 'Victoria''s Secret body mist', 250.00, 'Home and Lifestyle', 31),
  ('Miniature Wooden House', 'Decorative wooden house', 400.00, 'Home and Lifestyle', 32),
  
  -- FOOD AND SNACKS
  ('Chili Garlic', 'Chili garlic sauce/condiment', 130.00, 'Food and Snacks', 33),
  ('Chili Oil', 'Chili oil condiment', 130.00, 'Food and Snacks', 34),
  ('Astra', 'Astra snack/candy', 170.00, 'Food and Snacks', 35),
  ('Pepero', 'Pepero chocolate sticks', 50.00, 'Food and Snacks', 36),
  ('Almond Chocoball', 'Chocolate-covered almonds', 70.00, 'Food and Snacks', 37),
  ('Fibisco Choco Mallows', 'Fibisco chocolate mallows', 60.00, 'Food and Snacks', 38),
  ('Toblerone (Mini)', 'Toblerone mini bar', 11.00, 'Food and Snacks', 39),
  ('Mars', 'Mars chocolate bar', 20.00, 'Food and Snacks', 40),
  ('Bounty', 'Bounty coconut chocolate', 14.00, 'Food and Snacks', 41),
  ('Snickers', 'Snickers chocolate bar', 20.00, 'Food and Snacks', 42),
  ('Maltesers Truffles', 'Maltesers truffles', 18.00, 'Food and Snacks', 43),
  ('Cadbury (Big)', 'Cadbury chocolate - Big size', 160.00, 'Food and Snacks', 44),
  ('Pistachio Coco', 'Pistachio coconut snack', 99.00, 'Food and Snacks', 45),
  ('Kitkat Chunky', 'Kitkat Chunky bar', 50.00, 'Food and Snacks', 46),
  ('Toblerone (Small)', 'Toblerone small bar', 90.00, 'Food and Snacks', 47),
  ('Toblerone (Big)', 'Toblerone big bar', 210.00, 'Food and Snacks', 48),
  ('Flavored Vinegar', 'Flavored vinegar condiment', 130.00, 'Food and Snacks', 49),
  ('Peanut Butter', 'Peanut butter jar', 180.00, 'Food and Snacks', 50),
  ('Baguio''s Best Dried Strawberry', 'Dried strawberry from Baguio', 145.00, 'Food and Snacks', 51),
  ('Salted Egg Chips', 'Salted egg flavored chips', 60.00, 'Food and Snacks', 52),
  
  -- SCHOOL SUPPLIES
  ('Notebook (BulSU)', 'BulSU branded notebook', 138.00, 'School Supplies', 53),
  ('Ballpen (Standard)', 'Basic ballpen', 5.00, 'School Supplies', 54),
  ('Ballpen (Premium)', 'Premium ballpen', 10.00, 'School Supplies', 55),
  ('Small Notebook', 'Small pocket notebook', 50.00, 'School Supplies', 56),
  ('Correction Tape', 'Correction tape', 25.00, 'School Supplies', 57),
  ('Scissors', 'Scissors', 40.00, 'School Supplies', 58),
  
  -- BOOKS
  ('Appreciate Art', 'Art Appreciation textbook', 400.00, 'Books', 59),
  ('Araling Pilipino', 'Araling Pilipino textbook', 490.00, 'Books', 60),
  ('Ethics', 'Ethics textbook', 310.00, 'Books', 61),
  ('Field Study 2', 'Field Study 2 textbook', 310.00, 'Books', 62),
  ('Purposive Communication', 'Purposive Communication textbook', 460.00, 'Books', 63),
  ('Rizal', 'Rizal Life and Works textbook', 380.00, 'Books', 64),
  
  -- NOVELTY (HOPE'S ANIK ANIK)
  ('Keychain Pink Head (5 pcs)', 'Pink head keychain set of 5', 85.00, 'Novelty (Hope''s Anik Anik)', 65),
  ('Keychain Purple Head (5 pcs)', 'Purple head keychain set of 5', 85.00, 'Novelty (Hope''s Anik Anik)', 66),
  ('Keychain Capibara Brown (5 pcs)', 'Capybara face keychain - Brown set of 5', 75.00, 'Novelty (Hope''s Anik Anik)', 67),
  ('Keychain Capibara White (5 pcs)', 'Capybara face keychain - White set of 5', 75.00, 'Novelty (Hope''s Anik Anik)', 68),
  ('Stickers (26 pcs)', 'Sticker pack - 26 pieces', 70.00, 'Novelty (Hope''s Anik Anik)', 69),
  ('Mobile Straps (11 pcs)', 'Phone straps set of 11', 55.00, 'Novelty (Hope''s Anik Anik)', 70),
  ('Smiski Hippers Blind Box (12 pcs)', 'Smiski Hippers green blind box', 75.00, 'Novelty (Hope''s Anik Anik)', 71),
  ('Mofusand Hipper Blind Box (12 pcs)', 'Mofusand blue cat blind box', 75.00, 'Novelty (Hope''s Anik Anik)', 72),
  ('Sonny Angel HIPPERS', 'Sonny Angel HIPPERS figure', 120.00, 'Novelty (Hope''s Anik Anik)', 73),
  ('Flower Keychain (22 pcs)', 'Flower keychain pack of 22', 30.00, 'Novelty (Hope''s Anik Anik)', 74),
  ('Fluffy Monster Keychain (15 pcs)', 'Fluffy monster keychain set of 15', 80.00, 'Novelty (Hope''s Anik Anik)', 75),
  ('Keychain (Single)', 'Single keychain', 20.00, 'Novelty (Hope''s Anik Anik)', 76),
  ('Frame Keychain (5 pcs)', 'Photo frame keychain set of 5', 60.00, 'Novelty (Hope''s Anik Anik)', 77),
  ('Med Student Keychain', 'Medical student themed keychain', 60.00, 'Novelty (Hope''s Anik Anik)', 78),
  ('Ghost Keychain (3 pcs)', 'Ghost keychain set of 3', 60.00, 'Novelty (Hope''s Anik Anik)', 79),
  ('Balloon Dog Keychain (5 pcs)', 'Balloon dog keychain set of 5', 60.00, 'Novelty (Hope''s Anik Anik)', 80),
  ('Shell Keychain (6 pcs)', 'Shell keychain set of 6', 60.00, 'Novelty (Hope''s Anik Anik)', 81),
  ('Girl Keychain (6 pcs)', 'Girl figure keychain set of 6', 80.00, 'Novelty (Hope''s Anik Anik)', 82),
  ('Rose', 'Decorative rose', 30.00, 'Novelty (Hope''s Anik Anik)', 83),
  
  -- MISC
  ('Small Wallet', 'Small wallet/coin purse', 50.00, 'Misc', 84),
  ('Tissue', 'Tissue pack', 15.00, 'Misc', 85)
) AS items(name, description, price, category, sort_order)
WHERE cs.name = 'University Shop';

-- =============================================================================
-- VERIFICATION
-- =============================================================================
-- SELECT name, service_category, has_items FROM campus_services;
-- SELECT cs.name, COUNT(si.id) as item_count FROM campus_services cs LEFT JOIN service_items si ON cs.id = si.campus_service_id GROUP BY cs.id, cs.name;
