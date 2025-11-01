import { supabase } from './supabase'; // Assuming supabase.ts is in the same directory

// Define and export a type for your data for app-wide type safety
export type DiningSpot = {
    id: string;                          // Changed from dining_spot_id
    name: string;
    description: string | null;
    address: string | null;              // NEW: Restaurant address
    longitude: number;
    latitude: number;
    price_range: number;                 // Changed from average_price (1-4 scale: $, $$, $$$, $$$$)
    min_price: number | null;            // NEW: Minimum menu item price (auto-calculated)
    max_price: number | null;            // NEW: Maximum menu item price (auto-calculated)
    price_range_text: string | null;     // NEW: Human-readable price range (e.g., "₱50 - ₱400")
    food_category: string | null;        // Food category (e.g., Fast Food, Street Food, Filipino Cuisine, etc.)
    image_url: string | null;            // Changed from primary_photo_url
    logo_image: string | null;           // NEW: Restaurant logo URL (different from main image)
    phone: string | null;                // NEW: Phone number
    website: string | null;              // NEW: Website URL
    foodpanda_url: string | null;        // NEW: Foodpanda storefront link
    hours: string | null;                // NEW: Operating hours
    average_rating: number;              // Auto-calculated by database trigger
    total_reviews: number;               // Auto-calculated by database trigger
    created_at: string;
    updated_at: string;
};

export type SortOption = 'none' | 'closest' | 'highest-rated' | 'budget' | 'moderate' | 'upscale' | 'fine-dining' | 'recommended';

/**
 * Get personalized restaurant recommendations based on user preferences
 */
export const getPersonalizedRecommendations = async (
    userId: string,
    limit: number = 10
): Promise<DiningSpot[]> => {
    try {
        const { data, error } = await supabase.rpc('get_personalized_recommendations', {
            user_id_input: userId,
            limit_count: limit,
        });

        if (error) {
            console.error('Error fetching personalized recommendations:', error);
            // Fallback to the most reviewed restaurants so users still see popular spots
            return getTopReviewedRestaurants(limit);
        }

        if (!data || data.length === 0) {
            console.log('[Recommendations] No personalized results yet, falling back to most reviewed spots');
            return getTopReviewedRestaurants(limit);
        }

        return data;
    } catch (error) {
        console.error('Error in getPersonalizedRecommendations:', error);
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
        console.error('Error fetching top-rated restaurants:', error);
        return [];
    }

    return data || [];
};

/**
 * Get top most reviewed restaurants (sorted by review count)
 */
export const getTopReviewedRestaurants = async (limit: number = 3): Promise<DiningSpot[]> => {
    const { data, error } = await supabase
        .from('dining_spots')
        .select('*')
        .order('total_reviews', { ascending: false })
        .order('average_rating', { ascending: false })
        .limit(limit);

    if (error) {
        console.error('Error fetching top-reviewed restaurants:', error);
        return [];
    }

    return data || [];
};

/**
 * Calculate distance between two coordinates using Haversine formula
 * Returns distance in kilometers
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
        // Only show restaurants where the minimum price is <= user's budget
        // This means they can afford at least one item
        query = query.lte('min_price', maxBudget);
    }

    // Filter by price category from sort option
    if (sortBy === 'budget') {
        query = query.eq('price_range', 1);
    } else if (sortBy === 'moderate') {
        query = query.eq('price_range', 2);
    } else if (sortBy === 'upscale') {
        query = query.eq('price_range', 3);
    } else if (sortBy === 'fine-dining') {
        query = query.eq('price_range', 4);
    }

    const { data, error } = await query;

    if (error) {
        console.error('Error fetching dining spots:', error);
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
        console.error('Error fetching dining spot:', error);
        return null;
    }

    return data;
};

/**
 * Get nearby dining spots using PostGIS earth_distance function
 * This uses the database's spatial functions for accurate distance calculation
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
        console.error('Error fetching nearby dining spots:', error);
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
        console.error('Error searching dining spots:', error);
        return [];
    }

    return data || [];
};