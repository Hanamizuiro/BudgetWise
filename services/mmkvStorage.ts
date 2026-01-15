/**
 * MMKV Storage Service
 * 
 * High-performance storage using react-native-mmkv
 * 30x faster than AsyncStorage for non-sensitive data
 * 
 * Use this for:
 * - Cache data (restaurants, menus, etc.)
 * - User preferences
 * - Search history
 * - Offline data
 * 
 * DO NOT use for:
 * - Auth tokens (use expo-secure-store)
 * - Sensitive user data
 */

import { logger } from "@/utils/logger";
import { createMMKV, type MMKV } from "react-native-mmkv";

// Create MMKV instance
let storageInstance: MMKV | null = null;

// Create a mock storage for web/testing that mimics MMKV interface
interface MockStorage {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string | number | boolean) => void;
  getNumber: (key: string) => number | undefined;
  getBoolean: (key: string) => boolean | undefined;
  remove: (key: string) => boolean;
  contains: (key: string) => boolean;
  getAllKeys: () => string[];
  clearAll: () => void;
}

const createMockStorage = (): MockStorage => ({
  getString: (key: string) => {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key) ?? undefined;
    }
    return undefined;
  },
  set: (key: string, value: string | number | boolean) => {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, String(value));
    }
  },
  getNumber: (key: string) => {
    if (typeof localStorage !== "undefined") {
      const val = localStorage.getItem(key);
      return val ? Number(val) : undefined;
    }
    return undefined;
  },
  getBoolean: (key: string) => {
    if (typeof localStorage !== "undefined") {
      const val = localStorage.getItem(key);
      return val === "true";
    }
    return undefined;
  },
  remove: (key: string) => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
      return true;
    }
    return false;
  },
  contains: (key: string) => {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key) !== null;
    }
    return false;
  },
  getAllKeys: () => {
    if (typeof localStorage !== "undefined") {
      return Object.keys(localStorage);
    }
    return [];
  },
  clearAll: () => {
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
  },
});

// Initialize storage
const getStorage = (): MMKV | MockStorage => {
  if (storageInstance) return storageInstance;
  
  try {
    // Create MMKV instance
    storageInstance = createMMKV({
      id: "budgetwise-storage",
    });
    return storageInstance;
  } catch (error) {
    // Fall back to mock storage for web
    logger.log("[MMKV] Using mock storage (web platform or initialization failed)");
    return createMockStorage();
  }
};

// Export storage getter
export const storage = getStorage();

// ============================================================================
// Generic Storage Helpers
// ============================================================================

/**
 * Get a value from storage with type safety
 */
export function getItem<T>(key: string): T | null {
  try {
    const value = storage.getString(key);
    if (value === undefined) return null;
    return JSON.parse(value) as T;
  } catch (error) {
    logger.error(`[MMKV] Error getting ${key}:`, error);
    return null;
  }
}

/**
 * Set a value in storage
 */
export function setItem<T>(key: string, value: T): void {
  try {
    storage.set(key, JSON.stringify(value));
  } catch (error) {
    logger.error(`[MMKV] Error setting ${key}:`, error);
  }
}

/**
 * Remove a value from storage
 */
export function removeItem(key: string): void {
  try {
    storage.remove(key);
  } catch (error) {
    logger.error(`[MMKV] Error removing ${key}:`, error);
  }
}

/**
 * Check if a key exists
 */
export function hasItem(key: string): boolean {
  return storage.contains(key);
}

/**
 * Clear all storage (use with caution!)
 */
export function clearAll(): void {
  try {
    storage.clearAll();
    logger.log("[MMKV] Storage cleared");
  } catch (error) {
    logger.error("[MMKV] Error clearing storage:", error);
  }
}

// ============================================================================
// Cache Storage with Expiration
// ============================================================================

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiry: number; // Duration in ms
}

/**
 * Cache data with automatic expiration
 */
export function cacheData<T>(
  key: string,
  data: T,
  expiryMs: number = 5 * 60 * 1000 // Default 5 minutes
): void {
  const entry: CacheEntry<T> = {
    data,
    timestamp: Date.now(),
    expiry: expiryMs,
  };
  setItem(key, entry);
}

/**
 * Get cached data if not expired
 */
export function getCachedData<T>(key: string): T | null {
  const entry = getItem<CacheEntry<T>>(key);
  if (!entry) return null;

  const isExpired = Date.now() - entry.timestamp > entry.expiry;
  if (isExpired) {
    removeItem(key);
    return null;
  }

  return entry.data;
}

/**
 * Check if cache is still valid
 */
export function isCacheValid(key: string): boolean {
  const entry = getItem<CacheEntry<unknown>>(key);
  if (!entry) return false;
  return Date.now() - entry.timestamp <= entry.expiry;
}

// ============================================================================
// Storage Keys
// ============================================================================

export const STORAGE_KEYS = {
  // Search
  SEARCH_HISTORY: "search_history",
  SEARCH_FILTERS: "search_filters",

  // Cache
  RESTAURANTS_CACHE: "restaurants_cache",
  FAVORITES_CACHE: (userId: string) => `favorites_cache_${userId}`,
  MENU_CACHE: (restaurantId: string) => `menu_cache_${restaurantId}`,
  REVIEWS_CACHE: (restaurantId: string) => `reviews_cache_${restaurantId}`,

  // User Preferences
  PREFERENCES: "user_preferences",
  THEME_MODE: "theme_mode",
  ONBOARDING_COMPLETE: "onboarding_complete",

  // Offline
  OFFLINE_QUEUE: "offline_queue",
  PENDING_REVIEWS: "pending_reviews",

  // Map
  LAST_LOCATION: "last_location",
  MAP_STYLE: "map_style",
} as const;

// ============================================================================
// Typed Storage Helpers for Common Use Cases
// ============================================================================

/**
 * Search history helpers
 */
export const searchStorage = {
  getHistory: (): string[] => getItem<string[]>(STORAGE_KEYS.SEARCH_HISTORY) || [],
  
  addToHistory: (query: string, maxItems: number = 10): void => {
    const history = searchStorage.getHistory();
    const filtered = history.filter((item) => item !== query);
    const newHistory = [query, ...filtered].slice(0, maxItems);
    setItem(STORAGE_KEYS.SEARCH_HISTORY, newHistory);
  },
  
  removeFromHistory: (query: string): void => {
    const history = searchStorage.getHistory();
    setItem(STORAGE_KEYS.SEARCH_HISTORY, history.filter((item) => item !== query));
  },
  
  clearHistory: (): void => {
    removeItem(STORAGE_KEYS.SEARCH_HISTORY);
  },
};

/**
 * Theme storage helpers
 */
export const themeStorage = {
  getMode: (): "light" | "dark" | "system" | null =>
    getItem<"light" | "dark" | "system">(STORAGE_KEYS.THEME_MODE),
  
  setMode: (mode: "light" | "dark" | "system"): void => {
    setItem(STORAGE_KEYS.THEME_MODE, mode);
  },
};

/**
 * Location storage helpers
 */
export const locationStorage = {
  getLastLocation: (): { latitude: number; longitude: number } | null =>
    getItem(STORAGE_KEYS.LAST_LOCATION),
  
  setLastLocation: (location: { latitude: number; longitude: number }): void => {
    setItem(STORAGE_KEYS.LAST_LOCATION, location);
  },
};

export default storage;
