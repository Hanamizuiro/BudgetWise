import {
  subscribeToManagedTableSet,
  type RealtimePayload,
  type RealtimeTableSubscriptionSpec,
} from "@/services/realtimeSync";
import {
  subscribeToNetworkChanges,
  type NetworkStatus,
} from "@/services/networkDetector";
import {
  type RealtimeDomain,
  useRealtimeDomainStore,
} from "@/stores/realtimeDomainStore";
import { logger } from "@/utils/logger";
import { useEffect, useMemo, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";

type UseDomainRealtimeOptions = {
  domain: RealtimeDomain;
  subscriptions: RealtimeTableSubscriptionSpec[];
  onRefresh: () => void | Promise<void>;
  enabled?: boolean;
  bufferMs?: number;
  onEvent?: (payload: RealtimePayload) => void;
  shouldRefresh?: (payload: RealtimePayload) => boolean;
  refreshOnReconnect?: boolean;
  refreshOnForeground?: boolean;
};

const DOMAIN_OWNERSHIP: Record<RealtimeDomain, ReadonlySet<string>> = {
  orders: new Set(["pickup_orders", "pickup_order_items"]),
  sales: new Set(["sales_transactions"]),
  menu: new Set(["menu_items", "menu_sections", "menu_item_variants"]),
};

function clampBufferMs(bufferMs: number): number {
  return Math.max(200, Math.min(500, bufferMs));
}

export function useDomainRealtime({
  domain,
  subscriptions,
  onRefresh,
  enabled = true,
  bufferMs = 300,
  onEvent,
  shouldRefresh,
  refreshOnReconnect = true,
  refreshOnForeground = true,
}: UseDomainRealtimeOptions) {
  const boundedBufferMs = clampBufferMs(bufferMs);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRefreshInProgressRef = useRef(false);
  const hasPendingRefreshRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  const onEventRef = useRef(onEvent);
  const shouldRefreshRef = useRef(shouldRefresh);
  const hasSeenNetworkStatusRef = useRef(false);
  const previousNetworkStatusRef = useRef<NetworkStatus>("unknown");
  const hasSeenLiveStateRef = useRef(false);
  const previousAppStateRef = useRef<AppStateStatus>(AppState.currentState);
  const publishEvent = useRealtimeDomainStore((state) => state.publishEvent);
  const setHealth = useRealtimeDomainStore((state) => state.setHealth);
  const resetDomain = useRealtimeDomainStore((state) => state.resetDomain);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    shouldRefreshRef.current = shouldRefresh;
  }, [shouldRefresh]);

  const normalizedSubscriptionsState = useMemo(() => {
    const ownedTables = DOMAIN_OWNERSHIP[domain];
    const byKey = new Map<string, RealtimeTableSubscriptionSpec>();

    subscriptions.forEach((spec) => {
      if (!spec?.table) return;
      if (!ownedTables.has(spec.table)) {
        logger.warn(
          `[DomainRealtime] Ignoring table "${spec.table}" for domain "${domain}" (ownership mismatch)`,
        );
        return;
      }

      const channelName = spec.channelName || `${spec.table}_changes`;
      const key = `${spec.table}|${channelName}|${spec.filter || ""}`;
      byKey.set(key, {
        table: spec.table,
        channelName,
        filter: spec.filter,
      });
    });

    const specs = Array.from(byKey.values());
    const specsKey = specs
      .map((spec) => `${spec.table}|${spec.channelName}|${spec.filter || ""}`)
      .sort()
      .join("||");

    return { specs, specsKey };
  }, [domain, subscriptions]);

  const normalizedSubscriptionsRef = useRef<RealtimeTableSubscriptionSpec[]>(
    normalizedSubscriptionsState.specs,
  );

  useEffect(() => {
    normalizedSubscriptionsRef.current = normalizedSubscriptionsState.specs;
  }, [normalizedSubscriptionsState.specsKey]);

  useEffect(() => {
    if (!enabled || normalizedSubscriptionsRef.current.length === 0) {
      setHealth(domain, "idle");
      return;
    }

    const scheduleRefresh = () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }

      refreshTimerRef.current = setTimeout(() => {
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
            } finally {
              isRefreshInProgressRef.current = false;
            }
          } while (hasPendingRefreshRef.current);
        };

        void runRefresh();
      }, boundedBufferMs);
    };

    const managed = subscribeToManagedTableSet({
      id: `${domain}_domain_realtime`,
      specs: normalizedSubscriptionsRef.current,
      callback: (payload) => {
        const isNewEvent = publishEvent(domain, payload);
        if (!isNewEvent) {
          return;
        }

        onEventRef.current?.(payload);
        if (shouldRefreshRef.current && !shouldRefreshRef.current(payload)) {
          return;
        }
        scheduleRefresh();
      },
      bufferMs: boundedBufferMs,
    });

    const unsubscribeHealth = managed.subscribeHealth((healthState) => {
      setHealth(domain, healthState);
      if (!refreshOnReconnect || healthState !== "live") return;
      if (!hasSeenLiveStateRef.current) {
        hasSeenLiveStateRef.current = true;
        return;
      }
      scheduleRefresh();
    });

    const unsubscribeNetwork = refreshOnReconnect
      ? subscribeToNetworkChanges((status) => {
          if (!hasSeenNetworkStatusRef.current) {
            hasSeenNetworkStatusRef.current = true;
            previousNetworkStatusRef.current = status;
            return;
          }

          const wasOnline = previousNetworkStatusRef.current === "online";
          previousNetworkStatusRef.current = status;

          if (!wasOnline && status === "online") {
            scheduleRefresh();
          }
        })
      : () => {};

    const appStateSubscription =
      refreshOnForeground
        ? AppState.addEventListener("change", (nextState) => {
            const previousState = previousAppStateRef.current;
            previousAppStateRef.current = nextState;
            if (previousState !== "active" && nextState === "active") {
              scheduleRefresh();
            }
          })
        : null;

    return () => {
      unsubscribeNetwork();
      unsubscribeHealth();
      appStateSubscription?.remove();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      hasSeenNetworkStatusRef.current = false;
      previousNetworkStatusRef.current = "unknown";
      hasSeenLiveStateRef.current = false;
      previousAppStateRef.current = AppState.currentState;
      isRefreshInProgressRef.current = false;
      hasPendingRefreshRef.current = false;
      setHealth(domain, "idle");
      resetDomain(domain);
      void managed.cleanup();
    };
  }, [
    boundedBufferMs,
    domain,
    enabled,
    refreshOnForeground,
    refreshOnReconnect,
    publishEvent,
    resetDomain,
    setHealth,
    normalizedSubscriptionsState.specsKey,
  ]);
}
