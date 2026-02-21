import { useRealtimeStore } from "@/stores/realtimeStore";
import {
  cleanupAllSubscriptions,
  type RealtimePayload,
  type RealtimeTableSubscriptionSpec,
  subscribeToTableSet,
} from "@/services/realtimeSync";
import { useEffect, useMemo, useRef } from "react";

type UseRealtimeRefreshOptions = {
  tables: string[];
  onRefresh: () => void;
  enabled?: boolean;
  debounceMs?: number;
  skipInitial?: boolean;
  subscriptions?: RealtimeTableSubscriptionSpec[];
  onEvent?: (payload: RealtimePayload) => void;
  shouldRefresh?: (payload: RealtimePayload) => boolean;
};

/**
 * Triggers a debounced refresh callback when any listed table receives
 * real-time events from the centralized realtime store.
 */
export const useRealtimeRefresh = ({
  tables,
  onRefresh,
  enabled = true,
  debounceMs = 250,
  skipInitial = true,
  subscriptions = [],
  onEvent,
  shouldRefresh,
}: UseRealtimeRefreshOptions) => {
  const hasMountedRef = useRef(false);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRefreshInProgressRef = useRef(false);
  const hasPendingRefreshRef = useRef(false);

  const normalizedTables = useMemo(
    () => Array.from(new Set(tables)).sort(),
    [tables],
  );
  const tablesKey = useMemo(() => normalizedTables.join("|"), [normalizedTables]);
  const normalizedSubscriptions = useMemo(
    () =>
      subscriptions
        .filter((item) => !!item.table)
        .map((item) => ({
          table: item.table,
          channelName: item.channelName || `${item.table}_changes`,
          filter: item.filter || "",
        }))
        .sort((a, b) => {
          const left = `${a.table}|${a.channelName}|${a.filter}`;
          const right = `${b.table}|${b.channelName}|${b.filter}`;
          return left.localeCompare(right);
        }),
    [subscriptions],
  );
  const subscriptionsKey = useMemo(
    () =>
      normalizedSubscriptions
        .map((item) => `${item.table}|${item.channelName}|${item.filter}`)
        .join("||"),
    [normalizedSubscriptions],
  );
  const hasScopedSubscriptions = normalizedSubscriptions.length > 0;

  const eventVersion = useRealtimeStore((state) => {
    if (!tablesKey || hasScopedSubscriptions) return 0;
    return normalizedTables.reduce(
      (total, table) => total + (state.tableEventVersions[table] || 0),
      0,
    );
  });

  const scheduleRefresh = useMemo(
    () => () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }

      refreshTimeoutRef.current = setTimeout(() => {
        const runRefresh = async () => {
          if (isRefreshInProgressRef.current) {
            hasPendingRefreshRef.current = true;
            return;
          }

          do {
            hasPendingRefreshRef.current = false;
            isRefreshInProgressRef.current = true;
            try {
              await Promise.resolve(onRefresh());
            } finally {
              isRefreshInProgressRef.current = false;
            }
          } while (hasPendingRefreshRef.current);
        };

        void runRefresh();
      }, debounceMs);
    },
    [debounceMs, onRefresh],
  );

  useEffect(() => {
    if (!enabled || !hasScopedSubscriptions || !subscriptionsKey) return;

    const channels = subscribeToTableSet(normalizedSubscriptions, (payload) => {
      onEvent?.(payload);
      if (shouldRefresh && !shouldRefresh(payload)) {
        return;
      }
      scheduleRefresh();
    });

    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      hasPendingRefreshRef.current = false;
      isRefreshInProgressRef.current = false;
      void cleanupAllSubscriptions(channels);
    };
  }, [
    enabled,
    hasScopedSubscriptions,
    normalizedSubscriptions,
    onEvent,
    scheduleRefresh,
    shouldRefresh,
    subscriptionsKey,
  ]);

  useEffect(() => {
    if (!enabled || !tablesKey || hasScopedSubscriptions) return;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (skipInitial) return;
    }

    if (eventVersion === 0) return;

    scheduleRefresh();

    return () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      hasPendingRefreshRef.current = false;
      isRefreshInProgressRef.current = false;
    };
  }, [
    debounceMs,
    enabled,
    eventVersion,
    hasScopedSubscriptions,
    onRefresh,
    scheduleRefresh,
    skipInitial,
    tablesKey,
  ]);
};
