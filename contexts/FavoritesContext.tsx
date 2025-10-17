import {
    Favorite,
    addFavorite as addFavoriteService,
    getFavorites as getFavoritesService,
    removeFavorite as removeFavoriteService,
    subscribeFavorites,
    unsubscribeFavorites,
} from '@/services/favoritesService';
import { DiningSpot } from '@/services/restaurantService';
import { RealtimeChannel } from '@supabase/supabase-js';
import React, { ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

type FavoritesContextType = {
  favorites: Favorite[];
  favoriteIds: Set<string>;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  addFavorite: (diningSpot: DiningSpot) => Promise<boolean>;
  removeFavorite: (diningSpotId: string) => Promise<boolean>;
  toggleFavorite: (diningSpot: DiningSpot) => Promise<boolean>;
  isFavorite: (diningSpotId: string) => boolean;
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
        setFavoriteIds((prev) => new Set(prev).add(newFavorite.dining_spot_id));
      } else if (payload.eventType === 'DELETE') {
        const deletedFavorite = payload.old as Favorite;
        setFavorites((prev) => prev.filter((f) => f.id !== deletedFavorite.id));
        setFavoriteIds((prev) => {
          const newSet = new Set(prev);
          newSet.delete(deletedFavorite.dining_spot_id);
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
        setFavoriteIds(new Set(data.map((f) => f.dining_spot_id)));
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
        setFavoriteIds(new Set(data.map((f) => f.dining_spot_id)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh favorites');
    } finally {
      setIsRefreshing(false);
    }
  };

  const addFavorite = async (diningSpot: DiningSpot): Promise<boolean> => {
    if (!user) {
      setError('You must be logged in to add favorites');
      return false;
    }

    const tempId = `temp-${Date.now()}`;
    const tempFavorite: Favorite = {
      id: tempId,
      user_id: user.id,
      dining_spot_id: diningSpot.dining_spot_id,
      restaurant_data: diningSpot,
      created_at: new Date().toISOString(),
    };

    setFavorites((prev) => [tempFavorite, ...prev]);
    setFavoriteIds((prev) => new Set(prev).add(diningSpot.dining_spot_id));

    try {
      const { data, error: addError } = await addFavoriteService(user.id, diningSpot);

      if (addError) {
        setFavorites((prev) => prev.filter((f) => f.id !== tempId));
        setFavoriteIds((prev) => {
          const newSet = new Set(prev);
          newSet.delete(diningSpot.dining_spot_id);
          return newSet;
        });
        setError(addError.message);
        return false;
      }

      if (data) {
        setFavorites((prev) => prev.map((f) => (f.id === tempId ? data : f)));
      }

      return true;
    } catch (err) {
      setFavorites((prev) => prev.filter((f) => f.id !== tempId));
      setFavoriteIds((prev) => {
        const newSet = new Set(prev);
        newSet.delete(diningSpot.dining_spot_id);
        return newSet;
      });
      setError(err instanceof Error ? err.message : 'Failed to add favorite');
      return false;
    }
  };

  const removeFavorite = async (diningSpotId: string): Promise<boolean> => {
    if (!user) {
      setError('You must be logged in to remove favorites');
      return false;
    }

    const removedFavorite = favorites.find((f) => f.dining_spot_id === diningSpotId);
    if (!removedFavorite) return false;

    setFavorites((prev) => prev.filter((f) => f.dining_spot_id !== diningSpotId));
    setFavoriteIds((prev) => {
      const newSet = new Set(prev);
      newSet.delete(diningSpotId);
      return newSet;
    });

    try {
      const { error: removeError } = await removeFavoriteService(user.id, diningSpotId);

      if (removeError) {
        setFavorites((prev) => [removedFavorite, ...prev]);
        setFavoriteIds((prev) => new Set(prev).add(diningSpotId));
        setError(removeError.message);
        return false;
      }

      return true;
    } catch (err) {
      setFavorites((prev) => [removedFavorite, ...prev]);
      setFavoriteIds((prev) => new Set(prev).add(diningSpotId));
      setError(err instanceof Error ? err.message : 'Failed to remove favorite');
      return false;
    }
  };

  const toggleFavorite = async (diningSpot: DiningSpot): Promise<boolean> => {
    const isFav = favoriteIds.has(diningSpot.dining_spot_id);

    if (isFav) {
      return await removeFavorite(diningSpot.dining_spot_id);
    } else {
      return await addFavorite(diningSpot);
    }
  };

  const isFavorite = (diningSpotId: string): boolean => {
    return favoriteIds.has(diningSpotId);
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
