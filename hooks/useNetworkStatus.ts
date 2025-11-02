/**
 * Custom Hook: useNetworkStatus
 * Monitor network connectivity status
 * Returns online/offline state and provides callbacks
 */

import { getNetworkStatus, NetworkStatus, subscribeToNetworkChanges } from '@/services/networkDetector';
import { useEffect, useState } from 'react';

export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(getNetworkStatus() === 'online');
  const [status, setStatus] = useState<NetworkStatus>(getNetworkStatus());

  useEffect(() => {
    // Subscribe to network changes
    const unsubscribe = subscribeToNetworkChanges((newStatus) => {
      setStatus(newStatus);
      setIsOnline(newStatus === 'online');
    });

    return unsubscribe;
  }, []);

  return { isOnline, status };
}
