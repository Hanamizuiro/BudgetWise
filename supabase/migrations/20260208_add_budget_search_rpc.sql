-- Create search_items_by_budget RPC to find items/spots matching a budget
DROP FUNCTION IF EXISTS public.search_items_by_budget(numeric,integer,boolean);

CREATE OR REPLACE FUNCTION public.search_items_by_budget(
    max_budget numeric,
    limit_count integer DEFAULT 50,
    include_services boolean DEFAULT false
)
RETURNS TABLE (
    type text,
    "relevanceScore" numeric,
    "menuItem" jsonb,
    restaurant jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    RETURN QUERY
    WITH budget_menu_items AS (
        SELECT 
            mi.id, mi.name, mi.description, mi.price, mi.calories, mi.is_popular,
            ds.name as restaurant_name, ds.id as restaurant_id, ds.latitude, ds.longitude,
            ds.average_rating, ds.food_category, ds.price_range_text, ds.image_url, ds.logo_image
        FROM public.menu_items mi
        JOIN public.dining_spots ds ON mi.dining_spot_id = ds.id
        WHERE mi.price <= max_budget
        LIMIT limit_count
    ),
    budget_restaurants AS (
        SELECT 
            ds.id, ds.name, ds.description, ds.latitude, ds.longitude,
            ds.average_rating, ds.food_category, ds.price_range_text, ds.image_url, ds.logo_image
        FROM public.dining_spots ds
        WHERE ds.min_price <= max_budget
        LIMIT limit_count
    ),
    budget_services AS (
        SELECT 
            cs.id, cs.name, cs.description, cs.latitude, cs.longitude,
            cs.average_rating, cs.service_category, cs.price_range_text, cs.image_url, cs.logo_image
        FROM public.campus_services cs
        WHERE include_services = true 
          AND cs.min_price <= max_budget
        LIMIT limit_count
    )
    SELECT 
        'menu_item'::text as type,
        1.1::numeric as "relevanceScore",
        jsonb_build_object(
            'id', id, 'name', name, 'description', description, 'price', price,
            'calories', calories, 'is_popular', is_popular, 'restaurantName', restaurant_name,
            'restaurantId', restaurant_id, 'matchReason', 'Fits your budget'
        ) as "menuItem",
        jsonb_build_object(
            'id', restaurant_id, 'name', restaurant_name, 'latitude', latitude, 'longitude', longitude,
            'average_rating', average_rating, 'food_category', food_category, 'price_range_text', price_range_text,
            'image_url', image_url, 'logo_image', logo_image
        ) as restaurant
    FROM budget_menu_items
    
    UNION ALL
    
    SELECT 
        'restaurant'::text as type,
        1.0::numeric as "relevanceScore",
        NULL::jsonb as "menuItem",
        jsonb_build_object(
            'id', id, 'name', name, 'description', description, 'latitude', latitude, 'longitude', longitude,
            'average_rating', average_rating, 'food_category', food_category, 'price_range_text', price_range_text,
            'image_url', image_url, 'logo_image', logo_image, 'matchReason', 'Affordable restaurant'
        ) as restaurant
    FROM budget_restaurants
    
    UNION ALL
    
    SELECT 
        'restaurant'::text as type, -- Map expects 'restaurant' type for spots
        1.0::numeric as "relevanceScore",
        NULL::jsonb as "menuItem",
        jsonb_build_object(
            'id', id, 'name', name, 'description', description, 'latitude', latitude, 'longitude', longitude,
            'average_rating', average_rating, 'food_category', service_category, 'price_range_text', price_range_text,
            'image_url', image_url, 'logo_image', logo_image, 'matchReason', 'Affordable service'
        ) as restaurant
    FROM budget_services
    
    ORDER BY "relevanceScore" DESC
    LIMIT limit_count;
END;
$$;
