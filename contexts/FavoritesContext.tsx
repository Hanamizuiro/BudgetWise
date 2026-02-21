/**
 * FavoritesContext - Thin Wrapper for Backwards Compatibility
 *
 * This context now delegates to the Zustand favoritesStore for actual state management.
 * This approach provides:
 * - Backwards compatibility for components using useFavorites() hook
 * - No code changes required in consuming components
 * - Automatic integration with AuthContext for user-aware favorites
 *
 * Migration Note: New components should use useFavoritesStore directly for better
 * performance with selector-based re-renders.
 *
 * @deprecated Prefer using useFavoritesStore hooks directly:
 *   - useFavorites() - get favorites array
 *   - useIsFavorite(id) - check if favorited
 *   - useFavoritesStore() - full store access
 */

import { Favorite } from "@/services/favoritesService";
import { DiningSpot } from "@/services/restaurantService";
import {
  useFavoriteIds,
  useFavoritesError,
  useFavoritesLoading,
  useFavorites as useFavoritesSelector,
  useFavoritesStore,
} from "@/stores/favoritesStore";
import { UnifiedSpot } from "@/types";
import React, {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
} from "react";
import { useAuth } from "./AuthContext";

// ============================================================================
// Types (maintained for backwards compatibility)
// ============================================================================

type FavoritesContextType = {
  favorites: Favorite[];
  favoriteIds: Set<string>;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  totalCount: number;
  error: string | null;
  addFavorite: (spot: UnifiedSpot | DiningSpot) => Promise<boolean>;
  removeFavorite: (
    spotId: string,
    spotType?: "dining" | "campus_service",
  ) => Promise<boolean>;
  toggleFavorite: (spot: UnifiedSpot | DiningSpot) => Promise<boolean>;
  isFavorite: (spotId: string) => boolean;
  refreshFavorites: () => Promise<void>;
  loadMoreFavorites: () => Promise<void>;
};

const FavoritesContext = createContext<FavoritesContextType | undefined>(
  undefined,
);

// ============================================================================
// Provider Component
// ============================================================================

type FavoritesProviderProps = {
  children: ReactNode;
};

/**
 * FavoritesProvider - Delegates to Zustand store
 *
 * This provider:
 * 1. Initializes the Zustand store when user logs in
 * 2. Cleans up the store when user logs out
 * 3. Provides backwards-compatible context API
 */
export const FavoritesProvider = ({ children }: FavoritesProviderProps) => {
  const { user } = useAuth();

  // Get store state via selectors (optimized re-renders)
  const favorites = useFavoritesSelector();
  const favoriteIds = useFavoriteIds();
  const isLoading = useFavoritesLoading();
  const error = useFavoritesError();

  // Get additional state directly from store
  const isRefreshing = useFavoritesStore((s) => s.isRefreshing);
  const isLoadingMore = useFavoritesStore((s) => s.isLoadingMore);
  const hasMore = useFavoritesStore((s) => s.hasMore);
  const totalCount = useFavoritesStore((s) => s.totalCount);

  // Get actions from store
  const storeInitialize = useFavoritesStore((s) => s.initialize);
  const storeCleanup = useFavoritesStore((s) => s.cleanup);
  const storeAddFavorite = useFavoritesStore((s) => s.addFavorite);
  const storeRemoveFavorite = useFavoritesStore((s) => s.removeFavorite);
  const storeToggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const storeIsFavorite = useFavoritesStore((s) => s.isFavorite);
  const storeRefreshFavorites = useFavoritesStore((s) => s.refreshFavorites);
  const storeLoadMoreFavorites = useFavoritesStore((s) => s.loadMoreFavorites);

  // Initialize/cleanup store based on user state
  useEffect(() => {
    if (user) {
      storeInitialize(user.id);
    } else {
      storeCleanup();
    }

    return () => {
      // Don't cleanup on unmount if user is still logged in
      // Only cleanup when user explicitly logs out
    };
  }, [user, storeInitialize, storeCleanup]);

  // Wrap store actions to maintain context API signature
  const addFavorite = useCallback(
    async (spot: UnifiedSpot | DiningSpot): Promise<boolean> => {
      return storeAddFavorite(spot);
    },
    [storeAddFavorite],
  );

  const removeFavorite = useCallback(
    async (restaurantId: string): Promise<boolean> => {
      return storeRemoveFavorite(restaurantId);
    },
    [storeRemoveFavorite],
  );

  const toggleFavorite = useCallback(
    async (spot: UnifiedSpot | DiningSpot): Promise<boolean> => {
      return storeToggleFavorite(spot);
    },
    [storeToggleFavorite],
  );

  const isFavorite = useCallback(
    (restaurantId: string): boolean => {
      return storeIsFavorite(restaurantId);
    },
    [storeIsFavorite],
  );

  const refreshFavorites = useCallback(async (): Promise<void> => {
    await storeRefreshFavorites();
  }, [storeRefreshFavorites]);

  const loadMoreFavorites = useCallback(async (): Promise<void> => {
    await storeLoadMoreFavorites();
  }, [storeLoadMoreFavorites]);

  // Build context value
  const value: FavoritesContextType = {
    favorites,
    favoriteIds,
    isLoading,
    isRefreshing,
    isLoadingMore,
    hasMore,
    totalCount,
    error,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    isFavorite,
    refreshFavorites,
    loadMoreFavorites,
  };

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
};

// ============================================================================
// Hook (backwards compatible)
// ============================================================================

/**
 * useFavorites - Backwards compatible hook
 *
 * @deprecated For new components, prefer using Zustand selectors directly:
 * ```typescript
 * import { useFavoritesStore, useIsFavorite } from '@/stores/favoritesStore';
 *
 * // Get specific state
 * const favorites = useFavoritesStore((s) => s.favorites);
 * const isFav = useIsFavorite(restaurantId);
 *
 * // Get actions
 * const { addFavorite, removeFavorite } = useFavoritesStore();
 * ```
 */
export const useFavorites = (): FavoritesContextType => {
  const context = useContext(FavoritesContext);
  if (context === undefined) {
    throw new Error("useFavorites must be used within a FavoritesProvider");
  }
  return context;
};
