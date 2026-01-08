-- Migration: Add Campus Services support (non-food spots like printing, souvenir shops)
-- Date: 2026-01-08

-- Add spot_type column to distinguish dining spots from campus services
ALTER TABLE dining_spots 
ADD COLUMN IF NOT EXISTS spot_type TEXT NOT NULL DEFAULT 'dining' 
CHECK (spot_type IN ('dining', 'campus_service'));

-- Add service_category for campus service spots
ALTER TABLE dining_spots 
ADD COLUMN IF NOT EXISTS service_category TEXT 
CHECK (service_category IS NULL OR service_category IN ('photocopy', 'printing', 'souvenir', 'laundry', 'school_supplies', 'services', 'other'));

-- Add constraint: service_category should only be set for campus_service type
ALTER TABLE dining_spots 
ADD CONSTRAINT chk_service_category_type 
CHECK (
  (spot_type = 'dining' AND service_category IS NULL) OR 
  (spot_type = 'campus_service')
);

-- Create index for filtering by spot_type
CREATE INDEX IF NOT EXISTS idx_dining_spots_spot_type ON dining_spots(spot_type);

-- Create index for filtering by service_category
CREATE INDEX IF NOT EXISTS idx_dining_spots_service_category ON dining_spots(service_category);

-- Update existing spots to have spot_type = 'dining' (they already have it as default)
UPDATE dining_spots SET spot_type = 'dining' WHERE spot_type IS NULL;

-- Add comment for documentation
COMMENT ON COLUMN dining_spots.spot_type IS 'Type of spot: dining for food establishments, campus_service for non-food services';
COMMENT ON COLUMN dining_spots.service_category IS 'Category for campus services: printing, souvenir, laundry, school_supplies, services, other';
