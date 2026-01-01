import { logger } from "@/utils/logger";
import { RealtimeChannel } from "@supabase/supabase-js";
import { DiningSpot } from "./restaurantService";
import { supabase } from "./supabase";

// Type for favorite record in database
export type Favorite = {
  id: string;
  user_id: string;
  restaurant_id: string; // Updated from dining_spot_id
  created_at: string;
  dining_spots?: DiningSpot | null;
};

// Type for creating a favorite
export type CreateFavorite = {
  user_id: string;
  restaurant_id: string; // Updated from dining_spot_id
};

/**
 * Add a restaurant to user's favorites
 */
export const addFavorite = async (
  userId: string,
  restaurantId: string
): Promise<{ data: Favorite | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from("user_favorites")
      .insert({
        user_id: userId,
        restaurant_id: restaurantId,
      })
      .select(
        `
        id,
        user_id,
        restaurant_id,
        created_at,
        dining_spots!user_favorites_restaurant_id_fkey (
          id,
          name,
          description,
          latitude,
          longitude,
          price_range,
          min_price,
          max_price,
          price_range_text,
          average_rating,
          total_reviews,
          image_url,
          logo_image,
          food_category,
          address,
          phone,
          foodpanda_url,
          website,
          hours
        )
      `
      )
      .single();

    if (error) {
      // Handle unique constraint violation
      if (error.code === "23505") {
        return {
          data: null,
          error: new Error("This restaurant is already in your favorites"),
        };
      }
      logger.error("[Favorites] Error adding favorite:", error);
      return { data: null, error: new Error(error.message) };
    }

    // Type the response properly to avoid `as any` casts
    type FavoriteResponse = Omit<Favorite, 'dining_spots'> & {
      dining_spots: DiningSpot | DiningSpot[] | null;
    };
    
    const responseData = data as FavoriteResponse;
    const favoriteWithDetails: Favorite = {
      ...responseData,
      dining_spots: Array.isArray(responseData?.dining_spots)
        ? responseData?.dining_spots?.[0] || null
        : responseData?.dining_spots ?? null,
    };

    return { data: favoriteWithDetails, error: null };
  } catch (error) {
    logger.error("[Favorites] Unexpected error adding favorite:", error);
    return {
      data: null,
      error:
        error instanceof Error ? error : new Error("Failed to add favorite"),
    };
  }
};

/**
 * Remove a restaurant from user's favorites
 */
export const removeFavorite = async (
  userId: string,
  restaurantId: string
): Promise<{ error: Error | null }> => {
  try {
    const { error } = await supabase
      .from("user_favorites")
      .delete()
      .eq("user_id", userId)
      .eq("restaurant_id", restaurantId);

    if (error) {
      logger.error("[Favorites] Error removing favorite:", error);
      return { error: new Error(error.message) };
    }

    return { error: null };
  } catch (error) {
    logger.error("[Favorites] Unexpected error removing favorite:", error);
    return {
      error:
        error instanceof Error ? error : new Error("Failed to remove favorite"),
    };
  }
};

/**
 * Get all favorites for a user with restaurant details
 */
export const getFavorites = async (
  userId: string,
  options?: { page?: number; pageSize?: number }
): Promise<{
  data: any[];
  error: Error | null;
  hasMore?: boolean;
  totalCount?: number;
}> => {
  try {
    const page = options?.page || 1;
    const pageSize = options?.pageSize || 20;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // Get total count
    const { count } = await supabase
      .from("user_favorites")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId);

    const { data, error } = await supabase
      .from("user_favorites")
      .select(
        `
        id,
        user_id,
        restaurant_id,
        created_at,
        dining_spots!user_favorites_restaurant_id_fkey (
          id,
          name,
          description,
          latitude,
          longitude,
          price_range,
          min_price,
          max_price,
          price_range_text,
          average_rating,
          total_reviews,
          image_url,
          logo_image,
          food_category,
          address,
          phone,
          website,
          foodpanda_url,
          hours,
          created_at,
          updated_at
        )
      `
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      logger.error("[Favorites] Error fetching favorites:", error);
      return {
        data: [],
        error: new Error(error.message),
        hasMore: false,
        totalCount: 0,
      };
    }

    const totalCount = count || 0;
    const hasMore = to < totalCount - 1;

    return { data: data || [], error: null, hasMore, totalCount };
  } catch (error) {
    logger.error("[Favorites] Unexpected error fetching favorites:", error);
    return {
      data: [],
      error:
        error instanceof Error ? error : new Error("Failed to fetch favorites"),
      hasMore: false,
      totalCount: 0,
    };
  }
};

/**
 * Check if a restaurant is in user's favorites
 */
export const isFavorite = async (
  userId: string,
  restaurantId: string
): Promise<{ isFavorite: boolean; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from("user_favorites")
      .select("id")
      .eq("user_id", userId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (error) {
      logger.error("[Favorites] Error checking favorite:", error);
      return { isFavorite: false, error: new Error(error.message) };
    }

    return { isFavorite: !!data, error: null };
  } catch (error) {
    logger.error("[Favorites] Unexpected error checking favorite:", error);
    return {
      isFavorite: false,
      error:
        error instanceof Error ? error : new Error("Failed to check favorite"),
    };
  }
};

/**
 * Get count of user's favorites
 */
export const getFavoritesCount = async (
  userId: string
): Promise<{ count: number; error: Error | null }> => {
  try {
    const { count, error } = await supabase
      .from("user_favorites")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId);

    if (error) {
      logger.error("[Favorites] Error counting favorites:", error);
      return { count: 0, error: new Error(error.message) };
    }

    return { count: count || 0, error: null };
  } catch (error) {
    logger.error("[Favorites] Unexpected error counting favorites:", error);
    return {
      count: 0,
      error:
        error instanceof Error ? error : new Error("Failed to count favorites"),
    };
  }
};

/**
 * Get count of favorites for a specific restaurant
 */
export const getRestaurantFavoritesCount = async (
  restaurantId: string
): Promise<{ count: number; error: Error | null }> => {
  try {
    const { count, error } = await supabase
      .from("user_favorites")
      .select("*", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId);

    if (error) {
      logger.error("[Favorites] Error counting restaurant favorites:", error);
      return { count: 0, error: new Error(error.message) };
    }

    return { count: count || 0, error: null };
  } catch (error) {
    logger.error(
      "[Favorites] Unexpected error counting restaurant favorites:",
      error
    );
    return {
      count: 0,
      error:
        error instanceof Error
          ? error
          : new Error("Failed to count restaurant favorites"),
    };
  }
};

/**
 * Toggle favorite status (add if not favorite, remove if favorite)
 */
export const toggleFavorite = async (
  userId: string,
  restaurantId: string
): Promise<{ isFavorite: boolean; error: Error | null }> => {
  try {
    // Check current status
    const { isFavorite: currentStatus, error: checkError } = await isFavorite(
      userId,
      restaurantId
    );

    if (checkError) {
      return { isFavorite: false, error: checkError };
    }

    if (currentStatus) {
      // Remove from favorites
      const { error } = await removeFavorite(userId, restaurantId);
      if (error) {
        return { isFavorite: true, error };
      }
      return { isFavorite: false, error: null };
    } else {
      // Add to favorites
      const { error } = await addFavorite(userId, restaurantId);
      if (error) {
        return { isFavorite: false, error };
      }
      return { isFavorite: true, error: null };
    }
  } catch (error) {
    logger.error("[Favorites] Unexpected error toggling favorite:", error);
    return {
      isFavorite: false,
      error:
        error instanceof Error ? error : new Error("Failed to toggle favorite"),
    };
  }
};

/**
 * Subscribe to real-time changes in user's favorites
 */
export const subscribeFavorites = (
  userId: string,
  callback: (payload: any) => void
): RealtimeChannel => {
  const channel = supabase
    .channel(`favorites:${userId}`)
    .on(
      "postgres_changes",
      {
        event: "*", // Listen to all events (INSERT, UPDATE, DELETE)
        schema: "public",
        table: "user_favorites",
        filter: `user_id=eq.${userId}`,
      },
      callback
    )
    .subscribe();

  return channel;
};

/**
 * Unsubscribe from real-time changes
 */
export const unsubscribeFavorites = async (
  channel: RealtimeChannel
): Promise<void> => {
  await supabase.removeChannel(channel);
};

/**
 * Batch check if multiple restaurants are favorites
 */
export const checkMultipleFavorites = async (
  userId: string,
  restaurantIds: string[]
): Promise<{ favorites: Set<string>; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from("user_favorites")
      .select("restaurant_id")
      .eq("user_id", userId)
      .in("restaurant_id", restaurantIds);

    if (error) {
      logger.error("[Favorites] Error checking multiple favorites:", error);
      return { favorites: new Set(), error: new Error(error.message) };
    }

    const favoriteIds = new Set(data?.map((f) => f.restaurant_id) || []);
    return { favorites: favoriteIds, error: null };
  } catch (error) {
    logger.error(
      "[Favorites] Unexpected error checking multiple favorites:",
      error
    );
    return {
      favorites: new Set(),
      error:
        error instanceof Error ? error : new Error("Failed to check favorites"),
    };
  }
};
