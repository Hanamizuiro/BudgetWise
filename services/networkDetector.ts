import { logger } from '@/utils/logger';
import NetInfo from '@react-native-community/netinfo';

export type NetworkStatus = 'online' | 'offline' | 'unknown';

let currentStatus: NetworkStatus = 'unknown';
let listeners: Set<(status: NetworkStatus) => void> = new Set();
let unsubscribeNetInfo: (() => void) | null = null;

/**
 * Initialize network monitoring
 * Safe to call multiple times - will not create duplicate listeners
 */
export function initializeNetworkMonitoring(): void {
  // Prevent duplicate initialization
  if (unsubscribeNetInfo) {
    logger.log('[Network] Already initialized, skipping');
    return;
  }

  unsubscribeNetInfo = NetInfo.addEventListener((state) => {
    const newStatus: NetworkStatus = state.isConnected ? 'online' : 'offline';
    
    if (newStatus !== currentStatus) {
      logger.log(`[Network] Status changed: ${currentStatus} -> ${newStatus}`);
      currentStatus = newStatus;
      
      // Notify all listeners using Set iterator (safe during iteration)
      listeners.forEach((listener) => {
        try {
          listener(newStatus);
        } catch (error) {
          logger.error('[Network] Error in listener callback:', error);
        }
      });
    }
  });

  // Get initial state
  NetInfo.fetch()
    .then((state) => {
      currentStatus = state.isConnected ? 'online' : 'offline';
      logger.log(`[Network] Initial status: ${currentStatus}`);
    })
    .catch((error) => {
      logger.error('[Network] Error fetching initial status:', error);
      currentStatus = 'unknown';
    });
}

/**
 * Cleanup network monitoring
 * Call this when the app is unmounting or when you no longer need network monitoring
 */
export function cleanupNetworkMonitoring(): void {
  if (unsubscribeNetInfo) {
    unsubscribeNetInfo();
    unsubscribeNetInfo = null;
  }
  // Clear all listeners using Set.clear() - proper memory cleanup
  listeners.clear();
  currentStatus = 'unknown';
  logger.log('[Network] Cleaned up network monitoring');
}

/**
 * Get current network status
 */
export function getNetworkStatus(): NetworkStatus {
  return currentStatus;
}

/**
 * Check if device is online
 */
export function isOnline(): boolean {
  return currentStatus === 'online';
}

/**
 * Subscribe to network status changes
 * Returns an unsubscribe function that MUST be called to prevent memory leaks
 */
export function subscribeToNetworkChanges(
  callback: (status: NetworkStatus) => void
): () => void {
  listeners.add(callback);

  // Return unsubscribe function - using Set.delete for O(1) removal
  return () => {
    listeners.delete(callback);
  };
}
