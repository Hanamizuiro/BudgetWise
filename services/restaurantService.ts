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
};

// Updated function to filter by budget with proper typing
export const getDiningSpots = async (budget?: string): Promise<DiningSpot[]> => {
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

    return (data as DiningSpot[]) || [];
};