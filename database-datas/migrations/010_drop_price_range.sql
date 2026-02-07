BEGIN;

ALTER TABLE dining_spots DROP COLUMN IF EXISTS price_range;
ALTER TABLE campus_services DROP COLUMN IF EXISTS price_range;

COMMIT;
