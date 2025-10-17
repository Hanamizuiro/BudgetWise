import { RealtimeChannel } from '@supabase/supabase-js';
import { DiningSpot } from './restaurantService';
import { supabase } from './supabase';

// Type for favorite record in database
export type Favorite = {
  id: string;
  user_id: string;
  dining_spot_id: string;
  restaurant_data: DiningSpot;
  created_at: string;
};

// Type for creating a favorite
export type CreateFavorite = {
  user_id: string;
  dining_spot_id: string;
  restaurant_data: DiningSpot;
};

/**
 * Add a restaurant to user's favorites
 */
export const addFavorite = async (
  userId: string,
  diningSpot: DiningSpot
): Promise<{ data: Favorite | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('user_favorites')
      .insert({
        user_id: userId,
        dining_spot_id: diningSpot.dining_spot_id,
        restaurant_data: diningSpot,
      })
      .select()
      .single();

    if (error) {
      // Handle unique constraint violation
      if (error.code === '23505') {
        return {
          data: null,
          error: new Error('This restaurant is already in your favorites'),
        };
      }
      console.error('Error adding favorite:', error);
      return { data: null, error: new Error(error.message) };
    }

    return { data: data as Favorite, error: null };
  } catch (error) {
    console.error('Unexpected error adding favorite:', error);
    return {
      data: null,
      error: error instanceof Error ? error : new Error('Failed to add favorite'),
    };
  }
};

/**
 * Remove a restaurant from user's favorites
 */
export const removeFavorite = async (
  userId: string,
  diningSpotId: string
): Promise<{ error: Error | null }> => {
  try {
    const { error } = await supabase
      .from('user_favorites')
      .delete()
      .eq('user_id', userId)
      .eq('dining_spot_id', diningSpotId);

    if (error) {
      console.error('Error removing favorite:', error);
      return { error: new Error(error.message) };
    }

    return { error: null };
  } catch (error) {
    console.error('Unexpected error removing favorite:', error);
    return {
      error: error instanceof Error ? error : new Error('Failed to remove favorite'),
    };
  }
};

/**
 * Get all favorites for a user
 */
export const getFavorites = async (
  userId: string
): Promise<{ data: Favorite[]; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('user_favorites')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching favorites:', error);
      return { data: [], error: new Error(error.message) };
    }

    return { data: (data as Favorite[]) || [], error: null };
  } catch (error) {
    console.error('Unexpected error fetching favorites:', error);
    return {
      data: [],
      error: error instanceof Error ? error : new Error('Failed to fetch favorites'),
    };
  }
};

/**
 * Check if a restaurant is in user's favorites
 */
export const isFavorite = async (
  userId: string,
  diningSpotId: string
): Promise<{ isFavorite: boolean; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('user_favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('dining_spot_id', diningSpotId)
      .maybeSingle();

    if (error) {
      console.error('Error checking favorite:', error);
      return { isFavorite: false, error: new Error(error.message) };
    }

    return { isFavorite: !!data, error: null };
  } catch (error) {
    console.error('Unexpected error checking favorite:', error);
    return {
      isFavorite: false,
      error: error instanceof Error ? error : new Error('Failed to check favorite'),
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
      .from('user_favorites')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (error) {
      console.error('Error counting favorites:', error);
      return { count: 0, error: new Error(error.message) };
    }

    return { count: count || 0, error: null };
  } catch (error) {
    console.error('Unexpected error counting favorites:', error);
    return {
      count: 0,
      error: error instanceof Error ? error : new Error('Failed to count favorites'),
    };
  }
};

/**
 * Toggle favorite status (add if not favorite, remove if favorite)
 */
export const toggleFavorite = async (
  userId: string,
  diningSpot: DiningSpot
): Promise<{ isFavorite: boolean; error: Error | null }> => {
  try {
    // Check current status
    const { isFavorite: currentStatus, error: checkError } = await isFavorite(
      userId,
      diningSpot.dining_spot_id
    );

    if (checkError) {
      return { isFavorite: false, error: checkError };
    }

    if (currentStatus) {
      // Remove from favorites
      const { error } = await removeFavorite(userId, diningSpot.dining_spot_id);
      if (error) {
        return { isFavorite: true, error };
      }
      return { isFavorite: false, error: null };
    } else {
      // Add to favorites
      const { error } = await addFavorite(userId, diningSpot);
      if (error) {
        return { isFavorite: false, error };
      }
      return { isFavorite: true, error: null };
    }
  } catch (error) {
    console.error('Unexpected error toggling favorite:', error);
    return {
      isFavorite: false,
      error: error instanceof Error ? error : new Error('Failed to toggle favorite'),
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
      'postgres_changes',
      {
        event: '*', // Listen to all events (INSERT, UPDATE, DELETE)
        schema: 'public',
        table: 'user_favorites',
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
export const unsubscribeFavorites = async (channel: RealtimeChannel): Promise<void> => {
  await supabase.removeChannel(channel);
};

/**
 * Batch check if multiple restaurants are favorites
 */
export const checkMultipleFavorites = async (
  userId: string,
  diningSpotIds: string[]
): Promise<{ favorites: Set<string>; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('user_favorites')
      .select('dining_spot_id')
      .eq('user_id', userId)
      .in('dining_spot_id', diningSpotIds);

    if (error) {
      console.error('Error checking multiple favorites:', error);
      return { favorites: new Set(), error: new Error(error.message) };
    }

    const favoriteIds = new Set(data?.map((f) => f.dining_spot_id) || []);
    return { favorites: favoriteIds, error: null };
  } catch (error) {
    console.error('Unexpected error checking multiple favorites:', error);
    return {
      favorites: new Set(),
      error: error instanceof Error ? error : new Error('Failed to check favorites'),
    };
  }
};
