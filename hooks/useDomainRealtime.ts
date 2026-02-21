import {
  subscribeToManagedTableSet,
  type RealtimePayload,
  type RealtimeTableSubscriptionSpec,
} from "@/services/realtimeSync";
import {
  type RealtimeDomain,
  useRealtimeDomainStore,
} from "@/stores/realtimeDomainStore";
import { logger } from "@/utils/logger";
import { useEffect, useMemo, useRef } from "react";

type UseDomainRealtimeOptions = {
  domain: RealtimeDomain;
  subscriptions: RealtimeTableSubscriptionSpec[];
  onRefresh: () => void | Promise<void>;
  enabled?: boolean;
  bufferMs?: number;
  onEvent?: (payload: RealtimePayload) => void;
  shouldRefresh?: (payload: RealtimePayload) => boolean;
};

const DOMAIN_OWNERSHIP: Record<RealtimeDomain, ReadonlySet<string>> = {
  orders: new Set(["pickup_orders"]),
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
}: UseDomainRealtimeOptions) {
  const boundedBufferMs = clampBufferMs(bufferMs);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isRefreshInProgressRef = useRef(false);
  const hasPendingRefreshRef = useRef(false);
  const publishEvent = useRealtimeDomainStore((state) => state.publishEvent);
  const setHealth = useRealtimeDomainStore((state) => state.setHealth);
  const resetDomain = useRealtimeDomainStore((state) => state.resetDomain);

  const normalizedSubscriptions = useMemo(() => {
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

    return Array.from(byKey.values());
  }, [domain, subscriptions]);

  useEffect(() => {
    if (!enabled || normalizedSubscriptions.length === 0) {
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
              await Promise.resolve(onRefresh());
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
      specs: normalizedSubscriptions,
      callback: (payload) => {
        const isNewEvent = publishEvent(domain, payload);
        if (!isNewEvent) {
          return;
        }

        onEvent?.(payload);
        if (shouldRefresh && !shouldRefresh(payload)) {
          return;
        }
        scheduleRefresh();
      },
      bufferMs: boundedBufferMs,
    });

    const unsubscribeHealth = managed.subscribeHealth((healthState) => {
      setHealth(domain, healthState);
    });

    return () => {
      unsubscribeHealth();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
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
    normalizedSubscriptions,
    onEvent,
    onRefresh,
    publishEvent,
    resetDomain,
    setHealth,
    shouldRefresh,
  ]);
}

