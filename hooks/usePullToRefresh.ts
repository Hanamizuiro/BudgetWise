/**
 * Custom Hook: usePullToRefresh
 * Standardized pull-to-refresh implementation with haptics
 * Industry Standard: Instagram, Twitter pattern
 */

import { haptics } from "@/utils/haptics";
import { useCallback, useRef, useState } from "react";

export function usePullToRefresh(onRefresh: () => Promise<void> | void) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Use ref to prevent race conditions when handleRefresh is called multiple times
  const isRefreshingRef = useRef(false);

  const handleRefresh = useCallback(async () => {
    // Check ref instead of state to avoid stale closure
    if (isRefreshingRef.current) return;

    isRefreshingRef.current = true;
    setIsRefreshing(true);

    // Haptic feedback on pull
    await haptics.medium();

    try {
      await onRefresh();
      // Success haptic
      await haptics.success();
    } catch {
      // Error haptic
      await haptics.error();
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
    }
  }, [onRefresh]);

  return { isRefreshing, handleRefresh };
}
