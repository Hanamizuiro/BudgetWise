import {
  Favorite,
  addFavorite as addFavoriteService,
  getFavorites as getFavoritesService,
  removeFavorite as removeFavoriteService,
  subscribeFavorites,
  unsubscribeFavorites,
} from '@/services/favoritesService';
import { isOnline } from '@/services/networkDetector';
import { cacheFavorites, getCachedFavorites } from '@/services/offlineCache';
import { subscribeToDiningSpotsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import { DiningSpot } from '@/services/restaurantService';
import { logger } from '@/utils/logger';
import { RealtimeChannel } from '@supabase/supabase-js';
import React, { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';

// Helper to create new Set only when needed (avoids unnecessary re-renders)
const addToSet = (prev: Set<string>, id: string): Set<string> => {
  if (prev.has(id)) return prev; // Return same reference if already exists
  const newSet = new Set(prev);
  newSet.add(id);
  return newSet;
};

const deleteFromSet = (prev: Set<string>, id: string): Set<string> => {
  if (!prev.has(id)) return prev; // Return same reference if doesn't exist
  const newSet = new Set(prev);
  newSet.delete(id);
  return newSet;
};

type FavoritesContextType = {
  favorites: Favorite[];
  favoriteIds: Set<string>;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  totalCount: number;
  error: string | null;
  addFavorite: (restaurant: DiningSpot) => Promise<boolean>;
  removeFavorite: (restaurantId: string) => Promise<boolean>;
  toggleFavorite: (restaurant: DiningSpot) => Promise<boolean>;
  isFavorite: (restaurantId: string) => boolean;
  refreshFavorites: () => Promise<void>;
  loadMoreFavorites: () => Promise<void>;
};

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

type FavoritesProviderProps = {
  children: ReactNode;
};

export const FavoritesProvider = ({ children }: FavoritesProviderProps) => {
  const { user } = useAuth();
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  
  // Use refs for realtime channels to avoid dependency issues
  const favoritesChannelRef = React.useRef<RealtimeChannel | null>(null);
  const diningSpotsChannelRef = React.useRef<RealtimeChannel | null>(null);

  // Use a ref to track if we're currently loading to prevent double loads
  const isLoadingRef = React.useRef(false);

  // Track if component is mounted to prevent state updates on unmounted component
  const isMountedRef = useRef(true);

  // Cleanup mounted ref on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const cleanupRealtimeSubscription = useCallback(async () => {
    if (favoritesChannelRef.current) {
      await unsubscribeFavorites(favoritesChannelRef.current);
      favoritesChannelRef.current = null;
    }
    if (diningSpotsChannelRef.current) {
      await unsubscribeChannel(diningSpotsChannelRef.current);
      diningSpotsChannelRef.current = null;
    }
  }, []); // No dependencies needed since we use refs

  const setupRealtimeSubscription = useCallback(() => {
    if (!user) return;

    // Subscribe to favorites table changes (add/remove favorites)
    const favoritesChannel = subscribeFavorites(user.id, (payload) => {
      // Prevent state updates on unmounted component
      if (!isMountedRef.current) return;
      
      if (payload.eventType === 'INSERT') {
        const newFavorite = payload.new as Favorite;
        setFavorites((prev) => [newFavorite, ...prev]);
        setFavoriteIds((prev) => addToSet(prev, newFavorite.restaurant_id));
      } else if (payload.eventType === 'DELETE') {
        const deletedFavorite = payload.old as Favorite;
        setFavorites((prev) => prev.filter((f) => f.id !== deletedFavorite.id));
        setFavoriteIds((prev) => deleteFromSet(prev, deletedFavorite.restaurant_id));
      } else if (payload.eventType === 'UPDATE') {
        const updatedFavorite = payload.new as Favorite;
        setFavorites((prev) =>
          prev.map((f) => (f.id === updatedFavorite.id ? updatedFavorite : f))
        );
      }
    });

    favoritesChannelRef.current = favoritesChannel;

    // Subscribe to dining_spots table changes (restaurant updates)
    const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
      // Prevent state updates on unmounted component
      if (!isMountedRef.current) return;
      
      if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
        const updatedSpot = payload.new as DiningSpot;
        logger.log('[Favorites] Dining spot updated, refreshing favorites list:', updatedSpot.id);
        
        // Update the dining_spots data in favorites
        setFavorites((prev) =>
          prev.map((favorite) => {
            if (favorite.restaurant_id === updatedSpot.id) {
              return {
                ...favorite,
                dining_spots: updatedSpot,
              };
            }
            return favorite;
          })
        );
      } else if (payload.eventType === 'DELETE') {
        const deletedSpot = payload.old as DiningSpot;
        logger.log('[Favorites] Dining spot deleted, removing from favorites:', deletedSpot.id);
        
        // Remove favorites for deleted dining spots
        setFavorites((prev) => prev.filter((f) => f.restaurant_id !== deletedSpot.id));
        setFavoriteIds((prev) => deleteFromSet(prev, deletedSpot.id));
      }
    });

    diningSpotsChannelRef.current = diningSpotsChannel;
  }, [user]);

  const loadFavorites = useCallback(async () => {
    if (!user) return;
    
    // Prevent double loads
    if (isLoadingRef.current) {
      logger.log('[Favorites] Already loading, skipping duplicate load');
      return;
    }

    try {
      isLoadingRef.current = true;
      setIsLoading(true);
      setError(null);

      // STEP 1: Try cache first for instant load
      const cached = await getCachedFavorites(user.id);
      if (cached && cached.length > 0) {
        logger.log('[Favorites] Using cached favorites:', cached.length);
        setFavorites(cached);
        setFavoriteIds(new Set(cached.map((f) => f.restaurant_id)));
      }

      // STEP 2: Fetch fresh data if online
      if (isOnline()) {
        const { data, error: fetchError, hasMore: more, totalCount: total } = await getFavoritesService(user.id, { page: 1, pageSize: 20 });

        if (fetchError) {
          setError(fetchError.message);
          // Keep cached data on error
        } else {
          setFavorites(data);
          setFavoriteIds(new Set(data.map((f) => f.restaurant_id)));
          setHasMore(more || false);
          setTotalCount(total || 0);
          setCurrentPage(1);
          
          // Update cache
          await cacheFavorites(user.id, data);
        }
      } else if (!cached || cached.length === 0) {
        // Offline and no cache
        logger.warn('[Favorites] Offline mode with no cached data');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load favorites');
    } finally {
      setIsLoading(false);
      isLoadingRef.current = false;
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadFavorites();
      setupRealtimeSubscription();
    } else {
      setFavorites([]);
      setFavoriteIds(new Set());
      setIsLoading(false);
      isLoadingRef.current = false;
      cleanupRealtimeSubscription();
    }

    return () => {
      cleanupRealtimeSubscription();
    };
  }, [user, loadFavorites, setupRealtimeSubscription, cleanupRealtimeSubscription]);

  const loadMoreFavorites = async () => {
    if (!user || !hasMore || isLoadingMore) return;

    try {
      setIsLoadingMore(true);
      const nextPage = currentPage + 1;

      const { data, error: fetchError, hasMore: more, totalCount: total } = await getFavoritesService(user.id, { page: nextPage, pageSize: 20 });

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setFavorites((prev) => [...prev, ...data]);
        setFavoriteIds((prev) => {
          let newSet = prev;
          data.forEach((f) => {
            newSet = addToSet(newSet, f.restaurant_id);
          });
          return newSet;
        });
        setHasMore(more || false);
        setTotalCount(total || 0);
        setCurrentPage(nextPage);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more favorites');
    } finally {
      setIsLoadingMore(false);
    }
  };

  const refreshFavorites = async () => {
    if (!user) return;

    try {
      setIsRefreshing(true);
      setError(null);

      const { data, error: fetchError, hasMore: more, totalCount: total } = await getFavoritesService(user.id, { page: 1, pageSize: 20 });

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setFavorites(data);
        setFavoriteIds(new Set(data.map((f) => f.restaurant_id)));
        setHasMore(more || false);
        setTotalCount(total || 0);
        setCurrentPage(1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh favorites');
    } finally {
      setIsRefreshing(false);
    }
  };

  const addFavorite = async (restaurant: DiningSpot): Promise<boolean> => {
    if (!user) {
      setError('You must be logged in to add favorites');
      logger.error('[Favorites] User not logged in');
      return false;
    }

    const restaurantId = restaurant.id;

    logger.log('[Favorites] Adding favorite for restaurant:', restaurantId);
    logger.log('[Favorites] Current favorites count:', favorites.length);

    const tempId = `temp-${Date.now()}`;
    const tempFavorite: Favorite = {
      id: tempId,
      user_id: user.id,
      restaurant_id: restaurantId,
      created_at: new Date().toISOString(),
      dining_spots: restaurant,
    };

    setFavorites((prev) => {
      logger.log('[Favorites] Optimistic update - adding temp favorite');
      return [tempFavorite, ...prev];
    });
    setFavoriteIds((prev) => addToSet(prev, restaurantId));

    try {
      const { data, error: addError } = await addFavoriteService(user.id, restaurantId);

      if (addError) {
        logger.error('[Favorites] Error adding favorite:', addError);
        setFavorites((prev) => prev.filter((f) => f.id !== tempId));
        setFavoriteIds((prev) => deleteFromSet(prev, restaurantId));
        setError(addError.message);
        return false;
      }

      if (data) {
        logger.log('[Favorites] Successfully added favorite:', data);
        setFavorites((prev) => {
          const favoriteWithDetails: Favorite = {
            ...data,
            dining_spots: data.dining_spots || restaurant,
          };

          const updated = prev.map((f) => (f.id === tempId ? favoriteWithDetails : f));
          logger.log('[Favorites] Updated favorites count:', updated.length);
          return updated;
        });
      } else {
        logger.warn('[Favorites] No data returned from addFavorite');
      }

      return true;
    } catch (err) {
      logger.error('[Favorites] Unexpected error adding favorite:', err);
      setFavorites((prev) => prev.filter((f) => f.id !== tempId));
      setFavoriteIds((prev) => deleteFromSet(prev, restaurantId));
      setError(err instanceof Error ? err.message : 'Failed to add favorite');
      return false;
    }
  };

  const removeFavorite = async (restaurantId: string): Promise<boolean> => {
    if (!user) {
      setError('You must be logged in to remove favorites');
      return false;
    }

    const removedFavorite = favorites.find((f) => f.restaurant_id === restaurantId);
    if (!removedFavorite) return false;

    setFavorites((prev) => prev.filter((f) => f.restaurant_id !== restaurantId));
    setFavoriteIds((prev) => deleteFromSet(prev, restaurantId));

    try {
      const { error: removeError } = await removeFavoriteService(user.id, restaurantId);

      if (removeError) {
        setFavorites((prev) => [removedFavorite, ...prev]);
        setFavoriteIds((prev) => addToSet(prev, restaurantId));
        setError(removeError.message);
        return false;
      }

      return true;
    } catch (err) {
      setFavorites((prev) => [removedFavorite, ...prev]);
      setFavoriteIds((prev) => addToSet(prev, restaurantId));
      setError(err instanceof Error ? err.message : 'Failed to remove favorite');
      return false;
    }
  };

  const toggleFavorite = async (restaurant: DiningSpot): Promise<boolean> => {
    const isFav = favoriteIds.has(restaurant.id);

    if (isFav) {
      return await removeFavorite(restaurant.id);
    } else {
      return await addFavorite(restaurant);
    }
  };

  const isFavorite = (restaurantId: string): boolean => {
    return favoriteIds.has(restaurantId);
  };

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

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
};

export const useFavorites = (): FavoritesContextType => {
  const context = useContext(FavoritesContext);
  if (context === undefined) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
};
