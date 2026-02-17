/**
 * Network Store (Zustand)
 *
 * Manages app-wide network status with Zustand.
 * Replaces NetworkContext for better performance and simpler API.
 *
 * Features:
 * - Real-time online/offline detection
 * - Sync status for pending operations
 * - Automatic status updates via subscriptions
 */

import {
  cleanupNetworkMonitoring,
  getNetworkStatus,
  initializeNetworkMonitoring,
  isOnline as checkIsOnline,
  NetworkStatus,
  subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { getPendingOperationsCount } from "@/services/networkSyncManager";
import { logger } from "@/utils/logger";
import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { useShallow } from "zustand/shallow";

// ============================================================================
// Types
// ============================================================================

interface NetworkState {
  /** Whether the device is currently online */
  isOnline: boolean;
  /** Number of pending sync operations */
  pendingSyncCount: number;
  /** Whether the store has been initialized */
  isInitialized: boolean;
  /** Last time network status was checked */
  lastChecked: number | null;
}

interface NetworkActions {
  /** Update online status */
  setOnline: (online: boolean) => void;
  /** Update pending sync count */
  setPendingSyncCount: (count: number) => void;
  /** Force refresh network status */
  refreshNetworkStatus: () => void;
  /** Force refresh sync status */
  refreshSyncStatus: () => Promise<void>;
  /** Initialize the store */
  initialize: () => void;
}

interface NetworkComputed {
  /** Whether there are pending sync operations */
  hasPendingSync: boolean;
}

export type NetworkStore = NetworkState & NetworkActions & NetworkComputed;

// ============================================================================
// Store
// ============================================================================

export const useNetworkStore = create<NetworkStore>()(
  subscribeWithSelector((set, get) => ({
    // Initial State
    isOnline: checkIsOnline(),
    pendingSyncCount: 0,
    isInitialized: false,
    lastChecked: null,

    // Computed (derived from state)
    get hasPendingSync(): boolean {
      return get().pendingSyncCount > 0;
    },

    // Actions
    setOnline: (online: boolean) => {
      set({ isOnline: online, lastChecked: Date.now() });
    },

    setPendingSyncCount: (count: number) => {
      set({ pendingSyncCount: count });
    },

    refreshNetworkStatus: () => {
      const status = getNetworkStatus();
      if (status === "unknown") {
        set({ lastChecked: Date.now() });
        logger.log("[NetworkStore] Status refresh skipped (unknown)");
        return;
      }

      const online = status === "online";
      set({ isOnline: online, lastChecked: Date.now() });
      logger.log("[NetworkStore] Status refreshed:", online ? "online" : "offline");
    },

    refreshSyncStatus: async () => {
      try {
        const count = await getPendingOperationsCount();
        set({ pendingSyncCount: count });
        logger.log("[NetworkStore] Sync status refreshed, pending:", count);
      } catch (error) {
        logger.error("[NetworkStore] Error getting pending operations:", error);
      }
    },

    initialize: () => {
      if (get().isInitialized) return;
      set({ isInitialized: true });
      logger.log("[NetworkStore] Initialized");
    },
  }))
);

// ============================================================================
// Subscriptions & Initialization
// ============================================================================

let networkUnsubscribe: (() => void) | null = null;
let syncIntervalId: ReturnType<typeof setInterval> | null = null;

/**
 * Initialize the network store and subscribe to network changes
 * Call this once at app startup
 */
export function initializeNetworkStore(): () => void {
  const store = useNetworkStore.getState();

  initializeNetworkMonitoring();

  // Mark as initialized
  store.initialize();
  store.refreshNetworkStatus();

  // Subscribe to network changes
  networkUnsubscribe = subscribeToNetworkChanges((status: NetworkStatus) => {
    const newOnlineStatus = status === "online";
    useNetworkStore.getState().setOnline(newOnlineStatus);
    logger.log("[NetworkStore] Network status changed:", status);

    // When coming online, refresh sync status
    if (newOnlineStatus) {
      useNetworkStore.getState().refreshSyncStatus();
    }
  });

  // Initial sync status check
  store.refreshSyncStatus();

  // Subscribe to offline status changes to refresh sync periodically
  const unsubscribeOfflineCheck = useNetworkStore.subscribe(
    (state) => state.isOnline,
    (isOnline) => {
      // Clear existing interval
      if (syncIntervalId) {
        clearInterval(syncIntervalId);
        syncIntervalId = null;
      }

      // When offline, check sync status periodically
      if (!isOnline) {
        syncIntervalId = setInterval(() => {
          useNetworkStore.getState().refreshSyncStatus();
        }, 30000); // Every 30 seconds
      }
    }
  );

  logger.log("[NetworkStore] Subscriptions initialized");

  // Return cleanup function
  return () => {
    if (networkUnsubscribe) {
      networkUnsubscribe();
      networkUnsubscribe = null;
    }
    if (syncIntervalId) {
      clearInterval(syncIntervalId);
      syncIntervalId = null;
    }
    unsubscribeOfflineCheck();
    cleanupNetworkMonitoring();
    logger.log("[NetworkStore] Cleaned up subscriptions");
  };
}

// ============================================================================
// Selectors (for optimized re-renders)
// ============================================================================

/**
 * Get just the online status
 */
export const useIsOnline = () => useNetworkStore((state) => state.isOnline);

/**
 * Get just the offline status (inverse of online)
 */
export const useIsOffline = () => useNetworkStore((state) => !state.isOnline);

/**
 * Get sync status
 */
export const useSyncStatus = () =>
  useNetworkStore(
    useShallow((state) => ({
      hasPending: state.pendingSyncCount > 0,
      count: state.pendingSyncCount,
    }))
  );

/**
 * Get pending sync count
 */
export const usePendingSyncCount = () =>
  useNetworkStore((state) => state.pendingSyncCount);

// ============================================================================
// Backward Compatibility Hook
// ============================================================================

/**
 * Hook providing the same API as the old NetworkContext
 * Use this for easy migration from NetworkContext
 *
 * @deprecated Migrate to using individual selectors for better performance
 */
export function useNetworkCompat() {
  const isOnline = useNetworkStore((state) => state.isOnline);
  const hasPendingSync = useNetworkStore((state) => state.hasPendingSync);
  const pendingSyncCount = useNetworkStore((state) => state.pendingSyncCount);
  const refreshNetworkStatus = useNetworkStore((state) => state.refreshNetworkStatus);
  const refreshSyncStatus = useNetworkStore((state) => state.refreshSyncStatus);

  return {
    isOnline,
    hasPendingSync,
    pendingSyncCount,
    refreshNetworkStatus,
    refreshSyncStatus,
  };
}
