import { DiningSpot, SearchResult } from "@/types";
import { logger } from "@/utils/logger";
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
