import { logger } from '@/utils/logger';
import NetInfo from '@react-native-community/netinfo';

export type NetworkStatus = 'online' | 'offline' | 'unknown';

let currentStatus: NetworkStatus = 'unknown';
const listeners: Set<(status: NetworkStatus) => void> = new Set();
let unsubscribeNetInfo: (() => void) | null = null;

function resolveNetworkStatus(state: {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
}): NetworkStatus {
  // `null` means unknown state from NetInfo startup - don't force offline.
  if (state.isConnected === null) return 'unknown';
  if (state.isConnected === false) return 'offline';

  // Connected to a transport; if explicit unreachable then offline.
  if (state.isInternetReachable === false) return 'offline';

  // Reachability can be null briefly on boot/network transitions.
  return 'online';
}

function notifyListeners(status: NetworkStatus): void {
  listeners.forEach((listener) => {
    try {
      listener(status);
    } catch (error) {
      logger.error('[Network] Error in listener callback:', error);
    }
  });
}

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
    const newStatus: NetworkStatus = resolveNetworkStatus(state);
    
    if (newStatus !== currentStatus) {
      logger.log(`[Network] Status changed: ${currentStatus} -> ${newStatus}`);
      currentStatus = newStatus;
      notifyListeners(newStatus);
    }
  });

  // Get initial state
  NetInfo.fetch()
    .then((state) => {
      const fetchedStatus = resolveNetworkStatus(state);
      const previousStatus = currentStatus;
      currentStatus = fetchedStatus;
      logger.log(`[Network] Initial status: ${currentStatus}`);

      // Ensure subscribers are updated even if listener callback hasn't fired yet.
      if (fetchedStatus !== previousStatus || previousStatus === 'unknown') {
        notifyListeners(fetchedStatus);
      }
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
  // Unknown should not hard-block the app into offline mode.
  return currentStatus !== 'offline';
}

/**
 * Subscribe to network status changes
 * Returns an unsubscribe function that MUST be called to prevent memory leaks
 */
export function subscribeToNetworkChanges(
  callback: (status: NetworkStatus) => void
): () => void {
  listeners.add(callback);
  if (currentStatus !== 'unknown') {
    try {
      callback(currentStatus);
    } catch (error) {
      logger.error('[Network] Error in initial listener callback:', error);
    }
  }

  // Return unsubscribe function - using Set.delete for O(1) removal
  return () => {
    listeners.delete(callback);
  };
}
