-- Cursor-based fuzzy search RPCs for map search pagination.
-- Adds typo tolerance with pg_trgm and stable keyset pagination.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DROP FUNCTION IF EXISTS public.search_items_by_budget_cursor(numeric, integer, boolean, numeric, text);
CREATE OR REPLACE FUNCTION public.search_items_by_budget_cursor(
  max_budget numeric,
  limit_count integer DEFAULT 15,
  include_services boolean DEFAULT false,
  cursor_score numeric DEFAULT NULL,
  cursor_id text DEFAULT NULL
)
RETURNS TABLE (
  type text,
  "relevanceScore" numeric,
  "menuItem" jsonb,
  "serviceItem" jsonb,
  restaurant jsonb,
  "cursorScore" numeric,
  "cursorId" text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
WITH ranked AS (
  SELECT
    'menu_item'::text AS type,
    GREATEST(0::numeric, 1.3 - ABS(mi.price - max_budget) / GREATEST(max_budget, 1)) AS score,
    mi.id::text AS sort_id,
    jsonb_build_object(
      'id', mi.id,
      'name', mi.name,
      'description', mi.description,
      'price', mi.price,
      'calories', mi.calories,
      'is_popular', mi.is_popular,
      'restaurantName', ds.name,
      'restaurantId', ds.id,
      'matchReason', 'Fits your budget'
    ) AS menu_item,
    NULL::jsonb AS service_item,
    jsonb_build_object(
      'id', ds.id,
      'name', ds.name,
      'description', ds.description,
      'latitude', ds.latitude,
      'longitude', ds.longitude,
      'average_rating', ds.average_rating,
      'food_category', ds.food_category,
      'price_range_text', ds.price_range_text,
      'image_url', ds.image_url,
      'logo_image', ds.logo_image,
      'matchReason', 'Has affordable menu'
    ) AS restaurant
  FROM public.menu_items mi
  JOIN public.dining_spots ds ON ds.id = mi.dining_spot_id
  WHERE mi.price <= max_budget
    AND (ds.is_visible IS NULL OR ds.is_visible = true)

  UNION ALL

  SELECT
    'restaurant'::text AS type,
    GREATEST(0::numeric, 1.0 - ABS(COALESCE(ds.min_price, max_budget) - max_budget) / GREATEST(max_budget, 1)) AS score,
    ds.id::text AS sort_id,
    NULL::jsonb AS menu_item,
    NULL::jsonb AS service_item,
    jsonb_build_object(
      'id', ds.id,
      'name', ds.name,
      'description', ds.description,
      'latitude', ds.latitude,
      'longitude', ds.longitude,
      'average_rating', ds.average_rating,
      'food_category', ds.food_category,
      'price_range_text', ds.price_range_text,
      'image_url', ds.image_url,
      'logo_image', ds.logo_image,
      'matchReason', 'Affordable restaurant'
    ) AS restaurant
  FROM public.dining_spots ds
  WHERE (ds.is_visible IS NULL OR ds.is_visible = true)
    AND (ds.min_price IS NULL OR ds.min_price <= max_budget)

  UNION ALL

  SELECT
    'restaurant'::text AS type,
    GREATEST(0::numeric, 1.0 - ABS(COALESCE(cs.min_price, max_budget) - max_budget) / GREATEST(max_budget, 1)) AS score,
    cs.id::text AS sort_id,
    NULL::jsonb AS menu_item,
    NULL::jsonb AS service_item,
    jsonb_build_object(
      'id', cs.id,
      'name', cs.name,
      'description', cs.description,
      'latitude', cs.latitude,
      'longitude', cs.longitude,
      'average_rating', cs.average_rating,
      'food_category', cs.service_category,
      'price_range_text', cs.price_range_text,
      'image_url', cs.image_url,
      'logo_image', cs.logo_image,
      'matchReason', 'Affordable service'
    ) AS restaurant
  FROM public.campus_services cs
  WHERE include_services = true
    AND cs.is_visible = true
    AND (cs.min_price IS NULL OR cs.min_price <= max_budget)
),
keyset AS (
  SELECT *
  FROM ranked
  WHERE
    cursor_score IS NULL
    OR score < cursor_score
    OR (score = cursor_score AND sort_id > cursor_id)
)
SELECT
  type,
  score AS "relevanceScore",
  menu_item AS "menuItem",
  service_item AS "serviceItem",
  restaurant,
  score AS "cursorScore",
  sort_id AS "cursorId"
FROM keyset
ORDER BY score DESC, sort_id ASC
LIMIT limit_count;
$$;

DROP FUNCTION IF EXISTS public.search_with_menu_items_cursor(text, numeric, integer, text, numeric, text);
CREATE OR REPLACE FUNCTION public.search_with_menu_items_cursor(
  search_query text,
  max_budget numeric DEFAULT NULL,
  limit_count integer DEFAULT 15,
  active_layer_mode text DEFAULT 'food',
  cursor_score numeric DEFAULT NULL,
  cursor_id text DEFAULT NULL
)
RETURNS TABLE (
  type text,
  "relevanceScore" numeric,
  "menuItem" jsonb,
  "serviceItem" jsonb,
  restaurant jsonb,
  "cursorScore" numeric,
  "cursorId" text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
WITH input AS (
  SELECT LOWER(TRIM(COALESCE(search_query, ''))) AS q
),
food_spots AS (
  SELECT
    'restaurant'::text AS type,
    (
      CASE
        WHEN LOWER(ds.name) = i.q THEN 3.8
        WHEN LOWER(ds.name) LIKE i.q || '%' THEN 3.2
        WHEN LOWER(ds.name) LIKE '%' || i.q || '%' THEN 2.6
        ELSE 0.8
      END
      + GREATEST(similarity(LOWER(ds.name), i.q), 0) * 1.4
      + GREATEST(similarity(LOWER(COALESCE(ds.food_category, '')), i.q), 0) * 0.8
      + GREATEST(similarity(LOWER(COALESCE(ds.description, '')), i.q), 0) * 0.4
    )::numeric AS score,
    ds.id::text AS sort_id,
    NULL::jsonb AS menu_item,
    NULL::jsonb AS service_item,
    jsonb_build_object(
      'id', ds.id,
      'name', ds.name,
      'description', ds.description,
      'latitude', ds.latitude,
      'longitude', ds.longitude,
      'average_rating', ds.average_rating,
      'food_category', ds.food_category,
      'price_range_text', ds.price_range_text,
      'image_url', ds.image_url,
      'logo_image', ds.logo_image,
      'matchReason', 'Name/category match'
    ) AS restaurant
  FROM public.dining_spots ds
  CROSS JOIN input i
  WHERE active_layer_mode IN ('food', 'both')
    AND (ds.is_visible IS NULL OR ds.is_visible = true)
    AND (
      LOWER(ds.name) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(ds.description, '')) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(ds.food_category, '')) LIKE '%' || i.q || '%'
      OR similarity(LOWER(ds.name), i.q) >= 0.2
      OR similarity(LOWER(COALESCE(ds.food_category, '')), i.q) >= 0.2
    )
    AND (
      max_budget IS NULL
      OR ds.min_price IS NULL
      OR ds.min_price <= max_budget
    )
),
food_items AS (
  SELECT
    'menu_item'::text AS type,
    (
      CASE
        WHEN LOWER(mi.name) = i.q THEN 4.0
        WHEN LOWER(mi.name) LIKE i.q || '%' THEN 3.5
        WHEN LOWER(mi.name) LIKE '%' || i.q || '%' THEN 3.0
        ELSE 1.2
      END
      + GREATEST(similarity(LOWER(mi.name), i.q), 0) * 1.8
      + GREATEST(similarity(LOWER(COALESCE(mi.description, '')), i.q), 0) * 0.5
    )::numeric AS score,
    mi.id::text AS sort_id,
    jsonb_build_object(
      'id', mi.id,
      'name', mi.name,
      'description', mi.description,
      'price', mi.price,
      'calories', mi.calories,
      'is_popular', mi.is_popular,
      'restaurantName', ds.name,
      'restaurantId', ds.id,
      'matchReason', 'Menu item match'
    ) AS menu_item,
    NULL::jsonb AS service_item,
    jsonb_build_object(
      'id', ds.id,
      'name', ds.name,
      'latitude', ds.latitude,
      'longitude', ds.longitude,
      'average_rating', ds.average_rating,
      'food_category', ds.food_category,
      'price_range_text', ds.price_range_text,
      'image_url', ds.image_url,
      'logo_image', ds.logo_image,
      'matchReason', 'Has matching menu item'
    ) AS restaurant
  FROM public.menu_items mi
  JOIN public.dining_spots ds ON ds.id = mi.dining_spot_id
  CROSS JOIN input i
  WHERE active_layer_mode IN ('food', 'both')
    AND (ds.is_visible IS NULL OR ds.is_visible = true)
    AND (
      LOWER(mi.name) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(mi.description, '')) LIKE '%' || i.q || '%'
      OR similarity(LOWER(mi.name), i.q) >= 0.2
    )
    AND (
      max_budget IS NULL
      OR mi.price <= max_budget
    )
),
service_spots AS (
  SELECT
    'restaurant'::text AS type,
    (
      CASE
        WHEN LOWER(cs.name) = i.q THEN 3.5
        WHEN LOWER(cs.name) LIKE i.q || '%' THEN 3.0
        WHEN LOWER(cs.name) LIKE '%' || i.q || '%' THEN 2.4
        ELSE 0.8
      END
      + GREATEST(similarity(LOWER(cs.name), i.q), 0) * 1.5
      + GREATEST(similarity(LOWER(COALESCE(cs.service_category, '')), i.q), 0) * 0.9
      + GREATEST(similarity(LOWER(COALESCE(cs.description, '')), i.q), 0) * 0.4
    )::numeric AS score,
    cs.id::text AS sort_id,
    NULL::jsonb AS menu_item,
    NULL::jsonb AS service_item,
    jsonb_build_object(
      'id', cs.id,
      'name', cs.name,
      'description', cs.description,
      'latitude', cs.latitude,
      'longitude', cs.longitude,
      'average_rating', cs.average_rating,
      'food_category', cs.service_category,
      'price_range_text', cs.price_range_text,
      'image_url', cs.image_url,
      'logo_image', cs.logo_image,
      'matchReason', 'Service match'
    ) AS restaurant
  FROM public.campus_services cs
  CROSS JOIN input i
  WHERE active_layer_mode IN ('services', 'both')
    AND cs.is_visible = true
    AND (
      LOWER(cs.name) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(cs.description, '')) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(cs.service_category, '')) LIKE '%' || i.q || '%'
      OR similarity(LOWER(cs.name), i.q) >= 0.2
      OR similarity(LOWER(COALESCE(cs.service_category, '')), i.q) >= 0.2
    )
    AND (
      max_budget IS NULL
      OR cs.min_price IS NULL
      OR cs.min_price <= max_budget
    )
),
service_items AS (
  SELECT
    'service_item'::text AS type,
    (
      CASE
        WHEN LOWER(si.name) = i.q THEN 4.0
        WHEN LOWER(si.name) LIKE i.q || '%' THEN 3.5
        WHEN LOWER(si.name) LIKE '%' || i.q || '%' THEN 3.0
        ELSE 1.1
      END
      + GREATEST(similarity(LOWER(si.name), i.q), 0) * 1.8
      + GREATEST(similarity(LOWER(COALESCE(si.description, '')), i.q), 0) * 0.5
      + GREATEST(similarity(LOWER(COALESCE(si.category, '')), i.q), 0) * 0.6
    )::numeric AS score,
    si.id::text AS sort_id,
    NULL::jsonb AS menu_item,
    jsonb_build_object(
      'id', si.id,
      'name', si.name,
      'description', si.description,
      'price', si.price,
      'category', si.category,
      'spotName', cs.name,
      'spotId', cs.id,
      'matchReason', 'Service item match'
    ) AS service_item,
    jsonb_build_object(
      'id', cs.id,
      'name', cs.name,
      'latitude', cs.latitude,
      'longitude', cs.longitude,
      'average_rating', cs.average_rating,
      'food_category', cs.service_category,
      'price_range_text', cs.price_range_text,
      'image_url', cs.image_url,
      'logo_image', cs.logo_image,
      'matchReason', 'Has matching service item'
    ) AS restaurant
  FROM public.service_items si
  JOIN public.campus_services cs ON cs.id = si.campus_service_id
  CROSS JOIN input i
  WHERE active_layer_mode IN ('services', 'both')
    AND cs.is_visible = true
    AND (
      LOWER(si.name) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(si.description, '')) LIKE '%' || i.q || '%'
      OR LOWER(COALESCE(si.category, '')) LIKE '%' || i.q || '%'
      OR similarity(LOWER(si.name), i.q) >= 0.2
    )
    AND (
      max_budget IS NULL
      OR si.price IS NULL
      OR si.price <= max_budget
    )
),
merged AS (
  SELECT * FROM food_items
  UNION ALL SELECT * FROM food_spots
  UNION ALL SELECT * FROM service_items
  UNION ALL SELECT * FROM service_spots
),
keyset AS (
  SELECT *
  FROM merged
  WHERE
    cursor_score IS NULL
    OR score < cursor_score
    OR (score = cursor_score AND sort_id > cursor_id)
)
SELECT
  type,
  score AS "relevanceScore",
  menu_item AS "menuItem",
  service_item AS "serviceItem",
  restaurant,
  score AS "cursorScore",
  sort_id AS "cursorId"
FROM keyset
ORDER BY score DESC, sort_id ASC
LIMIT limit_count;
$$;
