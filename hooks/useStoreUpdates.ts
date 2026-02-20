/**
 * useStoreUpdates Hook
 *
 * Hook to check for store updates when the app is opened
 * or comes to foreground. Shows a modal with updates from
 * stores the user has favorited.
 */

import {
  getUnreadStoreUpdates,
  UserStoreUpdate,
} from "@/services/storeUpdateService";
import {
  subscribeToStoreUpdates,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, AppStateStatus } from "react-native";
import { RealtimeChannel } from "@supabase/supabase-js";

interface UseStoreUpdatesResult {
  updates: UserStoreUpdate[];
  unreadCount: number;
  isLoading: boolean;
  showModal: boolean;
  setShowModal: (show: boolean) => void;
  refreshUpdates: () => Promise<void>;
  clearUpdates: () => void;
}

export function useStoreUpdates(userId: string | null): UseStoreUpdatesResult {
  const [updates, setUpdates] = useState<UserStoreUpdate[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [hasCheckedOnMount, setHasCheckedOnMount] = useState(false);
  const isFetchInProgressRef = useRef(false);
  const hasPendingFetchRef = useRef(false);

  const fetchUpdates = useCallback(async () => {
    if (!userId) {
      setUpdates([]);
      setUnreadCount(0);
      return;
    }

    if (isFetchInProgressRef.current) {
      hasPendingFetchRef.current = true;
      return;
    }

    isFetchInProgressRef.current = true;
    setIsLoading(true);
    do {
      hasPendingFetchRef.current = false;
      try {
        const fetchedUpdates = await getUnreadStoreUpdates(userId);
        const count = fetchedUpdates.filter((update) => !update.isRead).length;

        setUpdates(fetchedUpdates);
        setUnreadCount(count);

        // Show modal if there are unread updates and this is the first check
        if (!hasCheckedOnMount && count > 0) {
          setShowModal(true);
          setHasCheckedOnMount(true);
        }
      } catch (error) {
        console.error("Error fetching store updates:", error);
      }
    } while (hasPendingFetchRef.current);

    isFetchInProgressRef.current = false;
    setIsLoading(false);
  }, [userId, hasCheckedOnMount]);

  const refreshUpdates = useCallback(async () => {
    await fetchUpdates();
  }, [fetchUpdates]);

  const clearUpdates = useCallback(() => {
    setUpdates([]);
    setUnreadCount(0);
    setShowModal(false);
  }, []);

  // Fetch updates on mount
  useEffect(() => {
    if (userId) {
      fetchUpdates();
    } else {
      setHasCheckedOnMount(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]); // Only depend on userId - fetchUpdates changes on hasCheckedOnMount which we don't want to trigger re-fetch

  // Listen for app state changes to refresh when app comes to foreground
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === "active" && userId) {
        // App became active - refresh updates
        fetchUpdates();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );

    return () => {
      subscription.remove();
    };
  }, [userId, fetchUpdates]);

  // Refresh updates when store_updates table receives new rows
  useEffect(() => {
    if (!userId) return;

    let channel: RealtimeChannel | null = null;
    channel = subscribeToStoreUpdates((payload) => {
      if (payload.eventType !== "INSERT") return;
      fetchUpdates();
    });

    return () => {
      if (channel) {
        unsubscribeChannel(channel);
      }
    };
  }, [userId, fetchUpdates]);

  return {
    updates,
    unreadCount,
    isLoading,
    showModal,
    setShowModal,
    refreshUpdates,
    clearUpdates,
  };
}
