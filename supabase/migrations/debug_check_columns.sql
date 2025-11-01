-- Quick test query to check what data we have in dining_spots
-- Run this in Supabase SQL Editor to see actual column types and values

-- Check the structure
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'dining_spots'
ORDER BY ordinal_position;

-- Check actual data for restaurants with price info
SELECT 
    name,
    price_range,
    min_price,
    max_price,
    price_range_text,
    CASE 
        WHEN price_range_text IS NULL THEN 'NULL'
        WHEN price_range_text = '' THEN 'EMPTY STRING'
        ELSE 'HAS VALUE'
    END as price_range_text_status
FROM dining_spots
WHERE min_price IS NOT NULL OR price_range_text IS NOT NULL
ORDER BY name
LIMIT 10;
