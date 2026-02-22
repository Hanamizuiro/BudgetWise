/**
 * Favorites Store (Zustand)
 *
 * Manages user favorites with optimistic updates, offline support,
 * and real-time synchronization.
 *
 * Migration from FavoritesContext to Zustand for:
 * - No provider nesting required
 * - Automatic re-render optimization via selectors
 * - Simpler state access across components
 * - Persist to MMKV storage
 */

import {
  Favorite,
  addFavorite as addFavoriteService,
  getFavorites as getFavoritesService,
  removeFavorite as removeFavoriteService,
} from "@/services/favoritesService";
import { trackFirstValueEvent } from "@/services/activationService";
import { isOnline } from "@/services/networkDetector";
import { cacheFavorites, getCachedFavorites } from "@/services/offlineCache";
import {
  type ManagedRealtimeSubscription,
  subscribeToManagedTableSet,
} from "@/services/realtimeSync";
import { CampusService, DiningSpot } from "@/services/restaurantService";
import { UnifiedSpot } from "@/types";
import { create } from "zustand";

// ============================================================================
// Types
// ============================================================================

interface FavoritesState {
  // Data
  favorites: Favorite[];
  favoriteIds: Set<string>;

  // Loading states
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;

  // Pagination
  hasMore: boolean;
  totalCount: number;
  currentPage: number;

  // Error handling
  error: string | null;

  // User reference (set when initializing)
  userId: string | null;

  // Realtime channels (internal)
  _managedRealtimeSubscription: ManagedRealtimeSubscription | null;
  _realtimeRefreshTimeout: ReturnType<typeof setTimeout> | null;

  // Actions
  initialize: (userId: string) => Promise<void>;
  cleanup: () => Promise<void>;
  loadFavorites: () => Promise<void>;
  loadMoreFavorites: () => Promise<void>;
  refreshFavorites: () => Promise<void>;
  addFavorite: (spot: UnifiedSpot | DiningSpot) => Promise<boolean>;
  removeFavorite: (
    spotId: string,
    spotType?: "dining" | "campus_service",
  ) => Promise<boolean>;
  toggleFavorite: (spot: UnifiedSpot | DiningSpot) => Promise<boolean>;
  isFavorite: (spotId: string) => boolean;
  clearError: () => void;
}

// ============================================================================
// Helper Functions
// ============================================================================

const addToSet = (prev: Set<string>, id: string): Set<string> => {
  if (prev.has(id)) return prev;
  const newSet = new Set(prev);
  newSet.add(id);
  return newSet;
};

const deleteFromSet = (prev: Set<string>, id: string): Set<string> => {
  if (!prev.has(id)) return prev;
  const newSet = new Set(prev);
  newSet.delete(id);
  return newSet;
};

// ============================================================================
// Favorites Store
// ============================================================================

export const useFavoritesStore = create<FavoritesState>()((set, get) => ({
  // Initial state
  favorites: [],
  favoriteIds: new Set(),
  isLoading: false,
  isRefreshing: false,
  isLoadingMore: false,
  hasMore: false,
  totalCount: 0,
  currentPage: 1,
  error: null,
  userId: null,
  _managedRealtimeSubscription: null,
  _realtimeRefreshTimeout: null,

  // Initialize the store for a user
  initialize: async (userId: string) => {
    const state = get();

    // Already initialized for this user
    if (state.userId === userId && state.favorites.length > 0) {
      return;
    }

    if (state._managedRealtimeSubscription) {
      await state._managedRealtimeSubscription.cleanup();
    }
    if (state._realtimeRefreshTimeout) {
      clearTimeout(state._realtimeRefreshTimeout);
    }

    set({
      userId,
      error: null,
      _managedRealtimeSubscription: null,
      _realtimeRefreshTimeout: null,
    });

    // Load favorites
    await get().loadFavorites();

    const scheduleRealtimeRefresh = () => {
      const currentTimeout = get()._realtimeRefreshTimeout;
      if (currentTimeout) {
        clearTimeout(currentTimeout);
      }

      const timeout = setTimeout(() => {
        set({ _realtimeRefreshTimeout: null });
        get().refreshFavorites();
      }, 350);

      set({ _realtimeRefreshTimeout: timeout });
    };

    const managedSubscription = subscribeToManagedTableSet({
      id: `favorites_store_${userId}`,
      specs: [
        { table: "favorites", filter: `user_id=eq.${userId}` },
        { table: "dining_spots" },
        { table: "menu_items" },
        { table: "reviews" },
        { table: "campus_services" },
      ],
      callback: (payload) => {
        if (payload.table === "favorites") {
          if (payload.eventType === "INSERT") {
            const newFavorite = payload.new as Favorite;
            set((s) => ({
              favorites: [newFavorite, ...s.favorites],
              favoriteIds: addToSet(
                s.favoriteIds,
                newFavorite.dining_spot_id ||
                  newFavorite.campus_service_id ||
                  "",
              ),
            }));
            return;
          }

          if (payload.eventType === "DELETE") {
            const deletedFavorite = payload.old as Favorite;
            set((s) => ({
              favorites: s.favorites.filter((f) => f.id !== deletedFavorite.id),
              favoriteIds: deleteFromSet(
                s.favoriteIds,
                deletedFavorite.dining_spot_id ||
                  deletedFavorite.campus_service_id ||
                  "",
              ),
            }));
            return;
          }

          if (payload.eventType === "UPDATE") {
            const updatedFavorite = payload.new as Favorite;
            set((s) => ({
              favorites: s.favorites.map((f) =>
                f.id === updatedFavorite.id ? updatedFavorite : f,
              ),
            }));
            return;
          }
        }

        if (payload.table === "dining_spots") {
          if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
            const updatedSpot = payload.new as DiningSpot;
            if (!updatedSpot?.id) return;

            set((s) => ({
              favorites: s.favorites.map((favorite) => {
                if (favorite.dining_spot_id === updatedSpot.id) {
                  const existingSpot = favorite.dining_spots as DiningSpot | undefined;
                  return {
                    ...favorite,
                    dining_spots: existingSpot
                      ? { ...existingSpot, ...updatedSpot }
                      : updatedSpot,
                  };
                }
                return favorite;
              }),
            }));

            if (get().favoriteIds.has(updatedSpot.id)) {
              scheduleRealtimeRefresh();
            }
            return;
          }

          if (payload.eventType === "DELETE") {
            const deletedSpot = payload.old as DiningSpot;
            if (!deletedSpot?.id) return;
            set((s) => ({
              favorites: s.favorites.filter(
                (f) => f.dining_spot_id !== deletedSpot.id,
              ),
              favoriteIds: deleteFromSet(s.favoriteIds, deletedSpot.id),
            }));
            return;
          }
        }

        if (payload.table === "menu_items") {
          const menuItem = (payload.new || payload.old) as
            | { dining_spot_id?: string | null }
            | null;
          const diningSpotId = menuItem?.dining_spot_id;
          if (!diningSpotId) return;

          if (get().favoriteIds.has(diningSpotId)) {
            scheduleRealtimeRefresh();
          }
          return;
        }

        if (payload.table === "reviews") {
          const review = (payload.new || payload.old) as
            | { dining_spot_id?: string | null }
            | null;
          const diningSpotId = review?.dining_spot_id;
          if (!diningSpotId) return;

          if (get().favoriteIds.has(diningSpotId)) {
            scheduleRealtimeRefresh();
          }
          return;
        }

        if (payload.table === "campus_services") {
          if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
            const updatedService = payload.new as CampusService;
            if (!updatedService?.id) return;

            set((s) => ({
              favorites: s.favorites.map((favorite) => {
                if (favorite.campus_service_id === updatedService.id) {
                  const existingService = favorite.campus_services as
                    | CampusService
                    | undefined;
                  return {
                    ...favorite,
                    campus_services: existingService
                      ? { ...existingService, ...updatedService }
                      : updatedService,
                  };
                }
                return favorite;
              }),
            }));

            if (get().favoriteIds.has(updatedService.id)) {
              scheduleRealtimeRefresh();
            }
            return;
          }

          if (payload.eventType === "DELETE") {
            const deletedService = payload.old as CampusService;
            if (!deletedService?.id) return;

            set((s) => ({
              favorites: s.favorites.filter(
                (f) => f.campus_service_id !== deletedService.id,
              ),
              favoriteIds: deleteFromSet(s.favoriteIds, deletedService.id),
            }));
          }
        }
      },
      bufferMs: 300,
    });

    set({
      _managedRealtimeSubscription: managedSubscription,
    });
  },

  // Cleanup subscriptions
  cleanup: async () => {
    const state = get();

    if (state._managedRealtimeSubscription) {
      await state._managedRealtimeSubscription.cleanup();
    }
    if (state._realtimeRefreshTimeout) {
      clearTimeout(state._realtimeRefreshTimeout);
    }

    set({
      favorites: [],
      favoriteIds: new Set(),
      isLoading: false,
      userId: null,
      _managedRealtimeSubscription: null,
      _realtimeRefreshTimeout: null,
      error: null,
    });
  },

  // Load favorites
  loadFavorites: async () => {
    const { userId } = get();
    if (!userId) return;

    set({ isLoading: true, error: null });

    try {
      // Try cache first
      const cached = await getCachedFavorites(userId);
      if (cached && cached.length > 0) {
        set({
          favorites: cached,
          favoriteIds: new Set(
            cached.map((f) => f.dining_spot_id || f.campus_service_id || ""),
          ),
        });
      }

      // Fetch fresh data if online
      if (isOnline()) {
        const { data, error, hasMore, totalCount } = await getFavoritesService(
          userId,
          { page: 1, pageSize: 20 },
        );

        if (error) {
          set({ error: error.message });
        } else {
          set({
            favorites: data,
            favoriteIds: new Set(
              data.map((f) => f.dining_spot_id || f.campus_service_id || ""),
            ),
            hasMore: hasMore || false,
            totalCount: totalCount || 0,
            currentPage: 1,
          });
          await cacheFavorites(userId, data);
        }
      }
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : "Failed to load favorites",
      });
    } finally {
      set({ isLoading: false });
    }
  },

  // Load more favorites (pagination)
  loadMoreFavorites: async () => {
    const { userId, hasMore, isLoadingMore, currentPage } = get();
    if (!userId || !hasMore || isLoadingMore) return;

    set({ isLoadingMore: true });

    try {
      const nextPage = currentPage + 1;
      const {
        data,
        error,
        hasMore: more,
        totalCount,
      } = await getFavoritesService(userId, { page: nextPage, pageSize: 20 });

      if (error) {
        set({ error: error.message });
      } else {
        set((s) => {
          let newIds = s.favoriteIds;
          data.forEach((f) => {
            newIds = addToSet(
              newIds,
              f.dining_spot_id || f.campus_service_id || "",
            );
          });
          return {
            favorites: [...s.favorites, ...data],
            favoriteIds: newIds,
            hasMore: more || false,
            totalCount: totalCount || 0,
            currentPage: nextPage,
          };
        });
      }
    } catch (err) {
      set({
        error:
          err instanceof Error ? err.message : "Failed to load more favorites",
      });
    } finally {
      set({ isLoadingMore: false });
    }
  },

  // Refresh favorites
  refreshFavorites: async () => {
    const { userId } = get();
    if (!userId) return;

    set({ isRefreshing: true, error: null });

    try {
      const { data, error, hasMore, totalCount } = await getFavoritesService(
        userId,
        { page: 1, pageSize: 20 },
      );

      if (error) {
        set({ error: error.message });
      } else {
        set({
          favorites: data,
          favoriteIds: new Set(
            data.map((f) => f.dining_spot_id || f.campus_service_id || ""),
          ),
          hasMore: hasMore || false,
          totalCount: totalCount || 0,
          currentPage: 1,
        });
      }
    } catch (err) {
      set({
        error:
          err instanceof Error ? err.message : "Failed to refresh favorites",
      });
    } finally {
      set({ isRefreshing: false });
    }
  },

  // Add favorite with optimistic update
  addFavorite: async (spot: UnifiedSpot | DiningSpot): Promise<boolean> => {
    const { userId } = get();

    if (!userId) {
      set({ error: "You must be logged in to add favorites" });
      return false;
    }

    const normalizedSpot: UnifiedSpot =
      "spot_type" in spot
        ? spot
        : { ...spot, spot_type: "dining" as const };

    const spotId = normalizedSpot.id;
    const spotType =
      normalizedSpot.spot_type === "campus_service"
        ? "campus_service"
        : "dining";
    const tempId = `temp-${Date.now()}`;

    const tempFavorite: Favorite = {
      id: tempId,
      user_id: userId,
      dining_spot_id: spotType === "dining" ? spotId : null,
      campus_service_id: spotType === "campus_service" ? spotId : null,
      created_at: new Date().toISOString(),
      dining_spots:
        spotType === "dining" ? (normalizedSpot as DiningSpot) : undefined,
    };

    // Optimistic update
    set((s) => ({
      favorites: [tempFavorite, ...s.favorites],
      favoriteIds: addToSet(s.favoriteIds, spotId),
    }));

    try {
      const { data, error } = await addFavoriteService(
        userId,
        spotId,
        spotType,
      );

      if (error) {
        // Rollback
        set((s) => ({
          favorites: s.favorites.filter((f) => f.id !== tempId),
          favoriteIds: deleteFromSet(s.favoriteIds, spotId),
          error: error.message,
        }));
        return false;
      }

      if (data) {
        // Replace temp with real data and update count
        set((s) => ({
          favorites: s.favorites.map((f) =>
            f.id === tempId
              ? {
                  ...data,
                  dining_spots:
                    data.dining_spots ||
                    (spotType === "dining"
                      ? (normalizedSpot as DiningSpot)
                      : undefined),
                }
              : f,
          ),
          totalCount: s.totalCount + 1, // Increment count after successful add
        }));
      }

      void trackFirstValueEvent(userId, "first_favorite", {
        spotId,
        spotType,
      });

      return true;
    } catch (err) {
      // Rollback
      set((s) => ({
        favorites: s.favorites.filter((f) => f.id !== tempId),
        favoriteIds: deleteFromSet(s.favoriteIds, spotId),
        error: err instanceof Error ? err.message : "Failed to add favorite",
      }));
      return false;
    }
  },

  // Remove favorite with optimistic update
  removeFavorite: async (
    spotId: string,
    spotType?: "dining" | "campus_service",
  ): Promise<boolean> => {
    const { userId, favorites } = get();

    if (!userId) {
      set({ error: "You must be logged in to remove favorites" });
      return false;
    }

    const removedFavorite = favorites.find(
      (f) => f.dining_spot_id === spotId || f.campus_service_id === spotId,
    );
    if (!removedFavorite) return false;

    // Determine spot type from the favorite if not provided
    const resolvedSpotType =
      spotType ||
      (removedFavorite.campus_service_id === spotId
        ? "campus_service"
        : "dining");

    // Optimistic update
    set((s) => ({
      favorites: s.favorites.filter(
        (f) => f.dining_spot_id !== spotId && f.campus_service_id !== spotId,
      ),
      favoriteIds: deleteFromSet(s.favoriteIds, spotId),
      totalCount: Math.max(0, s.totalCount - 1), // Decrement count optimistically
    }));

    try {
      const { error } = await removeFavoriteService(
        userId,
        spotId,
        resolvedSpotType,
      );

      if (error) {
        // Rollback
        set((s) => ({
          favorites: [removedFavorite, ...s.favorites],
          favoriteIds: addToSet(s.favoriteIds, spotId),
          totalCount: s.totalCount + 1, // Restore count on error
          error: error.message,
        }));
        return false;
      }

      return true;
    } catch (err) {
      // Rollback
      set((s) => ({
        favorites: [removedFavorite, ...s.favorites],
        favoriteIds: addToSet(s.favoriteIds, spotId),
        totalCount: s.totalCount + 1, // Restore count on error
        error: err instanceof Error ? err.message : "Failed to remove favorite",
      }));
      return false;
    }
  },

  // Toggle favorite
  toggleFavorite: async (spot: UnifiedSpot | DiningSpot): Promise<boolean> => {
    const { favoriteIds, addFavorite, removeFavorite } = get();
    const normalizedSpot: UnifiedSpot =
      "spot_type" in spot
        ? spot
        : { ...spot, spot_type: "dining" as const };

    const isFav = favoriteIds.has(normalizedSpot.id);
    const spotType =
      normalizedSpot.spot_type === "campus_service"
        ? "campus_service"
        : "dining";

    if (isFav) {
      return await removeFavorite(normalizedSpot.id, spotType);
    } else {
      return await addFavorite(normalizedSpot);
    }
  },

  // Check if spot is favorited
  isFavorite: (spotId: string): boolean => {
    return get().favoriteIds.has(spotId);
  },

  // Clear error
  clearError: () => set({ error: null }),
}));

// ============================================================================
// Selector Hooks (for optimized re-renders)
// ============================================================================

export const useFavorites = () => useFavoritesStore((s) => s.favorites);
export const useFavoriteIds = () => useFavoritesStore((s) => s.favoriteIds);
export const useFavoritesLoading = () => useFavoritesStore((s) => s.isLoading);
export const useFavoritesError = () => useFavoritesStore((s) => s.error);
export const useIsFavorite = (restaurantId: string) =>
  useFavoritesStore((s) => s.favoriteIds.has(restaurantId));
