/**
 * Preferences Service - Single Source of Truth
 *
 * Follows industry best practices:
 * - Single source of truth (database)
 * - Simple, predictable state management
 * - No complex multi-key storage
 * - Clear lifecycle
 */

import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearRecommendationsCache } from "./offlineCache";
import { supabase } from "./supabase";

const PREFERENCES_CACHE_KEY = "user_preferences_cache";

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
export async function hasCompletedPreferences(
  userId: string,
): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("user_preferences")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      logger.error("[PreferencesService] Error checking preferences:", error);
      return false;
    }

    // If a record exists, user has completed the setup (even if they skipped)
    const hasSeenSetup = !!data;

    return hasSeenSetup;
  } catch (error) {
    logger.error("[PreferencesService] Exception checking preferences:", error);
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
      .from("user_preferences")
      .select("food_categories")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      logger.error(
        "[PreferencesService] Error checking selected preferences:",
        error,
      );
      return false;
    }

    // Check if they have at least one category selected
    const hasCategories =
      Array.isArray(data?.food_categories) && data.food_categories.length > 0;

    return hasCategories;
  } catch (error) {
    logger.error(
      "[PreferencesService] Exception checking selected preferences:",
      error,
    );
    return false;
  }
}

/**
 * Save user preferences
 */
export async function savePreferences(
  userId: string,
  categories: string[],
): Promise<{ success: boolean; error?: string }> {
  try {
    // First, ensure we have a valid session by checking and refreshing if needed
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      // Try to recover the session - this can happen if the token was stored but not loaded
      logger.log(
        "[PreferencesService] No session, checking if we can recover...",
      );

      // Force a session refresh attempt
      const { error: refreshError } = await supabase.auth.refreshSession();

      if (refreshError) {
        // Check if it's actually a missing session vs an error
        if (
          refreshError.message?.includes("session missing") ||
          refreshError.name === "AuthSessionMissingError"
        ) {
          logger.warn(
            "[PreferencesService] No session available - user may need to re-authenticate",
          );
          // Continue anyway - RLS will handle the rejection if truly not authenticated
        } else {
          logger.error(
            "[PreferencesService] Session refresh error:",
            refreshError,
          );
        }
      }
    }

    logger.log("[PreferencesService] Saving preferences for user:", userId);

    const { error } = await supabase.from("user_preferences").upsert(
      {
        user_id: userId,
        food_categories: categories,
        budget_ranges: [],
        dining_preferences: [],
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id",
      },
    );

    if (error) {
      logger.error("[PreferencesService] Save error:", error);
      return { success: false, error: error.message };
    }

    // Clear caches after successful save (fire-and-forget to not block navigation)
    clearPreferencesCache();
    clearRecommendationsCache();

    logger.log(
      "[PreferencesService] Preferences saved successfully, caches cleared",
    );
    return { success: true };
  } catch (error: unknown) {
    logger.error("[PreferencesService] Exception saving preferences:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return { success: false, error: message };
  }
}

/**
 * Load user preferences
 */
export async function loadPreferences(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("user_preferences")
      .select("food_categories")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      logger.error("[PreferencesService] Load error:", error);
      return [];
    }

    return data?.food_categories || [];
  } catch (error) {
    logger.error("[PreferencesService] Exception loading preferences:", error);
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
    const oldKeys = keys.filter(
      (key) =>
        key.includes("preferencesCompleted") ||
        key.includes("preferencesChecked"),
    );

    if (oldKeys.length > 0) {
      await AsyncStorage.multiRemove(oldKeys);
    }
  } catch (error) {
    logger.error("[PreferencesService] Error clearing cache:", error);
  }
}
