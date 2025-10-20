-- Migration: Add triggers to automatically update restaurant rating statistics
-- This trigger updates average_rating and total_reviews in dining_spots table
-- whenever reviews are inserted, updated, or deleted

-- Function to update restaurant rating stats
CREATE OR REPLACE FUNCTION update_restaurant_rating_stats()
RETURNS TRIGGER AS $$
BEGIN
    -- Update the dining_spots table with new stats
    UPDATE dining_spots
    SET 
        average_rating = (
            SELECT COALESCE(AVG(rating), 0)
            FROM reviews
            WHERE restaurant_id = COALESCE(NEW.restaurant_id, OLD.restaurant_id)
        ),
        total_reviews = (
            SELECT COUNT(*)
            FROM reviews
            WHERE restaurant_id = COALESCE(NEW.restaurant_id, OLD.restaurant_id)
        ),
        updated_at = NOW()
    WHERE id = COALESCE(NEW.restaurant_id, OLD.restaurant_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Trigger for INSERT
CREATE TRIGGER trigger_review_insert
AFTER INSERT ON reviews
FOR EACH ROW
EXECUTE FUNCTION update_restaurant_rating_stats();

-- Trigger for UPDATE
CREATE TRIGGER trigger_review_update
AFTER UPDATE ON reviews
FOR EACH ROW
EXECUTE FUNCTION update_restaurant_rating_stats();

-- Trigger for DELETE
CREATE TRIGGER trigger_review_delete
AFTER DELETE ON reviews
FOR EACH ROW
EXECUTE FUNCTION update_restaurant_rating_stats();

-- Recalculate all existing restaurant ratings (run once during migration)
UPDATE dining_spots ds
SET 
    average_rating = COALESCE(
        (SELECT AVG(rating) FROM reviews WHERE restaurant_id = ds.id),
        0
    ),
    total_reviews = COALESCE(
        (SELECT COUNT(*) FROM reviews WHERE restaurant_id = ds.id),
        0
    ),
    updated_at = NOW();
