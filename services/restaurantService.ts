import {
  CampusService as CampusServiceType,
  DiningSpot as DiningSpotType,
  MenuItemWithSection,
  SortOption as SortOptionType,
} from "@/types";
import { logger } from "@/utils/logger";
import { isOnline } from "./networkDetector";
import {
  cacheDiningSpots,
  cacheRecommendations,
  getCachedDiningSpots,
  getCachedRecommendations,
  updateLastSyncTime,
} from "./offlineCache";
import { supabase } from "./supabase";

// Re-export types from centralized location for backward compatibility
export type DiningSpot = DiningSpotType;
export type CampusService = CampusServiceType;
export type SortOption = SortOptionType;

const formatPeso = (value: number) =>
  `₱${Math.round(value).toLocaleString("en-PH")}`;

export const formatPriceRange = (
  spot: Partial<
    Pick<DiningSpot, "price_range_text" | "min_price" | "max_price">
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

/**
 * Get personalized restaurant recommendations based on user preferences
 */
export const getPersonalizedRecommendations = async (
  userId: string,
  limit: number = 10,
): Promise<DiningSpot[]> => {
  if (!userId) {
    logger.warn("[Recommendations] Missing userId, returning fallback list");
    return getTopReviewedRestaurants(limit);
  }

  try {
    const { data: preferences, error: preferencesError } = await supabase
      .from("user_preferences")
      .select("food_categories")
      .eq("user_id", userId)
      .maybeSingle<{ food_categories: string[] | null }>();

    if (preferencesError) {
      logger.error(
        "[Recommendations] Failed to load user preferences, using fallback list:",
        preferencesError,
      );
      return getTopReviewedRestaurants(limit);
    }

    const hasCuisineSelections = Boolean(
      preferences?.food_categories &&
      Array.isArray(preferences.food_categories) &&
      preferences.food_categories.length > 0,
    );

    if (!hasCuisineSelections) {
      logger.log(
        "[Recommendations] No saved cuisine preferences found, returning fallback list",
      );
      return getTopReviewedRestaurants(limit);
    }

    const { data, error } = await supabase.rpc(
      "get_personalized_recommendations",
      {
        user_id_input: userId,
        limit_count: limit,
      },
    );

    if (error) {
      logger.error("Error fetching personalized recommendations:", error);
      // Fallback to the most reviewed restaurants so users still see popular spots
      return getTopReviewedRestaurants(limit);
    }

    if (!data || data.length === 0) {
      logger.log(
        "[Recommendations] No personalized results yet, falling back to most reviewed spots",
      );
      return getTopReviewedRestaurants(limit);
    }

    return data;
  } catch (error) {
    logger.error("Error in getPersonalizedRecommendations:", error);
    return getTopReviewedRestaurants(limit);
  }
};

/**
 * Get top-rated restaurants as fallback for new users
 */
export const getTopRatedRestaurants = async (
  limit: number = 10,
): Promise<DiningSpot[]> => {
  const { data, error } = await supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, logo_image, phone, email, website, foodpanda_url, hours, accepts_gcash, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, has_menu, owner_id, created_at, updated_at",
    )
    .order("average_rating", { ascending: false })
    .order("total_reviews", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error("Error fetching top-rated restaurants:", error);
    return [];
  }

  return data || [];
};

/**
 * Get top most reviewed restaurants (sorted by review count)
 * Only returns restaurants that actually have reviews
 */
export const getTopReviewedRestaurants = async (
  limit: number = 10,
): Promise<DiningSpot[]> => {
  const { data, error } = await supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, logo_image, phone, email, website, foodpanda_url, hours, accepts_gcash, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, has_menu, owner_id, created_at, updated_at",
    )
    .gt("total_reviews", 0) // Only restaurants with at least 1 review
    .order("total_reviews", { ascending: false })
    .order("average_rating", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error("Error fetching top-reviewed restaurants:", error);
    return [];
  }

  return data || [];
};

/**
 * Calculate distance between two coordinates using Haversine formula
 * Returns distance in kilometers

* 
 * @param lat1 - Latitude of first point (in degrees)
 * @param lon1 - Longitude of first point (in degrees)
 * @param lat2 - Latitude of second point (in degrees)
 * @param lon2 - Longitude of second point (in degrees)
 * @returns Distance in kilometers
 * 
 * @remarks
 * Uses the Haversine formula for calculating great-circle distances between two points
 * on a sphere given their longitudes and latitudes. Earth's radius is assumed to be 6371 km.
 * 
 * @example
 * ```typescript
 * const distance = calculateDistance(14.8578, 120.8136, 14.5995, 120.9842);
 * console.log(`Distance: ${distance.toFixed(2)} km`); // Distance: 44.32 km
 * ```
 */
export const calculateDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number => {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Updated function to filter by actual budget amount with sorting options
// Applies server-side pagination to prevent loading entire tables
export const getDiningSpots = async (
  maxBudget?: number,
  sortBy: SortOption = "none",
  userLocation?: { latitude: number; longitude: number },
  options?: { limit?: number },
): Promise<DiningSpot[]> => {
  const queryLimit = options?.limit ?? 200; // Default cap to prevent unbounded queries
  let query = supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, phone, accepts_gcash, created_at, updated_at",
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

  return spots;
};

/**
 * Get a single dining spot by ID
 */
export const getDiningSpotById = async (
  id: string,
): Promise<DiningSpot | null> => {
  const { data, error } = await supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, logo_image, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, has_menu, owner_id, phone, email, website, foodpanda_url, hours, accepts_gcash, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    logger.error("Error fetching dining spot:", error);
    return null;
  }

  return data;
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

/**
 * Search dining spots by name, price range, and minimum rating
 * Supports offline search using cached data
 */
export const searchDiningSpots = async (
  searchQuery?: string,
  maxPriceRange?: number,
  minRating?: number,
  limit: number = 20,
): Promise<DiningSpot[]> => {
  // If offline, search cached dining spots
  if (!isOnline()) {
    logger.log("[Search] Offline - searching cached dining spots");
    const cached = await getCachedDiningSpots();
    if (!cached || cached.length === 0) {
      return [];
    }

    let results = cached;

    // Filter by search query (name match)
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      results = results.filter(
        (spot) =>
          spot.name.toLowerCase().includes(query) ||
          spot.description?.toLowerCase().includes(query) ||
          spot.food_category?.toLowerCase().includes(query) ||
          spot.address?.toLowerCase().includes(query),
      );
    }

    // Filter by max price when provided
    if (maxPriceRange) {
      results = results.filter(
        (spot) =>
          spot.min_price !== null &&
          spot.min_price !== undefined &&
          spot.min_price <= maxPriceRange,
      );
    }

    // Filter by minimum rating
    if (minRating) {
      results = results.filter(
        (spot) => spot.average_rating && spot.average_rating >= minRating,
      );
    }

    return results.slice(0, limit);
  }

  let query = supabase
    .from("dining_spots")
    .select(
      "id, name, description, latitude, longitude, address, food_category, image_url, logo_image, phone, email, website, foodpanda_url, hours, accepts_gcash, average_rating, total_reviews, price_range_text, min_price, max_price, is_visible, has_menu, owner_id, created_at, updated_at",
    )
    .or("is_visible.eq.true,is_visible.is.null")
    .limit(limit);

  if (searchQuery) {
    const safeQuery = searchQuery.replace(/[%_]/g, "\\$&");
    query = query.or(
      `name.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%,food_category.ilike.%${safeQuery}%,address.ilike.%${safeQuery}%`,
    );
  }

  if (maxPriceRange) {
    query = query.lte("min_price", maxPriceRange).not("min_price", "is", null);
  }

  if (minRating) {
    query = query.gte("average_rating", minRating);
  }

  const { data, error } = await query;

  if (error) {
    logger.error("Error searching dining spots:", error);
    // Fallback to cached search on error
    const cached = await getCachedDiningSpots();
    if (cached && cached.length > 0) {
      logger.log("[Search] Returning cached search after error");
      let results = cached;
      if (searchQuery) {
        const queryText = searchQuery.toLowerCase();
        results = results.filter((spot) =>
          spot.name.toLowerCase().includes(queryText),
        );
      }
      return results.slice(0, limit);
    }
    return [];
  }

  return data || [];
};

/**
 * Search meals/menu items by budget only
 * Returns menu items that fit within the specified budget, sorted by value and popularity
 *
 * @param budget - Maximum budget amount
 * @param userLocation - User's current location for distance calculation (optional)
 * @param limit - Maximum number of results (default: 50)
 * @param includeServices - Whether to include service items in results (default: false)
 * @param offset - Pagination offset for loading more results (default: 0)
 * @returns Array of SearchResult objects sorted by value score
 */
export const searchByBudget = async (
  budget: number,
  userLocation?: { latitude: number; longitude: number },
  limit: number = 50,
  includeServices: boolean = false,
  _offset: number = 0,
): Promise<SearchResult[]> => {
  const results: SearchResult[] = [];

  try {
    // Get menu items within budget - apply server limit to prevent unbounded queries
    const { data: menuItems, error: menuError } = await supabase
      .from("menu_items")
      .select(
        `
                id,
                name,
                description,
                price,
                calories,
                is_popular,
                menu_sections!inner (
                    dining_spot_id,
                    dining_spots!inner (
                        id,
                        name,
                        latitude,
                        longitude,
                        average_rating,
                        food_category
                    )
                )
            `,
      )
      .eq("is_available", true)
      .lte("price", budget)
      .order("price", { ascending: true })
      .limit(limit * 2); // Fetch 2x limit to account for client-side scoring/filtering

    if (menuError) {
      logger.error("[SearchByBudget] Error fetching menu items:", menuError);
      return [];
    }

    if (!menuItems) return [];

    for (const item of menuItems as unknown as MenuItemWithSection[]) {
      const section = item.menu_sections;
      const restaurant = section?.dining_spots;
      if (!restaurant) continue;

      let relevanceScore = 0;
      const matchReasons: string[] = [];
      let distance: number | undefined;
      let distanceText: string | undefined;

      if (userLocation) {
        distance = calculateDistance(
          userLocation.latitude,
          userLocation.longitude,
          restaurant.latitude,
          restaurant.longitude,
        );

        distanceText =
          distance < 1
            ? `${Math.round(distance * 1000)}m away`
            : `${distance.toFixed(1)}km away`;

        if (distance < 1) {
          relevanceScore += 25;
        } else if (distance < 3) {
          relevanceScore += 15;
        } else if (distance < 5) {
          relevanceScore += 10;
        }
      }

      // Value score - meals that use less of the budget get higher scores
      const priceRatio = item.price / budget;
      if (priceRatio <= 0.3) {
        relevanceScore += 30;
      } else if (priceRatio <= 0.5) {
        relevanceScore += 20;
      } else if (priceRatio <= 0.7) {
        relevanceScore += 10;
      } else {
        relevanceScore += 5;
      }

      // Popular boost
      if (item.is_popular) {
        relevanceScore += 15;
      }

      // Rating boost from restaurant
      if (restaurant.average_rating) {
        relevanceScore += restaurant.average_rating * 3;
      }

      // Calories info bonus
      if (item.calories) {
        relevanceScore += 5;
      }

      results.push({
        type: "menu_item",
        relevanceScore,
        distance,
        distanceText,
        menuItem: {
          id: item.id,
          name: item.name,
          description: item.description,
          price: item.price,
          calories: item.calories,
          is_popular: item.is_popular,
          restaurantName: restaurant.name,
          restaurantId: restaurant.id,
          matchReason: matchReasons.join(" • "),
        },
      });
    }

    // Only get campus service items if includeServices is true
    if (includeServices) {
      const { data: serviceItems, error: serviceError } = await supabase
        .from("service_items")
        .select(
          `
          id,
          name,
          description,
          price,
          category,
          campus_service_id,
          campus_services!inner (
            id,
            name,
            latitude,
            longitude,
            average_rating,
            service_category,
            has_items
          )
        `,
        )
        .eq("is_available", true)
        .lte("price", budget)
        .eq("campus_services.has_items", true)
        .order("price", { ascending: true });

      if (serviceError) {
        logger.error(
          "[SearchByBudget] Error fetching service items:",
          serviceError,
        );
      }

      if (serviceItems) {
        for (const item of serviceItems as unknown as ServiceItemQueryResult[]) {
          const spot = item.campus_services;
          if (!spot) continue;

          let relevanceScore = 0;
          const matchReasons: string[] = [];
          let distance: number | undefined;
          let distanceText: string | undefined;

          if (userLocation) {
            distance = calculateDistance(
              userLocation.latitude,
              userLocation.longitude,
              spot.latitude,
              spot.longitude,
            );

            distanceText =
              distance < 1
                ? `${Math.round(distance * 1000)}m away`
                : `${distance.toFixed(1)}km away`;

            if (distance < 1) {
              relevanceScore += 25;
            } else if (distance < 3) {
              relevanceScore += 15;
            } else if (distance < 5) {
              relevanceScore += 10;
            }
          }

          // Value score - cheaper services get higher scores
          const itemPrice = typeof item.price === "number" ? item.price : 0;
          const priceRatio = itemPrice / budget;
          if (priceRatio <= 0.3) {
            relevanceScore += 30;
          } else if (priceRatio <= 0.5) {
            relevanceScore += 20;
          } else if (priceRatio <= 0.7) {
            relevanceScore += 10;
          } else {
            relevanceScore += 5;
          }
          matchReasons.push("Within budget");

          // Rating boost from spot
          if (spot.average_rating) {
            relevanceScore += spot.average_rating * 3;
          }

          results.push({
            type: "service_item",
            relevanceScore,
            distance,
            distanceText,
            serviceItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price ?? null,
              category: item.category ?? null,
              spotName: spot.name,
              spotId: spot.id,
              matchReason: matchReasons.join(" • "),
            },
          });
        }
      }
    } // End of includeServices block

    // Sort by relevance score (descending), then by price (ascending for budget searches)
    results.sort((a, b) => {
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      // For same relevance, cheaper items first
      const priceA = a.menuItem?.price ?? a.serviceItem?.price ?? Infinity;
      const priceB = b.menuItem?.price ?? b.serviceItem?.price ?? Infinity;
      return priceA - priceB;
    });

    logger.log("[SearchByBudget] Found menu items within budget:", {
      budget,
      total: results.length,
    });

    return results.slice(0, limit);
  } catch (error) {
    logger.error("[SearchByBudget] Error:", error);
    return [];
  }
};

/**
 * Enhanced smart search including restaurants and menu items with distance and relevance scoring
 *
 * @param query - Search query string
 * @param maxBudget - Maximum budget filter (optional)
 * @param userLocation - User's current location for distance calculation (optional)
 * @param maxDistanceKm - Maximum distance in kilometers (default: 10km)
 * @param limit - Maximum number of results (default: 50)
 * @param includeServices - Whether to include service items in results (default: false)
 * @returns Array of SearchResult objects sorted by relevance and distance
 */
export const searchWithMenuItems = async (
  query: string,
  maxBudget?: number,
  userLocation?: { latitude: number; longitude: number },
  _maxDistanceKm: number = 10,
  limit: number = 50,
  includeServices: boolean = false,
): Promise<SearchResult[]> => {
  const results: SearchResult[] = [];
  const queryLower = query.toLowerCase().trim();

  if (!queryLower) return [];

  try {
    // Limit to 100 results to prevent unbounded queries (client-side filtering happens after)
    let restaurantQuery = supabase
      .from("dining_spots")
      .select("*")
      .or("is_visible.eq.true,is_visible.is.null")
      .limit(100);
    if (maxBudget) {
      restaurantQuery = restaurantQuery.lte("min_price", maxBudget);
    }

    const { data: restaurants, error: restError } = await restaurantQuery;

    if (!restError && restaurants) {
      for (const spot of restaurants) {
        let relevanceScore = 0;
        const matchReasons: string[] = [];
        let distance: number | undefined;
        let distanceText: string | undefined;
        let hasTextMatch = false;

        if (userLocation) {
          distance = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            spot.latitude,
            spot.longitude,
          );

          distanceText =
            distance < 1
              ? `${Math.round(distance * 1000)}m away`
              : `${distance.toFixed(1)}km away`;
        }

        // Name matching (primary relevance)
        const nameLower = spot.name.toLowerCase();
        if (nameLower === queryLower) {
          relevanceScore += 100;
          matchReasons.push("Exact match");
          hasTextMatch = true;
        } else if (nameLower.includes(queryLower)) {
          relevanceScore += 50;
          matchReasons.push("Name match");
          hasTextMatch = true;
        } else if (
          nameLower
            .split(" ")
            .some((word: string) => word.startsWith(queryLower))
        ) {
          relevanceScore += 30;
          matchReasons.push("Name match");
          hasTextMatch = true;
        }

        // Category matching
        if (spot.food_category?.toLowerCase().includes(queryLower)) {
          relevanceScore += 40;
          matchReasons.push(`${spot.food_category} cuisine`);
          hasTextMatch = true;
        }

        // Address matching (only if searching for location-related terms)
        if (spot.address?.toLowerCase().includes(queryLower)) {
          relevanceScore += 15;
          matchReasons.push("Location match");
          hasTextMatch = true;
        }

        // Only apply distance and rating boosts if there's a text match
        if (hasTextMatch) {
          // Distance-based scoring (closer = better)
          if (userLocation && distance !== undefined) {
            if (distance < 1) {
              relevanceScore += 15;
              matchReasons.push("Nearby");
            } else if (distance < 3) {
              relevanceScore += 10;
            } else if (distance < 5) {
              relevanceScore += 5;
            }
          }

          // Rating boost (only for matched restaurants)
          if (spot.average_rating && spot.average_rating >= 4.0) {
            relevanceScore += spot.average_rating * 2;
          }
        }

        // Only include restaurants that actually match the search query
        if (hasTextMatch && relevanceScore >= 15) {
          results.push({
            type: "restaurant",
            relevanceScore,
            distance,
            distanceText,
            restaurant: {
              ...spot,
              matchReason: matchReasons.join(" • "),
            },
          });
        }
      }
    }

    // Search menu items
    let menuQuery = supabase
      .from("menu_items")
      .select(
        `
                id,
                name,
                description,
                price,
                calories,
                is_popular,
                menu_sections!inner (
                    dining_spot_id,
                    dining_spots!inner (
                        id,
                        name,
                        latitude,
                        longitude,
                        average_rating
                    )
                )
            `,
      )
      .eq("is_available", true);

    if (maxBudget) {
      menuQuery = menuQuery.lte("price", maxBudget);
    }

    const { data: menuItems, error: menuError } = await menuQuery;

    if (!menuError && menuItems) {
      for (const item of menuItems as unknown as MenuItemWithSection[]) {
        const section = item.menu_sections;
        const restaurant = section?.dining_spots;
        if (!restaurant) continue;

        let relevanceScore = 0;
        const matchReasons: string[] = [];
        let distance: number | undefined;
        let distanceText: string | undefined;
        let hasTextMatch = false; // Track if there's an actual text match

        // Calculate distance first (for display, not scoring yet)
        if (userLocation) {
          distance = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            restaurant.latitude,
            restaurant.longitude,
          );

          distanceText =
            distance < 1
              ? `${Math.round(distance * 1000)}m away`
              : `${distance.toFixed(1)}km away`;
        }

        // Name matching (primary relevance)
        const nameLower = item.name.toLowerCase();
        if (nameLower === queryLower) {
          relevanceScore += 80;
          matchReasons.push("Exact dish match");
          hasTextMatch = true;
        } else if (nameLower.includes(queryLower)) {
          relevanceScore += 40;
          matchReasons.push("Dish match");
          hasTextMatch = true;
        } else if (
          nameLower
            .split(" ")
            .some((word: string) => word.startsWith(queryLower))
        ) {
          relevanceScore += 25;
          matchReasons.push("Dish match");
          hasTextMatch = true;
        }

        // Description matching
        if (item.description?.toLowerCase().includes(queryLower)) {
          relevanceScore += 15;
          matchReasons.push("In description");
          hasTextMatch = true;
        }

        // Only apply boosts if there's a text match
        if (hasTextMatch) {
          // Distance-based scoring for menu items
          if (userLocation && distance !== undefined) {
            if (distance < 1) {
              relevanceScore += 10;
              matchReasons.push("Nearby");
            } else if (distance < 3) {
              relevanceScore += 5;
            }
          }

          // Popular boost (only for matched items)
          if (item.is_popular) {
            relevanceScore += 8;
          }

          // Value boost (only for matched items)
          if (maxBudget && item.price) {
            const priceRatio = item.price / maxBudget;
            if (priceRatio < 0.5) {
              relevanceScore += 10;
            }
          }
        }

        // Only include menu items that actually match the search query
        if (hasTextMatch && relevanceScore >= 15) {
          results.push({
            type: "menu_item",
            relevanceScore,
            distance,
            distanceText,
            menuItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              calories: item.calories,
              is_popular: item.is_popular,
              restaurantName: restaurant.name,
              restaurantId: restaurant.id,
              matchReason: matchReasons.join(" • "),
            },
          });
        }
      }
    }

    // Search campus service items (only if includeServices is true)
    if (includeServices) {
      const { data: serviceItems, error: serviceError } = await supabase
        .from("service_items")
        .select(
          `
          id,
          name,
          description,
          price,
          category,
          campus_service_id,
          campus_services!inner (
            id,
            name,
            latitude,
            longitude,
            average_rating,
            service_category,
            has_items
          )
        `,
        )
        .eq("is_available", true)
        .eq("campus_services.has_items", true);

      if (!serviceError && serviceItems) {
        for (const item of serviceItems as unknown as ServiceItemQueryResult[]) {
          const spot = item.campus_services;
          if (!spot) continue;

          // Budget filter (keep items with null price, or within budget)
          if (
            typeof maxBudget === "number" &&
            maxBudget > 0 &&
            typeof item.price === "number" &&
            item.price > maxBudget
          ) {
            continue;
          }

          let relevanceScore = 0;
          const matchReasons: string[] = [];
          let distance: number | undefined;
          let distanceText: string | undefined;
          let hasTextMatch = false;

          if (userLocation) {
            distance = calculateDistance(
              userLocation.latitude,
              userLocation.longitude,
              spot.latitude,
              spot.longitude,
            );

            distanceText =
              distance < 1
                ? `${Math.round(distance * 1000)}m away`
                : `${distance.toFixed(1)}km away`;
          }

          const nameLower = String(item.name || "").toLowerCase();
          if (nameLower === queryLower) {
            relevanceScore += 80;
            matchReasons.push("Exact service match");
            hasTextMatch = true;
          } else if (nameLower.includes(queryLower)) {
            relevanceScore += 40;
            matchReasons.push("Service match");
            hasTextMatch = true;
          } else if (
            nameLower
              .split(" ")
              .some((word: string) => word.startsWith(queryLower))
          ) {
            relevanceScore += 25;
            matchReasons.push("Service match");
            hasTextMatch = true;
          }

          if (
            String(item.category || "")
              .toLowerCase()
              .includes(queryLower)
          ) {
            relevanceScore += 20;
            matchReasons.push(`${item.category} section`);
            hasTextMatch = true;
          }

          if (
            String(item.description || "")
              .toLowerCase()
              .includes(queryLower)
          ) {
            relevanceScore += 15;
            matchReasons.push("In description");
            hasTextMatch = true;
          }

          if (hasTextMatch) {
            if (userLocation && distance !== undefined) {
              if (distance < 1) {
                relevanceScore += 10;
                matchReasons.push("Nearby");
              } else if (distance < 3) {
                relevanceScore += 5;
              }
            }

            if (spot.average_rating && spot.average_rating >= 4.0) {
              relevanceScore += spot.average_rating * 2;
            }
          }

          if (hasTextMatch && relevanceScore >= 15) {
            results.push({
              type: "service_item",
              relevanceScore,
              distance,
              distanceText,
              serviceItem: {
                id: item.id,
                name: item.name,
                description: item.description ?? null,
                price: item.price ?? null,
                category: item.category ?? null,
                spotName: spot.name,
                spotId: spot.id,
                matchReason: matchReasons.join(" • "),
              },
            });
          }
        }
      }
    } // End of includeServices block

    // Sort by relevance score (descending), then by distance (ascending)
    results.sort((a, b) => {
      if (b.relevanceScore !== a.relevanceScore) {
        return b.relevanceScore - a.relevanceScore;
      }
      if (userLocation) {
        return (a.distance || Infinity) - (b.distance || Infinity);
      }
      return 0;
    });

    logger.log("[Search] Found results:", {
      total: results.length,
      restaurants: results.filter((r) => r.type === "restaurant").length,
      menuItems: results.filter((r) => r.type === "menu_item").length,
      serviceItems: results.filter((r) => r.type === "service_item").length,
    });

    return results.slice(0, limit);
  } catch (error) {
    logger.error("[Search] Error in searchWithMenuItems:", error);
    return [];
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
    const cached = await getCachedDiningSpots();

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
    const allSpots = await getDiningSpots(undefined, "none", userLocation);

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
    const cached = await getCachedDiningSpots();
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
    const freshSpots = await getDiningSpots(undefined, "none", userLocation);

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
  try {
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

    logger.log("[CampusServices] Fetched campus services:", data?.length ?? 0);
    return data || [];
  } catch (error) {
    logger.error("[CampusServices] Error in getCampusServicesForMap:", error);
    return [];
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
    const cached = await getCachedRecommendations();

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
    const cached = await getCachedRecommendations();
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
    const cachedSpots = await getCachedDiningSpots();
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
): Promise<DiningSpot[]> => {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    logger.log(
      "[RestaurantService] getOwnedRestaurants called, ownerOnly:",
      ownerOnly,
      "user:",
      user?.id,
    );

    if (!user) {
      logger.warn("[RestaurantService] No authenticated user");
      return [];
    }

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

        return (data as DiningSpot[]) || [];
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

    return (data as DiningSpot[]) || [];
  } catch (error) {
    logger.error("[RestaurantService] Error in getOwnedRestaurants:", error);
    return [];
  }
};

/**
 * Update a dining spot's information
 * Only the owner can update their restaurant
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

    // Verify ownership
    const { data: restaurant } = await supabase
      .from("dining_spots")
      .select("owner_id")
      .eq("id", restaurantId)
      .maybeSingle();

    if (!restaurant || restaurant.owner_id !== user.id) {
      return {
        success: false,
        error: "You do not have permission to edit this restaurant",
      };
    }

    const { error } = await supabase
      .from("dining_spots")
      .update(updates)
      .eq("id", restaurantId);

    if (error) {
      logger.error("[RestaurantService] Error updating dining spot:", error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    logger.error("[RestaurantService] Error in updateDiningSpot:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
};
