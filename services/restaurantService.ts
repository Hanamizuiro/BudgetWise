import { supabase } from './supabase'; // Assuming supabase.ts is in the same directory

// Define and export a type for your data for app-wide type safety
export type DiningSpot = {
    dining_spot_id: string;
    name: string;
    description: string;
    longitude: number;
    latitude: number;
    average_price: number;
    primary_photo_url: string;
    average_rating?: number; // Added for sorting
    total_reviews?: number; // Added for sorting
};

export type SortOption = 'none' | 'closest' | 'highest-rated';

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

// Updated function to filter by budget with sorting options
export const getDiningSpots = async (
    budget?: string,
    sortBy: SortOption = 'none',
    userLocation?: { latitude: number; longitude: number }
): Promise<DiningSpot[]> => {
    let query = supabase.from('dining_spots').select('*');

    // If a valid budget is provided, apply the filter
    if (budget && !isNaN(parseFloat(budget)) && parseFloat(budget) > 0) {
        query = query.lte('average_price', parseFloat(budget));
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