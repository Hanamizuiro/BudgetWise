/**
 * OwnerOrderAlertGlobal
 *
 * Global component that listens for new pickup orders via Supabase Realtime
 * and shows a shared toast to the restaurant owner when they are outside the
 * owner route group. Inside `(owner)`, the route layout handles its own
 * inline-alert / toast path.
 *
 * Mount once inside RootLayoutNav (which sits inside ToastProvider + AuthProvider).
 */

import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { claimLiveEventBatch } from "@/services/liveEventDedupe";
import { playInAppNotificationCue } from "@/services/notificationService";
import { subscribeToManagedTableSet } from "@/services/realtimeSync";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { logger } from "@/utils/logger";
import { useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

// ── constants ────────────────────────────────────────────────────────────────
const LIVE_EVENT_DEDUPE_TTL_MS = 15 * 60 * 1000;
const ALERT_BATCH_WINDOW_MS = 1800;
const ALERT_GROUP_THRESHOLD = 3;
const OWNERSHIP_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 min polling ceiling

// ── types ────────────────────────────────────────────────────────────────────
type PendingOrderAlert = {
  orderId: string;
  customerName: string;
  itemsCount: number | null;
  totalAmount: number | null;
  arrivedAt: number;
};

/**
 * Invisible component – renders nothing.
 * Subscribes to Supabase Realtime channels for every dining spot the
 * authenticated user owns and shows a toast when a new pickup order
 * with status "pending" is inserted.
 */
export default function OwnerOrderAlertGlobal() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const segments = useSegments();

  const [ownedSpotIds, setOwnedSpotIds] = useState<string[]>([]);
  const alertedIdsRef = useRef<Set<string>>(new Set());
  const pendingAlertsRef = useRef<PendingOrderAlert[]>([]);
  const batchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track whether the user is currently inside the (owner) route group.
  // When they are, `(owner)/_layout.tsx` handles the alert so this global
  // listener must not claim the event first.
  const isOnOwnerScreenRef = useRef(false);
  useEffect(() => {
    isOnOwnerScreenRef.current = segments[0] === "(owner)";
  }, [segments]);

  // ── load owned dining spot IDs ──────────────────────────────────────────
  useEffect(() => {
    if (!user?.id) {
      setOwnedSpotIds([]);
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const spots = await getOwnedRestaurants(true, true, {
          forceRefresh: true,
        });
        if (cancelled) return;
        const ids = Array.from(
          new Set(spots.map((s) => s.id).filter(Boolean)),
        ).sort();
        setOwnedSpotIds((prev) =>
          prev.length === ids.length && prev.every((v, i) => v === ids[i])
            ? prev
            : ids,
        );
      } catch (error) {
        logger.warn(
          "[OwnerOrderAlertGlobal] Failed to load owned spots:",
          error,
        );
      }
    };

    void load();

    // Re-check periodically in case the user becomes an owner mid-session
    const interval = setInterval(
      () => void load(),
      OWNERSHIP_REFRESH_INTERVAL_MS,
    );
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user?.id]);

  // ── helpers ─────────────────────────────────────────────────────────────
  const trimAlertedIds = useCallback(() => {
    const seen = alertedIdsRef.current;
    if (seen.size <= 3000) return;
    while (seen.size > 2000) {
      const oldest = seen.values().next().value as string | undefined;
      if (!oldest) break;
      seen.delete(oldest);
    }
  }, []);

  const formatOrderToastMessage = useCallback((alert: PendingOrderAlert) => {
    const totalAmount =
      typeof alert.totalAmount === "number"
        ? `₱${alert.totalAmount.toFixed(2)}`
        : "new";
    const itemsCount =
      typeof alert.itemsCount === "number"
        ? `${alert.itemsCount} item${alert.itemsCount === 1 ? "" : "s"}`
        : "new order";
    return `${alert.customerName} placed ${itemsCount} totaling ${totalAmount}.`;
  }, []);

  // ── flush (de-batching) ─────────────────────────────────────────────────
  const flush = useCallback(() => {
    if (batchTimerRef.current) {
      clearTimeout(batchTimerRef.current);
      batchTimerRef.current = null;
    }

    const queued = pendingAlertsRef.current;
    pendingAlertsRef.current = [];
    if (queued.length === 0) return;

    // Dedupe within the batch
    const byOrder = new Map<string, PendingOrderAlert>();
    queued.forEach((a) => {
      if (!byOrder.has(a.orderId)) byOrder.set(a.orderId, a);
    });
    const alerts = Array.from(byOrder.values()).sort(
      (a, b) => b.arrivedAt - a.arrivedAt,
    );
    if (alerts.length === 0) return;

    const latestOrderId = alerts[0].orderId;

    void playInAppNotificationCue("owner_new_order");

    const navigateToOrders = (focusId: string) =>
      router.push({
        pathname: "/(owner)/pickup-orders",
        params: { focusOrderId: focusId },
      });

    if (alerts.length >= ALERT_GROUP_THRESHOLD) {
      showToast({
        type: "info",
        message: `${alerts.length} new orders received.`,
        action: {
          label: "View",
          onPress: () => navigateToOrders(latestOrderId),
        },
        duration: 4200,
      });
      return;
    }

    [...alerts].reverse().forEach((alert) => {
      showToast({
        type: "info",
        message: formatOrderToastMessage(alert),
        action: {
          label: "View",
          onPress: () => navigateToOrders(alert.orderId),
        },
        duration: 4200,
      });
    });
  }, [formatOrderToastMessage, router, showToast]);

  // ── realtime subscription ───────────────────────────────────────────────
  useEffect(() => {
    if (!user?.id || ownedSpotIds.length === 0) return;

    const specs = ownedSpotIds.map((spotId) => ({
      table: "pickup_orders",
      channelName: `global_owner_pickup_${spotId}`,
      filter: `dining_spot_id=eq.${spotId}`,
    }));

    const managed = subscribeToManagedTableSet({
      id: `global_owner_alerts_${user.id}`,
      specs,
      callback: (payload) => {
        if (payload.eventType !== "INSERT") return;

        if (isOnOwnerScreenRef.current) {
          return;
        }

        const row = payload.new as {
          id?: string;
          status?: string;
          items_count?: number;
          total_amount?: number;
          customer_name?: string | null;
        } | null;

        if (!row?.id || row.status !== "pending") return;

        const eventKeys = [
          `owner-order:${row.id}`,
          `event-key:pickup-owner:${user.id}:${row.id}:created`,
        ];
        if (!claimLiveEventBatch(eventKeys, LIVE_EVENT_DEDUPE_TTL_MS)) return;

        if (alertedIdsRef.current.has(row.id)) return;
        alertedIdsRef.current.add(row.id);
        trimAlertedIds();

        const customerName =
          typeof row.customer_name === "string" && row.customer_name.trim()
            ? row.customer_name.trim()
            : "Customer";

        pendingAlertsRef.current.push({
          orderId: row.id,
          customerName,
          itemsCount:
            typeof row.items_count === "number" ? row.items_count : null,
          totalAmount:
            typeof row.total_amount === "number" ? row.total_amount : null,
          arrivedAt: Date.now(),
        });

        // Start batch window if not already running
        if (!batchTimerRef.current) {
          batchTimerRef.current = setTimeout(flush, ALERT_BATCH_WINDOW_MS);
        }
      },
      bufferMs: 300,
    });

    return () => {
      void managed.cleanup();
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      pendingAlertsRef.current = [];
    };
  }, [flush, ownedSpotIds, trimAlertedIds, user?.id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (batchTimerRef.current) {
        clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
    };
  }, []);

  // Renders nothing — purely side-effect driven
  return null;
}
