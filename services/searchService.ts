import { DiningSpot, SearchResult } from "@/types";
import { logger } from "@/utils/logger";
import { calculateDistance } from "./geoService";
import { isOnline } from "./networkDetector";
import { getCachedDiningSpots } from "./offlineCache";
import { supabase } from "./supabase";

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
  try {
    // If offline, use cached data
    if (!isOnline()) {
      const cached = await getCachedDiningSpots();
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
  _offset: number = 0,
): Promise<SearchResult[]> => {
  try {
    const { data, error } = await supabase.rpc("search_items_by_budget", {
      max_budget: budget,
      limit_count: limit,
      include_services: includeServices,
    });

    if (error) {
      logger.error("[Search] Budget search error:", error);
      return [];
    }

    let results = (data as SearchResult[]) || [];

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
          const diffA = Math.abs((a.menuItem.price || 0) - budget);
          const diffB = Math.abs((b.menuItem.price || 0) - budget);
          
          // If price difference is significant (> 1 peso), sort by price proximity
          if (Math.abs(diffA - diffB) > 1) {
            return diffA - diffB;
          }
        }

        // Priority 2: Distance
        return (a.distance || 999) - (b.distance || 999);
      });
    }

    return results;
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
  _offset: number = 0,
  _activeLayerMode: "food" | "services" | "both" = "food",
): Promise<SearchResult[]> => {
  try {
    // Query dining spots directly (the search_dining_spots RPC was removed
    // because it referenced the dropped price_range column).
    let spotsQuery = supabase
      .from("dining_spots")
      .select("*")
      .or(
        `name.ilike.%${query}%,description.ilike.%${query}%,food_category.ilike.%${query}%`,
      )
      .limit(limit);

    const { data: spots, error: spotsError } = await spotsQuery;

    if (spotsError) {
      logger.error("[Search] Spots search error:", spotsError);
    }

    // Also search menu items
    let menuQuery = supabase
      .from("menu_items")
      .select(
        "id, name, description, price, calories, is_popular, dining_spot_id, dining_spots(id, name, latitude, longitude, average_rating, food_category, price_range_text, image_url, logo_image)",
      )
      .or(`name.ilike.%${query}%,description.ilike.%${query}%`)
      .limit(limit);

    if (maxBudget !== undefined) {
      menuQuery = menuQuery.lte("price", maxBudget);
    }

    const { data: menuItems, error: menuError } = await menuQuery;

    if (menuError) {
      logger.error("[Search] Menu search error:", menuError);
    }

    const results: SearchResult[] = [];

    // Add spot results
    if (spots) {
      for (const spot of spots) {
        results.push({
          type: "restaurant",
          relevanceScore: 1,
          restaurant: { ...spot, matchReason: "Name/description match" },
        });
      }
    }

    // Add menu item results
    if (menuItems) {
      for (const item of menuItems as any[]) {
        const restaurant = item.dining_spots as any;
        results.push({
          type: "menu_item",
          relevanceScore: 0.8,
          menuItem: {
            id: item.id,
            name: item.name,
            description: item.description,
            price: item.price,
            calories: item.calories,
            is_popular: item.is_popular,
            restaurantName: restaurant?.name || "",
            restaurantId: item.dining_spot_id,
            matchReason: "Menu item match",
          },
          restaurant: restaurant
            ? { ...restaurant, matchReason: "Has matching menu item" }
            : undefined,
        });
      }
    }

    // Sort by relevance then distance
    if (userLocation) {
      for (const result of results) {
        if (result.restaurant) {
          result.distance = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            result.restaurant.latitude,
            result.restaurant.longitude,
          );
        }
      }
    }

    return results;
  } catch (error) {
    logger.error("[Search] Smart search failed:", error);
    return [];
  }
};
