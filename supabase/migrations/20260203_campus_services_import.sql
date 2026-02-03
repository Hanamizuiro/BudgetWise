-- ============================================================================
-- BulSU Campus Services & Merchandise Import SQL Migration
-- Generated from GPS Coordinates BulSU Stalls_3.pdf
-- Includes printing, photocopy, and merchandise services
-- ============================================================================
-- Campus services are stored directly in dining_spots table with:
-- - spot_type = 'campus_service'
-- - service_category = category type (printing, photocopy, souvenir, etc.)
-- They do NOT use menu_sections/menu_items like food stalls
-- ============================================================================

-- First, delete any existing campus service spots to ensure clean re-run
DELETE FROM dining_spots 
WHERE spot_type = 'campus_service' 
  AND address ILIKE '%bulacan state%';

-- ============================================================================
-- CAMPUS SERVICES (PHOTOCOPY, PRINTING, MERCHANDISE)
-- ============================================================================
-- These services are stored as dining_spots with spot_type='campus_service'
-- No menu sections/items needed - services shown directly on spot details

INSERT INTO dining_spots (
    id,
    name,
    description,
    address,
    longitude,
    latitude,
    spot_type,
    service_category,
    price_range,
    food_category,
    phone,
    average_rating,
    total_reviews,
    is_visible,
    has_items_list,
    created_at,
    updated_at
)
SELECT 
    gen_random_uuid(),
    service_name,
    service_description,
    'Bulacan State University, City of Malolos, Bulacan',
    longitude::numeric,
    latitude::numeric,
    'campus_service'::text,
    service_category,
    NULL, -- price_range not applicable
    NULL, -- food_category not applicable
    phone,
    0.0, -- average_rating
    0, -- total_reviews
    true,
    false,
    NOW(),
    NOW()
FROM (VALUES
    -- Photocopy Services
    ('GJ Photocopy Services', 
     'Photocopy & printing services. Short/Long 2 PHP/page. Printing B&W: 3 PHP/page, Colored: 4-5 PHP/page',
     'photocopy',
     14.858084999509828, 120.81438544613351,
     '09273990413, 09070647442'),
    
    ('Mon''s Photocopy (Carpio Hall)',
     'Professional printing & photocopy services. B&W: 3-7 PHP/page, Colored: 8-13 PHP/page. File transfer available via email.',
     'photocopy',
     14.857728172030901, 120.81370899270605,
     'monsantos.1007@gmail.com (Messenger: Mon''s Photocopy)'),
    
    ('Riona Photocopy Services',
     'Photocopy services (2 PHP/page). Binding services: Hard, Soft, Plastic, Ring bind.',
     'photocopy',
     14.85809362685843, 120.81437236711541,
     '09225637317 (Mon-Sat 6:30 AM - 5:00 PM)'),
    
    -- Printing Services
    ('CSSP - Printing Services',
     'Comprehensive printing & services. Offers printing, bookbinding, xerox, scanning, research printing, CD-burn, typing job service.',
     'printing',
     14.858968478667151, 120.81504020353206,
     NULL),
    
    ('Roxas Hall Printing Service',
     'Professional printing service located near Faculty of COED. 3rd floor Roxas Hall.',
     'printing',
     14.857364611589928, 120.8141145412143,
     NULL),
    
    ('NSTP Building Photocopy',
     'Photocopy & printing services at NSTP Building 1st Floor.',
     'photocopy',
     14.856952939563792, 120.81366294026185,
     NULL),
    
    -- Merchandise/Souvenir Shop
    ('BulSU MPC Coop Store',
     'Official university merchandise & souvenir shop. ALAB shirts, jackets, tumblers, keychains, notebooks, books, candies, and collectibles.',
     'souvenir',
     14.857962812982459, 120.81462533643264,
     NULL)
) AS services(service_name, service_description, service_category, latitude, longitude, phone);

-- ============================================================================
-- Verification Queries (Optional - run separately)
-- ============================================================================
-- SELECT COUNT(*) as total_campus_services FROM dining_spots WHERE spot_type = 'campus_service' AND address ILIKE '%bulacan state%';
-- SELECT name, service_category FROM dining_spots WHERE spot_type = 'campus_service' AND address ILIKE '%bulacan state%' ORDER BY name;
