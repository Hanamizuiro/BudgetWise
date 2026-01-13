/**
 * Network Status Context
 * 
 * Provides app-wide access to network status with:
 * - Real-time online/offline detection
 * - Sync status for pending operations
 * - Automatic banner display (like Spotify)
 */

import {
    isOnline,
    NetworkStatus,
    subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { getPendingOperationsCount } from "@/services/networkSyncManager";
import { logger } from "@/utils/logger";
import React, {
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";

interface NetworkContextType {
  /** Whether the device is online */
  isOnline: boolean;
  /** Whether there are pending sync operations */
  hasPendingSync: boolean;
  /** Number of pending sync operations */
  pendingSyncCount: number;
  /** Force refresh network status */
  refreshNetworkStatus: () => void;
  /** Force refresh sync status */
  refreshSyncStatus: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextType | undefined>(undefined);

interface NetworkProviderProps {
  children: ReactNode;
}

export function NetworkProvider({ children }: NetworkProviderProps) {
  const [online, setOnline] = useState(isOnline());
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Subscribe to network changes
  useEffect(() => {
    const unsubscribe = subscribeToNetworkChanges((status: NetworkStatus) => {
      const newOnlineStatus = status === "online";
      setOnline(newOnlineStatus);
      logger.log("[Network] Status changed:", status);
      
      // When coming online, refresh sync status
      if (newOnlineStatus) {
        refreshSyncStatus();
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Initial sync status check
  useEffect(() => {
    refreshSyncStatus();
  }, []);

  // Refresh sync status periodically when offline
  useEffect(() => {
    if (!online) {
      const interval = setInterval(() => {
        refreshSyncStatus();
      }, 30000); // Every 30 seconds

      return () => clearInterval(interval);
    }
  }, [online]);

  const refreshNetworkStatus = useCallback(() => {
    setOnline(isOnline());
  }, []);

  const refreshSyncStatus = useCallback(async () => {
    try {
      const count = await getPendingOperationsCount();
      setPendingSyncCount(count);
    } catch (error) {
      logger.error("[Network] Error getting pending operations:", error);
    }
  }, []);

  const value: NetworkContextType = {
    isOnline: online,
    hasPendingSync: pendingSyncCount > 0,
    pendingSyncCount,
    refreshNetworkStatus,
    refreshSyncStatus,
  };

  return (
    <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>
  );
}

/**
 * Hook to access network status
 */
export function useNetwork(): NetworkContextType {
  const context = useContext(NetworkContext);
  if (context === undefined) {
    throw new Error("useNetwork must be used within a NetworkProvider");
  }
  return context;
}

/**
 * Hook that returns true only when offline
 * Useful for conditional rendering
 */
export function useIsOffline(): boolean {
  const { isOnline } = useNetwork();
  return !isOnline;
}

/**
 * Hook that returns sync status
 */
export function useSyncStatus(): { hasPending: boolean; count: number } {
  const { hasPendingSync, pendingSyncCount } = useNetwork();
  return { hasPending: hasPendingSync, count: pendingSyncCount };
}

export default NetworkContext;
