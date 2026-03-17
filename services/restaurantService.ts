import {
  CampusService as CampusServiceType,
  DiningSpot as DiningSpotType,
  MenuItemWithSection,
  SortOption as SortOptionType,
} from "@/types";
import { logger } from "@/utils/logger";
import {
  normalizeBusinessName,
  normalizePhilippinePhone,
  sanitizeInput,
  validateBusinessHours,
} from "@/utils/validation";
import { isOnline } from "./networkDetector";
import {
  cacheCampusServices,
  cacheDiningSpots,
  cacheRecommendations,
  clearCampusServicesCache,
  clearDiningSpotsCache,
  clearRecommendationsCache,
  getCachedCampusServicesOffline,
  getCachedDiningSpotsOffline,
  getCachedRecommendationsOffline,
  updateLastSyncTime,
} from "./offlineCache";
import { supabase } from "./supabase";
export type DiningSpot = DiningSpotType;
export type CampusService = CampusServiceType;
export type SortOption = SortOptionType;

const MEMORY_CACHE_TTL_MS = 30 * 1000;
const SPOT_BY_ID_CACHE_TTL_MS = 60 * 1000;

type CachedValue<T> = {
  data: T;
  timestamp: number;
};

const diningSpotsListCache = new Map<string, CachedValue<DiningSpot[]>>();
const diningSpotsListInflight = new Map<string, Promise<DiningSpot[]>>();
const campusServicesCache = new Map<string, CachedValue<CampusService[]>>();
const campusServicesInflight = new Map<string, Promise<CampusService[]>>();
const diningSpotByIdCache = new Map<string, CachedValue<DiningSpot | null>>();
const diningSpotByIdInflight = new Map<string, Promise<DiningSpot | null>>();
const campusServiceByIdCache = new Map<
  string,
  CachedValue<CampusService | null>
>();
const campusServiceByIdInflight = new Map<
  string,
  Promise<CampusService | null>
>();
const ownedRestaurantsCache = new Map<string, CachedValue<DiningSpot[]>>();
const ownedRestaurantsInflight = new Map<string, Promise<DiningSpot[]>>();

type CacheInvalidationOptions = {
  clearPersistentCache?: boolean;
};

function clearDiningSpotMemoryCaches(spotId?: string | null): void {
  diningSpotsListCache.clear();
  diningSpotsListInflight.clear();
  ownedRestaurantsCache.clear();
  ownedRestaurantsInflight.clear();

  if (spotId) {
    diningSpotByIdCache.delete(spotId);
    diningSpotByIdInflight.delete(spotId);
    return;
  }

  diningSpotByIdCache.clear();
  diningSpotByIdInflight.clear();
}

function clearCampusServiceMemoryCaches(serviceId?: string | null): void {
  campusServicesCache.clear();
  campusServicesInflight.clear();

  if (serviceId) {
    campusServiceByIdCache.delete(serviceId);
    campusServiceByIdInflight.delete(serviceId);
    return;
  }

  campusServiceByIdCache.clear();
  campusServiceByIdInflight.clear();
}

export const invalidateOwnedRestaurantsCache = (): void => {
  ownedRestaurantsCache.clear();
  ownedRestaurantsInflight.clear();
};

export const invalidateDiningSpotCaches = (
  spotId?: string | null,
  options: CacheInvalidationOptions = {},
): void => {
  clearDiningSpotMemoryCaches(spotId);
  if (options.clearPersistentCache) {
    void clearDiningSpotsCache();
    void clearRecommendationsCache();
  }
};

export const invalidateCampusServiceCaches = (
  serviceId?: string | null,
  options: CacheInvalidationOptions = {},
): void => {
  clearCampusServiceMemoryCaches(serviceId);
  if (options.clearPersistentCache) {
    void clearCampusServicesCache();
  }
};

export const invalidateAllRestaurantCaches = (
  options: CacheInvalidationOptions = {},
): void => {
  clearDiningSpotMemoryCaches();
  clearCampusServiceMemoryCaches();
  if (options.clearPersistentCache) {
    void clearDiningSpotsCache();
    void clearCampusServicesCache();
    void clearRecommendationsCache();
  }
};

function isCacheFresh(timestamp: number, ttlMs: number): boolean {
  return Date.now() - timestamp < ttlMs;
}

function toRoundedCoord(value: number): string {
  return Number.isFinite(value) ? value.toFixed(3) : "na";
}

const hasDuplicateDiningSpotName = async (
  name: string,
  excludeId?: string,
): Promise<boolean> => {
  const normalizedName = normalizeBusinessName(name);
  if (!normalizedName) {
    return false;
  }

  let query = supabase
    .from("dining_spots")
    .select("id, name")
    .ilike("name", `%${name.trim()}%`)
    .limit(30);

  if (excludeId) {
    query = query.neq("id", excludeId);
  }

  const { data, error } = await query;
  if (error || !data) {
    return false;
  }

  return data.some((spot) => normalizeBusinessName(spot.name) === normalizedName);
};

const formatPeso = (value: number) =>
  `₱${Math.round(value).toLocaleString("en-PH")}`;

export const formatPriceRange = (
  spot: Partial<
    Pick<DiningSpot, "price_range_text" | "min_price" | "max_price" | "price_range">
  >,
): string => {
  const text = spot.price_range_text?.trim();
  if (text) {
    return text;
  }

  if (
    typeof spot.min_price === "number" &&
    typeof spot.max_price === "number"
  ) {
    return `${formatPeso(spot.min_price)} - ${formatPeso(spot.max_price)}`;
  }

  return "Price not set";
};

import { calculateDistance } from "./geoService";
import {
  getPersonalizedRecommendations,
  getTopRatedRestaurants,
  getTopReviewedRestaurants
} from "./recommendationsService";
import {
  searchDiningSpots,
  searchByBudget,
  searchWithMenuItems
} from "./searchService";

// Re-export for backward compatibility
export {
  calculateDistance,
  getPersonalizedRecommendations,
  getTopRatedRestaurants,
  getTopReviewedRestaurants,
  searchDiningSpots,
  searchByBudget,
  searchWithMenuItems
};

/**
 * Get nearby dining spots using PostGIS earth_distance function
 * This uses the database's spatial functions for accurate distance calculation
 *
 * @param latitude - User's current latitude
 * @param longitude - User's current longitude
 * @param radiusMiles - Search radius in miles (default: 5)
 * @param limit - Maximum number of results to return (default: 20)
 * @returns Promise resolving to array of dining spots with distance_miles property
 *
 * @remarks
 * Uses PostgreSQL's PostGIS extension for accurate geospatial queries.
 * Results are sorted by distance (closest first).
 * Distance is calculated using earth_distance function which accounts for Earth's curvature.
 *
 * @example
 * ```typescript
 * // Get restaurants within 3 miles of BSU
 * const nearby = await getNearbyDiningSpots(14.8578, 120.8136, 3, 10);
 * nearby.forEach(spot => {
 *   console.log(`${spot.name}: ${spot.distance_miles.toFixed(2)} miles away`);
 * });
 * ```
 */
export const getNearbyDiningSpots = async (
  latitude: number,
  longitude: number,
  radiusMiles: number = 5,
  limit: number = 20,
): Promise<(DiningSpot & { distance_miles: number })[]> => {
  const { data, error } = await supabase.rpc("get_nearby_dining_spots", {
    user_latitude: latitude,
    user_longitude: longitude,
    radius_miles: radiusMiles,
    result_limit: limit,
  });

  if (error) {
    logger.error("Error fetching nearby dining spots:", error);
    return [];
  }

  return data || [];
};

/**
 * Enhanced search result type
 */
export interface SearchResult {
  type: "restaurant" | "menu_item" | "service_item";
  relevanceScore: number;
  distance?: number;
  distanceText?: string;
  restaurant?: DiningSpot & { matchReason: string };
  menuItem?: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    calories: number | null;
    is_popular: boolean;
    restaurantName: string;
    restaurantId: string;
    matchReason: string;
  };
  serviceItem?: {
    id: string;
    name: string;
    description: string | null;
    price: number | null;
    category: string | null;
    spotName: string;
    spotId: string;
    matchReason: string;
  };
}

/**
 * Service item with joined campus service data from Supabase query
 */
interface ServiceItemQueryResult {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  campus_service_id: string;
  campus_services: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    average_rating: number;
    service_category: string;
    has_items: boolean;
  };
}

// Updated function to filter by actual budget amount with sorting options
// Applies server-side pagination to prevent loading entire tables
export const getDiningSpots = async (
  maxBudget?: number,
  sortBy: SortOption = "none",
  userLocation?: { latitude: number; longitude: number },
  options?: { limit?: number; bypassCache?: boolean },
): Promise<DiningSpot[]> => {
  const queryLimit = options?.limit ?? 200; // Default cap to prevent unbounded queries
  const bypassCache = options?.bypassCache === true;
  const cacheKey = JSON.stringify({
    maxBudget: maxBudget ?? null,
    sortBy,
    lat: userLocation ? toRoundedCoord(userLocation.latitude) : null,
    lng: userLocation ? toRoundedCoord(userLocation.longitude) : null,
    limit: queryLimit,
  });

  const cached = diningSpotsListCache.get(cacheKey);
  if (!bypassCache && cached && isCacheFresh(cached.timestamp, MEMORY_CACHE_TTL_MS)) {
    return cached.data;
  }

  const inflight = diningSpotsListInflight.get(cacheKey);
  if (!bypassCache && inflight) {
    return inflight;
  }

  const request = (async (): Promise<DiningSpot[]> => {
  let query = supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, pickup_orders_enabled, phone, website, hours, foodpanda_url, accepts_gcash, created_at, updated_at",
    );

  query = query.or("is_visible.eq.true,is_visible.is.null");

  if (maxBudget && maxBudget > 0) {
    query = query.lte("min_price", maxBudget);
    query = query.not("min_price", "is", null);
  }

  // Apply server-side sorting when possible to reduce client-side work
  if (sortBy === "highest-rated") {
    query = query
      .order("average_rating", { ascending: false })
      .order("total_reviews", { ascending: false });
  }

  // Always apply a limit to prevent unbounded queries
  query = query.limit(queryLimit);

  const { data, error } = await query;

  if (error) {
    logger.error("Error fetching dining spots:", error);
    return [];
  }

  let spots = (data as DiningSpot[]) || [];

  // Apply client-side sorting only when server can't do it
  if (sortBy === "closest" && userLocation) {
    spots = spots
      .map((spot) => ({
        ...spot,
        distance: calculateDistance(
          userLocation.latitude,
          userLocation.longitude,
          spot.latitude,
          spot.longitude,
        ),
      }))
      .sort((a, b) => (a.distance || 0) - (b.distance || 0));
  }

    diningSpotsListCache.set(cacheKey, {
      data: spots,
      timestamp: Date.now(),
    });

    return spots;
  })();

  diningSpotsListInflight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    diningSpotsListInflight.delete(cacheKey);
  }
};

/**
 * Get a single dining spot by ID
 */
export const getDiningSpotById = async (
  id: string,
  options?: { bypassCache?: boolean },
): Promise<DiningSpot | null> => {
  const cached = diningSpotByIdCache.get(id);
  if (!options?.bypassCache && cached && isCacheFresh(cached.timestamp, SPOT_BY_ID_CACHE_TTL_MS)) {
    return cached.data;
  }

  const inflight = diningSpotByIdInflight.get(id);
  if (!options?.bypassCache && inflight) {
    return inflight;
  }

  const request = (async (): Promise<DiningSpot | null> => {
  if (!isOnline()) {
    const cachedSpots = await getCachedDiningSpotsOffline();
    const cachedSpot = cachedSpots?.find((spot) => spot.id === id) ?? null;
    diningSpotByIdCache.set(id, {
      data: cachedSpot,
      timestamp: Date.now(),
    });
    return cachedSpot;
  }

  const { data, error } = await supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, logo_image, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, pickup_orders_enabled, has_menu, owner_id, phone, email, website, foodpanda_url, hours, accepts_gcash, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    logger.error("Error fetching dining spot:", error);
    const cachedSpots = await getCachedDiningSpotsOffline();
    const fallback = cachedSpots?.find((spot) => spot.id === id) ?? null;
    diningSpotByIdCache.set(id, {
      data: fallback,
      timestamp: Date.now(),
    });
    return fallback;
  }

    diningSpotByIdCache.set(id, {
      data,
      timestamp: Date.now(),
    });
    return data;
  })();

  diningSpotByIdInflight.set(id, request);
  try {
    return await request;
  } finally {
    diningSpotByIdInflight.delete(id);
  }
};

/**
 * Get menu item IDs for a dining spot.
 */
export const getDiningSpotMenuItemIds = async (
  diningSpotId: string,
): Promise<string[]> => {
  const { data, error } = await supabase
    .from("menu_items")
    .select("id")
    .eq("dining_spot_id", diningSpotId);

  if (error) {
    logger.error("Error fetching dining spot menu item ids:", error);
    return [];
  }

  return (data || [])
    .map((item) => item.id)
    .filter((value): value is string => typeof value === "string" && value.length > 0);
};

/**
 * Get live price range computed directly from menu items + variants.
 * This avoids waiting for asynchronous dining_spots aggregate updates.
 */
export const getDiningSpotLivePriceRange = async (
  diningSpotId: string,
): Promise<{
  min_price: number | null;
  max_price: number | null;
  price_range_text: string | null;
} | null> => {
  const { data: menuItems, error: menuItemsError } = await supabase
    .from("menu_items")
    .select("id, price")
    .eq("dining_spot_id", diningSpotId);

  if (menuItemsError) {
    logger.error("Error fetching live dining spot price range:", menuItemsError);
    return null;
  }

  const itemIds = (menuItems || [])
    .map((item) => item.id)
    .filter((value): value is string => typeof value === "string" && value.length > 0);

  const basePrices = (menuItems || [])
    .map((item) => item.price)
    .filter((value): value is number => typeof value === "number" && value > 0);

  let variantPrices: number[] = [];
  if (itemIds.length > 0) {
    const { data: variants, error: variantsError } = await supabase
      .from("menu_item_variants")
      .select("price")
      .in("menu_item_id", itemIds);

    if (variantsError) {
      logger.error("Error fetching dining spot variant prices:", variantsError);
      return null;
    }

    variantPrices = (variants || [])
      .map((variant) => variant.price)
      .filter(
        (value): value is number => typeof value === "number" && value > 0,
      );
  }

  const uniquePrices = Array.from(new Set([...basePrices, ...variantPrices])).filter(
    (value): value is number => typeof value === "number" && value > 0,
  );

  if (uniquePrices.length === 0) {
    return {
      min_price: null,
      max_price: null,
      price_range_text: null,
    };
  }

  const min = Math.min(...uniquePrices);
  const max = Math.max(...uniquePrices);
  const text = min === max ? formatPeso(min) : `${formatPeso(min)} - ${formatPeso(max)}`;

  return {
    min_price: min,
    max_price: max,
    price_range_text: text,
  };
};

/**
 * Get a single campus service by ID with offline cache fallback.
 */
export const getCampusServiceById = async (
  id: string,
): Promise<CampusService | null> => {
  const cached = campusServiceByIdCache.get(id);
  if (cached && isCacheFresh(cached.timestamp, SPOT_BY_ID_CACHE_TTL_MS)) {
    return cached.data;
  }

  const inflight = campusServiceByIdInflight.get(id);
  if (inflight) {
    return inflight;
  }

  const request = (async (): Promise<CampusService | null> => {
    if (!isOnline()) {
      const cachedServices = await getCachedCampusServicesOffline();
      const cachedService =
        cachedServices?.find((service) => service.id === id) ?? null;
      campusServiceByIdCache.set(id, {
        data: cachedService,
        timestamp: Date.now(),
      });
      return cachedService;
    }

    const { data, error } = await supabase
      .from("campus_services")
      .select(
        "id, name, description, latitude, longitude, address, service_category, image_url, logo_image, average_rating, total_reviews, phone, website, hours, has_items, is_visible, created_at, updated_at",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      logger.error("[CampusServices] Error fetching campus service by id:", error);
      const cachedServices = await getCachedCampusServicesOffline();
      const fallback =
        cachedServices?.find((service) => service.id === id) ?? null;
      campusServiceByIdCache.set(id, {
        data: fallback,
        timestamp: Date.now(),
      });
      return fallback;
    }

    const service = (data as CampusService | null) ?? null;
    campusServiceByIdCache.set(id, {
      data: service,
      timestamp: Date.now(),
    });
    return service;
  })();

  campusServiceByIdInflight.set(id, request);
  try {
    return await request;
  } finally {
    campusServiceByIdInflight.delete(id);
  }
};

// ============================================================================
// OFFLINE SUPPORT FUNCTIONS
// ============================================================================

/**
 * Get dining spots with offline support
 * Strategy: Show cached data immediately, then update in background if online
 *
 * @param maxBudget - Filter by maximum budget
 * @param sortBy - Sort option
 * @param userLocation - User's current location for distance calculation
 * @returns Promise<DiningSpot[]>
 */
export const getDiningSpotsOffline = async (
  maxBudget?: number,
  sortBy: SortOption = "none",
  userLocation?: { latitude: number; longitude: number },
): Promise<DiningSpot[]> => {
  try {
    logger.log("[getDiningSpotsOffline] Called with:", {
      maxBudget,
      sortBy,
      hasLocation: !!userLocation,
      isOnline: isOnline(),
    });

    // STEP 1: Try cache first for instant load
    const cached = await getCachedDiningSpotsOffline();

    if (cached && cached.length > 0) {
      logger.log("[Offline] Using cached dining spots:", cached.length);

      // Apply filters to cached data
      const filteredSpots = applyFiltersToSpots(
        cached,
        maxBudget,
        sortBy,
        userLocation,
      );

      logger.log("[Offline] After filtering:", {
        original: cached.length,
        filtered: filteredSpots.length,
        maxBudget,
        sortBy,
      });

      // Background refresh if online (non-blocking)
      if (isOnline()) {
        refreshDiningSpotsInBackground(maxBudget, sortBy, userLocation);
      }

      return filteredSpots;
    }

    // STEP 2: No cache available
    if (!isOnline()) {
      logger.warn("[Offline] No cached data and device is offline");
      return [];
    }

    // STEP 3: Fetch fresh data
    logger.log("[Offline] Fetching fresh data from database");
    // CRITICAL FIX: Always fetch ALL spots without filters for caching
    // Apply filters client-side after caching
    const allSpots = await getDiningSpots(undefined, "none", userLocation, {
      bypassCache: true,
    });

    logger.log("[Offline] Fetched fresh spots:", allSpots.length);

    // Cache the raw unfiltered data for future offline use
    if (allSpots && allSpots.length > 0) {
      await cacheDiningSpots(allSpots);
      await updateLastSyncTime();
    }

    // Now apply filters to the fresh data before returning
    const filteredSpots = applyFiltersToSpots(
      allSpots,
      maxBudget,
      sortBy,
      userLocation,
    );
    logger.log(
      "[Offline] After applying filters to fresh data:",
      filteredSpots.length,
    );

    return filteredSpots;
  } catch (error) {
    logger.error("[Offline] Error in getDiningSpotsOffline:", error);

    // Fallback to cache on error
    const cached = await getCachedDiningSpotsOffline();
    return cached || [];
  }
};

/**
 * Background refresh for dining spots (non-blocking)
 * Updates cache silently without affecting UI
 */
async function refreshDiningSpotsInBackground(
  _maxBudget?: number,
  _sortBy: SortOption = "none",
  userLocation?: { latitude: number; longitude: number },
): Promise<void> {
  try {
    // CRITICAL FIX: Always fetch ALL spots without filters for caching
    // Filters should only be applied client-side, not cached
    const freshSpots = await getDiningSpots(undefined, "none", userLocation, {
      bypassCache: true,
    });

    if (freshSpots && freshSpots.length > 0) {
      await cacheDiningSpots(freshSpots);
      await updateLastSyncTime();
      logger.log("[Offline] Background sync complete:", freshSpots.length);
    }
  } catch (error) {
    // Silently fail background sync - don't affect user experience
    logger.error("[Offline] Background sync failed (non-critical):", error);
  }
}

/**
 * Apply filters to cached spots (client-side filtering)
 * Used when working with cached data
 */
/**
 * Apply filters to dining spots (client-side filtering)
 * Used when working with cached data to avoid cache invalidation issues
 *
 * @param spots - Array of dining spots to filter
 * @param maxBudget - Maximum budget filter (shows restaurants where user can afford at least one item)
 * @param sortBy - Sort option (none, closest, highest-rated, recommended)
 * @param userLocation - User's current location for distance calculation (required for 'closest' sort)
 * @returns Filtered and sorted array of dining spots
 *
 * @remarks
 * This function always operates on the provided spots array without fetching new data.
 * Budget filter: Only shows restaurants where min_price <= maxBudget
 * Distance sort: Requires userLocation parameter
 *
 * @example
 * ```typescript
 * const filteredSpots = applyFiltersToSpots(
 *   cachedSpots,
 *   100, // ₱100 budget
 *   'closest',
 *   { latitude: 14.8578, longitude: 120.8136 }
 * );
 * ```
 */
function applyFiltersToSpots(
  spots: DiningSpot[],
  maxBudget?: number,
  sortBy: SortOption = "none",
  userLocation?: { latitude: number; longitude: number },
): DiningSpot[] {
  logger.log("[applyFiltersToSpots] Input:", {
    spotsCount: spots.length,
    maxBudget,
    maxBudgetType: typeof maxBudget,
    maxBudgetIsUndefined: maxBudget === undefined,
    sortBy,
  });

  let filtered = [...spots];

  // Filter out hidden restaurants (respects "Hidden From Users" toggle)
  // Treat null/undefined as visible for legacy records
  filtered = filtered.filter((spot) => spot.is_visible !== false);
  logger.log("[applyFiltersToSpots] After visibility filter:", filtered.length);

  // Budget filter - show restaurants where user can afford at least one item
  if (maxBudget && maxBudget > 0) {
    logger.log(
      "[applyFiltersToSpots] Applying budget filter, maxBudget:",
      maxBudget,
    );
    filtered = filtered.filter(
      (spot) =>
        spot.min_price !== null &&
        spot.min_price !== undefined &&
        spot.min_price <= maxBudget,
    );
    logger.log("[applyFiltersToSpots] After budget filter:", filtered.length);
  } else {
    logger.log(
      "[applyFiltersToSpots] No budget filter applied (maxBudget is undefined or 0)",
    );
  }

  // Apply sorting
  if (sortBy === "closest" && userLocation) {
    filtered = filtered
      .map((spot) => ({
        ...spot,
        distance: calculateDistance(
          userLocation.latitude,
          userLocation.longitude,
          spot.latitude,
          spot.longitude,
        ),
      }))
      .sort((a, b) => (a.distance || 0) - (b.distance || 0));
  } else if (sortBy === "highest-rated") {
    filtered = filtered.sort(
      (a, b) => (b.average_rating || 0) - (a.average_rating || 0),
    );
  }

  logger.log("[applyFiltersToSpots] Final result:", filtered.length);
  return filtered;
}

/**
 * Get visible campus services for map display
 * Returns all campus services that are marked as visible
 *
 * @returns Promise<CampusService[]>
 */
export const getCampusServicesForMap = async (): Promise<CampusService[]> => {
  const cacheKey = "campus_services_for_map";
  const cached = campusServicesCache.get(cacheKey);
  if (cached && isCacheFresh(cached.timestamp, MEMORY_CACHE_TTL_MS)) {
    return cached.data;
  }

  const inflight = campusServicesInflight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const request = (async (): Promise<CampusService[]> => {
  try {
    if (!isOnline()) {
      const cached = await getCachedCampusServicesOffline();
      if (cached && cached.length > 0) {
        logger.log("[CampusServices] Offline - using cached campus services");
        const filtered = cached.filter((service) => service.is_visible !== false);
        campusServicesCache.set(cacheKey, {
          data: filtered,
          timestamp: Date.now(),
        });
        return filtered;
      }
      logger.warn("[CampusServices] Offline with no cached campus services");
      return [];
    }

    logger.log("[CampusServices] Fetching visible campus services for map");

    const { data, error } = await supabase
      .from("campus_services")
      .select(
        "id, name, description, service_category, latitude, longitude, address, phone, email, website, hours, image_url, logo_image, min_price, max_price, price_range_text, accepts_gcash, average_rating, total_reviews, is_visible, has_items, owner_id, created_at, updated_at",
      )
      .eq("is_visible", true)
      .order("name", { ascending: true });

    if (error) {
      logger.error("[CampusServices] Error fetching campus services:", error);
      throw error;
    }

    const services = (data || []) as CampusService[];
    logger.log("[CampusServices] Fetched campus services:", services.length);

    if (services.length > 0) {
      await cacheCampusServices(services);
    }

    campusServicesCache.set(cacheKey, {
      data: services,
      timestamp: Date.now(),
    });

    return services;
  } catch (error) {
    logger.error("[CampusServices] Error in getCampusServicesForMap:", error);
    const cached = await getCachedCampusServicesOffline();
    const fallback =
      cached?.filter((service) => service.is_visible !== false) || [];
    if (fallback.length > 0) {
      campusServicesCache.set(cacheKey, {
        data: fallback,
        timestamp: Date.now(),
      });
    }
    return fallback;
  }
  })();

  campusServicesInflight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    campusServicesInflight.delete(cacheKey);
  }
};

const normalizeDietaryTag = (tag: string): string => {
  const normalized = tag.trim().toLowerCase().replace(/[_\s]+/g, "-");
  if (normalized === "glutenfree") return "gluten-free";
  return normalized;
};

/**
 * Load dietary tags per dining spot based on menu_items.dietary_tags.
 * This is the source of truth used by map dietary filters.
 */
export const getDiningSpotDietaryProfiles = async (
  diningSpotIds: string[],
): Promise<Record<string, string[]>> => {
  if (!diningSpotIds.length) return {};

  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select("dining_spot_id, dietary_tags")
      .in("dining_spot_id", diningSpotIds)
      .eq("is_available", true)
      .not("dietary_tags", "is", null);

    if (error) {
      logger.error(
        "[RestaurantService] Error loading dietary profiles for map:",
        error,
      );
      return {};
    }

    const bySpot = new Map<string, Set<string>>();
    for (const row of data || []) {
      const spotId = row.dining_spot_id as string | null;
      const tags = row.dietary_tags as string[] | null;
      if (!spotId || !tags || tags.length === 0) continue;

      const current = bySpot.get(spotId) || new Set<string>();
      tags
        .map(normalizeDietaryTag)
        .filter(Boolean)
        .forEach((tag) => current.add(tag));
      bySpot.set(spotId, current);
    }

    const result: Record<string, string[]> = {};
    for (const [spotId, tags] of bySpot.entries()) {
      result[spotId] = Array.from(tags);
    }
    return result;
  } catch (error) {
    logger.error(
      "[RestaurantService] Failed to load dietary profiles for map:",
      error,
    );
    return {};
  }
};

/**
 * Get personalized recommendations with offline support
 *
 * @param userId - User ID for personalized recommendations
 * @param limit - Maximum number of recommendations
 * @returns Promise<DiningSpot[]>
 */
export const getPersonalizedRecommendationsOffline = async (
  userId: string,
  limit: number = 10,
): Promise<DiningSpot[]> => {
  if (!userId) {
    logger.warn("[Recommendations] Missing userId, returning fallback");
    return getTopReviewedRestaurants(limit);
  }

  try {
    // Try cache first
    const cached = await getCachedRecommendationsOffline();

    if (cached && cached.length > 0) {
      logger.log("[Offline] Using cached recommendations:", cached.length);

      // Background refresh if online (fire and forget)
      if (isOnline()) {
        // Don't await - this is intentionally fire-and-forget
        getPersonalizedRecommendations(userId, limit)
          .then(async (fresh) => {
            if (fresh && fresh.length > 0) {
              await cacheRecommendations(fresh);
              logger.log("[Offline] Recommendations updated in background");
            }
          })
          .catch((err) => {
            // Silently fail - don't affect user experience
            logger.error(
              "[Offline] Recommendations background sync failed (non-critical):",
              err,
            );
          });
      }

      return cached.slice(0, limit);
    }

    // No cache - check if online
    if (!isOnline()) {
      logger.warn("[Offline] No cached recommendations and offline");
      return getTopReviewedRestaurants(limit);
    }

    // Fetch fresh recommendations
    const recommendations = await getPersonalizedRecommendations(userId, limit);

    if (recommendations && recommendations.length > 0) {
      await cacheRecommendations(recommendations);
    }

    return recommendations;
  } catch (error) {
    logger.error(
      "[Offline] Error in getPersonalizedRecommendationsOffline:",
      error,
    );

    // Fallback to cache or top reviewed
    const cached = await getCachedRecommendationsOffline();
    return cached || getTopReviewedRestaurants(limit);
  }
};

/**
 * Parse a food_category string that may contain comma-separated values.
 * Returns an array of trimmed, non-empty category tags.
 * @example parseFoodCategories("Coffee, Snacks, Desserts") => ["Coffee", "Snacks", "Desserts"]
 */
export const parseFoodCategories = (
  category: string | null | undefined,
): string[] => {
  if (!category || typeof category !== "string") return [];
  return category
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
};

/**
 * Retrieve the list of unique food categories available across dining spots.
 * Prefers cached data for offline support and falls back to Supabase when online.
 * Supports comma-separated food_category values (e.g., "Coffee, Snacks" becomes ["Coffee", "Snacks"]).
 */
export const getAvailableFoodCategories = async (): Promise<string[]> => {
  try {
    const categories = new Set<string>();

    // Try cached dining spots first for instant/offline availability
    const cachedSpots = await getCachedDiningSpotsOffline();
    if (cachedSpots && cachedSpots.length > 0) {
      cachedSpots.forEach((spot) => {
        // Parse comma-separated food_category values
        const tags = parseFoodCategories(spot.food_category);
        tags.forEach((tag) => categories.add(tag));
      });
    }

    // If offline and we gathered categories from the cache, return them
    if (!isOnline() && categories.size > 0) {
      return Array.from(categories).sort((a, b) => a.localeCompare(b));
    }

    // If we still need categories (either cache empty or we're online and want fresh data)
    if (isOnline()) {
      const { data, error } = await supabase
        .from("dining_spots")
        .select("food_category")
        .not("food_category", "is", null);

      if (error) {
        logger.error(
          "[RestaurantService] Error fetching food categories:",
          error,
        );
      } else if (Array.isArray(data)) {
        data.forEach((row) => {
          // Parse comma-separated food_category values
          const tags = parseFoodCategories(row.food_category);
          tags.forEach((tag) => categories.add(tag));
        });
      }
    }

    return Array.from(categories).sort((a, b) => a.localeCompare(b));
  } catch (error) {
    logger.error(
      "[RestaurantService] Failed to assemble food categories:",
      error,
    );
    return [];
  }
};

/**
 * Get restaurants owned by the current user, or all restaurants if user is an admin
 * Used by restaurant owners to manage their own restaurants
 * Admins can manage all restaurants for moderation and support purposes
 * @param ownerOnly - If true, only returns restaurants owned by the user (ignores admin status)
 */
export const getOwnedRestaurants = async (
  ownerOnly: boolean = false,
  includeCollaborations: boolean = false,
  options: { forceRefresh?: boolean } = {},
): Promise<DiningSpot[]> => {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    logger.log(
      "[RestaurantService] getOwnedRestaurants called, ownerOnly:",
      ownerOnly,
      "includeCollaborations:",
      includeCollaborations,
      "user:",
      user?.id,
    );

    if (!user) {
      logger.warn("[RestaurantService] No authenticated user");
      return [];
    }

    const cacheKey = `${user.id}:${ownerOnly ? "owner" : "admin_or_owner"}:${includeCollaborations ? "with_collabs" : "no_collabs"}`;
    if (options.forceRefresh) {
      ownedRestaurantsCache.delete(cacheKey);
    }
    const cached = ownedRestaurantsCache.get(cacheKey);
    if (
      !options.forceRefresh &&
      cached &&
      isCacheFresh(cached.timestamp, MEMORY_CACHE_TTL_MS)
    ) {
      return cached.data;
    }

    const inflight = ownedRestaurantsInflight.get(cacheKey);
    if (inflight) {
      return inflight;
    }

    const request = (async (): Promise<DiningSpot[]> => {

    // Check if user is an admin (only if not in owner-only mode)
    if (!ownerOnly) {
      const { data: adminData } = await supabase
        .from("admin_users")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      // If user is an admin, return all restaurants
      if (adminData) {
        logger.log(
          "[RestaurantService] Admin user detected, fetching all restaurants",
        );
        const { data, error } = await supabase
          .from("dining_spots")
          .select("*")
          .order("name", { ascending: true });

        if (error) {
          logger.error(
            "[RestaurantService] Error fetching all restaurants for admin:",
            error,
          );
          return [];
        }

        const result = (data as DiningSpot[]) || [];
        ownedRestaurantsCache.set(cacheKey, {
          data: result,
          timestamp: Date.now(),
        });
        return result;
      }
    }

    // Get restaurants where the current user is the owner
    // dining_spots.owner_id references users.id directly
    logger.log(
      "[RestaurantService] Querying dining_spots for owner_id:",
      user.id,
    );
    const { data, error } = await supabase
      .from("dining_spots")
      .select("*")
      .eq("owner_id", user.id);

    logger.log("[RestaurantService] Query result:", {
      count: data?.length,
      error: error?.message,
      data: data?.map((d) => ({
        id: d.id,
        name: d.name,
        owner_id: d.owner_id,
      })),
    });

    if (error) {
      logger.error(
        "[RestaurantService] Error fetching owned restaurants:",
        error,
      );
      return [];
    }

    const ownedRestaurants = (data as DiningSpot[]) || [];

    if (!includeCollaborations) {
      ownedRestaurantsCache.set(cacheKey, {
        data: ownedRestaurants,
        timestamp: Date.now(),
      });
      return ownedRestaurants;
    }

    // Add restaurants where current user is an accepted collaborator.
    const { data: collaborations, error: collabError } = await supabase
      .from("restaurant_collaborators")
      .select("dining_spot_id")
      .eq("user_id", user.id)
      .eq("status", "accepted");

    if (collabError) {
      logger.error(
        "[RestaurantService] Error fetching collaborator restaurants:",
        collabError,
      );
      return ownedRestaurants;
    }

    const collaboratorSpotIds = Array.from(
      new Set(
        (collaborations || [])
          .map((c) => c.dining_spot_id)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    if (collaboratorSpotIds.length === 0) {
      ownedRestaurantsCache.set(cacheKey, {
        data: ownedRestaurants,
        timestamp: Date.now(),
      });
      return ownedRestaurants;
    }

    const { data: collaboratorSpots, error: collaboratorSpotsError } =
      await supabase
        .from("dining_spots")
        .select("*")
        .in("id", collaboratorSpotIds);

    if (collaboratorSpotsError) {
      logger.error(
        "[RestaurantService] Error fetching collaborator spot details:",
        collaboratorSpotsError,
      );
      return ownedRestaurants;
    }

    const combinedById = new Map<string, DiningSpot>();
    ownedRestaurants.forEach((spot) => combinedById.set(spot.id, spot));
    (collaboratorSpots as DiningSpot[] | null)?.forEach((spot) =>
      combinedById.set(spot.id, spot),
    );

      const result = Array.from(combinedById.values());
      ownedRestaurantsCache.set(cacheKey, {
        data: result,
        timestamp: Date.now(),
      });
      return result;
    })();

    ownedRestaurantsInflight.set(cacheKey, request);
    try {
      return await request;
    } finally {
      ownedRestaurantsInflight.delete(cacheKey);
    }
  } catch (error) {
    logger.error("[RestaurantService] Error in getOwnedRestaurants:", error);
    return [];
  }
};

/**
 * Update a dining spot's information
 * Owners and accepted collaborators can update their restaurant.
 * Deletion remains owner/admin controlled in dedicated flows.
 */
export const updateDiningSpot = async (
  restaurantId: string,
  updates: Partial<
    Pick<
      DiningSpot,
      | "name"
      | "description"
      | "address"
      | "phone"
      | "website"
      | "foodpanda_url"
      | "hours"
      | "food_category"
      | "image_url"
      | "logo_image"
      | "accepts_gcash"
      | "latitude"
      | "longitude"
    >
  >,
): Promise<{ success: boolean; error?: string }> => {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Not authenticated" };
    }

    // Verify access (owner, accepted collaborator, or admin)
    const { data: restaurant } = await supabase
      .from("dining_spots")
      .select("owner_id")
      .eq("id", restaurantId)
      .maybeSingle();

    const isOwner = !!restaurant && restaurant.owner_id === user.id;

    let isAcceptedCollaborator = false;
    if (!isOwner) {
      const { data: collaborator } = await supabase
        .from("restaurant_collaborators")
        .select("id")
        .eq("dining_spot_id", restaurantId)
        .eq("user_id", user.id)
        .eq("status", "accepted")
        .maybeSingle();

      isAcceptedCollaborator = !!collaborator;
    }

    let isAdmin = false;
    if (!isOwner && !isAcceptedCollaborator) {
      const { data: adminUser } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      isAdmin = !!adminUser;
    }

    if (!restaurant || (!isOwner && !isAcceptedCollaborator && !isAdmin)) {
      return {
        success: false,
        error: "You do not have permission to edit this restaurant",
      };
    }

    const sanitizedUpdates = { ...updates };

    if (typeof sanitizedUpdates.name === "string") {
      const normalizedName = sanitizeInput(sanitizedUpdates.name);
      if (!normalizedName || normalizedName.length < 3) {
        return {
          success: false,
          error: "Restaurant name must be at least 3 characters",
        };
      }

      const hasDuplicate = await hasDuplicateDiningSpotName(
        normalizedName,
        restaurantId,
      );
      if (hasDuplicate) {
        return {
          success: false,
          error:
            "A stall with a very similar name already exists. Please use a unique name.",
        };
      }

      sanitizedUpdates.name = normalizedName;
    }

    if (sanitizedUpdates.phone !== undefined) {
      if (!sanitizedUpdates.phone || !sanitizedUpdates.phone.trim()) {
        sanitizedUpdates.phone = null;
      } else {
        const normalizedPhone = normalizePhilippinePhone(sanitizedUpdates.phone);
        if (!normalizedPhone) {
          return {
            success: false,
            error: "Please provide a valid Philippine phone number.",
          };
        }
        sanitizedUpdates.phone = normalizedPhone;
      }
    }

    if (sanitizedUpdates.hours !== undefined) {
      if (!sanitizedUpdates.hours || !sanitizedUpdates.hours.trim()) {
        sanitizedUpdates.hours = null;
      } else if (!validateBusinessHours(sanitizedUpdates.hours)) {
        return {
          success: false,
          error:
            "Please provide valid operating hours (e.g., Mon-Sat 7:00 AM-8:00 PM).",
        };
      } else {
        sanitizedUpdates.hours = sanitizeInput(sanitizedUpdates.hours);
      }
    }

    const { error } = await supabase
      .from("dining_spots")
      .update(sanitizedUpdates)
      .eq("id", restaurantId);

    if (error) {
      logger.error("[RestaurantService] Error updating dining spot:", error);
      return { success: false, error: error.message };
    }

    invalidateDiningSpotCaches(restaurantId, { clearPersistentCache: true });
    invalidateOwnedRestaurantsCache();

    return { success: true };
  } catch (error) {
    logger.error("[RestaurantService] Error in updateDiningSpot:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};
