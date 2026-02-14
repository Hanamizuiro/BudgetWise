/**
 * React Query Hooks
 *
 * Custom hooks for data fetching using TanStack Query
 * Provides automatic caching, background refetching, and loading states
 *
 * Usage:
 * ```tsx
 * const { data: restaurants, isLoading, error } = useRestaurants();
 * const { data: menu } = useMenu(restaurantId);
 * const { mutate: addFavorite } = useAddFavorite();
 * ```
 */

import { useAuth } from "@/contexts/AuthContext";
import {
  invalidateFavorites,
  invalidateRestaurant,
  queryKeys,
} from "@/lib/queryClient";
import {
  addFavorite as addFavoriteService,
  Favorite,
  getFavorites,
  removeFavorite as removeFavoriteService,
} from "@/services/favoritesService";
import {
  getRestaurantMenuOffline,
  MenuCategoryWithItems,
} from "@/services/menuService";
import {
  DiningSpot,
  getDiningSpotById,
  getDiningSpotsOffline,
  getPersonalizedRecommendationsOffline,
  getTopReviewedRestaurants,
  searchDiningSpots,
} from "@/services/restaurantService";
import {
  createReview,
  deleteReview,
  getRestaurantReviews,
  ReviewWithProfile,
  updateReview,
} from "@/services/reviewsService";
import { logger } from "@/utils/logger";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// ============================================================================
// Restaurant Hooks
// ============================================================================

/**
 * Fetch all restaurants
 */
export function useRestaurants() {
  return useQuery({
    queryKey: queryKeys.restaurants.lists(),
    queryFn: async () => {
      const result = await getDiningSpotsOffline();
      return result;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/**
 * Fetch a single restaurant by ID
 */
export function useRestaurant(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.restaurants.detail(id || ""),
    queryFn: async () => {
      if (!id) throw new Error("Restaurant ID is required");
      const result = await getDiningSpotById(id);
      return result;
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Search restaurants
 */
export function useSearchRestaurants(
  query: string,
  userLocation?: { latitude: number; longitude: number },
) {
  return useQuery({
    queryKey: queryKeys.restaurants.search(query, userLocation),
    queryFn: async () => {
      if (!query.trim()) return [];
      const result = await searchDiningSpots(
        query,
        undefined,
        undefined,
        20,
        userLocation,
      );
      return result;
    },
    enabled: query.trim().length > 0,
    staleTime: 2 * 60 * 1000, // 2 minutes for search results
  });
}

// ============================================================================
// Menu Hooks
// ============================================================================

/**
 * Fetch restaurant menu
 */
export function useMenu(restaurantId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.menus.detail(restaurantId || ""),
    queryFn: async (): Promise<MenuCategoryWithItems[]> => {
      if (!restaurantId) throw new Error("Restaurant ID is required");
      const result = await getRestaurantMenuOffline(restaurantId);
      return result;
    },
    enabled: !!restaurantId,
    staleTime: 10 * 60 * 1000, // Menus don't change often
  });
}

// ============================================================================
// Reviews Hooks
// ============================================================================

/**
 * Fetch restaurant reviews
 */
export function useReviews(restaurantId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.reviews.list(restaurantId || ""),
    queryFn: async (): Promise<ReviewWithProfile[]> => {
      if (!restaurantId) throw new Error("Restaurant ID is required");
      const result = await getRestaurantReviews(restaurantId);
      return result.data;
    },
    enabled: !!restaurantId,
    staleTime: 2 * 60 * 1000, // Reviews update more frequently
  });
}

/**
 * Create a new review
 */
export function useCreateReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: {
      restaurantId: string;
      rating: number;
      title?: string;
      comment?: string;
      visitDate?: string;
    }) => {
      const result = await createReview(
        data.restaurantId,
        data.rating,
        data.title,
        data.comment,
        data.visitDate,
      );
      return result;
    },
    onSuccess: (_, variables) => {
      // Invalidate reviews for this restaurant
      queryClient.invalidateQueries({
        queryKey: queryKeys.reviews.list(variables.restaurantId),
      });
      // Also invalidate restaurant details (rating might change)
      invalidateRestaurant(variables.restaurantId);
    },
    onError: (error) => {
      logger.error("[useCreateReview] Error:", error);
    },
  });
}

/**
 * Update an existing review
 */
export function useUpdateReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: {
      reviewId: string;
      restaurantId: string;
      updates: {
        rating?: number;
        title?: string;
        comment?: string;
        visit_date?: string;
      };
    }) => {
      const result = await updateReview(data.reviewId, data.updates);
      return result;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.reviews.list(variables.restaurantId),
      });
      invalidateRestaurant(variables.restaurantId);
    },
  });
}

/**
 * Delete a review
 */
export function useDeleteReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: { reviewId: string; restaurantId: string }) => {
      await deleteReview(data.reviewId);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.reviews.list(variables.restaurantId),
      });
      invalidateRestaurant(variables.restaurantId);
    },
  });
}

// ============================================================================
// Favorites Hooks
// ============================================================================

/**
 * Fetch user's favorites
 */
export function useFavoritesQuery() {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.favorites.list(user?.id || ""),
    queryFn: async (): Promise<Favorite[]> => {
      if (!user?.id) throw new Error("User not authenticated");
      const result = await getFavorites(user.id);
      return result.data || [];
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Add a spot to favorites
 */
export function useAddFavorite() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      spot,
      spotType = "dining",
    }: {
      spot: DiningSpot;
      spotType?: "dining" | "campus_service";
    }) => {
      if (!user?.id) throw new Error("User not authenticated");
      const result = await addFavoriteService(user.id, spot.id, spotType);
      return result;
    },
    onMutate: async ({ spot, spotType = "dining" }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({
        queryKey: queryKeys.favorites.list(user?.id || ""),
      });

      // Snapshot previous value
      const previousFavorites = queryClient.getQueryData<Favorite[]>(
        queryKeys.favorites.list(user?.id || ""),
      );

      // Optimistically update
      if (previousFavorites && user?.id) {
        const optimisticFavorite: Favorite = {
          id: `temp-${Date.now()}`,
          user_id: user.id,
          dining_spot_id: spotType === "dining" ? spot.id : null,
          campus_service_id: spotType === "campus_service" ? spot.id : null,
          created_at: new Date().toISOString(),
          dining_spots: spotType === "dining" ? spot : undefined,
        };
        queryClient.setQueryData<Favorite[]>(
          queryKeys.favorites.list(user.id),
          [...previousFavorites, optimisticFavorite],
        );
      }

      return { previousFavorites };
    },
    onError: (_, __, context) => {
      // Rollback on error
      if (context?.previousFavorites && user?.id) {
        queryClient.setQueryData(
          queryKeys.favorites.list(user.id),
          context.previousFavorites,
        );
      }
    },
    onSettled: () => {
      // Refetch to ensure consistency
      if (user?.id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.favorites.list(user.id),
        });
      }
    },
  });
}

/**
 * Remove a spot from favorites
 */
export function useRemoveFavorite() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      spotId,
      spotType = "dining",
    }: {
      spotId: string;
      spotType?: "dining" | "campus_service";
    }) => {
      if (!user?.id) throw new Error("User not authenticated");
      await removeFavoriteService(user.id, spotId, spotType);
    },
    onMutate: async ({ spotId }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.favorites.list(user?.id || ""),
      });

      const previousFavorites = queryClient.getQueryData<Favorite[]>(
        queryKeys.favorites.list(user?.id || ""),
      );

      // Optimistically remove
      if (previousFavorites && user?.id) {
        queryClient.setQueryData<Favorite[]>(
          queryKeys.favorites.list(user.id),
          previousFavorites.filter(
            (f) =>
              f.dining_spot_id !== spotId && f.campus_service_id !== spotId,
          ),
        );
      }

      return { previousFavorites };
    },
    onError: (_, __, context) => {
      if (context?.previousFavorites && user?.id) {
        queryClient.setQueryData(
          queryKeys.favorites.list(user.id),
          context.previousFavorites,
        );
      }
    },
    onSettled: () => {
      if (user?.id) {
        invalidateFavorites(user.id);
      }
    },
  });
}

/**
 * Toggle favorite status
 */
export function useToggleFavorite() {
  const { data: favorites } = useFavoritesQuery();
  const addFavorite = useAddFavorite();
  const removeFavorite = useRemoveFavorite();

  const isFavorite = (restaurantId: string) => {
    return favorites?.some((f) => f.dining_spot_id === restaurantId) ?? false;
  };

  const toggle = async (restaurant: DiningSpot) => {
    if (isFavorite(restaurant.id)) {
      await removeFavorite.mutateAsync({ spotId: restaurant.id, spotType: "dining" });
    } else {
      await addFavorite.mutateAsync({ spot: restaurant, spotType: "dining" });
    }
  };

  return {
    toggle,
    isFavorite,
    isLoading: addFavorite.isPending || removeFavorite.isPending,
  };
}

// ============================================================================
// Recommendations Hooks
// ============================================================================

/**
 * Fetch personalized recommendations
 */
export function useRecommendations() {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.recommendations.forYou(user?.id || "anonymous"),
    queryFn: async (): Promise<DiningSpot[]> => {
      if (user?.id) {
        return await getPersonalizedRecommendationsOffline(user.id);
      }
      // For non-authenticated users, return top reviewed
      return await getTopReviewedRestaurants(20);
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
  });
}

/**
 * Fetch trending restaurants
 */
export function useTrendingRestaurants() {
  return useQuery({
    queryKey: queryKeys.recommendations.trending(),
    queryFn: async (): Promise<DiningSpot[]> => {
      return await getTopReviewedRestaurants(10);
    },
    staleTime: 15 * 60 * 1000, // 15 minutes
  });
}

// ============================================================================
// Prefetch Utilities
// ============================================================================

/**
 * Prefetch restaurant data before navigation
 */
export function usePrefetchRestaurant() {
  const queryClient = useQueryClient();

  return async (id: string) => {
    await queryClient.prefetchQuery({
      queryKey: queryKeys.restaurants.detail(id),
      queryFn: () => getDiningSpotById(id),
      staleTime: 5 * 60 * 1000,
    });

    await queryClient.prefetchQuery({
      queryKey: queryKeys.menus.detail(id),
      queryFn: () => getRestaurantMenuOffline(id),
      staleTime: 10 * 60 * 1000,
    });
  };
}
