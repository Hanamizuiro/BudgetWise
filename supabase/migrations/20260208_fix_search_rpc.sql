-- Redefine search_dining_spots to remove price_range column which was dropped
CREATE OR REPLACE FUNCTION public.search_dining_spots(
    search_query text DEFAULT NULL::text, 
    max_price_range integer DEFAULT NULL::integer, 
    min_rating numeric DEFAULT NULL::numeric, 
    result_limit integer DEFAULT 20
)
RETURNS TABLE(
    id uuid, 
    name text, 
    description text, 
    address text, 
    latitude numeric, 
    longitude numeric, 
    cuisine_type text, 
    image_url text, 
    average_rating numeric, 
    total_reviews integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT 
    ds.id, ds.name, ds.description, ds.address,
    ds.latitude, ds.longitude, ds.cuisine_type,
    ds.image_url, ds.average_rating, ds.total_reviews
  FROM public.dining_spots ds
  WHERE 
    (search_query IS NULL OR ds.name ILIKE '%' || search_query || '%')
    AND (min_rating IS NULL OR ds.average_rating >= min_rating)
    -- max_price_range filter is disabled since price_range column is gone
    -- Filtering should now be done via min_price/max_price or price_range_text in application layer if needed
  ORDER BY ds.average_rating DESC, ds.total_reviews DESC
  LIMIT result_limit;
END;
$function$;
