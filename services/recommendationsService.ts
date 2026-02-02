/**
 * Recommendations Service
 *
 * Provides personalized food recommendations based on:
 * - User search history
 * - Popular spots near user
 * - Trending this week
 * - Category preferences
 */

import { logger } from "@/utils/logger";
import { getDistance } from "geolib";
import { isOnline } from "./networkDetector";
import { DiningSpot } from "./restaurantService";
import { supabase } from "./supabase";

// ============================================================================
// Types
// ============================================================================

export interface Recommendation {
  spot: DiningSpot;
  reason: string;
  score: number;
  category: "for_you" | "popular_nearby" | "trending" | "based_on_history";
}

export interface RecommendationSection {
  title: string;
  subtitle: string;
  icon: string;
  recommendations: Recommendation[];
}

// PopularSpotData interface reserved for future analytics integration

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Calculate recommendation score based on multiple factors
 */
function calculateScore(
  spot: DiningSpot,
  factors: {
    distanceKm?: number;
    historyMatch?: boolean;
    popularity?: number;
    recentActivity?: number;
  },
): number {
  let score = 50; // Base score

  // Rating boost (0-25 points)
  if (spot.average_rating) {
    score += spot.average_rating * 5;
  }

  // Distance penalty (closer is better, up to -30 points)
  if (factors.distanceKm !== undefined) {
    if (factors.distanceKm <= 0.5) score += 20;
    else if (factors.distanceKm <= 1) score += 10;
    else if (factors.distanceKm <= 2) score += 0;
    else score -= Math.min(30, factors.distanceKm * 5);
  }

  // History match boost (+25 points)
  if (factors.historyMatch) {
    score += 25;
  }

  // Popularity boost (0-20 points)
  if (factors.popularity) {
    score += Math.min(20, factors.popularity / 5);
  }

  // Recent activity boost (0-15 points)
  if (factors.recentActivity) {
    score += Math.min(15, factors.recentActivity * 3);
  }

  // Review count boost (0-10 points)
  if (spot.total_reviews) {
    score += Math.min(10, spot.total_reviews / 2);
  }

  return Math.round(score);
}

/**
 * Extract keywords from search history
 */
function extractKeywords(searchHistory: string[]): string[] {
  const keywords: string[] = [];

  for (const query of searchHistory) {
    // Remove budget numbers
    const cleanQuery = query
      .replace(/[₱]?\d+/g, "")
      .trim()
      .toLowerCase();
    if (cleanQuery.length >= 2) {
      keywords.push(cleanQuery);
    }
  }

  return [...new Set(keywords)];
}

/**
 * Check if a spot matches search keywords
 */
function matchesKeywords(spot: DiningSpot, keywords: string[]): boolean {
  const spotText = [spot.name, spot.food_category, spot.description]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return keywords.some((keyword) => spotText.includes(keyword));
}

// ============================================================================
// Main Functions
// ============================================================================

/**
 * Get personalized "For You" recommendations based on search history
 */
export async function getForYouRecommendations(
  allSpots: DiningSpot[],
  searchHistory: string[],
  userLocation?: { latitude: number; longitude: number },
  limit: number = 10,
): Promise<Recommendation[]> {
  try {
    const keywords = extractKeywords(searchHistory);

    if (keywords.length === 0) {
      // No history - return top rated spots instead
      return allSpots
        .filter((spot) => spot.average_rating && spot.average_rating >= 4.0)
        .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0))
        .slice(0, limit)
        .map((spot) => ({
          spot,
          reason: "Top rated in your area",
          score: calculateScore(spot, {}),
          category: "for_you" as const,
        }));
    }

    // Find spots that match search history keywords
    const matchedSpots = allSpots.filter((spot) =>
      matchesKeywords(spot, keywords),
    );

    // Score and sort
    const recommendations = matchedSpots.map((spot) => {
      const distanceKm = userLocation
        ? getDistance(userLocation, {
            latitude: spot.latitude,
            longitude: spot.longitude,
          }) / 1000
        : undefined;

      return {
        spot,
        reason: `Based on "${keywords[0]}" searches`,
        score: calculateScore(spot, { distanceKm, historyMatch: true }),
        category: "for_you" as const,
      };
    });

    return recommendations.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (error) {
    logger.error("[Recommendations] Error getting for you:", error);
    return [];
  }
}

/**
 * Get popular spots near user location
 */
export async function getPopularNearby(
  allSpots: DiningSpot[],
  userLocation: { latitude: number; longitude: number },
  radiusKm: number = 2,
  limit: number = 10,
): Promise<Recommendation[]> {
  try {
    // Filter spots within radius
    const nearbySpots = allSpots.filter((spot) => {
      const distanceKm =
        getDistance(userLocation, {
          latitude: spot.latitude,
          longitude: spot.longitude,
        }) / 1000;
      return distanceKm <= radiusKm;
    });

    // Try to get popularity data from database
    let popularityData: Record<string, number> = {};

    if (isOnline()) {
      const { data } = await supabase
        .from("reviews")
        .select("restaurant_id")
        .gte(
          "created_at",
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        );

      if (data) {
        // Count reviews per restaurant in last 30 days
        data.forEach((review) => {
          popularityData[review.restaurant_id] =
            (popularityData[review.restaurant_id] || 0) + 1;
        });
      }
    }

    // Score spots
    const recommendations = nearbySpots.map((spot) => {
      const distanceKm =
        getDistance(userLocation, {
          latitude: spot.latitude,
          longitude: spot.longitude,
        }) / 1000;

      const popularity = popularityData[spot.id] || 0;
      const distanceText =
        distanceKm < 1
          ? `${Math.round(distanceKm * 1000)}m away`
          : `${distanceKm.toFixed(1)}km away`;

      return {
        spot,
        reason: `${distanceText} • ${spot.total_reviews || 0} reviews`,
        score: calculateScore(spot, { distanceKm, popularity }),
        category: "popular_nearby" as const,
      };
    });

    return recommendations.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (error) {
    logger.error("[Recommendations] Error getting popular nearby:", error);
    return [];
  }
}

/**
 * Get trending spots this week (based on recent reviews/activity)
 */
export async function getTrendingThisWeek(
  allSpots: DiningSpot[],
  limit: number = 10,
): Promise<Recommendation[]> {
  try {
    if (!isOnline()) {
      // Offline fallback - return highly rated spots
      return allSpots
        .filter((spot) => spot.average_rating && spot.average_rating >= 4.0)
        .sort((a, b) => (b.total_reviews || 0) - (a.total_reviews || 0))
        .slice(0, limit)
        .map((spot) => ({
          spot,
          reason: `${spot.total_reviews || 0} reviews • ★${spot.average_rating?.toFixed(1)}`,
          score: calculateScore(spot, {}),
          category: "trending" as const,
        }));
    }

    // Get reviews from last 7 days
    const weekAgo = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data: recentReviews, error } = await supabase
      .from("reviews")
      .select("restaurant_id, rating")
      .gte("created_at", weekAgo);

    if (error) {
      throw error;
    }

    // Count activity per restaurant
    const activityMap: Record<string, { count: number; avgRating: number }> =
      {};

    recentReviews?.forEach((review) => {
      if (!activityMap[review.restaurant_id]) {
        activityMap[review.restaurant_id] = { count: 0, avgRating: 0 };
      }
      activityMap[review.restaurant_id].count++;
      activityMap[review.restaurant_id].avgRating =
        (activityMap[review.restaurant_id].avgRating *
          (activityMap[review.restaurant_id].count - 1) +
          review.rating) /
        activityMap[review.restaurant_id].count;
    });

    // Score spots with recent activity
    const trendingSpots = allSpots
      .filter((spot) => activityMap[spot.id]?.count > 0)
      .map((spot) => {
        const activity = activityMap[spot.id];
        return {
          spot,
          reason: `${activity.count} reviews this week • ★${activity.avgRating.toFixed(1)}`,
          score: calculateScore(spot, {
            recentActivity: activity.count,
            popularity: activity.count * 10,
          }),
          category: "trending" as const,
        };
      });

    // If not enough trending, add top rated as fallback
    if (trendingSpots.length < limit) {
      const topRated = allSpots
        .filter(
          (spot) =>
            !activityMap[spot.id] &&
            spot.average_rating &&
            spot.average_rating >= 4.0,
        )
        .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0))
        .slice(0, limit - trendingSpots.length)
        .map((spot) => ({
          spot,
          reason: `★${spot.average_rating?.toFixed(1)} • ${spot.total_reviews || 0} reviews`,
          score: calculateScore(spot, {}),
          category: "trending" as const,
        }));

      trendingSpots.push(...topRated);
    }

    return trendingSpots.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (error) {
    logger.error("[Recommendations] Error getting trending:", error);
    return [];
  }
}

/**
 * Get category-based recommendations
 */
export async function getCategoryRecommendations(
  allSpots: DiningSpot[],
  category: string,
  userLocation?: { latitude: number; longitude: number },
  limit: number = 10,
): Promise<Recommendation[]> {
  try {
    const categoryLower = category.toLowerCase();

    const categorySpots = allSpots.filter((spot) => {
      const spotCategory = spot.food_category?.toLowerCase() || "";
      return (
        spotCategory.includes(categoryLower) ||
        categoryLower.includes(spotCategory)
      );
    });

    const recommendations = categorySpots.map((spot) => {
      const distanceKm = userLocation
        ? getDistance(userLocation, {
            latitude: spot.latitude,
            longitude: spot.longitude,
          }) / 1000
        : undefined;

      return {
        spot,
        reason: `${category} • ★${spot.average_rating?.toFixed(1) || "New"}`,
        score: calculateScore(spot, { distanceKm }),
        category: "based_on_history" as const,
      };
    });

    return recommendations.sort((a, b) => b.score - a.score).slice(0, limit);
  } catch (error) {
    logger.error(
      "[Recommendations] Error getting category recommendations:",
      error,
    );
    return [];
  }
}

/**
 * Get all recommendation sections for the For You page
 */
export async function getAllRecommendationSections(
  allSpots: DiningSpot[],
  searchHistory: string[],
  userLocation?: { latitude: number; longitude: number },
): Promise<RecommendationSection[]> {
  const sections: RecommendationSection[] = [];

  try {
    // For You (based on history)
    const forYou = await getForYouRecommendations(
      allSpots,
      searchHistory,
      userLocation,
      8,
    );
    if (forYou.length > 0) {
      sections.push({
        title: "For You",
        subtitle: "Based on your searches",
        icon: "sparkles",
        recommendations: forYou,
      });
    }

    // Popular Nearby (if location available)
    if (userLocation) {
      const popularNearby = await getPopularNearby(
        allSpots,
        userLocation,
        2,
        8,
      );
      if (popularNearby.length > 0) {
        sections.push({
          title: "Popular Nearby",
          subtitle: "Within 2km of you",
          icon: "location",
          recommendations: popularNearby,
        });
      }
    }

    // Trending This Week
    const trending = await getTrendingThisWeek(allSpots, 8);
    if (trending.length > 0) {
      sections.push({
        title: "Trending This Week",
        subtitle: "Most reviewed recently",
        icon: "trending-up",
        recommendations: trending,
      });
    }

    // Budget-Friendly (if price data exists)
    const budgetFriendly = allSpots
      .filter((spot) => spot.min_price && spot.min_price <= 50)
      .sort((a, b) => (a.min_price || 0) - (b.min_price || 0))
      .slice(0, 8)
      .map((spot) => ({
        spot,
        reason: `From ₱${spot.min_price} • ★${spot.average_rating?.toFixed(1) || "New"}`,
        score: calculateScore(spot, {}),
        category: "for_you" as const,
      }));

    if (budgetFriendly.length > 0) {
      sections.push({
        title: "Budget-Friendly",
        subtitle: "Meals under ₱50",
        icon: "wallet",
        recommendations: budgetFriendly,
      });
    }

    // Top Rated (4.5+ stars)
    const topRated = allSpots
      .filter((spot) => spot.average_rating && spot.average_rating >= 4.5)
      .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0))
      .slice(0, 8)
      .map((spot) => ({
        spot,
        reason: `★${spot.average_rating?.toFixed(1)} • ${spot.total_reviews || 0} reviews`,
        score: calculateScore(spot, {}),
        category: "for_you" as const,
      }));

    if (topRated.length > 0) {
      sections.push({
        title: "Top Rated",
        subtitle: "4.5+ stars",
        icon: "star",
        recommendations: topRated,
      });
    }

    return sections;
  } catch (error) {
    logger.error("[Recommendations] Error getting all sections:", error);
    return [];
  }
}
