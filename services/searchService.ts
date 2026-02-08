import { DiningSpot, SearchResult, ServiceItemQueryResult } from "@/types";
import { logger } from "@/utils/logger";
import { supabase } from "./supabase";
import { isOnline } from "./networkDetector";
import { getCachedDiningSpots } from "./offlineCache";
import { calculateDistance } from "./geoService";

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
        filtered = filtered.filter((spot) => (spot.max_price || 0) <= maxPriceRange);
      }

      if (minRating !== undefined) {
        filtered = filtered.filter((spot) => (spot.average_rating || 0) >= minRating);
      }

      return filtered.slice(0, limit);
    }

    // Online search using Supabase
    let query = supabase.from("dining_spots").select("*");

    if (searchQuery) {
      query = query.or(`name.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%,food_category.ilike.%${searchQuery}%`);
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

      results.sort((a, b) => (a.distance || 999) - (b.distance || 999));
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
  includeServices: boolean = false,
): Promise<SearchResult[]> => {
  try {
    const { data, error } = await supabase.rpc("search_v3", {
      search_query: query,
      max_budget: maxBudget,
      limit_count: limit,
      include_services: includeServices,
    });

    if (error) {
      logger.error("[Search] Smart search error:", error);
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
    }

    return results;
  } catch (error) {
    logger.error("[Search] Smart search failed:", error);
    return [];
  }
};
