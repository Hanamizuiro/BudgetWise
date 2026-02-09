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
  offset: number = 0,
  layerMode: "food" | "services" | "both" = "food",
): Promise<SearchResult[]> => {
  const includeDining = layerMode === "food" || layerMode === "both";
  const includeServices = layerMode === "services" || layerMode === "both";

  try {
    // 1. Search for Spots (Dining and/or Campus Services)
    let spots: any[] = [];
    
    if (includeDining) {
      const { data: diningSpots, error } = await supabase
        .from("dining_spots")
        .select("*")
        .or(`name.ilike.%${query}%,description.ilike.%${query}%,food_category.ilike.%${query}%`)
        .range(offset, offset + limit - 1);
      
      if (error) logger.error("[Search] Dining spots error:", error);
      if (diningSpots) {
        spots = [...spots, ...diningSpots.map(s => ({ ...s, spot_type: 'dining' }))];
      }
    }

    if (includeServices) {
      const { data: serviceSpots, error } = await supabase
        .from("campus_services")
        .select("*")
        .or(`name.ilike.%${query}%,description.ilike.%${query}%,service_category.ilike.%${query}%`)
        .range(offset, offset + limit - 1);
      
      if (error) logger.error("[Search] Service spots error:", error);
      if (serviceSpots) {
        spots = [...spots, ...serviceSpots.map(s => ({ ...s, spot_type: 'campus_service' }))];
      }
    }

    // 2. Search for Items (Menu and/or Service Items)
    let itemsResults: any[] = [];
    
    if (includeDining) {
      let menuQuery = supabase
        .from("menu_items")
        .select("id, name, description, price, calories, is_popular, dining_spot_id, dining_spots(id, name, latitude, longitude, average_rating, food_category, price_range_text, image_url, logo_image)")
        .or(`name.ilike.%${query}%,description.ilike.%${query}%`)
        .range(offset, offset + limit - 1);

      if (maxBudget !== undefined) menuQuery = menuQuery.lte("price", maxBudget);

      const { data, error } = await menuQuery;
      if (error) logger.error("[Search] Menu search error:", error);
      if (data) {
        itemsResults = [...itemsResults, ...data.map(i => ({ ...i, item_type: 'menu' }))];
      }
    }

    if (includeServices) {
      const { data, error } = await supabase
        .from("service_items")
        .select("id, name, description, price, category, campus_service_id, campus_services(id, name, latitude, longitude, average_rating, service_category, image_url, logo_image)")
        .or(`name.ilike.%${query}%,description.ilike.%${query}%,category.ilike.%${query}%`)
        .range(offset, offset + limit - 1);
      
      if (error) logger.error("[Search] Service items error:", error);
      if (data) {
        itemsResults = [...itemsResults, ...data.map(i => ({ ...i, item_type: 'service' }))];
      }
    }

    const results: SearchResult[] = [];
    const queryLower = query.toLowerCase();

    // Add spot results
    if (spots) {
      for (const spot of spots) {
        let score = 0.5;
        const nameLower = spot.name.toLowerCase();

        if (nameLower === queryLower) score = 2.0;
        else if (nameLower.startsWith(queryLower)) score = 1.5;
        else if (nameLower.includes(queryLower)) score = 1.0;

        results.push({
          type: spot.spot_type === "campus_service" ? "service_item" : "restaurant",
          relevanceScore: score,
          restaurant: { 
            ...spot, 
            matchReason: score >= 1.0 ? "Name match" : "Description match" 
          } as any,
        });
      }
    }

    // Add item results (menu or service items)
    if (itemsResults) {
      for (const item of itemsResults) {
        const isService = item.item_type === 'service';
        const spot = isService ? item.campus_services : item.dining_spots;
        let score = isService ? 0.45 : 0.4;
        const nameLower = item.name.toLowerCase();

        if (nameLower === queryLower) score = 1.8;
        else if (nameLower.startsWith(queryLower)) score = 1.4;
        else if (nameLower.includes(queryLower)) score = 0.9;

        if (isService) {
          results.push({
            type: "service_item",
            relevanceScore: score,
            serviceItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              category: item.category,
              spotName: spot?.name || "",
              spotId: item.campus_service_id,
              matchReason: score >= 0.9 ? "Service name match" : "Service description match",
            },
            restaurant: spot ? { 
              ...spot, 
              spot_type: "campus_service", 
              matchReason: "Has matching service" 
            } as any : undefined,
          });
        } else {
          results.push({
            type: "menu_item",
            relevanceScore: score,
            menuItem: {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              calories: item.calories,
              is_popular: item.is_popular,
              restaurantName: spot?.name || "",
              restaurantId: item.dining_spot_id,
              matchReason: score >= 0.9 ? "Menu item name match" : "Menu item description match",
            },
            restaurant: spot ? { 
              ...spot, 
              spot_type: "dining", 
              matchReason: "Has matching menu item" 
            } as any : undefined,
          });
        }
      }
    }

    // Sort by relevance then distance
    results.sort((a: SearchResult, b: SearchResult) => b.relevanceScore - a.relevanceScore);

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
