import { logger } from "@/utils/logger";
import {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
} from "@supabase/supabase-js";
import { trackFavoriteAdded, trackFavoriteRemoved } from "./analyticsService";
import { isOnline } from "./networkDetector";
import { cacheFavorites, getCachedFavorites, syncQueue } from "./offlineCache";
import { trackPersonalizationEvent } from "./personalizationEventsService";
import { CampusService, DiningSpot } from "./restaurantService";
import { supabase } from "./supabase";

// Type for favorite record in database (dining spots and campus services)
export type Favorite = {
  id: string;
  user_id?: string;
  dining_spot_id?: string | null;
  campus_service_id?: string | null;
  // Legacy alias retained for backward compatibility with older tests/data
  restaurant_id?: string | null;
  created_at?: string;
  dining_spots?: DiningSpot;
  campus_services?: CampusService;
};

// Type for creating a favorite
export type CreateFavorite = {
  user_id: string;
  dining_spot_id?: string;
  campus_service_id?: string;
};

/**
 * Add a spot (dining or campus service) to user's favorites
 * Supports offline mode - queues for sync when offline
 * @param spotType - "dining" for dining spots, "campus_service" for campus services
 */
export const addFavorite = async (
  userId: string,
  spotId: string,
  spotType: "dining" | "campus_service" = "dining",
): Promise<{ data: Favorite | null; error: Error | null }> => {
  // If offline, queue the operation and update local cache optimistically
  if (!isOnline()) {
    logger.log("[Favorites] Offline - queueing add favorite");
    try {
      await syncQueue.enqueue(
        "ADD_FAVORITE",
        { userId, spotId, spotType },
        {
          priority: 2,
          dedupeKey: `favorite:add:${userId}:${spotType}:${spotId}`,
          conflictPolicy: "latest-wins",
        },
      );

      // Optimistically update cache
      const cached = (await getCachedFavorites(userId)) || [];
      const optimisticFavorite: Favorite = {
        id: `temp_${Date.now()}`,
        user_id: userId,
        dining_spot_id: spotType === "dining" ? spotId : null,
        campus_service_id: spotType === "campus_service" ? spotId : null,
        created_at: new Date().toISOString(),
        dining_spots: undefined,
      };
      cached.unshift(optimisticFavorite);
      await cacheFavorites(userId, cached);
      if (spotType === "dining") {
        void trackPersonalizationEvent({
          userId,
          eventType: "save",
          entityType: "dining_spot",
          entityId: spotId,
          eventKey: `favorite-save-offline:${userId}:${spotId}:${optimisticFavorite.id}`,
          metadata: {
            source: "favorites",
            queuedOffline: true,
          },
        });
      }

      return { data: optimisticFavorite, error: null };
    } catch (error) {
      logger.error("[Favorites] Error queueing favorite:", error);
      return {
        data: null,
        error: new Error("Failed to save favorite offline"),
      };
    }
  }

  try {
    // Build insert data based on spot type
    const insertData =
      spotType === "dining"
        ? { user_id: userId, dining_spot_id: spotId }
        : { user_id: userId, campus_service_id: spotId };

    const { data, error } = await supabase
      .from("favorites")
      .insert(insertData)
      .select(
        `
        id,
        user_id,
        dining_spot_id,
        campus_service_id,
        created_at,
        dining_spots (
          id,
          name,
          description,
          latitude,
          longitude,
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
      `,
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
    type FavoriteResponse = Omit<Favorite, "dining_spots"> & {
      dining_spots: DiningSpot | DiningSpot[] | null;
    };

    const responseData = data as FavoriteResponse;
    const favoriteWithDetails: Favorite = {
      ...responseData,
      dining_spots: Array.isArray(responseData?.dining_spots)
        ? responseData?.dining_spots?.[0] || undefined
        : (responseData?.dining_spots ?? undefined),
    };

    // Update cache with new favorite
    const cached = (await getCachedFavorites(userId)) || [];
    cached.unshift(favoriteWithDetails);
    await cacheFavorites(userId, cached);
    if (spotType === "dining") {
      void trackFavoriteAdded(spotId);
      void trackPersonalizationEvent({
        userId,
        eventType: "save",
        entityType: "dining_spot",
        entityId: spotId,
        category: favoriteWithDetails.dining_spots?.food_category || undefined,
        eventKey: `favorite-save:${userId}:${spotId}:${favoriteWithDetails.id}`,
        metadata: {
          source: "favorites",
        },
      });
    }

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
 * Remove a spot from user's favorites
 * Supports offline mode - queues for sync when offline
 * @param spotType - "dining" for dining spots, "campus_service" for campus services
 */
export const removeFavorite = async (
  userId: string,
  spotId: string,
  spotType: "dining" | "campus_service" = "dining",
): Promise<{ error: Error | null }> => {
  // If offline, queue the operation and update local cache optimistically
  if (!isOnline()) {
    logger.log("[Favorites] Offline - queueing remove favorite");
    try {
      await syncQueue.enqueue(
        "REMOVE_FAVORITE",
        { userId, spotId, spotType },
        {
          priority: 2,
          dedupeKey: `favorite:remove:${userId}:${spotType}:${spotId}`,
          conflictPolicy: "latest-wins",
        },
      );

      // Optimistically update cache
      interface CachedFavorite {
        dining_spot_id: string | null;
        campus_service_id: string | null;
        [key: string]: unknown;
      }
      const cached = ((await getCachedFavorites(userId)) ||
        []) as CachedFavorite[];
      const filtered = cached.filter((f) =>
        spotType === "dining"
          ? f.dining_spot_id !== spotId
          : f.campus_service_id !== spotId,
      );
      await cacheFavorites(userId, filtered as unknown as Favorite[]);

      return { error: null };
    } catch (error) {
      logger.error("[Favorites] Error queueing remove favorite:", error);
      return { error: new Error("Failed to remove favorite offline") };
    }
  }

  try {
    // Build delete query based on spot type
    let query = supabase.from("favorites").delete().eq("user_id", userId);

    if (spotType === "dining") {
      query = query.eq("dining_spot_id", spotId);
    } else {
      query = query.eq("campus_service_id", spotId);
    }

    const { error } = await query;

    if (error) {
      logger.error("[Favorites] Error removing favorite:", error);
      return { error: new Error(error.message) };
    }

    // Update cache
    interface CachedFavorite {
      dining_spot_id: string | null;
      campus_service_id: string | null;
      [key: string]: unknown;
    }
    const cached = ((await getCachedFavorites(userId)) ||
      []) as CachedFavorite[];
    const filtered = cached.filter((f) =>
      spotType === "dining"
        ? f.dining_spot_id !== spotId
        : f.campus_service_id !== spotId,
    );
    await cacheFavorites(userId, filtered as unknown as Favorite[]);
    if (spotType === "dining") {
      void trackFavoriteRemoved(spotId);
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
 * Uses cache-first pattern for offline support
 */
export const getFavorites = async (
  userId: string,
  options?: { page?: number; pageSize?: number },
): Promise<{
  data: Favorite[];
  error: Error | null;
  hasMore?: boolean;
  totalCount?: number;
  fromCache?: boolean;
}> => {
  // If offline, return from cache immediately
  if (!isOnline()) {
    logger.log("[Favorites] Offline - returning cached favorites");
    const cached = await getCachedFavorites(userId);
    return {
      data: cached || [],
      error: null,
      hasMore: false,
      totalCount: cached?.length || 0,
      fromCache: true,
    };
  }

  try {
    const page = options?.page || 1;
    const pageSize = options?.pageSize || 20;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // Single query with count - avoids separate count query (was N+1)
    const { data, error, count } = await supabase
      .from("favorites")
      .select(
        `
        id,
        user_id,
        dining_spot_id,
        campus_service_id,
        created_at,
        dining_spots (
          id,
          name,
          description,
          latitude,
          longitude,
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
        ),
        campus_services (
          id,
          name,
          description,
          latitude,
          longitude,
          service_category,
          min_price,
          max_price,
          price_range_text,
          average_rating,
          total_reviews,
          image_url,
          logo_image,
          address,
          phone,
          website,
          hours
        )
      `,
        { count: "exact" },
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

    // Normalize Supabase response - joined relations may come as arrays
    const normalizedData: Favorite[] = (data || []).map((item) => {
      const rawDining = item.dining_spots;
      const rawCampus = item.campus_services;
      return {
        ...item,
        dining_spots: Array.isArray(rawDining) ? rawDining[0] : rawDining,
        campus_services: Array.isArray(rawCampus) ? rawCampus[0] : rawCampus,
      } as Favorite;
    });

    // Cache the results for offline use
    if (page === 1) {
      await cacheFavorites(userId, normalizedData);
    } else {
      // Append to existing cache for pagination
      const cached = (await getCachedFavorites(userId)) || [];
      const combined = [...cached, ...normalizedData];
      // Remove duplicates by id
      const unique = combined.filter(
        (item, index, self) =>
          index === self.findIndex((t) => t.id === item.id),
      );
      await cacheFavorites(userId, unique);
    }

    return {
      data: normalizedData,
      error: null,
      hasMore,
      totalCount,
      fromCache: false,
    };
  } catch (error) {
    logger.error("[Favorites] Unexpected error fetching favorites:", error);
    // Try to return cached data on error
    const cached = await getCachedFavorites(userId);
    if (cached && cached.length > 0) {
      logger.log("[Favorites] Returning cached data after error");
      return {
        data: cached,
        error: null,
        hasMore: false,
        totalCount: cached.length,
        fromCache: true,
      };
    }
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
 * Uses cache when offline
 */
export const isFavorite = async (
  userId: string,
  restaurantId: string,
): Promise<{
  isFavorite: boolean;
  error: Error | null;
  fromCache?: boolean;
}> => {
  // If offline, check from cache
  if (!isOnline()) {
    interface CachedFavorite {
      dining_spot_id: string | null;
      [key: string]: unknown;
    }
    const cached = (await getCachedFavorites(userId)) as
      | CachedFavorite[]
      | null;
    const isFav =
      cached?.some((f) => f.dining_spot_id === restaurantId) || false;
    return { isFavorite: isFav, error: null, fromCache: true };
  }

  try {
    const { data, error } = await supabase
      .from("favorites")
      .select("id")
      .eq("user_id", userId)
      .eq("dining_spot_id", restaurantId)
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
  userId: string,
): Promise<{ count: number; error: Error | null }> => {
  try {
    const { count, error } = await supabase
      .from("favorites")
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
  restaurantId: string,
): Promise<{ count: number; error: Error | null }> => {
  try {
    const { count, error } = await supabase
      .from("favorites")
      .select("*", { count: "exact", head: true })
      .eq("dining_spot_id", restaurantId);

    if (error) {
      logger.error("[Favorites] Error counting restaurant favorites:", error);
      return { count: 0, error: new Error(error.message) };
    }

    return { count: count || 0, error: null };
  } catch (error) {
    logger.error(
      "[Favorites] Unexpected error counting restaurant favorites:",
      error,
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
  restaurantId: string,
): Promise<{ isFavorite: boolean; error: Error | null }> => {
  try {
    // Check current status
    const { isFavorite: currentStatus, error: checkError } = await isFavorite(
      userId,
      restaurantId,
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
  callback: (
    payload: RealtimePostgresChangesPayload<{ [key: string]: unknown }>,
  ) => void,
): RealtimeChannel => {
  const channel = supabase
    .channel(`favorites:${userId}`)
    .on(
      "postgres_changes",
      {
        event: "*", // Listen to all events (INSERT, UPDATE, DELETE)
        schema: "public",
        table: "favorites",
        filter: `user_id=eq.${userId}`,
      },
      callback,
    )
    .subscribe();

  return channel;
};

/**
 * Unsubscribe from real-time changes
 */
export const unsubscribeFavorites = async (
  channel: RealtimeChannel,
): Promise<void> => {
  await supabase.removeChannel(channel);
};

/**
 * Batch check if multiple restaurants are favorites
 */
export const checkMultipleFavorites = async (
  userId: string,
  restaurantIds: string[],
): Promise<{ favorites: Set<string>; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from("favorites")
      .select("dining_spot_id")
      .eq("user_id", userId)
      .in("dining_spot_id", restaurantIds);

    if (error) {
      logger.error("[Favorites] Error checking multiple favorites:", error);
      return { favorites: new Set(), error: new Error(error.message) };
    }

    const favoriteIds = new Set(
      data
        ?.map((f) => f.dining_spot_id)
        .filter((id): id is string => id !== null) || [],
    );
    return { favorites: favoriteIds, error: null };
  } catch (error) {
    logger.error(
      "[Favorites] Unexpected error checking multiple favorites:",
      error,
    );
    return {
      favorites: new Set(),
      error:
        error instanceof Error ? error : new Error("Failed to check favorites"),
    };
  }
};
