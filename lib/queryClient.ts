/**
 * React Query Configuration
 *
 * Centralized configuration for TanStack Query
 * Provides automatic caching, background refetching, and offline support
 *
 * Features:
 * - Smart retry with exponential backoff
 * - Network-aware query behavior
 * - Optimistic updates support
 * - Cache persistence ready
 */

import { logger } from "@/utils/logger";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

// ============================================================================
// Error Handling
// ============================================================================

/**
 * Determine if an error is a network error (should retry)
 */
const isNetworkError = (error: unknown): boolean => {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return (
      message.includes("network") ||
      message.includes("fetch") ||
      message.includes("timeout") ||
      message.includes("connection")
    );
  }
  return false;
};

/**
 * Determine if we should retry based on error type
 */
const shouldRetryQuery = (failureCount: number, error: unknown): boolean => {
  // Don't retry more than 3 times
  if (failureCount >= 3) return false;

  // Always retry network errors
  if (isNetworkError(error)) return true;

  // Don't retry 4xx errors (client errors)
  if (error instanceof Error && "status" in error) {
    const status = (error as Error & { status: number }).status;
    if (status >= 400 && status < 500) return false;
  }

  // Retry other errors up to 2 times
  return failureCount < 2;
};

// ============================================================================
// Query Client Configuration
// ============================================================================

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // Only log errors for queries that have already been cached
      // (to avoid logging initial fetch errors)
      if (query.state.data !== undefined) {
        logger.error(`[Query Error] ${query.queryKey}:`, error);
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      logger.error(
        `[Mutation Error] ${mutation.options.mutationKey ?? "unnamed"}:`,
        error,
      );
    },
    onSuccess: (_data, _variables, _context, mutation) => {
      logger.debug(
        `[Mutation Success] ${mutation.options.mutationKey ?? "unnamed"}`,
      );
    },
  }),
  defaultOptions: {
    queries: {
      // Cache data for 5 minutes by default
      staleTime: 5 * 60 * 1000,

      // Keep unused data in cache for 30 minutes
      gcTime: 30 * 60 * 1000,

      // Smart retry with custom logic
      retry: shouldRetryQuery,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),

      // On mobile, refetch on app foreground is more appropriate than windowFocus
      // This avoids unnecessary refetches on keyboard open/close on mobile
      refetchOnWindowFocus: false,

      // Refetch on mount if data is stale
      refetchOnMount: true,

      // Refetch on reconnect (important for mobile)
      refetchOnReconnect: "always",

      // Network mode: always try to fetch, but serve stale data if offline
      networkMode: "offlineFirst",

      // Structural sharing for better performance
      structuralSharing: true,
    },
    mutations: {
      // Retry mutations once on network errors only
      retry: (failureCount, error) => {
        if (failureCount >= 1) return false;
        return isNetworkError(error);
      },

      // Network mode for mutations
      networkMode: "offlineFirst",
    },
  },
});

// ============================================================================
// Query Keys Factory
// ============================================================================

/**
 * Centralized query keys for type safety and consistency
 * Use these everywhere to ensure cache invalidation works correctly
 */
export const queryKeys = {
  // Restaurants
  restaurants: {
    all: ["restaurants"] as const,
    lists: () => [...queryKeys.restaurants.all, "list"] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.restaurants.lists(), filters] as const,
    details: () => [...queryKeys.restaurants.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.restaurants.details(), id] as const,
    nearby: (lat: number, lng: number, radius: number) =>
      [...queryKeys.restaurants.all, "nearby", { lat, lng, radius }] as const,
    search: (query: string, location?: { latitude: number; longitude: number }) =>
      [...queryKeys.restaurants.all, "search", query, location] as const,
  },

  // Menus
  menus: {
    all: ["menus"] as const,
    detail: (restaurantId: string) =>
      [...queryKeys.menus.all, restaurantId] as const,
    item: (itemId: string) => [...queryKeys.menus.all, "item", itemId] as const,
  },

  // Reviews
  reviews: {
    all: ["reviews"] as const,
    list: (restaurantId: string) =>
      [...queryKeys.reviews.all, "list", restaurantId] as const,
    user: (userId: string) =>
      [...queryKeys.reviews.all, "user", userId] as const,
  },

  // Favorites
  favorites: {
    all: ["favorites"] as const,
    list: (userId: string) =>
      [...queryKeys.favorites.all, "list", userId] as const,
    check: (userId: string, restaurantId: string) =>
      [...queryKeys.favorites.all, "check", userId, restaurantId] as const,
  },

  // User
  user: {
    all: ["user"] as const,
    profile: (userId: string) =>
      [...queryKeys.user.all, "profile", userId] as const,
    preferences: (userId: string) =>
      [...queryKeys.user.all, "preferences", userId] as const,
  },

  // Recommendations
  recommendations: {
    all: ["recommendations"] as const,
    forYou: (userId: string) =>
      [...queryKeys.recommendations.all, "forYou", userId] as const,
    trending: () => [...queryKeys.recommendations.all, "trending"] as const,
  },

  // Pickup Orders
  pickupOrders: {
    all: ["pickupOrders"] as const,
    active: (userId: string) =>
      [...queryKeys.pickupOrders.all, "active", userId] as const,
    list: (userId: string, status: string) =>
      [...queryKeys.pickupOrders.all, "list", userId, status] as const,
  },

  // Admin
  admin: {
    all: ["admin"] as const,
    submissions: () => [...queryKeys.admin.all, "submissions"] as const,
    users: () => [...queryKeys.admin.all, "users"] as const,
    stats: () => [...queryKeys.admin.all, "stats"] as const,
  },
} as const;

// ============================================================================
// Cache Utilities
// ============================================================================

/**
 * Invalidate all restaurant-related queries
 */
export const invalidateRestaurants = () => {
  queryClient.invalidateQueries({ queryKey: queryKeys.restaurants.all });
};

/**
 * Invalidate a specific restaurant's data
 */
export const invalidateRestaurant = (id: string) => {
  queryClient.invalidateQueries({ queryKey: queryKeys.restaurants.detail(id) });
  queryClient.invalidateQueries({ queryKey: queryKeys.menus.detail(id) });
  queryClient.invalidateQueries({ queryKey: queryKeys.reviews.list(id) });
};

/**
 * Invalidate user's favorites
 */
export const invalidateFavorites = (userId: string) => {
  queryClient.invalidateQueries({ queryKey: queryKeys.favorites.list(userId) });
};

/**
 * Prefetch a restaurant's details for faster navigation
 */
export const prefetchRestaurant = async (
  id: string,
  fetchFn: () => Promise<unknown>,
) => {
  await queryClient.prefetchQuery({
    queryKey: queryKeys.restaurants.detail(id),
    queryFn: fetchFn,
    staleTime: 5 * 60 * 1000,
  });
};

/**
 * Set restaurant data directly in cache (for optimistic updates)
 */
export const setRestaurantCache = <T>(id: string, data: T) => {
  queryClient.setQueryData(queryKeys.restaurants.detail(id), data);
};

/**
 * Get cached restaurant data
 */
export const getRestaurantCache = <T>(id: string): T | undefined => {
  return queryClient.getQueryData<T>(queryKeys.restaurants.detail(id));
};

export default queryClient;
