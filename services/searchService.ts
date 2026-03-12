import { DiningSpot, SearchResult } from "@/types";
import { logger } from "@/utils/logger";
import { calculateDistance } from "./geoService";
import { isOnline } from "./networkDetector";
import { getCachedDiningSpotsOffline } from "./offlineCache";
import { trackQualitySignal } from "./qualityTelemetryService";
import { supabase } from "./supabase";

type CursorState = { score: number; id: string };
type CursorRpcResult = SearchResult & {
  cursorScore?: number;
  cursorId?: string;
};
type SearchVariantRow = {
  menu_item_id: string;
  name: string;
  price: number | null;
};
type SearchMenuItemRow = {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  base_price: number | null;
  has_variants: boolean | null;
  calories: number | null;
  is_popular: boolean | null;
  dining_spot_id: string;
  dining_spots: unknown;
};
type SearchCampusServiceRow = Record<string, unknown> & {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  service_category?: string | null;
};
type SearchServiceItemRow = {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  campus_service_id: string;
  campus_services: unknown;
};

const normalizeRelationRow = <T>(
  value: T | T[] | null | undefined,
): T | null => {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
};

const budgetCursorState = new Map<string, CursorState>();
const smartSearchCursorState = new Map<string, CursorState>();
let supportsBudgetCursorRpc = true;
let supportsSmartSearchCursorRpc = true;

const makeBudgetCursorKey = (budget: number, includeServices: boolean) =>
  `${budget}|${includeServices ? "with-services" : "food-only"}`;

const makeSmartCursorKey = (
  query: string,
  maxBudget: number | undefined,
  activeLayerMode: "food" | "services" | "both",
) => `${query.trim().toLowerCase()}|${maxBudget ?? "none"}|${activeLayerMode}`;

const normalizePositivePrice = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return null;
};

const getBudgetDiff = (
  price: number | null | undefined,
  budget: number,
): number => {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.abs(price - budget);
};

/**
 * Search dining spots by name, price range, and minimum rating
 * Supports offline search using cached data
 */
export const searchDiningSpots = async (
  searchQuery?: string,
  maxPriceRange?: number,
  minRating?: number,
  limit: number = 20,
  userLocation?: { latitude: number; longitude: number },
): Promise<DiningSpot[]> => {
  try {
    // If offline, use cached data
    if (!isOnline()) {
      const cached = await getCachedDiningSpotsOffline();
      if (!cached) return [];

      let filtered = [...cached];

      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        filtered = filtered.filter(
          (spot) =>
            spot.name.toLowerCase().includes(query) ||
            spot.description?.toLowerCase().includes(query) ||
            spot.food_category?.toLowerCase().includes(query),
        );
      }

      if (maxPriceRange !== undefined) {
        filtered = filtered.filter(
          (spot) => (spot.max_price || 0) <= maxPriceRange,
        );
      }

      if (minRating !== undefined) {
        filtered = filtered.filter(
          (spot) => (spot.average_rating || 0) >= minRating,
        );
      }

      if (userLocation) {
        filtered = filtered.map((spot) => ({
          ...spot,
          distance: calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            spot.latitude,
            spot.longitude,
          ),
        }));

        filtered.sort((a, b) => (a.distance || 0) - (b.distance || 0));
      }

      return filtered.slice(0, limit);
    }

    // Online search using Supabase
    let query = supabase.from("dining_spots").select("*");

    if (searchQuery) {
      query = query.or(
        `name.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%,food_category.ilike.%${searchQuery}%`,
      );
    }

    if (maxPriceRange !== undefined) {
      query = query.lte("max_price", maxPriceRange);
    }

    if (minRating !== undefined) {
      query = query.gte("average_rating", minRating);
    }

    // Filter by visibility
    query = query.or("is_visible.eq.true,is_visible.is.null");

    const { data, error } = await query.limit(limit);

    if (error) {
      logger.error("[Search] Error searching dining spots:", error);
      return [];
    }

    return (data as DiningSpot[]) || [];
  } catch (error) {
    logger.error("[Search] Failed search:", error);
    return [];
  }
};

/**
 * Search meals/menu items by budget only
 */
export const searchByBudget = async (
  budget: number,
  userLocation?: { latitude: number; longitude: number },
  limit: number = 50,
  includeServices: boolean = false,
  offset: number = 0,
): Promise<SearchResult[]> => {
  try {
    const cursorKey = makeBudgetCursorKey(budget, includeServices);
    if (!isOnline()) {
      const cached = (await getCachedDiningSpotsOffline()) || [];
      const spots = cached.filter(
        (spot) =>
          spot.is_visible !== false &&
          (spot.min_price === null || spot.min_price <= budget),
      );

      let results: SearchResult[] = spots.map((spot) => ({
        type: "restaurant",
        relevanceScore:
          1.0 -
          Math.min(
            1,
            Math.abs((spot.min_price ?? budget) - budget) / Math.max(budget, 1),
          ),
        restaurant: {
          ...spot,
          matchReason: "Offline budget match",
        },
      }));

      if (userLocation) {
        results = results.map((item) => {
          if (!item.restaurant) return item;
          const dist = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            item.restaurant.latitude,
            item.restaurant.longitude,
          );
          return { ...item, distance: dist };
        });
      }

      results.sort((a, b) => {
        const diffA = Math.abs((a.restaurant?.min_price ?? budget) - budget);
        const diffB = Math.abs((b.restaurant?.min_price ?? budget) - budget);
        if (Math.abs(diffA - diffB) > 1) return diffA - diffB;
        return (a.distance || 999) - (b.distance || 999);
      });

      return results.slice(offset, offset + limit);
    }

    if (supportsBudgetCursorRpc) {
      const cursor = offset > 0 ? budgetCursorState.get(cursorKey) : undefined;
      if (offset > 0 && !cursor) {
        return [];
      }

      const { data: cursorData, error: cursorError } = await supabase.rpc(
        "search_items_by_budget_cursor",
        {
          max_budget: budget,
          limit_count: limit,
          include_services: includeServices,
          cursor_score: cursor?.score ?? null,
          cursor_id: cursor?.id ?? null,
        },
      );

      if (!cursorError && cursorData) {
        const cursorRows = (cursorData as unknown as CursorRpcResult[]) || [];
        const mappedResults = cursorRows.map((row) => ({
          type: row.type,
          relevanceScore: row.relevanceScore,
          menuItem: row.menuItem,
          serviceItem: row.serviceItem,
          restaurant: row.restaurant,
        })) as SearchResult[];

        const lastRow =
          cursorRows.length > 0 ? cursorRows[cursorRows.length - 1] : undefined;
        if (
          cursorRows.length >= limit &&
          lastRow?.cursorScore !== undefined &&
          lastRow?.cursorId
        ) {
          budgetCursorState.set(cursorKey, {
            score: Number(lastRow.cursorScore),
            id: String(lastRow.cursorId),
          });
        } else {
          budgetCursorState.delete(cursorKey);
        }

        let results = mappedResults;
        if (userLocation) {
          results = results.map((item) => {
            if (item.restaurant) {
              const dist = calculateDistance(
                userLocation.latitude,
                userLocation.longitude,
                item.restaurant.latitude,
                item.restaurant.longitude,
              );
              return { ...item, distance: dist };
            }
            return item;
          });

          results.sort((a, b) => {
            if (a.menuItem && b.menuItem) {
              const diffA = getBudgetDiff(a.menuItem.price, budget);
              const diffB = getBudgetDiff(b.menuItem.price, budget);
              if (Math.abs(diffA - diffB) > 1) {
                return diffA - diffB;
              }
            }
            return (a.distance || 999) - (b.distance || 999);
          });
        }

        return results;
      }

      if (cursorError?.code === "42883") {
        supportsBudgetCursorRpc = false;
      } else if (cursorError) {
        logger.warn(
          "[Search] Budget cursor RPC failed, using fallback:",
          cursorError,
        );
      }
    }

    const { data, error } = await supabase.rpc("search_items_by_budget", {
      max_budget: budget,
      // RPC does not support offset directly, so fetch enough rows then slice client-side.
      limit_count: Math.max(limit + offset, limit),
      include_services: includeServices,
    });

    if (error) {
      logger.error("[Search] Budget search error:", error);
      return [];
    }

    let results = (data as unknown as SearchResult[]) || [];

    if (userLocation) {
      results = results.map((item) => {
        if (item.restaurant) {
          const dist = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            item.restaurant.latitude,
            item.restaurant.longitude,
          );
          return { ...item, distance: dist };
        }
        return item;
      });

      results.sort((a, b) => {
        // Priority 1: Price closeness to budget (for menu items)
        // We want exact matches (diff = 0) at the top
        if (a.menuItem && b.menuItem) {
          const diffA = getBudgetDiff(a.menuItem.price, budget);
          const diffB = getBudgetDiff(b.menuItem.price, budget);

          // If price difference is significant (> 1 peso), sort by price proximity
          if (Math.abs(diffA - diffB) > 1) {
            return diffA - diffB;
          }
        }

        // Priority 2: Distance
        return (a.distance || 999) - (b.distance || 999);
      });
    }

    const paged = results.slice(offset, offset + limit);
    if (paged.length < limit) {
      budgetCursorState.delete(cursorKey);
    }
    return paged;
  } catch (error) {
    logger.error("[Search] Budget search failed:", error);
    return [];
  }
};

/**
 * Enhanced smart search including restaurants and menu items
 */
export const searchWithMenuItems = async (
  query: string,
  maxBudget?: number,
  userLocation?: { latitude: number; longitude: number },
  _maxDistanceKm: number = 10,
  limit: number = 50,
  offset: number = 0,
  activeLayerMode: "food" | "services" | "both" = "food",
): Promise<SearchResult[]> => {
  try {
    const cursorKey = makeSmartCursorKey(query, maxBudget, activeLayerMode);
    if (!isOnline()) {
      const cached = (await getCachedDiningSpotsOffline()) || [];
      const queryLower = query.toLowerCase().trim();
      const searchFood =
        activeLayerMode === "food" || activeLayerMode === "both";
      const searchServices =
        activeLayerMode === "services" || activeLayerMode === "both";

      const filtered = cached.filter((spot) => {
        const isServiceSpot =
          typeof spot.service_category === "string" &&
          spot.service_category.trim().length > 0;

        if (isServiceSpot && !searchServices) return false;
        if (!isServiceSpot && !searchFood) return false;
        if (spot.is_visible === false) return false;
        if (
          maxBudget &&
          spot.min_price !== null &&
          spot.min_price > maxBudget
        ) {
          return false;
        }

        const categoryText = (
          spot.food_category ||
          spot.service_category ||
          ""
        ).toLowerCase();
        const descriptionText = (spot.description || "").toLowerCase();
        const isQueryMatch =
          spot.name.toLowerCase().includes(queryLower) ||
          descriptionText.includes(queryLower) ||
          categoryText.includes(queryLower);

        if (!isQueryMatch) {
          return false;
        }

        if (isServiceSpot && !searchFood) {
          return true;
        }

        return (
          spot.name.toLowerCase().includes(queryLower) ||
          descriptionText.includes(queryLower) ||
          (spot.food_category || "").toLowerCase().includes(queryLower)
        );
      });

      let results: SearchResult[] = filtered.map((spot) => {
        const isNameMatch = spot.name.toLowerCase().includes(queryLower);
        const isServiceSpot =
          typeof spot.service_category === "string" &&
          spot.service_category.trim().length > 0;
        return {
          type: "restaurant",
          relevanceScore: isNameMatch ? 1.5 : 0.75,
          restaurant: {
            ...spot,
            matchReason: isNameMatch
              ? "Offline name match"
              : isServiceSpot
                ? "Offline service match"
                : "Offline description/category match",
          },
        };
      });

      if (userLocation) {
        results = results.map((result) => {
          if (!result.restaurant) return result;
          return {
            ...result,
            distance: calculateDistance(
              userLocation.latitude,
              userLocation.longitude,
              result.restaurant.latitude,
              result.restaurant.longitude,
            ),
          };
        });
      }

      results.sort((a, b) => {
        const scoreDiff = b.relevanceScore - a.relevanceScore;
        if (Math.abs(scoreDiff) > 0.5) return scoreDiff;
        return (a.distance || 999) - (b.distance || 999);
      });

      return results.slice(offset, offset + limit);
    }

    if (supportsSmartSearchCursorRpc) {
      const cursor =
        offset > 0 ? smartSearchCursorState.get(cursorKey) : undefined;
      if (offset > 0 && !cursor) {
        return [];
      }

      const { data: cursorData, error: cursorError } = await supabase.rpc(
        "search_with_menu_items_cursor",
        {
          search_query: query,
          max_budget: maxBudget ?? null,
          limit_count: limit,
          active_layer_mode: activeLayerMode,
          cursor_score: cursor?.score ?? null,
          cursor_id: cursor?.id ?? null,
        },
      );

      if (!cursorError && cursorData) {
        const cursorRows = (cursorData as unknown as CursorRpcResult[]) || [];
        const mappedResults = cursorRows.map((row) => ({
          type: row.type,
          relevanceScore: row.relevanceScore,
          menuItem: row.menuItem,
          serviceItem: row.serviceItem,
          restaurant: row.restaurant,
        })) as SearchResult[];

        const lastRow =
          cursorRows.length > 0 ? cursorRows[cursorRows.length - 1] : undefined;
        if (
          cursorRows.length >= limit &&
          lastRow?.cursorScore !== undefined &&
          lastRow?.cursorId
        ) {
          smartSearchCursorState.set(cursorKey, {
            score: Number(lastRow.cursorScore),
            id: String(lastRow.cursorId),
          });
        } else {
          smartSearchCursorState.delete(cursorKey);
        }

        if (userLocation) {
          for (const result of mappedResults) {
            if (
              result.restaurant &&
              result.restaurant.latitude !== undefined &&
              result.restaurant.longitude !== undefined &&
              result.restaurant.latitude !== null &&
              result.restaurant.longitude !== null
            ) {
              result.distance = calculateDistance(
                userLocation.latitude,
                userLocation.longitude,
                result.restaurant.latitude,
                result.restaurant.longitude,
              );
            }
          }

          mappedResults.sort((a, b) => {
            const scoreDiff = b.relevanceScore - a.relevanceScore;
            if (Math.abs(scoreDiff) > 0.5) return scoreDiff;
            if (a.distance !== undefined && b.distance !== undefined) {
              const distDiff = a.distance - b.distance;
              if (Math.abs(distDiff) > 0.01) return distDiff;
            }
            return scoreDiff;
          });
        }

        return mappedResults;
      }

      if (cursorError?.code === "42883") {
        supportsSmartSearchCursorRpc = false;
      } else if (cursorError) {
        logger.warn(
          "[Search] Smart search cursor RPC failed, using fallback:",
          cursorError,
        );
      }
    }

    const results: SearchResult[] = [];
    const searchFood = activeLayerMode === "food" || activeLayerMode === "both";
    const searchServices =
      activeLayerMode === "services" || activeLayerMode === "both";

    // ==============================================================================
    // 1. DINING SPOTS & MENU ITEMS (Food Mode)
    // ==============================================================================
    if (searchFood) {
      // Query dining spots
      let spotsQuery = supabase
        .from("dining_spots")
        .select("*")
        .or(
          `name.ilike.%${query}%,description.ilike.%${query}%,food_category.ilike.%${query}%`,
        )
        // Filter by visibility: true or null (legacy)
        .or("is_visible.eq.true,is_visible.is.null");

      // Filter by budget if provided
      if (maxBudget) {
        spotsQuery = spotsQuery.or(
          `min_price.lte.${maxBudget},min_price.is.null`,
        );
      }

      const { data: spots, error: spotsError } = await spotsQuery.range(
        offset,
        offset + limit - 1,
      );

      if (spotsError) {
        logger.error("[Search] Spots search error:", spotsError);
      } else if (spots) {
        const lowerQuery = query.toLowerCase();
        for (const spot of spots) {
          const isNameMatch = spot.name.toLowerCase().includes(lowerQuery);
          results.push({
            type: "restaurant",
            relevanceScore: isNameMatch ? 1.5 : 0.5, // prioritize name matches
            restaurant: {
              ...spot,
              matchReason: isNameMatch
                ? "Name match"
                : "Description/Category match",
            },
          });
        }
      }

      // Query menu items
      const menuQuery = supabase
        .from("menu_items")
        .select(
          "id, name, description, price, base_price, has_variants, calories, is_popular, dining_spot_id, dining_spots(id, name, latitude, longitude, average_rating, food_category, price_range_text, image_url, logo_image)",
        )
        .or(`name.ilike.%${query}%,description.ilike.%${query}%`)
        .range(offset, offset + limit - 1);

      const { data: menuItems, error: menuError } = await menuQuery;

      if (menuError) {
        logger.error("[Search] Menu search error:", menuError);
      } else if (menuItems) {
        const typedMenuItems = menuItems as unknown as SearchMenuItemRow[];
        const queryLower = query.toLowerCase().trim();
        const menuItemIds = typedMenuItems.map((item) => item.id);
        const variantsByItemId = new Map<
          string,
          { name: string; price: number | null }[]
        >();

        if (menuItemIds.length > 0) {
          const { data: variantsData, error: variantsError } = await supabase
            .from("menu_item_variants")
            .select("menu_item_id, name, price")
            .in("menu_item_id", menuItemIds);

          if (variantsError) {
            logger.warn("[Search] Variant fetch error:", variantsError);
          } else if (variantsData) {
            for (const variant of variantsData as SearchVariantRow[]) {
              if (!variantsByItemId.has(variant.menu_item_id)) {
                variantsByItemId.set(variant.menu_item_id, []);
              }
              variantsByItemId.get(variant.menu_item_id)!.push({
                name: variant.name,
                price: variant.price,
              });
            }
          }
        }

        for (const item of typedMenuItems) {
          const restaurant = normalizeRelationRow(
            item.dining_spots as
              | Partial<DiningSpot>
              | Partial<DiningSpot>[]
              | null,
          );
          const itemName = item.name.toLowerCase().trim();
          const itemVariants = variantsByItemId.get(item.id) ?? [];

          const matchedVariant = itemVariants.find((variant) =>
            (variant.name || "").toLowerCase().includes(queryLower),
          );
          const validVariantPrices = itemVariants
            .map((variant) => normalizePositivePrice(variant.price))
            .filter((price): price is number => price !== null);
          const minVariantPrice =
            validVariantPrices.length > 0
              ? Math.min(...validVariantPrices)
              : null;
          const normalizedBasePrice = normalizePositivePrice(item.base_price);
          const normalizedItemPrice = normalizePositivePrice(item.price);
          const effectivePrice =
            item.has_variants && minVariantPrice !== null
              ? minVariantPrice
              : (normalizedBasePrice ?? normalizedItemPrice ?? minVariantPrice);
          const normalizedPrice = effectivePrice ?? 0;

          if (normalizedPrice <= 0) {
            void trackQualitySignal({
              type: "search_zero_price_render",
              metricValue: normalizedPrice,
              metadata: {
                itemId: item.id,
                itemName: item.name,
                query: queryLower,
                hasVariants: Boolean(item.has_variants),
                variantCount: itemVariants.length,
              },
              dedupeKey: `${item.id}:${queryLower}`,
            });
          }

          if (
            maxBudget !== undefined &&
            effectivePrice !== null &&
            normalizedPrice > maxBudget
          ) {
            continue;
          }

          let relevanceScore = 2.0;
          let matchReason = "Menu item match";

          if (itemName === queryLower) {
            relevanceScore = 3.0;
            matchReason = "Exact item match";
          } else if (itemName.startsWith(queryLower)) {
            relevanceScore = 2.5;
            matchReason = "Starts with query";
          } else if (matchedVariant) {
            relevanceScore = 2.4;
            matchReason = `Variant match: ${matchedVariant.name}`;
          }

          results.push({
            type: "menu_item",
            relevanceScore,
            menuItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: normalizedPrice,
              calories: item.calories,
              is_popular: Boolean(item.is_popular),
              restaurantName: restaurant?.name || "",
              restaurantId: item.dining_spot_id,
              matchReason,
            },
            restaurant: restaurant
              ? ({
                  ...(restaurant as DiningSpot),
                  matchReason: "Has matching menu item",
                } as DiningSpot & { matchReason: string })
              : undefined,
          });
        }
      }
    }

    // ==============================================================================
    // 2. CAMPUS SERVICES & SERVICE ITEMS (Services Mode)
    // ==============================================================================
    if (searchServices) {
      // Query campus services
      // Query campus services
      let servicesQuery = supabase
        .from("campus_services")
        .select("*")
        .or(
          `name.ilike.%${query}%,description.ilike.%${query}%,service_category.ilike.%${query}%`,
        )
        // Only show visible services
        .eq("is_visible", true);

      // Filter by budget if provided
      if (maxBudget) {
        servicesQuery = servicesQuery.or(
          `min_price.lte.${maxBudget},min_price.is.null`,
        );
      }

      const { data: services, error: servicesError } =
        await servicesQuery.range(offset, offset + limit - 1);

      if (servicesError) {
        logger.error("[Search] Campus services search error:", servicesError);
      } else if (services) {
        const typedServices = services as SearchCampusServiceRow[];
        const lowerQuery = query.toLowerCase().trim();
        for (const service of typedServices) {
          const isNameMatch = service.name.toLowerCase().includes(lowerQuery);
          const serviceAsRestaurant = {
            ...(service as unknown as DiningSpot),
            food_category: service.service_category, // Map category
          } as DiningSpot;
          results.push({
            type: "restaurant",
            relevanceScore: isNameMatch ? 1.5 : 0.5,
            restaurant: {
              ...serviceAsRestaurant,
              matchReason: isNameMatch
                ? "Name match"
                : "Description/Category match",
            },
          });
        }
      }

      // Query service items
      let itemQuery = supabase
        .from("service_items")
        .select(
          "id, name, description, price, category, campus_service_id, campus_services(id, name, latitude, longitude, average_rating, service_category, image_url, logo_image)",
        )
        .or(
          `name.ilike.%${query}%,description.ilike.%${query}%,category.ilike.%${query}%`,
        )
        .range(offset, offset + limit - 1);

      if (maxBudget !== undefined) {
        itemQuery = itemQuery.lte("price", maxBudget);
      }

      const { data: serviceItems, error: itemsError } = await itemQuery;

      if (itemsError) {
        logger.error("[Search] Service items search error:", itemsError);
      } else if (serviceItems) {
        for (const item of serviceItems as unknown as SearchServiceItemRow[]) {
          const service = normalizeRelationRow(
            item.campus_services as
              | SearchCampusServiceRow
              | SearchCampusServiceRow[]
              | null,
          );
          const itemName = item.name.toLowerCase().trim();
          const queryLower = query.toLowerCase().trim();

          let relevanceScore = 2.0;
          let matchReason = "Service item match";

          if (itemName === queryLower) {
            relevanceScore = 3.0;
            matchReason = "Exact item match";
          } else if (itemName.startsWith(queryLower)) {
            relevanceScore = 2.5;
            matchReason = "Starts with query";
          }

          results.push({
            type: "service_item",
            relevanceScore,
            serviceItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              category: item.category,
              spotName: service?.name || "",
              spotId: item.campus_service_id,
              matchReason,
            },
            restaurant: service
              ? ({
                  ...(service as unknown as DiningSpot),
                  food_category: service.service_category,
                  matchReason: "Has matching service item",
                } as DiningSpot & { matchReason: string })
              : undefined,
          });
        }
      }
    }

    // ==============================================================================
    // 3. SORTING & DISTANCE
    // ==============================================================================

    // Sort logic:
    // 1. Relevance Score (High to Low)
    // 2. Distance (Close to Far) if location available

    // Calculate distances first
    if (userLocation) {
      for (const result of results) {
        if (
          result.restaurant &&
          result.restaurant.latitude !== undefined &&
          result.restaurant.longitude !== undefined &&
          result.restaurant.latitude !== null &&
          result.restaurant.longitude !== null
        ) {
          result.distance = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            result.restaurant.latitude,
            result.restaurant.longitude,
          );
        }
      }
    }

    results.sort((a, b) => {
      // 1. Primary: Relevance Score (Large differences matter most)
      // If the difference is > 0.5, relevance wins (e.g., Exact vs StartsWith)
      const scoreDiff = b.relevanceScore - a.relevanceScore;
      if (Math.abs(scoreDiff) > 0.5) return scoreDiff;

      // 2. Secondary: Distance (If relevance is close, distance wins)
      if (a.distance !== undefined && b.distance !== undefined) {
        // Factor in distance: if one is significantly closer, it might jump the tier
        // But for now, just simple comparison within the 0.5 relevance window
        const distDiff = a.distance - b.distance;
        if (Math.abs(distDiff) > 0.01) return distDiff;
      }

      // 3. Final: Slight relevance differences
      return scoreDiff;
    });

    return results;
  } catch (error) {
    logger.error("[Search] Smart search failed:", error);
    return [];
  }
};
