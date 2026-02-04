-- Migration: Auto-update dining spot prices from menu items
-- Description: Creates a trigger to automatically recalculate min_price, max_price,
--              price_range, and price_range_text when menu items are added/updated/deleted

-- ============================================================================
-- FUNCTION: Recalculate dining spot prices from menu items
-- ============================================================================
CREATE OR REPLACE FUNCTION update_dining_spot_price_range()
RETURNS TRIGGER AS $$
DECLARE
  v_dining_spot_id UUID;
  v_min_price NUMERIC;
  v_max_price NUMERIC;
  v_price_range INTEGER;
  v_price_range_text TEXT;
BEGIN
  -- Determine which dining_spot_id to update
  IF TG_OP = 'DELETE' THEN
    v_dining_spot_id := OLD.dining_spot_id;
  ELSE
    v_dining_spot_id := NEW.dining_spot_id;
  END IF;

  -- Skip if no dining_spot_id
  IF v_dining_spot_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  -- Calculate min and max prices from all menu items for this dining spot
  SELECT 
    MIN(price),
    MAX(price)
  INTO v_min_price, v_max_price
  FROM menu_items
  WHERE dining_spot_id = v_dining_spot_id
    AND price > 0;

  -- Determine price range tier based on min price
  -- Tier 1: ₱0-100, Tier 2: ₱101-300, Tier 3: ₱301-600, Tier 4: ₱601+
  IF v_min_price IS NOT NULL THEN
    IF v_min_price <= 100 THEN
      v_price_range := 1;
    ELSIF v_min_price <= 300 THEN
      v_price_range := 2;
    ELSIF v_min_price <= 600 THEN
      v_price_range := 3;
    ELSE
      v_price_range := 4;
    END IF;

    -- Format price range text
    IF v_min_price = v_max_price THEN
      v_price_range_text := '₱' || ROUND(v_min_price)::TEXT;
    ELSE
      v_price_range_text := '₱' || ROUND(v_min_price)::TEXT || ' - ₱' || ROUND(v_max_price)::TEXT;
    END IF;
  ELSE
    -- No menu items with valid prices - reset to null
    v_price_range := NULL;
    v_price_range_text := NULL;
  END IF;

  -- Update dining spot with calculated prices
  UPDATE dining_spots
  SET 
    min_price = v_min_price,
    max_price = v_max_price,
    price_range = v_price_range,
    price_range_text = v_price_range_text,
    updated_at = NOW()
  WHERE id = v_dining_spot_id;

  -- Return appropriate row
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- TRIGGER: Auto-update prices on menu item changes
-- ============================================================================
DROP TRIGGER IF EXISTS trigger_update_dining_spot_prices ON menu_items;

CREATE TRIGGER trigger_update_dining_spot_prices
AFTER INSERT OR UPDATE OF price OR DELETE
ON menu_items
FOR EACH ROW
EXECUTE FUNCTION update_dining_spot_price_range();

-- ============================================================================
-- COMMENTS
-- ============================================================================
COMMENT ON FUNCTION update_dining_spot_price_range() IS 
  'Automatically recalculates dining spot min/max prices and price range text based on menu items';

COMMENT ON TRIGGER trigger_update_dining_spot_prices ON menu_items IS
  'Triggers price recalculation when menu items are inserted, price is updated, or deleted';
