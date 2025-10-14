import { supabase } from './supabase';

export const getDiningSpots = async () => {
  const { data, error } = await supabase
    .from('dining_spots')
    .select('*');

  if (error) {
    console.error('Error fetching dining spots:', error);
    return [];
  }

  return data;
};