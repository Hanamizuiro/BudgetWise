import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MenuCategory, MenuItem } from './menuService';
import { DiningSpot } from './restaurantService';

// Cache keys
const CACHE_KEYS = {
  DINING_SPOTS: '@budgetwise_cache_dining_spots',
  FAVORITES: '@budgetwise_cache_favorites',
  MENU: '@budgetwise_cache_menu_',
  RECOMMENDATIONS: '@budgetwise_cache_recommendations',
  LAST_SYNC: '@budgetwise_last_sync',
};

// Cache expiration times (in milliseconds)
const CACHE_EXPIRATION = {
  DINING_SPOTS: 5 * 60 * 1000, // 5 minutes
  MENU: 10 * 60 * 1000, // 10 minutes
  RECOMMENDATIONS: 15 * 60 * 1000, // 15 minutes
};

interface CachedData<T> {
  data: T;
  timestamp: number;
  version: string; // For cache invalidation
}

const CACHE_VERSION = '1.0.0';

// ============================================================================
// Generic Cache Functions
// ============================================================================

/**
 * Save data to cache with timestamp
 */
async function saveToCache<T>(key: string, data: T): Promise<void> {
  try {
    const cachedData: CachedData<T> = {
      data,
      timestamp: Date.now(),
      version: CACHE_VERSION,
    };
    await AsyncStorage.setItem(key, JSON.stringify(cachedData));
    logger.log(`[Cache] Saved to ${key}`);
  } catch (error) {
    logger.error(`[Cache] Error saving to ${key}:`, error);
  }
}

/**
 * Get data from cache if not expired
 */
async function getFromCache<T>(
  key: string,
  maxAge: number
): Promise<T | null> {
  try {
    const cached = await AsyncStorage.getItem(key);
    if (!cached) return null;

    const cachedData: CachedData<T> = JSON.parse(cached);

    // Check version
    if (cachedData.version !== CACHE_VERSION) {
      logger.log(`[Cache] Version mismatch for ${key}, invalidating`);
      await AsyncStorage.removeItem(key);
      return null;
    }

    // Check expiration
    const age = Date.now() - cachedData.timestamp;
    if (age > maxAge) {
      logger.log(`[Cache] Expired data for ${key} (age: ${age}ms)`);
      // Don't remove expired cache - might be useful offline
      // Just return null to trigger fresh fetch
      return null;
    }

    logger.log(`[Cache] Retrieved from ${key} (age: ${age}ms)`);
    return cachedData.data;
  } catch (error) {
    logger.error(`[Cache] Error reading from ${key}:`, error);
    // If JSON parse fails, try to remove corrupted cache
    try {
      await AsyncStorage.removeItem(key);
      logger.log(`[Cache] Removed corrupted cache: ${key}`);
    } catch (removeError) {
      logger.error(`[Cache] Failed to remove corrupted cache:`, removeError);
    }
    return null;
  }
}

/**
 * Clear specific cache
 */
export async function clearCache(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
    logger.log(`[Cache] Cleared ${key}`);
  } catch (error) {
    logger.error(`[Cache] Error clearing ${key}:`, error);
  }
}

// ============================================================================
// Dining Spots Cache
// ============================================================================

export async function cacheDiningSpots(spots: DiningSpot[]): Promise<void> {
  await saveToCache(CACHE_KEYS.DINING_SPOTS, spots);
}

export async function getCachedDiningSpots(): Promise<DiningSpot[] | null> {
  return await getFromCache<DiningSpot[]>(
    CACHE_KEYS.DINING_SPOTS,
    CACHE_EXPIRATION.DINING_SPOTS
  );
}

// ============================================================================
// Menu Cache (per restaurant)
// ============================================================================

export async function cacheMenu(
  restaurantId: string,
  menu: { categories: MenuCategory[]; items: MenuItem[] }
): Promise<void> {
  await saveToCache(CACHE_KEYS.MENU + restaurantId, menu);
}

export async function getCachedMenu(
  restaurantId: string
): Promise<{ categories: MenuCategory[]; items: MenuItem[] } | null> {
  return await getFromCache(
    CACHE_KEYS.MENU + restaurantId,
    CACHE_EXPIRATION.MENU
  );
}

// ============================================================================
// Recommendations Cache
// ============================================================================

export async function cacheRecommendations(recommendations: DiningSpot[]): Promise<void> {
  await saveToCache(CACHE_KEYS.RECOMMENDATIONS, recommendations);
}

export async function getCachedRecommendations(): Promise<DiningSpot[] | null> {
  return await getFromCache<DiningSpot[]>(
    CACHE_KEYS.RECOMMENDATIONS,
    CACHE_EXPIRATION.RECOMMENDATIONS
  );
}

export async function clearRecommendationsCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHE_KEYS.RECOMMENDATIONS);
    logger.log('[Cache] Recommendations cache cleared');
  } catch (error) {
    logger.error('[Cache] Error clearing recommendations cache:', error);
  }
}

/**
 * Clear dining spots cache
 * Used when admin creates/updates/deletes dining spots
 */
export async function clearDiningSpotsCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHE_KEYS.DINING_SPOTS);
    logger.log('[Cache] Dining spots cache cleared');
  } catch (error) {
    logger.error('[Cache] Error clearing dining spots cache:', error);
  }
}

/**
 * Clear menu cache for a specific restaurant
 * Used when admin updates menu items
 */
export async function clearMenuCache(restaurantId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHE_KEYS.MENU + restaurantId);
    logger.log(`[Cache] Menu cache cleared for restaurant ${restaurantId}`);
  } catch (error) {
    logger.error(`[Cache] Error clearing menu cache for restaurant ${restaurantId}:`, error);
  }
}

/**
 * Clear all menu caches
 * Used when admin makes bulk menu changes
 */
export async function clearAllMenuCaches(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const menuKeys = keys.filter((key) => key.startsWith(CACHE_KEYS.MENU));
    
    if (menuKeys.length > 0) {
      await AsyncStorage.multiRemove(menuKeys);
      logger.log(`[Cache] Cleared ${menuKeys.length} menu cache entries`);
    } else {
      logger.log('[Cache] No menu cache entries to clear');
    }
  } catch (error) {
    logger.error('[Cache] Error clearing all menu caches:', error);
  }
}

// ============================================================================
// Favorites Cache (User-specific)
// ============================================================================

export async function cacheFavorites(userId: string, favorites: any[]): Promise<void> {
  await saveToCache(`${CACHE_KEYS.FAVORITES}_${userId}`, favorites);
}

export async function getCachedFavorites(userId: string): Promise<any[] | null> {
  // Favorites don't expire - always show from cache
  return await getFromCache(`${CACHE_KEYS.FAVORITES}_${userId}`, Infinity);
}

// ============================================================================
// Sync Management
// ============================================================================

export async function updateLastSyncTime(): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEYS.LAST_SYNC, Date.now().toString());
  } catch (error) {
    logger.error('[Cache] Error updating last sync time:', error);
  }
}

export async function getLastSyncTime(): Promise<number | null> {
  try {
    const lastSync = await AsyncStorage.getItem(CACHE_KEYS.LAST_SYNC);
    return lastSync ? parseInt(lastSync, 10) : null;
  } catch (error) {
    logger.error('[Cache] Error getting last sync time:', error);
    return null;
  }
}

// ============================================================================
// Cache Cleanup
// ============================================================================

/**
 * Clear all caches (useful for logout or version updates)
 * This is a safe operation that won't fail if some keys can't be removed
 */
export async function clearAllCaches(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((key) =>
      key.startsWith('@budgetwise_cache_')
    );
    
    if (cacheKeys.length === 0) {
      logger.log('[Cache] No cache entries to clear');
      return;
    }
    
    await AsyncStorage.multiRemove(cacheKeys);
    logger.log(`[Cache] Cleared ${cacheKeys.length} cache entries`);
  } catch (error) {
    logger.error('[Cache] Error clearing all caches:', error);
    // Try individual removal as fallback
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter((key) => key.startsWith('@budgetwise_cache_'));
      
      for (const key of cacheKeys) {
        try {
          await AsyncStorage.removeItem(key);
        } catch (removeError) {
          logger.error(`[Cache] Failed to remove ${key}:`, removeError);
        }
      }
    } catch (fallbackError) {
      logger.error('[Cache] Fallback cleanup also failed:', fallbackError);
    }
  }
}

/**
 * Get cache statistics (for debugging)
 */
export async function getCacheStats(): Promise<{
  totalKeys: number;
  cacheKeys: string[];
  lastSync: number | null;
}> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((key) =>
      key.startsWith('@budgetwise_cache_')
    );
    const lastSync = await getLastSyncTime();

    return {
      totalKeys: keys.length,
      cacheKeys,
      lastSync,
    };
  } catch (error) {
    logger.error('[Cache] Error getting cache stats:', error);
    return {
      totalKeys: 0,
      cacheKeys: [],
      lastSync: null,
    };
  }
}
