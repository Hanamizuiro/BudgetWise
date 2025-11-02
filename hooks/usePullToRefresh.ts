/**
 * Custom Hook: usePullToRefresh
 * Standardized pull-to-refresh implementation with haptics
 * Industry Standard: Instagram, Twitter pattern
 */

import { haptics } from '@/utils/haptics';
import { useCallback, useState } from 'react';

export function usePullToRefresh(onRefresh: () => Promise<void> | void) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    
    // Haptic feedback on pull
    await haptics.medium();
    
    setIsRefreshing(true);
    try {
      await onRefresh();
      // Success haptic
      await haptics.success();
    } catch {
      // Error haptic
      await haptics.error();
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, onRefresh]);

  return { isRefreshing, handleRefresh };
}
