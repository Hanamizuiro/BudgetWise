import { CampusService, Favorite, Review } from "@/types";
import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SYNC_OPERATION_CONFLICT_STRATEGIES } from "./conflictPolicies";
import {
  getNormalizedFavorites,
  getNormalizedMenu,
  getNormalizedStores,
  upsertNormalizedFavorites,
  upsertNormalizedMenu,
  upsertNormalizedStores,
} from "./entityCache";
import { MenuCategory, MenuItem, MenuItemVariant } from "./menuService";
import { DiningSpot } from "./restaurantService";

// Cache keys
const CACHE_KEYS = {
  DINING_SPOTS: "@budgetwise_cache_dining_spots",
  FAVORITES: "@budgetwise_cache_favorites",
  MENU: "@budgetwise_cache_menu_",
  MENU_VARIANTS: "@budgetwise_cache_menu_variants_",
  REVIEWS: "@budgetwise_cache_reviews_",
  RECOMMENDATIONS: "@budgetwise_cache_recommendations",
  CAMPUS_SERVICES: "@budgetwise_cache_campus_services",
  LAST_SYNC: "@budgetwise_last_sync",
};

// Cache expiration times (in milliseconds)
const CACHE_EXPIRATION = {
  DINING_SPOTS: 5 * 60 * 1000, // 5 minutes
  MENU: 10 * 60 * 1000, // 10 minutes
  REVIEWS: 5 * 60 * 1000, // 5 minutes
  RECOMMENDATIONS: 15 * 60 * 1000, // 15 minutes
  CAMPUS_SERVICES: 10 * 60 * 1000, // 10 minutes
};

interface CachedData<T> {
  data: T;
  timestamp: number;
  version: string; // For cache invalidation
}

const CACHE_VERSION = "1.0.0";

// ============================================================================
// Cache Lock - Prevents Race Conditions
// ============================================================================

/**
 * Simple in-memory lock for cache operations
 * Prevents concurrent read-modify-write operations from corrupting data
 */
const cacheLocks = new Map<string, Promise<void>>();

/**
 * Acquire a lock for a cache key
 * Returns a release function that MUST be called when done
 */
async function acquireLock(key: string): Promise<() => void> {
  // Wait for any existing lock to be released
  while (cacheLocks.has(key)) {
    await cacheLocks.get(key);
  }

  // Create our lock
  let releaseLock: () => void;
  const lockPromise = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });

  cacheLocks.set(key, lockPromise);

  // Return release function
  return () => {
    cacheLocks.delete(key);
    releaseLock!();
  };
}

// ============================================================================
// Generic Cache Functions
// ============================================================================

/**
 * Save data to cache with timestamp (thread-safe with locking)
 */
async function saveToCache<T>(key: string, data: T): Promise<void> {
  const release = await acquireLock(key);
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
  } finally {
    release();
  }
}

/**
 * Get data from cache if not expired (thread-safe with locking)
 * @param key - Cache key
 * @param maxAge - Maximum age in milliseconds
 * @param validator - Optional type guard function to validate cached data structure
 */
async function getFromCache<T>(
  key: string,
  maxAge: number,
  validator?: (data: unknown) => data is T,
): Promise<T | null> {
  const release = await acquireLock(key);
  try {
    const cached = await AsyncStorage.getItem(key);
    if (!cached) return null;

    const cachedData: CachedData<unknown> = JSON.parse(cached);

    // Check version
    if (cachedData.version !== CACHE_VERSION) {
      logger.log(`[Cache] Version mismatch for ${key}, invalidating`);
      await AsyncStorage.removeItem(key);
      return null;
    }

    // Validate data structure if validator provided
    if (validator && !validator(cachedData.data)) {
      logger.warn(`[Cache] Invalid data structure for ${key}, clearing`);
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
    return cachedData.data as T;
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
  } finally {
    release();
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
  upsertNormalizedStores(spots);
}

export async function getCachedDiningSpots(): Promise<DiningSpot[] | null> {
  const cached = await getFromCache<DiningSpot[]>(
    CACHE_KEYS.DINING_SPOTS,
    CACHE_EXPIRATION.DINING_SPOTS,
  );
  if (cached && cached.length > 0) {
    return cached;
  }
  const normalized = getNormalizedStores() as DiningSpot[];
  return normalized.length > 0 ? normalized : null;
}

export async function getCachedDiningSpotsOffline(): Promise<
  DiningSpot[] | null
> {
  // Keep stale cache accessible while offline.
  const cached = await getFromCache<DiningSpot[]>(
    CACHE_KEYS.DINING_SPOTS,
    Infinity,
  );
  if (cached && cached.length > 0) {
    return cached;
  }
  const normalized = getNormalizedStores() as DiningSpot[];
  return normalized.length > 0 ? normalized : null;
}

// ============================================================================
// Menu Cache (per restaurant)
// ============================================================================

export async function cacheMenu(
  restaurantId: string,
  menu: { categories: MenuCategory[]; items: MenuItem[] },
): Promise<void> {
  await saveToCache(CACHE_KEYS.MENU + restaurantId, menu);
  upsertNormalizedMenu(restaurantId, menu.categories, menu.items);
}

export async function cacheMenuVariants(
  restaurantId: string,
  variantsByItemId: Record<string, MenuItemVariant[]>,
): Promise<void> {
  await saveToCache(CACHE_KEYS.MENU_VARIANTS + restaurantId, variantsByItemId);
}

export async function getCachedMenu(
  restaurantId: string,
): Promise<{ categories: MenuCategory[]; items: MenuItem[] } | null> {
  const cached = await getFromCache<{
    categories: MenuCategory[];
    items: MenuItem[];
  }>(CACHE_KEYS.MENU + restaurantId, CACHE_EXPIRATION.MENU);
  if (cached) {
    return cached;
  }
  const normalized = getNormalizedMenu<MenuCategory, MenuItem>(restaurantId);
  if (!normalized) {
    return null;
  }
  return normalized;
}

export async function getCachedMenuOffline(
  restaurantId: string,
): Promise<{ categories: MenuCategory[]; items: MenuItem[] } | null> {
  // Keep stale cache accessible while offline.
  const cached = await getFromCache<{
    categories: MenuCategory[];
    items: MenuItem[];
  }>(CACHE_KEYS.MENU + restaurantId, Infinity);
  if (cached) {
    return cached;
  }
  const normalized = getNormalizedMenu<MenuCategory, MenuItem>(restaurantId);
  if (!normalized) {
    return null;
  }
  return normalized;
}

export async function getCachedMenuVariants(
  restaurantId: string,
): Promise<Record<string, MenuItemVariant[]> | null> {
  return getFromCache<Record<string, MenuItemVariant[]>>(
    CACHE_KEYS.MENU_VARIANTS + restaurantId,
    CACHE_EXPIRATION.MENU,
  );
}

export async function getCachedMenuVariantsOffline(
  restaurantId: string,
): Promise<Record<string, MenuItemVariant[]> | null> {
  return getFromCache<Record<string, MenuItemVariant[]>>(
    CACHE_KEYS.MENU_VARIANTS + restaurantId,
    Infinity,
  );
}

// ============================================================================
// Reviews Cache (per restaurant)
// ============================================================================

export async function cacheReviews(
  restaurantId: string,
  reviews: Review[],
): Promise<void> {
  await saveToCache(CACHE_KEYS.REVIEWS + restaurantId, reviews);
}

export async function getCachedReviews(
  restaurantId: string,
): Promise<Review[] | null> {
  return await getFromCache(
    CACHE_KEYS.REVIEWS + restaurantId,
    CACHE_EXPIRATION.REVIEWS,
  );
}

/**
 * Get cached reviews even if expired (for offline use)
 */
export async function getCachedReviewsOffline(
  restaurantId: string,
): Promise<Review[] | null> {
  // Use Infinity to bypass expiration check for offline
  return await getFromCache(CACHE_KEYS.REVIEWS + restaurantId, Infinity);
}

export async function mutateCachedReviews(
  restaurantId: string,
  mutator: (reviews: Review[]) => Review[],
): Promise<void> {
  const key = CACHE_KEYS.REVIEWS + restaurantId;
  const release = await acquireLock(key);

  try {
    const cached = await AsyncStorage.getItem(key);
    if (!cached) {
      return;
    }

    const cachedData: CachedData<unknown> = JSON.parse(cached);
    if (!Array.isArray(cachedData.data)) {
      return;
    }

    const nextReviews = mutator(cachedData.data as Review[]);
    const nextPayload: CachedData<Review[]> = {
      data: nextReviews,
      timestamp: Date.now(),
      version: CACHE_VERSION,
    };

    await AsyncStorage.setItem(key, JSON.stringify(nextPayload));
    logger.log(`[Cache] Mutated cached reviews for ${restaurantId}`);
  } catch (error) {
    logger.error(
      `[Cache] Error mutating cached reviews for ${restaurantId}:`,
      error,
    );
  } finally {
    release();
  }
}

// ============================================================================
// Recommendations Cache
// ============================================================================

export async function cacheRecommendations(
  recommendations: DiningSpot[],
): Promise<void> {
  await saveToCache(CACHE_KEYS.RECOMMENDATIONS, recommendations);
}

export async function getCachedRecommendations(): Promise<DiningSpot[] | null> {
  return await getFromCache<DiningSpot[]>(
    CACHE_KEYS.RECOMMENDATIONS,
    CACHE_EXPIRATION.RECOMMENDATIONS,
  );
}

export async function getCachedRecommendationsOffline(): Promise<
  DiningSpot[] | null
> {
  // Keep stale cache accessible while offline.
  return await getFromCache<DiningSpot[]>(CACHE_KEYS.RECOMMENDATIONS, Infinity);
}

// ============================================================================
// Campus Services Cache
// ============================================================================

export async function cacheCampusServices(
  services: CampusService[],
): Promise<void> {
  await saveToCache(CACHE_KEYS.CAMPUS_SERVICES, services);
}

export async function getCachedCampusServices(): Promise<
  CampusService[] | null
> {
  return await getFromCache<CampusService[]>(
    CACHE_KEYS.CAMPUS_SERVICES,
    CACHE_EXPIRATION.CAMPUS_SERVICES,
  );
}

export async function getCachedCampusServicesOffline(): Promise<
  CampusService[] | null
> {
  // Keep stale cache accessible while offline.
  return await getFromCache<CampusService[]>(
    CACHE_KEYS.CAMPUS_SERVICES,
    Infinity,
  );
}

export async function clearRecommendationsCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHE_KEYS.RECOMMENDATIONS);
    logger.log("[Cache] Recommendations cache cleared");
  } catch (error) {
    logger.error("[Cache] Error clearing recommendations cache:", error);
  }
}

/**
 * Clear dining spots cache
 * Used when admin creates/updates/deletes dining spots
 */
export async function clearDiningSpotsCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHE_KEYS.DINING_SPOTS);
    logger.log("[Cache] Dining spots cache cleared");
  } catch (error) {
    logger.error("[Cache] Error clearing dining spots cache:", error);
  }
}

/**
 * Clear campus services cache
 * Used when campus services or their items are updated
 */
export async function clearCampusServicesCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CACHE_KEYS.CAMPUS_SERVICES);
    logger.log("[Cache] Campus services cache cleared");
  } catch (error) {
    logger.error("[Cache] Error clearing campus services cache:", error);
  }
}

/**
 * Clear menu cache for a specific restaurant
 * Used when admin updates menu items
 */
export async function clearMenuCache(restaurantId: string): Promise<void> {
  try {
    await AsyncStorage.multiRemove([
      CACHE_KEYS.MENU + restaurantId,
      CACHE_KEYS.MENU_VARIANTS + restaurantId,
    ]);
    logger.log(`[Cache] Menu cache cleared for restaurant ${restaurantId}`);
  } catch (error) {
    logger.error(
      `[Cache] Error clearing menu cache for restaurant ${restaurantId}:`,
      error,
    );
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
      logger.log("[Cache] No menu cache entries to clear");
    }
  } catch (error) {
    logger.error("[Cache] Error clearing all menu caches:", error);
  }
}

// ============================================================================
// Favorites Cache (User-specific)
// ============================================================================

export async function cacheFavorites(
  userId: string,
  favorites: Favorite[],
): Promise<void> {
  await saveToCache(`${CACHE_KEYS.FAVORITES}_${userId}`, favorites);
  upsertNormalizedFavorites(userId, favorites);
}

export async function getCachedFavorites(
  userId: string,
): Promise<Favorite[] | null> {
  // Favorites don't expire - always show from cache
  const cached = await getFromCache<Favorite[]>(
    `${CACHE_KEYS.FAVORITES}_${userId}`,
    Infinity,
  );
  if (cached && cached.length > 0) {
    return cached;
  }
  const normalized = getNormalizedFavorites(userId);
  return normalized.length > 0 ? (normalized as Favorite[]) : null;
}

// ============================================================================
// Sync Management
// ============================================================================

export async function updateLastSyncTime(): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEYS.LAST_SYNC, Date.now().toString());
  } catch (error) {
    logger.error("[Cache] Error updating last sync time:", error);
  }
}

export async function getLastSyncTime(): Promise<number | null> {
  try {
    const lastSync = await AsyncStorage.getItem(CACHE_KEYS.LAST_SYNC);
    return lastSync ? parseInt(lastSync, 10) : null;
  } catch (error) {
    logger.error("[Cache] Error getting last sync time:", error);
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
      key.startsWith("@budgetwise_cache_"),
    );

    if (cacheKeys.length === 0) {
      logger.log("[Cache] No cache entries to clear");
      return;
    }

    await AsyncStorage.multiRemove(cacheKeys);
    logger.log(`[Cache] Cleared ${cacheKeys.length} cache entries`);
  } catch (error) {
    logger.error("[Cache] Error clearing all caches:", error);
    // Try individual removal as fallback
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter((key) =>
        key.startsWith("@budgetwise_cache_"),
      );

      for (const key of cacheKeys) {
        try {
          await AsyncStorage.removeItem(key);
        } catch (removeError) {
          logger.error(`[Cache] Failed to remove ${key}:`, removeError);
        }
      }
    } catch (fallbackError) {
      logger.error("[Cache] Fallback cleanup also failed:", fallbackError);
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
      key.startsWith("@budgetwise_cache_"),
    );
    const lastSync = await getLastSyncTime();

    return {
      totalKeys: keys.length,
      cacheKeys,
      lastSync,
    };
  } catch (error) {
    logger.error("[Cache] Error getting cache stats:", error);
    return {
      totalKeys: 0,
      cacheKeys: [],
      lastSync: null,
    };
  }
}

// ============================================================================
// Sync Queue - Offline-First Background Sync
// ============================================================================

const SYNC_QUEUE_KEY = "@budgetwise_sync_queue";
const SYNC_PROCESSING_KEY = "@budgetwise_sync_processing";

/**
 * Sync operation types
 */
export type SyncOperationType =
  | "CREATE_SALE"
  | "UPDATE_SALE"
  | "DELETE_SALE"
  | "SAVE_PUSH_TOKEN"
  | "CREATE_PICKUP_ORDER"
  | "CANCEL_PICKUP_ORDER"
  | "CREATE_REVIEW"
  | "UPDATE_REVIEW"
  | "DELETE_REVIEW"
  | "ADD_FAVORITE"
  | "REMOVE_FAVORITE"
  | "CREATE_SERVICE_ITEM"
  | "UPDATE_SERVICE_ITEM"
  | "DELETE_SERVICE_ITEM"
  | "UPDATE_MENU_ITEM"
  | "UPDATE_RESTAURANT"
  | "UPLOAD_IMAGE"
  | "MARK_NOTIFICATION_READ"
  | "MARK_ALL_NOTIFICATIONS_READ"
  | "LOG_NOTIFICATION_INTERACTION";

/**
 * Sync operation status
 */
export type SyncStatus = "pending" | "processing" | "failed" | "completed";

/**
 * Sync queue item
 */
export interface SyncQueueItem {
  id: string;
  operation: SyncOperationType;
  data: unknown;
  dedupeKey?: string;
  conflictPolicy?: string;
  status: SyncStatus;
  retryCount: number;
  maxRetries: number;
  createdAt: string;
  updatedAt: string;
  lastAttemptAt?: string;
  error?: string;
  priority: number; // Higher = more urgent
}

/**
 * SyncQueue class for managing offline operations
 */
export class SyncQueue {
  private static instance: SyncQueue;
  private isProcessing = false;
  private listeners: ((items: SyncQueueItem[]) => void)[] = [];

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): SyncQueue {
    if (!SyncQueue.instance) {
      SyncQueue.instance = new SyncQueue();
    }
    return SyncQueue.instance;
  }

  /**
   * Generate unique ID for queue items
   */
  private generateId(): string {
    return `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get all items from the queue
   */
  async getQueue(): Promise<SyncQueueItem[]> {
    try {
      const data = await AsyncStorage.getItem(SYNC_QUEUE_KEY);
      const parsed = data ? (JSON.parse(data) as SyncQueueItem[]) : [];
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.map((item) => ({
        ...item,
        updatedAt:
          item.updatedAt || item.createdAt || new Date(0).toISOString(),
      }));
    } catch (error) {
      logger.error("[SyncQueue] Error reading queue:", error);
      return [];
    }
  }

  /**
   * Save queue to storage
   */
  private async saveQueue(items: SyncQueueItem[]): Promise<void> {
    try {
      await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(items));
      this.notifyListeners(items);
    } catch (error) {
      logger.error("[SyncQueue] Error saving queue:", error);
    }
  }

  /**
   * Add item to sync queue
   */
  async enqueue(
    operation: SyncOperationType,
    data: unknown,
    options: {
      priority?: number;
      maxRetries?: number;
      dedupeKey?: string;
      conflictPolicy?: string;
    } = {},
  ): Promise<string> {
    const { priority = 1, maxRetries = 3, dedupeKey, conflictPolicy } = options;
    const nowIso = new Date().toISOString();

    const queue = await this.getQueue();
    let itemId: string;
    const existingIndex =
      dedupeKey &&
      queue.findIndex(
        (item) =>
          item.dedupeKey === dedupeKey &&
          (item.status === "pending" ||
            item.status === "failed" ||
            item.status === "processing"),
      );

    if (typeof existingIndex === "number" && existingIndex >= 0) {
      const existing = queue[existingIndex];
      queue[existingIndex] = {
        ...existing,
        operation,
        data,
        dedupeKey,
        conflictPolicy: conflictPolicy ?? existing.conflictPolicy,
        status: "pending",
        retryCount: 0,
        maxRetries,
        updatedAt: nowIso,
        error: undefined,
        priority,
      };
      itemId = existing.id;
    } else {
      const item: SyncQueueItem = {
        id: this.generateId(),
        operation,
        data,
        dedupeKey,
        conflictPolicy,
        status: "pending",
        retryCount: 0,
        maxRetries,
        createdAt: nowIso,
        updatedAt: nowIso,
        priority,
      };
      queue.push(item);
      itemId = item.id;
    }

    // Sort by priority (higher first) and then by creation time
    queue.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    await this.saveQueue(queue);
    logger.info(`[SyncQueue] Enqueued ${operation}: ${itemId}`);

    return itemId;
  }

  /**
   * Remove item from queue
   */
  async dequeue(itemId: string): Promise<void> {
    const queue = await this.getQueue();
    const filtered = queue.filter((item) => item.id !== itemId);
    await this.saveQueue(filtered);
    logger.info(`[SyncQueue] Dequeued: ${itemId}`);
  }

  /**
   * Update item status
   */
  async updateStatus(
    itemId: string,
    status: SyncStatus,
    error?: string,
  ): Promise<void> {
    const queue = await this.getQueue();
    const itemIndex = queue.findIndex((item) => item.id === itemId);

    if (itemIndex >= 0) {
      queue[itemIndex].status = status;
      queue[itemIndex].updatedAt = new Date().toISOString();
      queue[itemIndex].lastAttemptAt = new Date().toISOString();
      if (error) {
        queue[itemIndex].error = error;
      }
      if (status === "failed") {
        queue[itemIndex].retryCount++;
      }
      await this.saveQueue(queue);
    }
  }

  /**
   * Get pending items count
   */
  async getPendingCount(): Promise<number> {
    const queue = await this.getQueue();
    return queue.filter(
      (item) => item.status === "pending" || item.status === "failed",
    ).length;
  }

  /**
   * Process the sync queue
   * @param syncHandler Function to handle each sync operation
   */
  async processQueue(
    syncHandler: (item: SyncQueueItem) => Promise<boolean>,
  ): Promise<{ processed: number; failed: number }> {
    if (this.isProcessing) {
      logger.log("[SyncQueue] Already processing, skipping");
      return { processed: 0, failed: 0 };
    }

    this.isProcessing = true;
    await AsyncStorage.setItem(SYNC_PROCESSING_KEY, "true");

    let processed = 0;
    let failed = 0;

    try {
      const queue = await this.getQueue();
      const pendingItems = queue.filter(
        (item) =>
          item.status === "pending" ||
          (item.status === "failed" && item.retryCount < item.maxRetries),
      );

      logger.info(`[SyncQueue] Processing ${pendingItems.length} items`);

      for (const item of pendingItems) {
        await this.updateStatus(item.id, "processing");

        try {
          const success = await syncHandler(item);

          if (success) {
            await this.dequeue(item.id);
            processed++;
            logger.info(`[SyncQueue] Successfully synced: ${item.id}`);
          } else {
            await this.updateStatus(
              item.id,
              "failed",
              "Sync handler returned false",
            );
            failed++;
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : "Unknown error";
          await this.updateStatus(item.id, "failed", errorMessage);
          failed++;
          logger.error(`[SyncQueue] Failed to sync ${item.id}:`, error);
        }
      }

      // Clean up items that have exceeded max retries
      const currentQueue = await this.getQueue();
      const cleanedQueue = currentQueue.filter((item) => {
        if (item.status === "failed" && item.retryCount >= item.maxRetries) {
          logger.warn(
            `[SyncQueue] Removing permanently failed item: ${item.id}`,
          );
          return false;
        }
        return true;
      });
      await this.saveQueue(cleanedQueue);
    } finally {
      this.isProcessing = false;
      await AsyncStorage.setItem(SYNC_PROCESSING_KEY, "false");
    }

    logger.info(`[SyncQueue] Processed: ${processed}, Failed: ${failed}`);
    return { processed, failed };
  }

  /**
   * Check if queue is being processed
   */
  async isCurrentlyProcessing(): Promise<boolean> {
    try {
      const processing = await AsyncStorage.getItem(SYNC_PROCESSING_KEY);
      return processing === "true";
    } catch {
      return false;
    }
  }

  /**
   * Subscribe to queue changes
   */
  subscribe(listener: (items: SyncQueueItem[]) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Notify listeners of queue changes
   */
  private notifyListeners(items: SyncQueueItem[]): void {
    this.listeners.forEach((listener) => listener(items));
  }

  /**
   * Clear the entire queue (use with caution)
   */
  async clearQueue(): Promise<void> {
    await AsyncStorage.removeItem(SYNC_QUEUE_KEY);
    this.notifyListeners([]);
    logger.info("[SyncQueue] Queue cleared");
  }

  /**
   * Get queue statistics
   */
  async getStats(): Promise<{
    total: number;
    pending: number;
    processing: number;
    failed: number;
    byOperation: Record<string, number>;
  }> {
    const queue = await this.getQueue();

    const stats = {
      total: queue.length,
      pending: 0,
      processing: 0,
      failed: 0,
      byOperation: {} as Record<string, number>,
    };

    for (const item of queue) {
      if (item.status === "pending") stats.pending++;
      if (item.status === "processing") stats.processing++;
      if (item.status === "failed") stats.failed++;

      stats.byOperation[item.operation] =
        (stats.byOperation[item.operation] || 0) + 1;
    }

    return stats;
  }
}

// Export singleton instance
export const syncQueue = SyncQueue.getInstance();

// ============================================================================
// Conflict Resolution for Offline Sync
// ============================================================================

/**
 * Conflict resolution strategies
 */
export type ConflictStrategy =
  | "client-wins" // Local changes always win
  | "server-wins" // Server state always wins
  | "latest-wins" // Most recent timestamp wins
  | "merge" // Attempt to merge changes
  | "manual"; // Require user intervention

/**
 * Conflict information for resolution
 */
export interface SyncConflict<T = unknown> {
  id: string;
  operation: SyncOperationType;
  localData: T;
  serverData: T;
  localTimestamp: string;
  serverTimestamp: string;
  fieldConflicts?: string[]; // Fields that differ
}

/**
 * Conflict resolution result
 */
export interface ConflictResolution<T = unknown> {
  resolved: boolean;
  strategy: ConflictStrategy;
  finalData: T;
  requiresManualReview: boolean;
}

/**
 * Conflict resolution configuration
 */
export interface ConflictResolutionConfig {
  defaultStrategy: ConflictStrategy;
  operationStrategies?: Partial<Record<SyncOperationType, ConflictStrategy>>;
  mergeFields?: string[]; // Fields to attempt merging
  onConflict?: (conflict: SyncConflict) => Promise<ConflictResolution>;
}

/**
 * Default conflict resolution configuration
 */
const DEFAULT_CONFLICT_CONFIG: ConflictResolutionConfig = {
  defaultStrategy: "latest-wins",
  operationStrategies: {
    ...SYNC_OPERATION_CONFLICT_STRATEGIES,
  } as Partial<Record<SyncOperationType, ConflictStrategy>>,
};

/**
 * ConflictResolver class for handling sync conflicts
 */
export class ConflictResolver {
  private config: ConflictResolutionConfig;
  private pendingConflicts: SyncConflict[] = [];
  private listeners: ((conflicts: SyncConflict[]) => void)[] = [];

  constructor(config: Partial<ConflictResolutionConfig> = {}) {
    this.config = { ...DEFAULT_CONFLICT_CONFIG, ...config };
  }

  /**
   * Detect if there's a conflict between local and server data
   */
  detectConflict<T extends Record<string, unknown>>(
    operation: SyncOperationType,
    localData: T,
    serverData: T | null,
    localTimestamp: string,
    serverTimestamp?: string,
  ): SyncConflict<T> | null {
    // No conflict if server has no data (new item)
    if (!serverData) {
      return null;
    }

    // For DELETE operations, conflict if server has newer data
    if (operation.startsWith("DELETE_") && serverTimestamp) {
      if (new Date(serverTimestamp) > new Date(localTimestamp)) {
        return {
          id: `conflict_${Date.now()}`,
          operation,
          localData,
          serverData,
          localTimestamp,
          serverTimestamp,
        };
      }
      return null;
    }

    // Detect field-level conflicts
    const fieldConflicts: string[] = [];
    for (const key of Object.keys(localData)) {
      if (
        serverData[key] !== undefined &&
        JSON.stringify(localData[key]) !== JSON.stringify(serverData[key])
      ) {
        fieldConflicts.push(key);
      }
    }

    // No conflict if all fields match
    if (fieldConflicts.length === 0) {
      return null;
    }

    return {
      id: `conflict_${Date.now()}`,
      operation,
      localData,
      serverData,
      localTimestamp,
      serverTimestamp: serverTimestamp || new Date().toISOString(),
      fieldConflicts,
    };
  }

  /**
   * Resolve a conflict using the configured strategy
   */
  async resolveConflict<T extends Record<string, unknown>>(
    conflict: SyncConflict<T>,
  ): Promise<ConflictResolution<T>> {
    // Get strategy for this operation type
    const strategy =
      this.config.operationStrategies?.[conflict.operation] ||
      this.config.defaultStrategy;

    logger.info(
      `[ConflictResolver] Resolving ${conflict.operation} with strategy: ${strategy}`,
    );

    switch (strategy) {
      case "client-wins":
        return {
          resolved: true,
          strategy,
          finalData: conflict.localData,
          requiresManualReview: false,
        };

      case "server-wins":
        return {
          resolved: true,
          strategy,
          finalData: conflict.serverData,
          requiresManualReview: false,
        };

      case "latest-wins":
        const localTime = new Date(conflict.localTimestamp).getTime();
        const serverTime = new Date(conflict.serverTimestamp).getTime();
        return {
          resolved: true,
          strategy,
          finalData:
            localTime > serverTime ? conflict.localData : conflict.serverData,
          requiresManualReview: false,
        };

      case "merge":
        return this.mergeData(conflict);

      case "manual":
        this.addPendingConflict(conflict);
        return {
          resolved: false,
          strategy,
          finalData: conflict.serverData, // Use server data until resolved
          requiresManualReview: true,
        };

      default:
        return {
          resolved: true,
          strategy: "server-wins",
          finalData: conflict.serverData,
          requiresManualReview: false,
        };
    }
  }

  /**
   * Merge local and server data
   * Takes non-conflicting fields from both, prefers local for conflicts
   */
  private mergeData<T extends Record<string, unknown>>(
    conflict: SyncConflict<T>,
  ): ConflictResolution<T> {
    const merged: Record<string, unknown> = { ...conflict.serverData };
    const localTime = new Date(conflict.localTimestamp).getTime();
    const serverTime = new Date(conflict.serverTimestamp).getTime();

    // For each field, take the latest value
    for (const key of Object.keys(conflict.localData)) {
      const isConflicting = conflict.fieldConflicts?.includes(key);

      if (!isConflicting) {
        // Non-conflicting: prefer local (more recent change)
        merged[key] = conflict.localData[key];
      } else {
        // Conflicting: take latest based on timestamp
        if (localTime > serverTime) {
          merged[key] = conflict.localData[key];
        }
        // Otherwise keep server value (already in merged)
      }
    }

    return {
      resolved: true,
      strategy: "merge",
      finalData: merged as T,
      requiresManualReview: false,
    };
  }

  /**
   * Add a conflict to pending list for manual review
   */
  private addPendingConflict(conflict: SyncConflict): void {
    this.pendingConflicts.push(conflict);
    this.notifyListeners();
    logger.info(`[ConflictResolver] Added pending conflict: ${conflict.id}`);
  }

  /**
   * Get all pending conflicts requiring manual review
   */
  getPendingConflicts(): SyncConflict[] {
    return [...this.pendingConflicts];
  }

  /**
   * Resolve a pending conflict manually
   */
  async resolveManually<T>(
    conflictId: string,
    resolution: "use-local" | "use-server" | "custom",
    _customData?: T,
  ): Promise<boolean> {
    const index = this.pendingConflicts.findIndex((c) => c.id === conflictId);
    if (index === -1) {
      return false;
    }

    this.pendingConflicts.splice(index, 1);
    this.notifyListeners();

    logger.info(
      `[ConflictResolver] Manually resolved conflict: ${conflictId} with ${resolution}`,
    );
    return true;
  }

  /**
   * Subscribe to conflict changes
   */
  subscribe(listener: (conflicts: SyncConflict[]) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Notify listeners of changes
   */
  private notifyListeners(): void {
    this.listeners.forEach((l) => l(this.getPendingConflicts()));
  }
}

// Export singleton instance with default config
export const conflictResolver = new ConflictResolver();
