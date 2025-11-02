-- Migration: Enable Realtime Replication for Tables
-- Date: November 2, 2025
-- Description: Enables Supabase Realtime replication for tables that need real-time updates

-- ============================================================================
-- Enable Realtime Replication for all relevant tables
-- ============================================================================

-- Enable replication for dining_spots
ALTER PUBLICATION supabase_realtime ADD TABLE dining_spots;

-- Enable replication for menu_items
ALTER PUBLICATION supabase_realtime ADD TABLE menu_items;

-- Enable replication for menu_categories
ALTER PUBLICATION supabase_realtime ADD TABLE menu_categories;

-- Enable replication for menu_item_variants
ALTER PUBLICATION supabase_realtime ADD TABLE menu_item_variants;

-- Enable replication for reviews
ALTER PUBLICATION supabase_realtime ADD TABLE reviews;

-- ============================================================================
-- Verification
-- ============================================================================

-- To verify which tables have realtime enabled, run:
-- SELECT schemaname, tablename 
-- FROM pg_publication_tables 
-- WHERE pubname = 'supabase_realtime';

-- ============================================================================
-- Notes
-- ============================================================================

-- If you get an error like "relation already exists in publication",
-- it means realtime is already enabled for that table.
-- You can ignore that error or remove tables one by one:
--
-- To remove a table from realtime (if needed):
-- ALTER PUBLICATION supabase_realtime DROP TABLE table_name;
--
-- To re-add it:
-- ALTER PUBLICATION supabase_realtime ADD TABLE table_name;
