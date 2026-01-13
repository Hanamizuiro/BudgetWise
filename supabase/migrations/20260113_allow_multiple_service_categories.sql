-- Migration: Allow multiple service categories and add items list toggle for campus services
-- Date: 2026-01-13
-- Description: Remove the single-value CHECK constraint to allow comma-separated categories
--              and add has_items_list column for future items/services listing feature

-- Drop the existing CHECK constraint on service_category
ALTER TABLE dining_spots DROP CONSTRAINT IF EXISTS dining_spots_service_category_check;

-- The column is already TEXT, so it can store comma-separated values like:
-- "printing,photocopy" or "souvenir,school_supplies"

-- Add has_items_list column for enabling items/services list feature
-- This will allow campus services to have a list of items/services they offer (similar to menu for restaurants)
ALTER TABLE dining_spots 
ADD COLUMN IF NOT EXISTS has_items_list BOOLEAN NOT NULL DEFAULT false;

-- Update the comments to reflect the new format
COMMENT ON COLUMN dining_spots.service_category IS 'Categories for campus services (comma-separated): printing, photocopy, souvenir, laundry, school_supplies, services, other, or custom categories';
COMMENT ON COLUMN dining_spots.has_items_list IS 'Enable items/services list feature for campus services (similar to menu for restaurants)';
