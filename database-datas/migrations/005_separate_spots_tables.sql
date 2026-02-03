-- Migration: 005_separate_spots_tables
-- Description: Clean dining_spots table and create separate tables for dining spots and campus services
-- Date: 2026-02-03
-- BREAKING CHANGE: This migration restructures the database schema

-- =============================================================================
-- STEP 1: DROP DEPENDENT TABLES AND CONSTRAINTS (if they exist)
-- =============================================================================

-- Drop service_items table (will be recreated with new foreign key)
DROP TABLE IF EXISTS service_items CASCADE;

-- Drop menu_items table (will be recreated with new foreign key)
DROP TABLE IF EXISTS menu_items CASCADE;

-- Drop menu_sections table
DROP TABLE IF EXISTS menu_sections CASCADE;

-- Drop favorites that reference dining_spots
DROP TABLE IF EXISTS favorites CASCADE;

-- Drop reviews that reference dining_spots
DROP TABLE IF EXISTS reviews CASCADE;

-- Drop price_change_notifications
DROP TABLE IF EXISTS price_change_notifications CASCADE;

-- Drop spot_analytics
DROP TABLE IF EXISTS spot_analytics CASCADE;

-- =============================================================================
-- STEP 2: DROP OLD DINING_SPOTS TABLE
-- =============================================================================

DROP TABLE IF EXISTS dining_spots CASCADE;

-- Drop old campus_services table if exists
DROP TABLE IF EXISTS campus_services CASCADE;

-- =============================================================================
-- STEP 3: CREATE NEW DINING_SPOTS TABLE (Food Stalls Only)
-- =============================================================================

CREATE TABLE dining_spots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  address VARCHAR(500),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  price_range INTEGER DEFAULT 1, -- 1: Budget, 2: Moderate, 3: Premium, 4: Expensive
  min_price DECIMAL(10, 2),
  max_price DECIMAL(10, 2),
  price_range_text VARCHAR(50),
  food_category VARCHAR(100), -- 'Filipino', 'Korean', 'Coffee', 'Snacks', etc.
  image_url TEXT,
  logo_image TEXT,
  phone VARCHAR(100),
  email VARCHAR(255),
  website TEXT,
  foodpanda_url TEXT,
  hours VARCHAR(255),
  accepts_gcash BOOLEAN DEFAULT false,
  average_rating DECIMAL(2, 1) DEFAULT 0,
  total_reviews INTEGER DEFAULT 0,
  is_visible BOOLEAN DEFAULT true,
  has_menu BOOLEAN DEFAULT false, -- TRUE if menu_items exist for this spot
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for dining_spots
CREATE INDEX idx_dining_spots_location ON dining_spots(latitude, longitude);
CREATE INDEX idx_dining_spots_visible ON dining_spots(is_visible);
CREATE INDEX idx_dining_spots_category ON dining_spots(food_category);
CREATE INDEX idx_dining_spots_rating ON dining_spots(average_rating DESC);
CREATE INDEX idx_dining_spots_owner ON dining_spots(owner_id);

-- Enable RLS
ALTER TABLE dining_spots ENABLE ROW LEVEL SECURITY;

-- Public read access for visible spots
CREATE POLICY "Allow public read access" ON dining_spots
  FOR SELECT USING (is_visible = true);

-- Owners can update their own spots
CREATE POLICY "Owners can update own spots" ON dining_spots
  FOR UPDATE USING (auth.uid() = owner_id);

-- =============================================================================
-- STEP 4: CREATE NEW CAMPUS_SERVICES TABLE (Printing, Supplies, etc.)
-- =============================================================================

CREATE TABLE campus_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  address VARCHAR(500),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  service_category VARCHAR(100) NOT NULL, -- 'printing', 'photocopy', 'souvenir', 'school_supplies', 'laundry', 'services', 'other'
  price_range INTEGER DEFAULT 1,
  min_price DECIMAL(10, 2),
  max_price DECIMAL(10, 2),
  price_range_text VARCHAR(50),
  image_url TEXT,
  logo_image TEXT,
  phone VARCHAR(100),
  email VARCHAR(255),
  website TEXT,
  hours VARCHAR(255),
  accepts_gcash BOOLEAN DEFAULT false,
  average_rating DECIMAL(2, 1) DEFAULT 0,
  total_reviews INTEGER DEFAULT 0,
  is_visible BOOLEAN DEFAULT true,
  has_items BOOLEAN DEFAULT false, -- TRUE if service_items exist for this spot
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for campus_services
CREATE INDEX idx_campus_services_location ON campus_services(latitude, longitude);
CREATE INDEX idx_campus_services_visible ON campus_services(is_visible);
CREATE INDEX idx_campus_services_category ON campus_services(service_category);
CREATE INDEX idx_campus_services_rating ON campus_services(average_rating DESC);

-- Enable RLS
ALTER TABLE campus_services ENABLE ROW LEVEL SECURITY;

-- Public read access
CREATE POLICY "Allow public read access" ON campus_services
  FOR SELECT USING (is_visible = true);

-- =============================================================================
-- STEP 5: CREATE MENU_SECTIONS TABLE (For Dining Spots)
-- =============================================================================

CREATE TABLE menu_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_menu_sections_spot ON menu_sections(dining_spot_id);
CREATE INDEX idx_menu_sections_order ON menu_sections(dining_spot_id, display_order);

-- Enable RLS
ALTER TABLE menu_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON menu_sections FOR SELECT USING (true);

-- =============================================================================
-- STEP 6: CREATE MENU_ITEMS TABLE (For Dining Spots)
-- =============================================================================

CREATE TABLE menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dining_spot_id UUID NOT NULL REFERENCES dining_spots(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES menu_sections(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10, 2) NOT NULL,
  image_url TEXT,
  is_available BOOLEAN DEFAULT true,
  is_popular BOOLEAN DEFAULT false,
  allergens TEXT[], -- Array of allergen strings
  dietary_tags TEXT[], -- vegetarian, vegan, gluten-free, etc.
  spice_level INTEGER, -- 0-5 scale
  serving_size VARCHAR(100),
  calories INTEGER,
  -- Extended nutrition fields
  protein_g DECIMAL(6, 2),
  carbs_g DECIMAL(6, 2),
  fat_g DECIMAL(6, 2),
  fiber_g DECIMAL(6, 2),
  sugar_g DECIMAL(6, 2),
  sodium_mg DECIMAL(8, 2),
  saturated_fat_g DECIMAL(6, 2),
  cholesterol_mg DECIMAL(8, 2),
  serving_size_g DECIMAL(8, 2),
  nutrition_source VARCHAR(20), -- 'api', 'manual', 'estimated'
  nutrition_fetched_at TIMESTAMP WITH TIME ZONE,
  display_order INTEGER DEFAULT 0,
  has_variants BOOLEAN DEFAULT false,
  base_price DECIMAL(10, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_menu_items_spot ON menu_items(dining_spot_id);
CREATE INDEX idx_menu_items_section ON menu_items(section_id);
CREATE INDEX idx_menu_items_available ON menu_items(is_available);
CREATE INDEX idx_menu_items_popular ON menu_items(is_popular);
CREATE INDEX idx_menu_items_price ON menu_items(price);

-- Enable RLS
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON menu_items FOR SELECT USING (true);

-- =============================================================================
-- STEP 7: CREATE SERVICE_ITEMS TABLE (For Campus Services)
-- =============================================================================

CREATE TABLE service_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_service_id UUID NOT NULL REFERENCES campus_services(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10, 2), -- Can be NULL if price varies
  category VARCHAR(100), -- 'Printing', 'Photocopy', 'Binding', 'Apparel', 'Books', etc.
  is_available BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_service_items_campus ON service_items(campus_service_id);
CREATE INDEX idx_service_items_category ON service_items(category);
CREATE INDEX idx_service_items_order ON service_items(campus_service_id, sort_order);

-- Enable RLS
ALTER TABLE service_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON service_items FOR SELECT USING (true);

-- =============================================================================
-- STEP 8: CREATE FAVORITES TABLE
-- =============================================================================

CREATE TABLE favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dining_spot_id UUID REFERENCES dining_spots(id) ON DELETE CASCADE,
  campus_service_id UUID REFERENCES campus_services(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  -- Either dining_spot_id OR campus_service_id must be set, not both
  CONSTRAINT favorites_spot_check CHECK (
    (dining_spot_id IS NOT NULL AND campus_service_id IS NULL) OR
    (dining_spot_id IS NULL AND campus_service_id IS NOT NULL)
  ),
  CONSTRAINT favorites_unique_dining UNIQUE (user_id, dining_spot_id),
  CONSTRAINT favorites_unique_campus UNIQUE (user_id, campus_service_id)
);

CREATE INDEX idx_favorites_user ON favorites(user_id);
CREATE INDEX idx_favorites_dining ON favorites(dining_spot_id);
CREATE INDEX idx_favorites_campus ON favorites(campus_service_id);

-- Enable RLS
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own favorites" ON favorites
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own favorites" ON favorites
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own favorites" ON favorites
  FOR DELETE USING (auth.uid() = user_id);

-- =============================================================================
-- STEP 9: CREATE REVIEWS TABLE
-- =============================================================================

CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dining_spot_id UUID REFERENCES dining_spots(id) ON DELETE CASCADE,
  campus_service_id UUID REFERENCES campus_services(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  is_visible BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  -- Either dining_spot_id OR campus_service_id must be set
  CONSTRAINT reviews_spot_check CHECK (
    (dining_spot_id IS NOT NULL AND campus_service_id IS NULL) OR
    (dining_spot_id IS NULL AND campus_service_id IS NOT NULL)
  )
);

CREATE INDEX idx_reviews_user ON reviews(user_id);
CREATE INDEX idx_reviews_dining ON reviews(dining_spot_id);
CREATE INDEX idx_reviews_campus ON reviews(campus_service_id);
CREATE INDEX idx_reviews_rating ON reviews(rating);

-- Enable RLS
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read visible reviews" ON reviews
  FOR SELECT USING (is_visible = true);

CREATE POLICY "Users can insert own reviews" ON reviews
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own reviews" ON reviews
  FOR UPDATE USING (auth.uid() = user_id);

-- =============================================================================
-- STEP 10: CREATE SPOT_ANALYTICS TABLE
-- =============================================================================

CREATE TABLE spot_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dining_spot_id UUID REFERENCES dining_spots(id) ON DELETE CASCADE,
  campus_service_id UUID REFERENCES campus_services(id) ON DELETE CASCADE,
  view_count INTEGER DEFAULT 0,
  favorite_count INTEGER DEFAULT 0,
  share_count INTEGER DEFAULT 0,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  -- Either dining_spot_id OR campus_service_id must be set
  CONSTRAINT analytics_spot_check CHECK (
    (dining_spot_id IS NOT NULL AND campus_service_id IS NULL) OR
    (dining_spot_id IS NULL AND campus_service_id IS NOT NULL)
  ),
  CONSTRAINT analytics_unique_dining_date UNIQUE (dining_spot_id, date),
  CONSTRAINT analytics_unique_campus_date UNIQUE (campus_service_id, date)
);

CREATE INDEX idx_analytics_dining ON spot_analytics(dining_spot_id);
CREATE INDEX idx_analytics_campus ON spot_analytics(campus_service_id);
CREATE INDEX idx_analytics_date ON spot_analytics(date);

-- =============================================================================
-- STEP 11: CREATE HELPER FUNCTIONS
-- =============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_dining_spots_updated_at ON dining_spots;
CREATE TRIGGER update_dining_spots_updated_at
  BEFORE UPDATE ON dining_spots
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_campus_services_updated_at ON campus_services;
CREATE TRIGGER update_campus_services_updated_at
  BEFORE UPDATE ON campus_services
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_menu_items_updated_at ON menu_items;
CREATE TRIGGER update_menu_items_updated_at
  BEFORE UPDATE ON menu_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_service_items_updated_at ON service_items;
CREATE TRIGGER update_service_items_updated_at
  BEFORE UPDATE ON service_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- STEP 12: CREATE VIEW FOR UNIFIED SPOT SEARCH (Optional)
-- =============================================================================

CREATE OR REPLACE VIEW all_spots AS
SELECT 
  id,
  name,
  description,
  address,
  latitude,
  longitude,
  'dining' AS spot_type,
  food_category AS category,
  price_range,
  price_range_text,
  image_url,
  phone,
  hours,
  accepts_gcash,
  average_rating,
  total_reviews,
  is_visible,
  created_at
FROM dining_spots
UNION ALL
SELECT 
  id,
  name,
  description,
  address,
  latitude,
  longitude,
  'campus_service' AS spot_type,
  service_category AS category,
  price_range,
  price_range_text,
  image_url,
  phone,
  hours,
  accepts_gcash,
  average_rating,
  total_reviews,
  is_visible,
  created_at
FROM campus_services;

-- =============================================================================
-- VERIFICATION
-- =============================================================================
-- Run these queries to verify the schema:
-- 
-- SELECT table_name FROM information_schema.tables 
-- WHERE table_schema = 'public' 
-- ORDER BY table_name;
--
-- \d dining_spots
-- \d campus_services
-- \d menu_items
-- \d service_items
