/**
 * Preferences Service - Single Source of Truth
 * 
 * Follows industry best practices:
 * - Single source of truth (database)
 * - Simple, predictable state management
 * - No complex multi-key storage
 * - Clear lifecycle
 */

import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearRecommendationsCache } from './offlineCache';
import { supabase } from './supabase';

const PREFERENCES_CACHE_KEY = 'user_preferences_cache';

export interface UserPreferences {
  user_id: string;
  food_categories: string[];
  budget_ranges: number[];
  dining_preferences: string[];
  is_completed: boolean;
  updated_at: string;
}

/**
 * Check if user has completed preferences setup
 * Uses database as single source of truth
 * 
 * Returns true if:
 * - User has a preferences record (even if empty) - means they've seen the setup
 */
export async function hasCompletedPreferences(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      logger.error('[PreferencesService] Error checking preferences:', error);
      return false;
    }

    // If a record exists, user has completed the setup (even if they skipped)
    const hasSeenSetup = !!data;

    return hasSeenSetup;
  } catch (error) {
    logger.error('[PreferencesService] Exception checking preferences:', error);
    return false;
  }
}

/**
 * Check if user has actually selected any preferences
 * Used for UI display (showing "Popular" vs "For You")
 */
export async function hasSelectedPreferences(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('food_categories')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      logger.error('[PreferencesService] Error checking selected preferences:', error);
      return false;
    }

    // Check if they have at least one category selected
    const hasCategories = data?.food_categories && 
                         Array.isArray(data.food_categories) && 
                         data.food_categories.length > 0;

    return hasCategories;
  } catch (error) {
    logger.error('[PreferencesService] Exception checking selected preferences:', error);
    return false;
  }
}

/**
 * Save user preferences
 */
export async function savePreferences(
  userId: string,
  categories: string[]
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('user_preferences')
      .upsert({
        user_id: userId,
        food_categories: categories,
        budget_ranges: [],
        dining_preferences: [],
        updated_at: new Date().toISOString(),
      }, { 
        onConflict: 'user_id'
      });

    if (error) {
      logger.error('[PreferencesService] Save error:', error);
      return { success: false, error: error.message };
    }

    // Clear caches after successful save (fire-and-forget to not block navigation)
    clearPreferencesCache();
    clearRecommendationsCache();

    logger.log('[PreferencesService] Preferences saved successfully, caches cleared');
    return { success: true };
  } catch (error: any) {
    logger.error('[PreferencesService] Exception saving preferences:', error);
    return { success: false, error: error?.message || 'Unknown error' };
  }
}

/**
 * Load user preferences
 */
export async function loadPreferences(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('food_categories')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      logger.error('[PreferencesService] Load error:', error);
      return [];
    }

    return data?.food_categories || [];
  } catch (error) {
    logger.error('[PreferencesService] Exception loading preferences:', error);
    return [];
  }
}

/**
 * Clear local preferences cache
 * Called on logout or after preferences update
 */
export async function clearPreferencesCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PREFERENCES_CACHE_KEY);
    
    // Also clear old keys from previous implementation
    const keys = await AsyncStorage.getAllKeys();
    const oldKeys = keys.filter(key => 
      key.includes('preferencesCompleted') || 
      key.includes('preferencesChecked')
    );
    
    if (oldKeys.length > 0) {
      await AsyncStorage.multiRemove(oldKeys);
    }
  } catch (error) {
    logger.error('[PreferencesService] Error clearing cache:', error);
  }
}
