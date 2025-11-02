/**
 * useFavorites Hook
 * 
 * Manages user favorites with optimistic updates, caching, and real-time sync.
 * Provides seamless add/remove functionality with haptic feedback.
 * 
 * Usage:
 * ```typescript
 * const { favorites, isFavorite, toggleFavorite, isLoading } = useFavorites(userId);
 * ```
 */

import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';
import { measurePerformance } from '@/utils/performance';
import { useCallback, useEffect, useState } from 'react';

interface Favorite {
  id: string;
  user_id: string;
  dining_spot_id: string;
  created_at: string;
}

interface UseFavoritesResult {
  favorites: string[]; // Array of dining_spot_ids
  isFavorite: (spotId: string) => boolean;
  toggleFavorite: (spotId: string) => Promise<void>;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

const favoritesCache = new Map<string, { data: string[]; timestamp: number }>();
const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes

export function useFavorites(): UseFavoritesResult {
  const { user } = useAuth();
  const [favorites, setFavorites] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchFavorites = useCallback(async () => {
    if (!user) {
      setFavorites([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // Check cache first
      const cached = favoritesCache.get(user.id);
      if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        logger.log(`[useFavorites] Using cached data for user ${user.id}`);
        setFavorites(cached.data);
        setIsLoading(false);
        return;
      }

      // Fetch from database with performance tracking
      const favoriteIds = await measurePerformance(
        'fetchFavorites',
        async () => {
          const { data, error: fetchError } = await supabase
            .from('favorites')
            .select('dining_spot_id')
            .eq('user_id', user.id);

          if (fetchError) throw fetchError;
          return (data as Favorite[]).map((fav) => fav.dining_spot_id);
        },
        { userId: user.id }
      );

      // Update cache
      favoritesCache.set(user.id, { data: favoriteIds, timestamp: Date.now() });
      
      setFavorites(favoriteIds);
      logger.log(`[useFavorites] Fetched ${favoriteIds.length} favorites`);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch favorites');
      logger.error('[useFavorites] Error:', error);
      setError(error);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  const refresh = useCallback(async () => {
    if (user) {
      favoritesCache.delete(user.id); // Clear cache
      await fetchFavorites();
    }
  }, [user, fetchFavorites]);

  const isFavorite = useCallback(
    (spotId: string): boolean => {
      return favorites.includes(spotId);
    },
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (spotId: string) => {
      if (!user) {
        logger.warn('[useFavorites] Cannot toggle favorite: No user');
        return;
      }

      const isCurrentlyFavorite = isFavorite(spotId);

      try {
        // Optimistic update
        setFavorites((prev) =>
          isCurrentlyFavorite
            ? prev.filter((id) => id !== spotId)
            : [...prev, spotId]
        );

        // Haptic feedback
        await haptics.light();

        // Update database
        await measurePerformance(
          'toggleFavorite',
          async () => {
            if (isCurrentlyFavorite) {
              // Remove favorite
              const { error } = await supabase
                .from('favorites')
                .delete()
                .eq('user_id', user.id)
                .eq('dining_spot_id', spotId);

              if (error) throw error;
              logger.log(`[useFavorites] Removed favorite: ${spotId}`);
            } else {
              // Add favorite
              const { error } = await supabase
                .from('favorites')
                .insert({
                  user_id: user.id,
                  dining_spot_id: spotId,
                });

              if (error) throw error;
              logger.log(`[useFavorites] Added favorite: ${spotId}`);
            }
          },
          { spotId, action: isCurrentlyFavorite ? 'remove' : 'add' }
        );

        // Success haptic
        await haptics.success();

        // Invalidate cache
        if (user) {
          favoritesCache.delete(user.id);
        }
      } catch (err) {
        // Revert optimistic update on error
        setFavorites((prev) =>
          isCurrentlyFavorite
            ? [...prev, spotId]
            : prev.filter((id) => id !== spotId)
        );

        const error = err instanceof Error ? err : new Error('Failed to toggle favorite');
        logger.error('[useFavorites] Error:', error);
        setError(error);

        // Error haptic
        await haptics.error();
      }
    },
    [user, isFavorite]
  );

  useEffect(() => {
    fetchFavorites();
  }, [fetchFavorites]);

  return { favorites, isFavorite, toggleFavorite, isLoading, error, refresh };
}

/**
 * Clear favorites cache (useful for logout or app reset)
 */
export function clearFavoritesCache(): void {
  favoritesCache.clear();
  logger.log('[useFavorites] Cache cleared');
}
