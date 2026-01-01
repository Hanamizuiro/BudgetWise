-- Fix foreign key constraint on restaurant_submissions.dining_spot_id
-- Add ON DELETE SET NULL so deleting a dining spot doesn't fail due to linked submissions

-- Drop the existing foreign key constraint
ALTER TABLE restaurant_submissions 
DROP CONSTRAINT IF EXISTS restaurant_submissions_dining_spot_id_fkey;

-- Add it back with ON DELETE SET NULL
ALTER TABLE restaurant_submissions
ADD CONSTRAINT restaurant_submissions_dining_spot_id_fkey 
FOREIGN KEY (dining_spot_id) 
REFERENCES dining_spots(id) 
ON DELETE SET NULL;

-- Add comment
COMMENT ON COLUMN restaurant_submissions.dining_spot_id IS 
'Link to approved dining spot. Set to NULL when dining spot is deleted.';
