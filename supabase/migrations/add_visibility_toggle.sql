-- Add visibility column to dining_spots table
-- This allows restaurant owners to hide/show their restaurants from public view

ALTER TABLE dining_spots 
ADD COLUMN IF NOT EXISTS is_visible BOOLEAN DEFAULT TRUE;

-- Create index for performance when filtering visible restaurants
CREATE INDEX IF NOT EXISTS idx_dining_spots_visible 
ON dining_spots(is_visible) 
WHERE is_visible = TRUE;

-- Update existing rows to be visible by default
UPDATE dining_spots 
SET is_visible = TRUE 
WHERE is_visible IS NULL;

-- Add comment for documentation
COMMENT ON COLUMN dining_spots.is_visible IS 'Controls whether restaurant is visible to customers in the app. Owners can toggle this to temporarily hide their restaurant.';
