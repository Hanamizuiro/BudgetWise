/**
 * Offline Search Service
 *
 * Provides search functionality for cached data when offline
 * Features:
 * - Search dining spots by name, category, description
 * - Filter by price range, rating, etc.
 * - Fuzzy matching for typo tolerance
 * - Recently viewed items priority
 */

import { logger } from "@/utils/logger";
import { getCachedDiningSpots, getCachedFavorites } from "./offlineCache";
import { DiningSpot } from "./restaurantService";

export interface OfflineSearchFilters {
  query?: string;
  maxPrice?: number;
  minRating?: number;
  category?: string;
  isOpenNow?: boolean;
  favoritesOnly?: boolean;
}

export interface OfflineSearchResult {
  spots: DiningSpot[];
  totalCount: number;
  fromCache: boolean;
  searchTime: number;
}

/**
 * Calculate fuzzy match score between query and target
 * Higher score = better match
 */
function fuzzyMatch(query: string, target: string): number {
  const queryLower = query.toLowerCase();
  const targetLower = target.toLowerCase();

  // Exact match
  if (targetLower === queryLower) return 100;

  // Starts with query
  if (targetLower.startsWith(queryLower)) return 90;

  // Contains query
  if (targetLower.includes(queryLower)) return 70;

  // Check each word
  const queryWords = queryLower.split(/\s+/);
  const targetWords = targetLower.split(/\s+/);

  let wordMatches = 0;
  for (const qWord of queryWords) {
    for (const tWord of targetWords) {
      if (tWord.includes(qWord) || qWord.includes(tWord)) {
        wordMatches++;
        break;
      }
    }
  }

  if (wordMatches > 0) {
    return 50 + (wordMatches / queryWords.length) * 30;
  }

  // Check for character-level similarity (typo tolerance)
  let matchCount = 0;
  let queryIdx = 0;
  for (const char of targetLower) {
    if (queryIdx < queryLower.length && char === queryLower[queryIdx]) {
      matchCount++;
      queryIdx++;
    }
  }

  const similarity = (matchCount / queryLower.length) * 100;
  if (similarity >= 60) {
    return 30 + similarity * 0.3;
  }

  return 0;
}

/**
 * Check if a spot is currently open (approximate)
 */
function isSpotOpen(spot: DiningSpot): boolean {
  if (!spot.hours) return true; // Assume open if no hours data

  try {
    const now = new Date();
    const dayOfWeek = now.toLocaleDateString("en-US", { weekday: "long" });
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTime = currentHour * 60 + currentMinute;

    // Try to parse hours (various formats)
    const hours = spot.hours as Record<string, string> | string;

    if (typeof hours === "string") {
      // Simple string format: "8:00 AM - 10:00 PM"
      const match = hours.match(
        /(\d+):(\d+)\s*(AM|PM)?\s*-\s*(\d+):(\d+)\s*(AM|PM)?/i,
      );
      if (match) {
        let openHour = parseInt(match[1]);
        const openMinute = parseInt(match[2]);
        let closeHour = parseInt(match[4]);
        const closeMinute = parseInt(match[5]);

        if (match[3]?.toUpperCase() === "PM" && openHour !== 12) openHour += 12;
        if (match[6]?.toUpperCase() === "PM" && closeHour !== 12)
          closeHour += 12;

        const openTime = openHour * 60 + openMinute;
        const closeTime = closeHour * 60 + closeMinute;

        return currentTime >= openTime && currentTime <= closeTime;
      }
    } else if (typeof hours === "object") {
      // Object format: { "Monday": "8:00 AM - 10:00 PM", ... }
      const todayHours = hours[dayOfWeek];
      if (todayHours) {
        const match = todayHours.match(
          /(\d+):(\d+)\s*(AM|PM)?\s*-\s*(\d+):(\d+)\s*(AM|PM)?/i,
        );
        if (match) {
          let openHour = parseInt(match[1]);
          const openMinute = parseInt(match[2]);
          let closeHour = parseInt(match[4]);
          const closeMinute = parseInt(match[5]);

          if (match[3]?.toUpperCase() === "PM" && openHour !== 12)
            openHour += 12;
          if (match[6]?.toUpperCase() === "PM" && closeHour !== 12)
            closeHour += 12;

          const openTime = openHour * 60 + openMinute;
          const closeTime = closeHour * 60 + closeMinute;

          return currentTime >= openTime && currentTime <= closeTime;
        }
      }
    }

    return true; // Default to open if parsing fails
  } catch {
    return true;
  }
}

/**
 * Search cached dining spots with filters
 */
export async function searchOffline(
  filters: OfflineSearchFilters,
  userId?: string,
): Promise<OfflineSearchResult> {
  const startTime = Date.now();

  try {
    // Get cached data
    let spots = await getCachedDiningSpots();

    if (!spots || spots.length === 0) {
      logger.log("[OfflineSearch] No cached spots available");
      return {
        spots: [],
        totalCount: 0,
        fromCache: true,
        searchTime: Date.now() - startTime,
      };
    }

    // Get favorites for user if filtering by favorites
    let favoriteIds: Set<string> = new Set();
    if (filters.favoritesOnly && userId) {
      const favorites = await getCachedFavorites(userId);
      if (favorites) {
        favoriteIds = new Set(
          favorites
            .map((f) => f.dining_spot_id || f.restaurant_id || null)
            .filter((id): id is string => typeof id === "string" && id.length > 0),
        );
      }
    }

    // Apply filters
    let results = spots.filter((spot) => {
      // Favorites filter
      if (filters.favoritesOnly) {
        if (!favoriteIds.has(spot.id)) return false;
      }

      // Price filter
      if (filters.maxPrice !== undefined) {
        const avgPrice = spot.min_price
          ? (spot.min_price + (spot.max_price || spot.min_price)) / 2
          : undefined;
        if (avgPrice && avgPrice > filters.maxPrice) return false;
      }

      // Rating filter
      if (filters.minRating !== undefined) {
        if (!spot.average_rating || spot.average_rating < filters.minRating) {
          return false;
        }
      }

      // Category filter
      if (filters.category) {
        if (
          !spot.food_category
            ?.toLowerCase()
            .includes(filters.category.toLowerCase())
        ) {
          return false;
        }
      }

      // Open now filter
      if (filters.isOpenNow) {
        if (!isSpotOpen(spot)) return false;
      }

      return true;
    });

    // Text search with scoring
    if (filters.query && filters.query.trim().length > 0) {
      const query = filters.query.trim();

      const scoredResults = results
        .map((spot) => {
          // Calculate match scores for different fields
          const nameScore = spot.name ? fuzzyMatch(query, spot.name) * 1.5 : 0;
          const categoryScore = spot.food_category
            ? fuzzyMatch(query, spot.food_category)
            : 0;
          const descriptionScore = spot.description
            ? fuzzyMatch(query, spot.description) * 0.5
            : 0;
          const addressScore = spot.address
            ? fuzzyMatch(query, spot.address) * 0.3
            : 0;

          const totalScore = Math.max(
            nameScore,
            categoryScore,
            descriptionScore,
            addressScore,
          );

          return { spot, score: totalScore };
        })
        .filter((item) => item.score > 30) // Minimum relevance threshold
        .sort((a, b) => b.score - a.score);

      results = scoredResults.map((item) => item.spot);
    }

    // Sort by rating if no search query
    if (!filters.query) {
      results.sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0));
    }

    const searchTime = Date.now() - startTime;
    logger.log(
      `[OfflineSearch] Found ${results.length} results in ${searchTime}ms`,
    );

    return {
      spots: results,
      totalCount: results.length,
      fromCache: true,
      searchTime,
    };
  } catch (error) {
    logger.error("[OfflineSearch] Error:", error);
    return {
      spots: [],
      totalCount: 0,
      fromCache: true,
      searchTime: Date.now() - startTime,
    };
  }
}

/**
 * Get favorites with offline support
 * Always returns cached data when offline
 */
export async function getFavoritesOffline(
  userId: string,
): Promise<DiningSpot[]> {
  try {
    const cached = await getCachedFavorites(userId);
    if (!cached) return [];

    interface CachedFavoriteWithSpot {
      dining_spots: DiningSpot | null;
      [key: string]: unknown;
    }

    // Extract dining_spots from favorites
    return (cached as CachedFavoriteWithSpot[])
      .map((fav) => fav.dining_spots)
      .filter((spot): spot is DiningSpot => spot !== null);
  } catch (error) {
    logger.error("[OfflineSearch] Error getting favorites:", error);
    return [];
  }
}

/**
 * Quick search suggestions based on cached data
 */
export async function getOfflineSearchSuggestions(
  query: string,
  limit: number = 5,
): Promise<string[]> {
  if (!query || query.length < 2) return [];

  try {
    const spots = await getCachedDiningSpots();
    if (!spots) return [];

    const queryLower = query.toLowerCase();
    const suggestions = new Set<string>();

    // Get matching names
    for (const spot of spots) {
      if (suggestions.size >= limit) break;

      if (spot.name?.toLowerCase().includes(queryLower)) {
        suggestions.add(spot.name);
      }
    }

    // Get matching categories
    for (const spot of spots) {
      if (suggestions.size >= limit) break;

      if (spot.food_category?.toLowerCase().includes(queryLower)) {
        suggestions.add(spot.food_category);
      }
    }

    return Array.from(suggestions).slice(0, limit);
  } catch (error) {
    logger.error("[OfflineSearch] Error getting suggestions:", error);
    return [];
  }
}
