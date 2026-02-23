import { useRealtimeStore } from "@/stores/realtimeStore";
import {
  subscribeToNetworkChanges,
  type NetworkStatus,
} from "@/services/networkDetector";
import { trackQualitySignal } from "@/services/qualityTelemetryService";
import {
  cleanupAllSubscriptions,
  type RealtimePayload,
  type RealtimeTableSubscriptionSpec,
  subscribeToTableSet,
} from "@/services/realtimeSync";
import { logger } from "@/utils/logger";
import { AppState, type AppStateStatus } from "react-native";
import { useEffect, useMemo, useRef } from "react";

type UseRealtimeRefreshOptions = {
  tables: string[];
  onRefresh: () => void;
  enabled?: boolean;
  debounceMs?: number;
  reconcileIntervalMs?: number;
  skipInitial?: boolean;
  subscriptions?: RealtimeTableSubscriptionSpec[];
  onEvent?: (payload: RealtimePayload) => void;
  shouldRefresh?: (payload: RealtimePayload) => boolean;
  refreshOnReconnect?: boolean;
  refreshOnForeground?: boolean;
};

const REALTIME_RECONCILE_SIGNAL_THROTTLE_MS = 5 * 60_000;
const REALTIME_REFRESH_ERROR_SIGNAL_THROTTLE_MS = 60_000;

/**
 * Triggers a debounced refresh callback when any listed table receives
 * real-time events from the centralized realtime store.
 */
export const useRealtimeRefresh = ({
  tables,
  onRefresh,
  enabled = true,
  debounceMs = 250,
  reconcileIntervalMs = 0,
  skipInitial = true,
  subscriptions = [],
  onEvent,
  shouldRefresh,
  refreshOnReconnect = true,
  refreshOnForeground = true,
}: UseRealtimeRefreshOptions) => {
  const hasMountedRef = useRef(false);
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconcileTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isRefreshInProgressRef = useRef(false);
  const hasPendingRefreshRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  const onEventRef = useRef(onEvent);
  const shouldRefreshRef = useRef(shouldRefresh);
  const lastReconcileSignalAtRef = useRef<Record<string, number>>({});
  const lastRefreshErrorSignalAtRef = useRef<Record<string, number>>({});
  const hasSeenNetworkStatusRef = useRef(false);
  const previousNetworkStatusRef = useRef<NetworkStatus>("unknown");
  const previousAppStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    shouldRefreshRef.current = shouldRefresh;
  }, [shouldRefresh]);

  const normalizedTables = useMemo(
    () => Array.from(new Set(tables)).sort(),
    [tables],
  );
  const tablesKey = useMemo(() => normalizedTables.join("|"), [normalizedTables]);
  const normalizedSubscriptionsState = useMemo(() => {
    const specs = subscriptions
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
      });

    const key = specs
      .map((item) => `${item.table}|${item.channelName}|${item.filter}`)
      .join("||");

    return { specs, key };
  }, [subscriptions]);

  const subscriptionsKey = normalizedSubscriptionsState.key;
  const hasScopedSubscriptions = normalizedSubscriptionsState.specs.length > 0;
  const normalizedSubscriptionsRef = useRef(normalizedSubscriptionsState.specs);

  useEffect(() => {
    normalizedSubscriptionsRef.current = normalizedSubscriptionsState.specs;
  }, [subscriptionsKey]);

  const eventVersion = useRealtimeStore((state) => {
    if (!tablesKey || hasScopedSubscriptions) return 0;
    return normalizedTables.reduce(
      (total, table) => total + (state.tableEventVersions[table] || 0),
      0,
    );
  });

  const scheduleRefresh = useMemo(
    () => (source: "event" | "reconnect" | "foreground" | "periodic") => {
      if (source !== "event") {
        const signalKey = `global:${source}`;
        const now = Date.now();
        const previous = lastReconcileSignalAtRef.current[signalKey] ?? 0;
        if (now - previous < REALTIME_RECONCILE_SIGNAL_THROTTLE_MS) {
          return;
        }
        lastReconcileSignalAtRef.current[signalKey] = now;

        void trackQualitySignal({
          type: "realtime_reconcile_refresh",
          dedupeKey: signalKey,
          throttleMs: REALTIME_RECONCILE_SIGNAL_THROTTLE_MS,
          metadata: {
            source,
            tables: normalizedTables,
            subscriptions: normalizedSubscriptionsRef.current.map(
              (spec) => spec.table,
            ),
          },
        });
      }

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
              await Promise.resolve(onRefreshRef.current());
            } catch (error) {
              logger.error("[RealtimeRefresh] Refresh failed:", error);
              const signalKey = `global:${source}`;
              const now = Date.now();
              const previous =
                lastRefreshErrorSignalAtRef.current[signalKey] ?? 0;
              if (now - previous < REALTIME_REFRESH_ERROR_SIGNAL_THROTTLE_MS) {
                continue;
              }
              lastRefreshErrorSignalAtRef.current[signalKey] = now;
              void trackQualitySignal({
                type: "realtime_refresh_error",
                dedupeKey: signalKey,
                throttleMs: REALTIME_REFRESH_ERROR_SIGNAL_THROTTLE_MS,
                metadata: {
                  source,
                  tables: normalizedTables,
                },
              });
            } finally {
              isRefreshInProgressRef.current = false;
            }
          } while (hasPendingRefreshRef.current);
        };

        void runRefresh();
      }, debounceMs);
    },
    [debounceMs, normalizedTables],
  );

  const boundedReconcileIntervalMs = useMemo(() => {
    if (reconcileIntervalMs <= 0) return 0;
    return Math.max(3000, Math.min(60000, reconcileIntervalMs));
  }, [reconcileIntervalMs]);

  useEffect(() => {
    if (!enabled || !refreshOnReconnect) return;

    const unsubscribe = subscribeToNetworkChanges((status) => {
      if (!hasSeenNetworkStatusRef.current) {
        hasSeenNetworkStatusRef.current = true;
        previousNetworkStatusRef.current = status;
        return;
      }

      const wasOnline = previousNetworkStatusRef.current === "online";
      previousNetworkStatusRef.current = status;

      if (!wasOnline && status === "online") {
        scheduleRefresh("reconnect");
      }
    });

    return () => {
      unsubscribe();
      hasSeenNetworkStatusRef.current = false;
      previousNetworkStatusRef.current = "unknown";
    };
  }, [enabled, refreshOnReconnect, scheduleRefresh]);

  useEffect(() => {
    if (!enabled || !refreshOnForeground) return;

    const subscription = AppState.addEventListener("change", (nextState) => {
      const previousState = previousAppStateRef.current;
      previousAppStateRef.current = nextState;

      if (previousState !== "active" && nextState === "active") {
        scheduleRefresh("foreground");
      }
    });

    return () => {
      subscription.remove();
      previousAppStateRef.current = AppState.currentState;
    };
  }, [enabled, refreshOnForeground, scheduleRefresh]);

  useEffect(() => {
    if (!enabled || boundedReconcileIntervalMs <= 0) return;

    reconcileTimerRef.current = setInterval(() => {
      scheduleRefresh("periodic");
    }, boundedReconcileIntervalMs);

    return () => {
      if (reconcileTimerRef.current) {
        clearInterval(reconcileTimerRef.current);
        reconcileTimerRef.current = null;
      }
    };
  }, [enabled, boundedReconcileIntervalMs, scheduleRefresh]);

  useEffect(() => {
    if (!enabled || !hasScopedSubscriptions || !subscriptionsKey) return;

    const channels = subscribeToTableSet(normalizedSubscriptionsRef.current, (payload) => {
      onEventRef.current?.(payload);
      if (shouldRefreshRef.current && !shouldRefreshRef.current(payload)) {
        return;
      }
      scheduleRefresh("event");
    });

    return () => {
      if (reconcileTimerRef.current) {
        clearInterval(reconcileTimerRef.current);
        reconcileTimerRef.current = null;
      }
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
    scheduleRefresh,
    subscriptionsKey,
  ]);

  useEffect(() => {
    if (!enabled || !tablesKey || hasScopedSubscriptions) return;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (skipInitial) return;
    }

    if (eventVersion === 0) return;

    scheduleRefresh("event");

    return () => {
      if (reconcileTimerRef.current) {
        clearInterval(reconcileTimerRef.current);
        reconcileTimerRef.current = null;
      }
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
    scheduleRefresh,
    skipInitial,
    tablesKey,
  ]);
};
