import { DiningSpot as DiningSpotType, SortOption as SortOptionType } from '@/types';
import { logger } from '@/utils/logger';
import { isOnline } from './networkDetector';
import {
    cacheDiningSpots,
    cacheRecommendations,
    getCachedDiningSpots,
    getCachedRecommendations,
    updateLastSyncTime
} from './offlineCache';
import { supabase } from './supabase';

// Re-export types from centralized location for backward compatibility
export type DiningSpot = DiningSpotType;
export type SortOption = SortOptionType;

const PRICE_RANGE_FALLBACK: Record<number, string> = {
    1: '₱0-100',
    2: '₱101-300',
    3: '₱301-600',
    4: '₱601+',
};

const formatPeso = (value: number) => `₱${Math.round(value).toLocaleString('en-PH')}`;

export const formatPriceRange = (
    spot: Partial<Pick<DiningSpot, 'price_range_text' | 'min_price' | 'max_price' | 'price_range'>>
): string => {
    const text = spot.price_range_text?.trim();
    if (text) {
        return text;
    }

    if (typeof spot.min_price === 'number' && typeof spot.max_price === 'number') {
        return `${formatPeso(spot.min_price)} - ${formatPeso(spot.max_price)}`;
    }

    if (typeof spot.price_range === 'number') {
        return PRICE_RANGE_FALLBACK[spot.price_range] ?? 'Price not set';
    }

    return 'Price not set';
};

/**
 * Get personalized restaurant recommendations based on user preferences
 */
export const getPersonalizedRecommendations = async (
    userId: string,
    limit: number = 10
): Promise<DiningSpot[]> => {
    if (!userId) {
        logger.warn('[Recommendations] Missing userId, returning fallback list');
        return getTopReviewedRestaurants(limit);
    }

    try {
        const { data: preferences, error: preferencesError } = await supabase
            .from('user_preferences')
            .select('food_categories')
            .eq('user_id', userId)
            .maybeSingle<{ food_categories: string[] | null }>();

        if (preferencesError) {
            logger.error('[Recommendations] Failed to load user preferences, using fallback list:', preferencesError);
            return getTopReviewedRestaurants(limit);
        }

        const hasCuisineSelections = Boolean(
            preferences?.food_categories &&
            Array.isArray(preferences.food_categories) &&
            preferences.food_categories.length > 0,
        );

        if (!hasCuisineSelections) {
            logger.log('[Recommendations] No saved cuisine preferences found, returning fallback list');
            return getTopReviewedRestaurants(limit);
        }

        const { data, error } = await supabase.rpc('get_personalized_recommendations', {
            user_id_input: userId,
            limit_count: limit,
        });

        if (error) {
            logger.error('Error fetching personalized recommendations:', error);
            // Fallback to the most reviewed restaurants so users still see popular spots
            return getTopReviewedRestaurants(limit);
        }

        if (!data || data.length === 0) {
            logger.log('[Recommendations] No personalized results yet, falling back to most reviewed spots');
            return getTopReviewedRestaurants(limit);
        }

        return data;
    } catch (error) {
        logger.error('Error in getPersonalizedRecommendations:', error);
        return getTopReviewedRestaurants(limit);
    }
};

/**
 * Get top-rated restaurants as fallback for new users
 */
export const getTopRatedRestaurants = async (limit: number = 10): Promise<DiningSpot[]> => {
    const { data, error } = await supabase
        .from('dining_spots')
        .select('*')
        .order('average_rating', { ascending: false })
        .order('total_reviews', { ascending: false })
        .limit(limit);

    if (error) {
        logger.error('Error fetching top-rated restaurants:', error);
        return [];
    }

    return data || [];
};

/**
 * Get top most reviewed restaurants (sorted by review count)
 * Only returns restaurants that actually have reviews
 */
export const getTopReviewedRestaurants = async (limit: number = 10): Promise<DiningSpot[]> => {
    const { data, error } = await supabase
        .from('dining_spots')
        .select('*')
        .gt('total_reviews', 0) // Only restaurants with at least 1 review
        .order('total_reviews', { ascending: false })
        .order('average_rating', { ascending: false })
        .limit(limit);

    if (error) {
        logger.error('Error fetching top-reviewed restaurants:', error);
        return [];
    }

    return data || [];
};

/**
 * Calculate distance between two coordinates using Haversine formula
 * Returns distance in kilometers

* 
 * @param lat1 - Latitude of first point (in degrees)
 * @param lon1 - Longitude of first point (in degrees)
 * @param lat2 - Latitude of second point (in degrees)
 * @param lon2 - Longitude of second point (in degrees)
 * @returns Distance in kilometers
 * 
 * @remarks
 * Uses the Haversine formula for calculating great-circle distances between two points
 * on a sphere given their longitudes and latitudes. Earth's radius is assumed to be 6371 km.
 * 
 * @example
 * ```typescript
 * const distance = calculateDistance(14.8578, 120.8136, 14.5995, 120.9842);
 * console.log(`Distance: ${distance.toFixed(2)} km`); // Distance: 44.32 km
 * ```
 */
export const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};

// Updated function to filter by actual budget amount with sorting options
export const getDiningSpots = async (
    maxBudget?: number,                  // Actual peso amount (e.g., 10, 50, 100)
    sortBy: SortOption = 'none',
    userLocation?: { latitude: number; longitude: number }
): Promise<DiningSpot[]> => {
    let query = supabase.from('dining_spots').select('*');

    // Filter by actual budget amount - show restaurants with menu items <= budget
    if (maxBudget && maxBudget > 0) {
        // Show restaurants where the minimum price is <= user's budget
        // This means they can afford at least one item
        query = query.lte('min_price', maxBudget);
        // Ensure min_price is not null
        query = query.not('min_price', 'is', null);
    }

    const { data, error } = await query;

    if (error) {
        logger.error('Error fetching dining spots:', error);
        return [];
    }

    let spots = (data as DiningSpot[]) || [];

    // Apply sorting
    if (sortBy === 'closest' && userLocation) {
        spots = spots
            .map(spot => ({
                ...spot,
                distance: calculateDistance(
                    userLocation.latitude,
                    userLocation.longitude,
                    spot.latitude,
                    spot.longitude
                )
            }))
            .sort((a, b) => (a.distance || 0) - (b.distance || 0));
    } else if (sortBy === 'highest-rated') {
        spots = spots.sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0));
    }

    return spots;
};

/**
 * Get a single dining spot by ID
 */
export const getDiningSpotById = async (id: string): Promise<DiningSpot | null> => {
    const { data, error } = await supabase
        .from('dining_spots')
        .select('*')
        .eq('id', id)
        .single();

    if (error) {
        logger.error('Error fetching dining spot:', error);
        return null;
    }

    return data;
};

/**
 * Get nearby dining spots using PostGIS earth_distance function
 * This uses the database's spatial functions for accurate distance calculation
 * 
 * @param latitude - User's current latitude
 * @param longitude - User's current longitude
 * @param radiusMiles - Search radius in miles (default: 5)
 * @param limit - Maximum number of results to return (default: 20)
 * @returns Promise resolving to array of dining spots with distance_miles property
 * 
 * @remarks
 * Uses PostgreSQL's PostGIS extension for accurate geospatial queries.
 * Results are sorted by distance (closest first).
 * Distance is calculated using earth_distance function which accounts for Earth's curvature.
 * 
 * @example
 * ```typescript
 * // Get restaurants within 3 miles of BSU
 * const nearby = await getNearbyDiningSpots(14.8578, 120.8136, 3, 10);
 * nearby.forEach(spot => {
 *   console.log(`${spot.name}: ${spot.distance_miles.toFixed(2)} miles away`);
 * });
 * ```
 */
export const getNearbyDiningSpots = async (
    latitude: number,
    longitude: number,
    radiusMiles: number = 5,
    limit: number = 20
): Promise<(DiningSpot & { distance_miles: number })[]> => {
    const { data, error } = await supabase.rpc('get_nearby_dining_spots', {
        user_latitude: latitude,
        user_longitude: longitude,
        radius_miles: radiusMiles,
        result_limit: limit,
    });

    if (error) {
        logger.error('Error fetching nearby dining spots:', error);
        return [];
    }

    return data || [];
};

/**
 * Search dining spots by name, price range, and minimum rating
 */
export const searchDiningSpots = async (
    searchQuery?: string,
    maxPriceRange?: number,
    minRating?: number,
    limit: number = 20
): Promise<DiningSpot[]> => {
    const { data, error } = await supabase.rpc('search_dining_spots', {
        search_query: searchQuery || null,
        max_price_range: maxPriceRange || null,
        min_rating: minRating || null,
        result_limit: limit,
    });

    if (error) {
        logger.error('Error searching dining spots:', error);
        return [];
    }

    return data || [];
};

// ============================================================================
// OFFLINE SUPPORT FUNCTIONS
// ============================================================================

/**
 * Get dining spots with offline support
 * Strategy: Show cached data immediately, then update in background if online
 * 
 * @param maxBudget - Filter by maximum budget
 * @param sortBy - Sort option
 * @param userLocation - User's current location for distance calculation
 * @returns Promise<DiningSpot[]>
 */
export const getDiningSpotsOffline = async (
    maxBudget?: number,
    sortBy: SortOption = 'none',
    userLocation?: { latitude: number; longitude: number }
): Promise<DiningSpot[]> => {
    try {
        logger.log('[getDiningSpotsOffline] Called with:', { 
            maxBudget, 
            sortBy, 
            hasLocation: !!userLocation,
            isOnline: isOnline() 
        });
        
        // STEP 1: Try cache first for instant load
        const cached = await getCachedDiningSpots();
        
        if (cached && cached.length > 0) {
            logger.log('[Offline] Using cached dining spots:', cached.length);
            
            // Apply filters to cached data
            let filteredSpots = applyFiltersToSpots(cached, maxBudget, sortBy, userLocation);
            
            logger.log('[Offline] After filtering:', { 
                original: cached.length, 
                filtered: filteredSpots.length,
                maxBudget,
                sortBy
            });
            
            // Background refresh if online (non-blocking)
            if (isOnline()) {
                refreshDiningSpotsInBackground(maxBudget, sortBy, userLocation);
            }
            
            return filteredSpots;
        }

        // STEP 2: No cache available
        if (!isOnline()) {
            logger.warn('[Offline] No cached data and device is offline');
            return [];
        }

        // STEP 3: Fetch fresh data
        logger.log('[Offline] Fetching fresh data from database');
        // CRITICAL FIX: Always fetch ALL spots without filters for caching
        // Apply filters client-side after caching
        const allSpots = await getDiningSpots(undefined, 'none', userLocation);
        
        logger.log('[Offline] Fetched fresh spots:', allSpots.length);
        
        // Cache the raw unfiltered data for future offline use
        if (allSpots && allSpots.length > 0) {
            await cacheDiningSpots(allSpots);
            await updateLastSyncTime();
        }
        
        // Now apply filters to the fresh data before returning
        const filteredSpots = applyFiltersToSpots(allSpots, maxBudget, sortBy, userLocation);
        logger.log('[Offline] After applying filters to fresh data:', filteredSpots.length);
        
        return filteredSpots;
    } catch (error) {
        logger.error('[Offline] Error in getDiningSpotsOffline:', error);
        
        // Fallback to cache on error
        const cached = await getCachedDiningSpots();
        return cached || [];
    }
};

/**
 * Background refresh for dining spots (non-blocking)
 * Updates cache silently without affecting UI
 */
async function refreshDiningSpotsInBackground(
    maxBudget?: number,
    sortBy: SortOption = 'none',
    userLocation?: { latitude: number; longitude: number }
): Promise<void> {
    try {
        // CRITICAL FIX: Always fetch ALL spots without filters for caching
        // Filters should only be applied client-side, not cached
        const freshSpots = await getDiningSpots(undefined, 'none', userLocation);
        
        if (freshSpots && freshSpots.length > 0) {
            await cacheDiningSpots(freshSpots);
            await updateLastSyncTime();
            logger.log('[Offline] Background sync complete:', freshSpots.length);
        }
    } catch (error) {
        // Silently fail background sync - don't affect user experience
        logger.error('[Offline] Background sync failed (non-critical):', error);
    }
}

/**
 * Apply filters to cached spots (client-side filtering)
 * Used when working with cached data
 */
/**
 * Apply filters to dining spots (client-side filtering)
 * Used when working with cached data to avoid cache invalidation issues
 * 
 * @param spots - Array of dining spots to filter
 * @param maxBudget - Maximum budget filter (shows restaurants where user can afford at least one item)
 * @param sortBy - Sort option (none, closest, highest-rated, recommended)
 * @param userLocation - User's current location for distance calculation (required for 'closest' sort)
 * @returns Filtered and sorted array of dining spots
 * 
 * @remarks
 * This function always operates on the provided spots array without fetching new data.
 * Budget filter: Only shows restaurants where min_price <= maxBudget
 * Distance sort: Requires userLocation parameter
 * 
 * @example
 * ```typescript
 * const filteredSpots = applyFiltersToSpots(
 *   cachedSpots,
 *   100, // ₱100 budget
 *   'closest',
 *   { latitude: 14.8578, longitude: 120.8136 }
 * );
 * ```
 */
function applyFiltersToSpots(
    spots: DiningSpot[],
    maxBudget?: number,
    sortBy: SortOption = 'none',
    userLocation?: { latitude: number; longitude: number }
): DiningSpot[] {
    logger.log('[applyFiltersToSpots] Input:', { 
        spotsCount: spots.length, 
        maxBudget, 
        maxBudgetType: typeof maxBudget,
        maxBudgetIsUndefined: maxBudget === undefined,
        sortBy 
    });
    
    let filtered = [...spots];

    // Budget filter - show restaurants where user can afford at least one item
    if (maxBudget && maxBudget > 0) {
        logger.log('[applyFiltersToSpots] Applying budget filter, maxBudget:', maxBudget);
        filtered = filtered.filter(spot => 
            spot.min_price !== null && 
            spot.min_price !== undefined && 
            spot.min_price <= maxBudget
        );
        logger.log('[applyFiltersToSpots] After budget filter:', filtered.length);
    } else {
        logger.log('[applyFiltersToSpots] No budget filter applied (maxBudget is undefined or 0)');
    }

    // Apply sorting
    if (sortBy === 'closest' && userLocation) {
        filtered = filtered
            .map(spot => ({
                ...spot,
                distance: calculateDistance(
                    userLocation.latitude,
                    userLocation.longitude,
                    spot.latitude,
                    spot.longitude
                )
            }))
            .sort((a, b) => (a.distance || 0) - (b.distance || 0));
    } else if (sortBy === 'highest-rated') {
        filtered = filtered.sort((a, b) => (b.average_rating || 0) - (a.average_rating || 0));
    }

    logger.log('[applyFiltersToSpots] Final result:', filtered.length);
    return filtered;
}

/**
 * Get personalized recommendations with offline support
 * 
 * @param userId - User ID for personalized recommendations
 * @param limit - Maximum number of recommendations
 * @returns Promise<DiningSpot[]>
 */
export const getPersonalizedRecommendationsOffline = async (
    userId: string,
    limit: number = 10
): Promise<DiningSpot[]> => {
    if (!userId) {
        logger.warn('[Recommendations] Missing userId, returning fallback');
        return getTopReviewedRestaurants(limit);
    }

    try {
        // Try cache first
        const cached = await getCachedRecommendations();
        
        if (cached && cached.length > 0) {
            logger.log('[Offline] Using cached recommendations:', cached.length);
            
            // Background refresh if online (fire and forget)
            if (isOnline()) {
                // Don't await - this is intentionally fire-and-forget
                getPersonalizedRecommendations(userId, limit)
                    .then(async (fresh) => {
                        if (fresh && fresh.length > 0) {
                            await cacheRecommendations(fresh);
                            logger.log('[Offline] Recommendations updated in background');
                        }
                    })
                    .catch(err => {
                        // Silently fail - don't affect user experience
                        logger.error('[Offline] Recommendations background sync failed (non-critical):', err);
                    });
            }
            
            return cached.slice(0, limit);
        }

        // No cache - check if online
        if (!isOnline()) {
            logger.warn('[Offline] No cached recommendations and offline');
            return getTopReviewedRestaurants(limit);
        }

        // Fetch fresh recommendations
        const recommendations = await getPersonalizedRecommendations(userId, limit);
        
        if (recommendations && recommendations.length > 0) {
            await cacheRecommendations(recommendations);
        }
        
        return recommendations;
    } catch (error) {
        logger.error('[Offline] Error in getPersonalizedRecommendationsOffline:', error);
        
        // Fallback to cache or top reviewed
        const cached = await getCachedRecommendations();
        return cached || getTopReviewedRestaurants(limit);
    }
};

/**
 * Retrieve the list of unique food categories available across dining spots.
 * Prefers cached data for offline support and falls back to Supabase when online.
 */
export const getAvailableFoodCategories = async (): Promise<string[]> => {
    try {
        const categories = new Set<string>();

        // Try cached dining spots first for instant/offline availability
        const cachedSpots = await getCachedDiningSpots();
        if (cachedSpots && cachedSpots.length > 0) {
            cachedSpots.forEach(spot => {
                const category = typeof spot.food_category === 'string' ? spot.food_category.trim() : '';
                if (category.length > 0) {
                    categories.add(category);
                }
            });
        }

        // If offline and we gathered categories from the cache, return them
        if (!isOnline() && categories.size > 0) {
            return Array.from(categories).sort((a, b) => a.localeCompare(b));
        }

        // If we still need categories (either cache empty or we're online and want fresh data)
        if (isOnline()) {
            const { data, error } = await supabase
                .from('dining_spots')
                .select('food_category')
                .not('food_category', 'is', null)
                .neq('food_category', '');

            if (error) {
                logger.error('[RestaurantService] Error fetching food categories:', error);
            } else if (Array.isArray(data)) {
                data.forEach(row => {
                    const category = typeof row.food_category === 'string' ? row.food_category.trim() : '';
                    if (category.length > 0) {
                        categories.add(category);
                    }
                });
            }
        }

        return Array.from(categories).sort((a, b) => a.localeCompare(b));
    } catch (error) {
        logger.error('[RestaurantService] Failed to assemble food categories:', error);
        return [];
    }
};

/**
 * Get restaurants owned by the current user, or all restaurants if user is an admin
 * Used by restaurant owners to manage their own restaurants
 * Admins can manage all restaurants for moderation and support purposes
 */
export const getOwnedRestaurants = async (): Promise<DiningSpot[]> => {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        
        if (!user) {
            logger.warn('[RestaurantService] No authenticated user');
            return [];
        }

        // Check if user is an admin
        const { data: adminData } = await supabase
            .from('admin_users')
            .select('role')
            .eq('user_id', user.id)
            .single();

        // If user is an admin, return all restaurants
        if (adminData) {
            logger.log('[RestaurantService] Admin user detected, fetching all restaurants');
            const { data, error } = await supabase
                .from('dining_spots')
                .select('*')
                .order('name', { ascending: true });

            if (error) {
                logger.error('[RestaurantService] Error fetching all restaurants for admin:', error);
                return [];
            }

            return (data as DiningSpot[]) || [];
        }

        // Get restaurants where the current user is the owner
        const { data, error } = await supabase
            .from('dining_spots')
            .select(`
                *,
                restaurant_owners!inner(user_id)
            `)
            .eq('restaurant_owners.user_id', user.id);

        if (error) {
            logger.error('[RestaurantService] Error fetching owned restaurants:', error);
            return [];
        }

        return (data as DiningSpot[]) || [];
    } catch (error) {
        logger.error('[RestaurantService] Error in getOwnedRestaurants:', error);
        return [];
    }
};