/**
 * OwnerOrderAlertGlobal
 *
 * Global component that listens for new pickup orders via Supabase Realtime
 * and shows a toast to the restaurant owner regardless of which screen
 * they are on. Uses claimLiveEventBatch for deduplication so the
 * (owner)/_layout.tsx inline-alert / toast logic never double-fires.
 *
 * Mount once inside RootLayoutNav (which sits inside ToastProvider + AuthProvider).
 */

import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { claimLiveEventBatch } from "@/services/liveEventDedupe";
import { playInAppNotificationCue } from "@/services/notificationService";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { subscribeToManagedTableSet } from "@/services/realtimeSync";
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
  // When they are, the (owner)/_layout.tsx handles its own alerts — but
  // because both paths go through claimLiveEventBatch, the first one to
  // claim the event wins and the other silently skips it.
  const isOnOwnerScreenRef = useRef(false);
  useEffect(() => {
    isOnOwnerScreenRef.current = segments.some(
      (seg) => seg === "(owner)" || seg === "pickup-orders",
    );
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
          forceRefresh: false,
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
        logger.warn("[OwnerOrderAlertGlobal] Failed to load owned spots:", error);
      }
    };

    void load();

    // Re-check periodically in case the user becomes an owner mid-session
    const interval = setInterval(() => void load(), OWNERSHIP_REFRESH_INTERVAL_MS);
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

  const formatToastMessage = useCallback((alert: PendingOrderAlert) => {
    const amount =
      typeof alert.totalAmount === "number"
        ? `₱${alert.totalAmount.toFixed(2)}`
        : "new";
    const items =
      typeof alert.itemsCount === "number"
        ? `${alert.itemsCount} item${alert.itemsCount === 1 ? "" : "s"}`
        : "new order";
    return `🛒 ${alert.customerName} placed ${items} totaling ${amount}.`;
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

    // Sound / haptic cue
    void playInAppNotificationCue("owner_new_order");

    // Grouped toast for many orders
    if (alerts.length >= ALERT_GROUP_THRESHOLD) {
      showToast({
        type: "info",
        message: `🛒 ${alerts.length} new orders received!`,
        duration: 4500,
        action: {
          label: "View",
          onPress: () =>
            router.push({
              pathname: "/(owner)/pickup-orders",
              params: { focusOrderId: latestOrderId },
            }),
        },
      });
      return;
    }

    // Individual toasts for a small batch
    [...alerts].reverse().forEach((alert) => {
      showToast({
        type: "info",
        message: formatToastMessage(alert),
        duration: 4500,
        action: {
          label: "View",
          onPress: () =>
            router.push({
              pathname: "/(owner)/pickup-orders",
              params: { focusOrderId: alert.orderId },
            }),
        },
      });
    });
  }, [formatToastMessage, router, showToast]);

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

        const row = payload.new as {
          id?: string;
          status?: string;
          items_count?: number;
          total_amount?: number;
          customer_name?: string | null;
        } | null;

        if (!row?.id || row.status !== "pending") return;

        // Global deduplication — if (owner)/_layout.tsx already claimed this
        // event, claimLiveEventBatch returns false and we silently skip.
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
