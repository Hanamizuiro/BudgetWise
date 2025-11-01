import {
  Favorite,
  addFavorite as addFavoriteService,
  getFavorites as getFavoritesService,
  removeFavorite as removeFavoriteService,
  subscribeFavorites,
  unsubscribeFavorites,
} from '@/services/favoritesService';
import { DiningSpot } from '@/services/restaurantService';
import { logger } from '@/utils/logger';
import { RealtimeChannel } from '@supabase/supabase-js';
import React, { ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

type FavoritesContextType = {
  favorites: Favorite[];
  favoriteIds: Set<string>;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  addFavorite: (restaurant: DiningSpot) => Promise<boolean>;
  removeFavorite: (restaurantId: string) => Promise<boolean>;
  toggleFavorite: (restaurant: DiningSpot) => Promise<boolean>;
  isFavorite: (restaurantId: string) => boolean;
  refreshFavorites: () => Promise<void>;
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
  const [error, setError] = useState<string | null>(null);
  const [realtimeChannel, setRealtimeChannel] = useState<RealtimeChannel | null>(null);

  const cleanupRealtimeSubscription = useCallback(async () => {
    if (realtimeChannel) {
      await unsubscribeFavorites(realtimeChannel);
      setRealtimeChannel(null);
    }
  }, [realtimeChannel]);

  const setupRealtimeSubscription = useCallback(() => {
    if (!user) return;

    const channel = subscribeFavorites(user.id, (payload) => {
      if (payload.eventType === 'INSERT') {
        const newFavorite = payload.new as Favorite;
        setFavorites((prev) => [newFavorite, ...prev]);
        setFavoriteIds((prev) => new Set(prev).add(newFavorite.restaurant_id));
      } else if (payload.eventType === 'DELETE') {
        const deletedFavorite = payload.old as Favorite;
        setFavorites((prev) => prev.filter((f) => f.id !== deletedFavorite.id));
        setFavoriteIds((prev) => {
          const newSet = new Set(prev);
          newSet.delete(deletedFavorite.restaurant_id);
          return newSet;
        });
      } else if (payload.eventType === 'UPDATE') {
        const updatedFavorite = payload.new as Favorite;
        setFavorites((prev) =>
          prev.map((f) => (f.id === updatedFavorite.id ? updatedFavorite : f))
        );
      }
    });

    setRealtimeChannel(channel);
  }, [user]);

  const loadFavorites = useCallback(async () => {
    if (!user) return;

    try {
      setIsLoading(true);
      setError(null);

      const { data, error: fetchError } = await getFavoritesService(user.id);

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setFavorites(data);
        setFavoriteIds(new Set(data.map((f) => f.restaurant_id)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load favorites');
    } finally {
      setIsLoading(false);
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
      cleanupRealtimeSubscription();
    }

    return () => {
      cleanupRealtimeSubscription();
    };
  }, [user, loadFavorites, setupRealtimeSubscription, cleanupRealtimeSubscription]);

  const refreshFavorites = async () => {
    if (!user) return;

    try {
      setIsRefreshing(true);
      setError(null);

      const { data, error: fetchError } = await getFavoritesService(user.id);

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setFavorites(data);
        setFavoriteIds(new Set(data.map((f) => f.restaurant_id)));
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
    setFavoriteIds((prev) => new Set(prev).add(restaurantId));

    try {
      const { data, error: addError } = await addFavoriteService(user.id, restaurantId);

      if (addError) {
        logger.error('[Favorites] Error adding favorite:', addError);
        setFavorites((prev) => prev.filter((f) => f.id !== tempId));
        setFavoriteIds((prev) => {
          const newSet = new Set(prev);
          newSet.delete(restaurantId);
          return newSet;
        });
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
      setFavoriteIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(restaurantId);
        return newSet;
      });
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
    setFavoriteIds((prev) => {
      const newSet = new Set(prev);
      newSet.delete(restaurantId);
      return newSet;
    });

    try {
      const { error: removeError } = await removeFavoriteService(user.id, restaurantId);

      if (removeError) {
        setFavorites((prev) => [removedFavorite, ...prev]);
        setFavoriteIds((prev) => new Set(prev).add(restaurantId));
        setError(removeError.message);
        return false;
      }

      return true;
    } catch (err) {
      setFavorites((prev) => [removedFavorite, ...prev]);
      setFavoriteIds((prev) => new Set(prev).add(restaurantId));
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
    error,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    isFavorite,
    refreshFavorites,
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
