import { DiningSpot } from "@/types";
import { logger } from "@/utils/logger";
import { getDistance } from "geolib";
import { isOnline } from "./networkDetector";
import { supabase } from "./supabase";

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
      return getTopReviewedRestaurants(limit);
    }

    if (!data || data.length === 0) {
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
    .select("*")
    .order("average_rating", { ascending: false })
    .order("total_reviews", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error("Error fetching top-rated restaurants:", error);
    return [];
  }

  return (data as DiningSpot[]) || [];
};

/**
 * Get top most reviewed restaurants (sorted by review count)
 */
export const getTopReviewedRestaurants = async (
  limit: number = 10,
): Promise<DiningSpot[]> => {
  const { data, error } = await supabase
    .from("dining_spots")
    .select("*")
    .gt("total_reviews", 0)
    .order("total_reviews", { ascending: false })
    .order("average_rating", { ascending: false })
    .limit(limit);

  if (error) {
    logger.error("Error fetching top-reviewed restaurants:", error);
    return [];
  }

  return (data as DiningSpot[]) || [];
};

export type RecommendationCategory =
  | "for_you"
  | "popular_nearby"
  | "trending"
  | "category"
  | "budget"
  | "top_rated";

export type Recommendation = {
  spot: DiningSpot;
  reason: string;
  score: number;
  category: RecommendationCategory;
};

export type RecommendationSection = {
  title: string;
  subtitle: string;
  icon: string;
  recommendations: Recommendation[];
};

const toNormalizedText = (value: string | null | undefined): string =>
  (value || "").toLowerCase();

const toSortedByScore = (
  recommendations: Recommendation[],
  limit: number,
): Recommendation[] =>
  recommendations.sort((a, b) => b.score - a.score).slice(0, limit);

export const getForYouRecommendations = async (
  spots: DiningSpot[],
  searchHistory: string[] = [],
  userLocation?: { latitude: number; longitude: number },
  limit: number = 8,
): Promise<Recommendation[]> => {
  try {
    if (!spots.length) return [];

    const normalizedHistory = searchHistory
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);

    const withScores = spots.map((spot) => {
      const searchable = `${toNormalizedText(spot.name)} ${toNormalizedText(spot.food_category)} ${toNormalizedText(spot.description)}`;
      const matchCount = normalizedHistory.reduce(
        (count, term) => (searchable.includes(term) ? count + 1 : count),
        0,
      );

      const distanceBoost =
        userLocation
          ? Math.max(
              0,
              20 -
                getDistance(
                  {
                    latitude: userLocation.latitude,
                    longitude: userLocation.longitude,
                  },
                  { latitude: spot.latitude, longitude: spot.longitude },
                ) /
                  100,
            )
          : 0;

      const score =
        (matchCount > 0 ? 80 + matchCount * 15 : 45) +
        (spot.average_rating || 0) * 8 +
        distanceBoost;

      return {
        spot,
        reason:
          matchCount > 0
            ? "Based on what you've searched recently"
            : "Top rated in your area",
        score,
        category: "for_you" as const,
      };
    });

    return toSortedByScore(withScores, limit);
  } catch (error) {
    logger.error("[Recommendations] getForYouRecommendations failed:", error);
    return [];
  }
};

export const getPopularNearby = async (
  spots: DiningSpot[],
  userLocation?: { latitude: number; longitude: number },
  radiusKm: number = 2,
  limit: number = 8,
): Promise<Recommendation[]> => {
  try {
    if (!userLocation || !spots.length) return [];

    const popularityBySpot = new Map<string, number>();

    if (isOnline()) {
      const oneWeekAgoIso = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000,
      ).toISOString();
      const { data } = await supabase
        .from("reviews")
        .select("restaurant_id")
        .gte("created_at", oneWeekAgoIso);
      (data || []).forEach((row: { restaurant_id?: string | null }) => {
        if (!row.restaurant_id) return;
        popularityBySpot.set(
          row.restaurant_id,
          (popularityBySpot.get(row.restaurant_id) || 0) + 1,
        );
      });
    }

    const nearby: Recommendation[] = [];
    for (const spot of spots) {
      const distanceMeters = getDistance(
        {
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
        },
        { latitude: spot.latitude, longitude: spot.longitude },
      );
      const distanceKm = distanceMeters / 1000;
      if (distanceKm > radiusKm) continue;

      const recentReviews = popularityBySpot.get(spot.id) || 0;
      const score =
        100 -
        distanceKm * 20 +
        (spot.average_rating || 0) * 10 +
        recentReviews * 5;
      nearby.push({
        spot,
        reason: `${distanceKm.toFixed(1)} km away`,
        score,
        category: "popular_nearby",
      });
    }

    return toSortedByScore(nearby, limit);
  } catch (error) {
    logger.error("[Recommendations] getPopularNearby failed:", error);
    return [];
  }
};

export const getTrendingThisWeek = async (
  spots: DiningSpot[],
  limit: number = 8,
): Promise<Recommendation[]> => {
  try {
    if (!spots.length) return [];

    const reviewsBySpot = new Map<string, number>();

    if (isOnline()) {
      const oneWeekAgoIso = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000,
      ).toISOString();
      const { data } = await supabase
        .from("reviews")
        .select("restaurant_id, rating")
        .gte("created_at", oneWeekAgoIso);
      (data || []).forEach((row: { restaurant_id?: string | null }) => {
        if (!row.restaurant_id) return;
        reviewsBySpot.set(
          row.restaurant_id,
          (reviewsBySpot.get(row.restaurant_id) || 0) + 1,
        );
      });
    }

    const trending = spots
      .filter((spot) => (spot.average_rating || 0) >= 4)
      .map((spot) => {
        const recentReviews = reviewsBySpot.get(spot.id) || 0;
        return {
          spot,
          reason:
            recentReviews > 0
              ? `${recentReviews} reviews this week`
              : "High rated this week",
          score: (spot.average_rating || 0) * 20 + recentReviews * 8,
          category: "trending" as const,
        };
      });

    return toSortedByScore(trending, limit);
  } catch (error) {
    logger.error("[Recommendations] getTrendingThisWeek failed:", error);
    return [];
  }
};

export const getCategoryRecommendations = async (
  spots: DiningSpot[],
  category: string,
  userLocation?: { latitude: number; longitude: number },
  limit: number = 8,
): Promise<Recommendation[]> => {
  try {
    const normalizedCategory = category.trim().toLowerCase();
    if (!normalizedCategory) return [];

    const filtered = spots
      .filter((spot) =>
        toNormalizedText(spot.food_category).includes(normalizedCategory),
      )
      .map((spot) => {
        const distanceBoost =
          userLocation
            ? Math.max(
                0,
                15 -
                  getDistance(
                    {
                      latitude: userLocation.latitude,
                      longitude: userLocation.longitude,
                    },
                    { latitude: spot.latitude, longitude: spot.longitude },
                  ) /
                    100,
              )
            : 0;
        const rating = spot.average_rating || 0;
        return {
          spot,
          reason: `${rating.toFixed(1)}★ ${spot.food_category || "Category match"}`,
          score: rating * 20 + distanceBoost,
          category: "category" as const,
        };
      });

    return toSortedByScore(filtered, limit);
  } catch (error) {
    logger.error("[Recommendations] getCategoryRecommendations failed:", error);
    return [];
  }
};

export const getAllRecommendationSections = async (
  spots: DiningSpot[],
  searchHistory: string[] = [],
  userLocation?: { latitude: number; longitude: number },
): Promise<RecommendationSection[]> => {
  const sections: RecommendationSection[] = [];

  const [forYou, popularNearby, trending] = await Promise.all([
    getForYouRecommendations(spots, searchHistory, userLocation, 8),
    userLocation ? getPopularNearby(spots, userLocation, 2, 8) : Promise.resolve([]),
    getTrendingThisWeek(spots, 8),
  ]);

  const budgetFriendly = spots
    .filter((spot) => (spot.min_price || Number.MAX_SAFE_INTEGER) <= 60)
    .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0))
    .slice(0, 8)
    .map((spot) => ({
      spot,
      reason: "Great value picks",
      score: (spot.average_rating || 0) * 18,
      category: "budget" as const,
    }));

  const topRated = spots
    .filter((spot) => (spot.average_rating || 0) >= 4)
    .sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0))
    .slice(0, 8)
    .map((spot) => ({
      spot,
      reason: "Highest rated spots",
      score: (spot.average_rating || 0) * 20,
      category: "top_rated" as const,
    }));

  if (forYou.length > 0) {
    sections.push({
      title: "For You",
      subtitle: "Based on your behavior and ratings",
      icon: "sparkles",
      recommendations: forYou,
    });
  }
  if (popularNearby.length > 0) {
    sections.push({
      title: "Popular Nearby",
      subtitle: "Best spots around you",
      icon: "location",
      recommendations: popularNearby,
    });
  }
  if (trending.length > 0) {
    sections.push({
      title: "Trending This Week",
      subtitle: "What students are talking about",
      icon: "flame",
      recommendations: trending,
    });
  }
  if (budgetFriendly.length > 0) {
    sections.push({
      title: "Budget-Friendly",
      subtitle: "Affordable and highly rated",
      icon: "wallet",
      recommendations: budgetFriendly,
    });
  }
  if (topRated.length > 0) {
    sections.push({
      title: "Top Rated",
      subtitle: "Consistently loved by students",
      icon: "star",
      recommendations: topRated,
    });
  }

  return sections;
};
