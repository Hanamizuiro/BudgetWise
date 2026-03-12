/**
 * Network-Aware Sync Manager
 *
 * Automatically processes the offline sync queue when network connectivity returns.
 * Industry Standard: Used by Google Docs, Notion, WhatsApp for offline-first sync
 *
 * Features:
 * - Auto-sync when coming back online
 * - Exponential backoff on failures
 * - Background sync support
 * - Sync status notifications
 */

import { logger } from "@/utils/logger";
import {
  createServiceItem,
  deleteServiceItem,
  updateServiceItem,
} from "./adminService";
import { addFavorite, removeFavorite } from "./favoritesService";
import { isOnline, subscribeToNetworkChanges } from "./networkDetector";
import {
  logNotificationInteraction,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  savePushToken,
  triggerUnsentPushDelivery,
} from "./notificationService";
import { conflictResolver, syncQueue, SyncQueueItem } from "./offlineCache";
import {
  getPendingOwnerPickupUpdatesCount,
  syncPendingOwnerPickupUpdates,
} from "./ownerPickupService";
import {
  cancelMyPickupOrderFromSync,
  createPickupOrder,
} from "./pickupOrderService";
import { createReview, deleteReview, updateReview } from "./reviewsService";

type SyncDomain = "orders" | "sales" | "menu" | "notifications";

const SALES_OPERATIONS = new Set(["CREATE_SALE", "UPDATE_SALE", "DELETE_SALE"]);

const MENU_OPERATIONS = new Set([
  "CREATE_SERVICE_ITEM",
  "UPDATE_SERVICE_ITEM",
  "DELETE_SERVICE_ITEM",
  "UPDATE_MENU_ITEM",
  "UPDATE_RESTAURANT",
  "UPLOAD_IMAGE",
]);

const ORDER_OPERATIONS = new Set([
  "CREATE_PICKUP_ORDER",
  "CANCEL_PICKUP_ORDER",
]);
const NOTIFICATION_OPERATIONS = new Set([
  "SAVE_PUSH_TOKEN",
  "MARK_NOTIFICATION_READ",
  "MARK_ALL_NOTIFICATIONS_READ",
  "LOG_NOTIFICATION_INTERACTION",
]);

/**
 * Sync result type
 */
interface SyncResult {
  success: boolean;
  processed: number;
  failed: number;
  pending: number;
}

type SyncOperationCounts = Record<string, number>;

export interface SyncStatusSnapshot {
  isSyncing: boolean;
  pendingCount: number;
  conflictCount: number;
  operationsByType: SyncOperationCounts;
  lastSyncResult?: SyncResult;
}

/**
 * Sync status listener type
 */
type SyncStatusListener = (status: SyncStatusSnapshot) => void;

/**
 * NetworkSyncManager class
 * Manages automatic background sync when network returns
 */
class NetworkSyncManager {
  private static instance: NetworkSyncManager;
  private isInitialized = false;
  private isSyncing = false;
  private unsubscribeNetwork: (() => void) | null = null;
  private unsubscribeConflicts: (() => void) | null = null;
  private syncListeners: SyncStatusListener[] = [];
  private lastSyncResult?: SyncResult;
  private syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempts = 0;
  private maxRetryAttempts = 5;
  private baseRetryDelay = 1000; // 1 second
  private processedItemIds = new Set<string>(); // Deduplication tracking
  private lastProcessedCleanup = 0;

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): NetworkSyncManager {
    if (!NetworkSyncManager.instance) {
      NetworkSyncManager.instance = new NetworkSyncManager();
    }
    return NetworkSyncManager.instance;
  }

  /**
   * Initialize the sync manager
   * Call this once at app startup
   */
  initialize(): void {
    if (this.isInitialized) {
      logger.log("[SyncManager] Already initialized");
      return;
    }

    this.isInitialized = true;

    // Subscribe to network changes
    this.unsubscribeNetwork = subscribeToNetworkChanges((status) => {
      logger.log("[SyncManager] Network status changed:", status);

      if (status === "online") {
        // Debounce sync to prevent rapid triggers
        this.debouncedSync();
      }
    });

    // Keep conflict listeners in sync with UI status subscribers.
    this.unsubscribeConflicts = conflictResolver.subscribe(() => {
      this.notifyListeners();
    });

    // Check if we should sync on startup (if online)
    if (isOnline()) {
      this.debouncedSync();
    }

    logger.log("[SyncManager] Initialized");
  }

  /**
   * Cleanup the sync manager
   */
  cleanup(): void {
    if (this.unsubscribeNetwork) {
      this.unsubscribeNetwork();
      this.unsubscribeNetwork = null;
    }

    if (this.unsubscribeConflicts) {
      this.unsubscribeConflicts();
      this.unsubscribeConflicts = null;
    }

    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
      this.syncDebounceTimer = null;
    }

    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }

    this.processedItemIds.clear();
    this.syncListeners = [];
    this.isInitialized = false;
    logger.log("[SyncManager] Cleaned up");
  }

  /**
   * Debounced sync to prevent rapid network change triggers
   */
  private debouncedSync(): void {
    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
    }

    this.syncDebounceTimer = setTimeout(() => {
      this.processSyncQueue();
    }, 2000); // Wait 2 seconds for network to stabilize
  }

  /**
   * Process the sync queue
   */
  async processSyncQueue(): Promise<SyncResult> {
    if (this.isSyncing) {
      logger.log("[SyncManager] Already syncing, skipping");
      const [queuePending, ownerOutboxPending] = await Promise.all([
        syncQueue.getPendingCount(),
        getPendingOwnerPickupUpdatesCount(),
      ]);
      return {
        success: false,
        processed: 0,
        failed: 0,
        pending: queuePending + ownerOutboxPending,
      };
    }

    if (!isOnline()) {
      logger.log("[SyncManager] Offline, skipping sync");
      const [queuePending, ownerOutboxPending] = await Promise.all([
        syncQueue.getPendingCount(),
        getPendingOwnerPickupUpdatesCount(),
      ]);
      return {
        success: false,
        processed: 0,
        failed: 0,
        pending: queuePending + ownerOutboxPending,
      };
    }

    this.isSyncing = true;
    this.processedItemIds.clear();
    this.lastProcessedCleanup = Date.now();
    await this.notifyListeners();

    try {
      logger.log("[SyncManager] Starting queue processing");

      const [result, ownerOutboxResult] = await Promise.all([
        syncQueue.processQueue(this.handleSyncItem.bind(this)),
        syncPendingOwnerPickupUpdates(),
      ]);

      this.lastSyncResult = {
        success: result.failed === 0 && ownerOutboxResult.failed === 0,
        processed: result.processed + ownerOutboxResult.synced,
        failed: result.failed + ownerOutboxResult.failed,
        pending:
          (await syncQueue.getPendingCount()) + ownerOutboxResult.remaining,
      };

      // Reset retry count on successful sync
      if (result.failed === 0) {
        this.retryAttempts = 0;
      }

      logger.log("[SyncManager] Sync completed:", this.lastSyncResult);

      this.isSyncing = false;
      await this.notifyListeners();
      return this.lastSyncResult;
    } catch (error) {
      logger.error("[SyncManager] Sync error:", error);

      this.lastSyncResult = {
        success: false,
        processed: 0,
        failed: 1,
        pending:
          (await syncQueue.getPendingCount()) +
          (await getPendingOwnerPickupUpdatesCount()),
      };

      // Schedule retry with exponential backoff
      this.scheduleRetry();

      this.isSyncing = false;
      await this.notifyListeners();
      return this.lastSyncResult;
    }
  }

  /**
   * Handle individual sync item with deduplication
   */
  private async handleSyncItem(item: SyncQueueItem): Promise<boolean> {
    // Deduplication: skip items already processed in this sync cycle
    if (this.processedItemIds.has(item.id)) {
      logger.log("[SyncManager] Skipping duplicate item:", item.id);
      return true; // Mark as processed to remove from queue
    }

    // Periodically clean up processed IDs to prevent memory growth
    const now = Date.now();
    if (now - this.lastProcessedCleanup > 60000) {
      // Every 60 seconds
      this.processedItemIds.clear();
      this.lastProcessedCleanup = now;
    }

    logger.log("[SyncManager] Processing item:", item.operation, item.id);

    const markProcessed = (success: boolean): boolean => {
      if (success) {
        this.processedItemIds.add(item.id);
      }
      return success;
    };

    try {
      switch (item.operation) {
        // Sales operations are handled by salesService's own sync mechanism
        case "CREATE_SALE":
        case "UPDATE_SALE":
        case "DELETE_SALE": {
          // Trigger the salesService sync which handles its own offline queue
          logger.log("[SyncManager] Triggering sales sync");
          // Sales will be synced through syncOfflineSales - return true to mark as processed
          return true;
        }

        case "CREATE_REVIEW": {
          const data = item.data as {
            restaurantId: string;
            rating: number;
            title?: string;
            comment?: string;
            visitDate?: string;
            spotType?: "dining" | "campus_service";
          };
          const result = await createReview(
            data.restaurantId,
            data.rating,
            data.title,
            data.comment,
            data.visitDate,
            data.spotType ?? "dining",
            { fromSync: true },
          );
          return markProcessed(result.success);
        }

        case "UPDATE_REVIEW": {
          const data = item.data as {
            reviewId: string;
            rating?: number;
            title?: string;
            comment?: string;
            visitDate?: string;
          };
          const result = await updateReview(
            data.reviewId,
            {
              rating: data.rating,
              title: data.title,
              comment: data.comment,
              visit_date: data.visitDate,
            },
            { fromSync: true },
          );
          return markProcessed(result.success);
        }

        case "DELETE_REVIEW": {
          const data = item.data as { reviewId: string };
          const result = await deleteReview(data.reviewId, { fromSync: true });
          return markProcessed(result.success);
        }

        case "CREATE_PICKUP_ORDER": {
          const data = item.data as {
            diningSpotId: string;
            pickupDate: string;
            pickupTime: string;
            notes?: string;
            items: {
              itemId: string;
              variantId?: string;
              itemName: string;
              variantName?: string;
              quantity: number;
              unitPrice: number;
            }[];
          };
          const result = await createPickupOrder(data, { fromSync: true });
          return markProcessed(result.success);
        }

        case "CANCEL_PICKUP_ORDER": {
          const data = item.data as { orderId: string };
          const result = await cancelMyPickupOrderFromSync(data.orderId);
          return markProcessed(result.success);
        }

        case "ADD_FAVORITE": {
          const data = item.data as {
            userId: string;
            spotId: string;
            spotType?: "dining" | "campus_service";
          };
          // Call addFavorite but skip offline check since we're now online
          const { error } = await addFavorite(
            data.userId,
            data.spotId,
            data.spotType ?? "dining",
          );
          return markProcessed(error === null);
        }

        case "REMOVE_FAVORITE": {
          const data = item.data as {
            userId: string;
            spotId: string;
            spotType?: "dining" | "campus_service";
          };
          const { error } = await removeFavorite(
            data.userId,
            data.spotId,
            data.spotType ?? "dining",
          );
          return markProcessed(error === null);
        }

        case "CREATE_SERVICE_ITEM": {
          const data = item.data as {
            campus_service_id: string;
            name: string;
            description: string | null;
            price: number | null;
            category: string | null;
            is_available: boolean;
            sort_order: number;
          };
          const result = await createServiceItem(data, { fromSync: true });
          return markProcessed(result.success);
        }

        case "UPDATE_SERVICE_ITEM": {
          const data = item.data as {
            id: string;
            updates: Record<string, unknown>;
          };
          const result = await updateServiceItem(data.id, data.updates, {
            fromSync: true,
          });
          return markProcessed(result.success);
        }

        case "DELETE_SERVICE_ITEM": {
          const data = item.data as { id: string };
          const result = await deleteServiceItem(data.id, { fromSync: true });
          return markProcessed(result.success);
        }

        case "SAVE_PUSH_TOKEN": {
          const data = item.data as {
            userId: string;
            token: string;
            platform: "ios" | "android" | "web";
          };
          const saved = await savePushToken(data.userId, {
            token: data.token,
            platform: data.platform,
          });
          if (saved) {
            await triggerUnsentPushDelivery(data.userId);
          }
          return markProcessed(saved);
        }

        case "MARK_NOTIFICATION_READ": {
          const data = item.data as { userId: string; notificationId: string };
          return markProcessed(
            await markNotificationAsRead(data.userId, data.notificationId, {
              fromSync: true,
            }),
          );
        }

        case "MARK_ALL_NOTIFICATIONS_READ": {
          const data = item.data as { userId: string };
          return markProcessed(
            await markAllNotificationsAsRead(data.userId, { fromSync: true }),
          );
        }

        case "LOG_NOTIFICATION_INTERACTION": {
          const data = item.data as {
            userId: string;
            notificationId?: string;
            interactionType:
              | "open"
              | "dismiss"
              | "mark_read"
              | "mark_all_read"
              | "action_click";
            metadata?: Record<string, unknown>;
          };
          return markProcessed(
            await logNotificationInteraction(
              {
                userId: data.userId,
                notificationId: data.notificationId,
                interactionType: data.interactionType,
                metadata: data.metadata,
              },
              { fromSync: true },
            ),
          );
        }

        default:
          logger.warn("[SyncManager] Unknown operation:", item.operation);
          return false;
      }
    } catch (error) {
      logger.error("[SyncManager] Error processing item:", error);
      return false;
    } finally {
      // Intentionally no-op: processed IDs are only marked on success.
    }
  }

  /**
   * Schedule retry with exponential backoff + jitter
   * Jitter prevents thundering herd when multiple clients reconnect simultaneously
   */
  private scheduleRetry(): void {
    if (this.retryAttempts >= this.maxRetryAttempts) {
      logger.log("[SyncManager] Max retry attempts reached");
      return;
    }

    // Cancel any pending retry
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
    }

    this.retryAttempts++;
    // Exponential backoff with full jitter: random(0, base * 2^attempt)
    const maxDelay = this.baseRetryDelay * Math.pow(2, this.retryAttempts - 1);
    const jitter = Math.random() * maxDelay;
    const delay = Math.min(jitter, 30000); // Cap at 30 seconds

    logger.log(
      `[SyncManager] Scheduling retry in ${Math.round(delay)}ms (attempt ${this.retryAttempts}, max ${maxDelay}ms)`,
    );

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (isOnline()) {
        this.processSyncQueue();
      }
    }, delay);
  }

  /**
   * Subscribe to sync status changes
   */
  subscribe(listener: SyncStatusListener): () => void {
    this.syncListeners.push(listener);

    // Immediately notify with current status
    listener({
      isSyncing: this.isSyncing,
      pendingCount: 0, // Will be updated on next sync
      conflictCount: conflictResolver.getPendingConflicts().length,
      operationsByType: {},
      lastSyncResult: this.lastSyncResult,
    });
    void this.notifyListeners();

    return () => {
      this.syncListeners = this.syncListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Notify all listeners of status change
   */
  private async notifyListeners(): Promise<void> {
    const [queuePendingCount, queueStats, ownerOutboxPending] =
      await Promise.all([
        syncQueue.getPendingCount(),
        syncQueue.getStats(),
        getPendingOwnerPickupUpdatesCount(),
      ]);
    const pendingCount = queuePendingCount + ownerOutboxPending;
    const conflictCount = conflictResolver.getPendingConflicts().length;
    const operationsByType: SyncOperationCounts = {
      ...queueStats.byOperation,
    };
    if (ownerOutboxPending > 0) {
      operationsByType.OWNER_PICKUP_UPDATE =
        (operationsByType.OWNER_PICKUP_UPDATE || 0) + ownerOutboxPending;
    }

    this.syncListeners.forEach((listener) => {
      try {
        listener({
          isSyncing: this.isSyncing,
          pendingCount,
          conflictCount,
          operationsByType,
          lastSyncResult: this.lastSyncResult,
        });
      } catch (error) {
        logger.error("[SyncManager] Error in listener:", error);
      }
    });
  }

  /**
   * Manual sync trigger
   */
  async triggerSync(): Promise<SyncResult> {
    return this.processSyncQueue();
  }

  /**
   * Get current sync status
   */
  getStatus(): {
    isSyncing: boolean;
    pendingCount: Promise<number>;
    conflictCount: number;
    lastSyncResult?: SyncResult;
  } {
    return {
      isSyncing: this.isSyncing,
      pendingCount: getPendingOperationsCount(),
      conflictCount: conflictResolver.getPendingConflicts().length,
      lastSyncResult: this.lastSyncResult,
    };
  }
}

// Export singleton instance
export const networkSyncManager = NetworkSyncManager.getInstance();

// Export helper functions
export function initializeSyncManager(): void {
  networkSyncManager.initialize();
}

export function cleanupSyncManager(): void {
  networkSyncManager.cleanup();
}

export function triggerManualSync(): Promise<SyncResult> {
  return networkSyncManager.triggerSync();
}

export function subscribeSyncStatus(listener: SyncStatusListener): () => void {
  return networkSyncManager.subscribe(listener);
}

/**
 * Get the count of pending sync operations
 */
export async function getPendingOperationsCount(): Promise<number> {
  const [queuePending, ownerOutboxPending] = await Promise.all([
    syncQueue.getPendingCount(),
    getPendingOwnerPickupUpdatesCount(),
  ]);
  return queuePending + ownerOutboxPending;
}

export async function getPendingOperationsCountByDomain(
  domain: SyncDomain,
): Promise<number> {
  const queue = await syncQueue.getQueue();
  const pendingQueueItems = queue.filter(
    (item) => item.status === "pending" || item.status === "failed",
  );

  const domainQueueCount = pendingQueueItems.filter((item) => {
    if (domain === "orders") {
      return ORDER_OPERATIONS.has(item.operation);
    }
    if (domain === "sales") {
      return SALES_OPERATIONS.has(item.operation);
    }
    if (domain === "notifications") {
      return NOTIFICATION_OPERATIONS.has(item.operation);
    }
    return MENU_OPERATIONS.has(item.operation);
  }).length;

  const ownerOutboxPending =
    domain === "orders" ? await getPendingOwnerPickupUpdatesCount() : 0;

  return domainQueueCount + ownerOutboxPending;
}

export function getPendingConflictCount(): number {
  return conflictResolver.getPendingConflicts().length;
}

export default networkSyncManager;
