import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { claimLiveEventBatch } from "@/services/liveEventDedupe";
import {
  playInAppNotificationCue,
  scheduleLocalNotification,
} from "@/services/notificationService";
import { emitOwnerInlineOrderAlert } from "@/services/ownerLiveAlertService";
import { subscribeToManagedTableSet } from "@/services/realtimeSync";
import { getOwnedRestaurants } from "@/services/restaurantService";
import { logger } from "@/utils/logger";
import { Stack, useRouter, useSegments } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const LIVE_EVENT_DEDUPE_TTL_MS = 15 * 60 * 1000;
const ORDER_ALERT_BATCH_WINDOW_MS = 1800;
const ORDER_ALERT_GROUP_THRESHOLD = 3;

type PendingOrderAlert = {
  orderId: string;
  focusOrderId?: string;
  customerName: string;
  itemsCount: number | null;
  totalAmount: number | null;
  message?: string;
  arrivedAt: number;
};

/**
 * Owner Area Layout
 * Screens for restaurant owners to manage their businesses
 */
export default function OwnerLayout() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const segments = useSegments();
  const [ownedDiningSpotIds, setOwnedDiningSpotIds] = useState<string[]>([]);
  const alertedPickupOrderIdsRef = useRef<Set<string>>(new Set());
  const pendingOrderAlertsRef = useRef<PendingOrderAlert[]>([]);
  const alertBatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isOnPickupOrdersScreenRef = useRef(false);
  const isSpotRefreshInProgressRef = useRef(false);
  const hasPendingSpotRefreshRef = useRef(false);
  const isOnPickupOrdersScreen =
    segments[0] === "(owner)" && segments[1] === "pickup-orders";

  const pickupSubscriptionSpecs = useMemo(
    () =>
      ownedDiningSpotIds.map((diningSpotId) => ({
        table: "pickup_orders",
        channelName: `pickup_orders_changes_${diningSpotId}`,
        filter: `dining_spot_id=eq.${diningSpotId}`,
      })),
    [ownedDiningSpotIds],
  );

  const loadManagedDiningSpotIds = useCallback(
    async (forceRefresh = false) => {
      if (!user?.id) {
        setOwnedDiningSpotIds([]);
        return;
      }

      if (isSpotRefreshInProgressRef.current) {
        hasPendingSpotRefreshRef.current = true;
        return;
      }

      isSpotRefreshInProgressRef.current = true;
      do {
        hasPendingSpotRefreshRef.current = false;
        try {
          const ownedRestaurants = await getOwnedRestaurants(true, true, {
            forceRefresh,
          });
          const diningSpotIds = Array.from(
            new Set(ownedRestaurants.map((spot) => spot.id).filter(Boolean)),
          ).sort();
          setOwnedDiningSpotIds((prev) =>
            prev.length === diningSpotIds.length &&
            prev.every((value, index) => value === diningSpotIds[index])
              ? prev
              : diningSpotIds,
          );
        } catch (error) {
          logger.error(
            "[OwnerLayout] Failed to initialize pickup alerts:",
            error,
          );
        }
      } while (hasPendingSpotRefreshRef.current);
      isSpotRefreshInProgressRef.current = false;
    },
    [user?.id],
  );

  useEffect(() => {
    void loadManagedDiningSpotIds(true);
  }, [loadManagedDiningSpotIds]);

  useRealtimeRefresh({
    tables: [],
    enabled: !!user?.id,
    debounceMs: 260,
    subscriptions: user?.id
      ? [
          { table: "dining_spots", filter: `owner_id=eq.${user.id}` },
          {
            table: "restaurant_collaborators",
            filter: `user_id=eq.${user.id}`,
          },
        ]
      : [],
    onRefresh: () => loadManagedDiningSpotIds(true),
  });

  useEffect(() => {
    isOnPickupOrdersScreenRef.current = isOnPickupOrdersScreen;
  }, [isOnPickupOrdersScreen]);

  const formatOrderToastMessage = useCallback((alert: PendingOrderAlert) => {
    if (alert.message && alert.message.trim().length > 0) {
      return alert.message.trim();
    }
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

  const extractFocusOrderId = useCallback((deepLink?: string | null) => {
    if (!deepLink) return null;
    const match = /[?&]focusOrderId=([^&]+)/.exec(deepLink);
    if (!match || !match[1]) return null;

    try {
      const decoded = decodeURIComponent(match[1]).trim();
      return decoded.length > 0 ? decoded : null;
    } catch {
      const raw = match[1].trim();
      return raw.length > 0 ? raw : null;
    }
  }, []);

  const trimAlertedOrderIds = useCallback(() => {
    const maxEntries = 3000;
    const keepEntries = 2000;
    const seen = alertedPickupOrderIdsRef.current;
    if (seen.size <= maxEntries) return;

    while (seen.size > keepEntries) {
      const oldest = seen.values().next().value as string | undefined;
      if (!oldest) break;
      seen.delete(oldest);
    }
  }, []);

  const flushPendingOrderAlerts = useCallback(() => {
    if (alertBatchTimerRef.current) {
      clearTimeout(alertBatchTimerRef.current);
      alertBatchTimerRef.current = null;
    }

    const queued = pendingOrderAlertsRef.current;
    pendingOrderAlertsRef.current = [];
    if (queued.length === 0) return;

    const dedupedByOrder = new Map<string, PendingOrderAlert>();
    queued.forEach((alert) => {
      if (!dedupedByOrder.has(alert.orderId)) {
        dedupedByOrder.set(alert.orderId, alert);
      }
    });

    const alerts = Array.from(dedupedByOrder.values()).sort(
      (a, b) => b.arrivedAt - a.arrivedAt,
    );
    if (alerts.length === 0) return;

    const latestOrderId = alerts[0].focusOrderId || alerts[0].orderId;
    const totalNewOrders = alerts.length;
    const isGroupedAlert = totalNewOrders >= ORDER_ALERT_GROUP_THRESHOLD;
    const groupedMessage =
      totalNewOrders === 1
        ? "1 new order received."
        : `${totalNewOrders} new orders received.`;

    void playInAppNotificationCue("owner_new_order");

    if (isOnPickupOrdersScreenRef.current) {
      emitOwnerInlineOrderAlert({
        count: totalNewOrders,
        orderIds: alerts.map((alert) => alert.focusOrderId || alert.orderId),
        focusOrderId: latestOrderId,
        message: groupedMessage,
        timestamp: Date.now(),
      });

      showToast({
        type: "info",
        message: isGroupedAlert
          ? groupedMessage
          : formatOrderToastMessage(alerts[0]),
        action: {
          label: "View",
          onPress: () =>
            router.push({
              pathname: "/(owner)/pickup-orders",
              params: { focusOrderId: latestOrderId },
            }),
        },
        duration: 4200,
      });
      return;
    }

    if (isGroupedAlert) {
      showToast({
        type: "info",
        message: groupedMessage,
        action: {
          label: "View",
          onPress: () =>
            router.push({
              pathname: "/(owner)/pickup-orders",
              params: { focusOrderId: latestOrderId },
            }),
        },
        duration: 4200,
      });
      return;
    }

    const toDisplay = [...alerts].reverse();
    toDisplay.forEach((alert) => {
      showToast({
        type: "info",
        message: formatOrderToastMessage(alert),
        action: {
          label: "View",
          onPress: () =>
            router.push({
              pathname: "/(owner)/pickup-orders",
              params: { focusOrderId: alert.focusOrderId || alert.orderId },
            }),
        },
        duration: 4200,
      });
    });
  }, [formatOrderToastMessage, router, showToast]);

  const enqueueOwnerAlert = useCallback(
    (alert: PendingOrderAlert, eventKeys: string[]) => {
      if (!claimLiveEventBatch(eventKeys, LIVE_EVENT_DEDUPE_TTL_MS)) return;
      if (alertedPickupOrderIdsRef.current.has(alert.orderId)) return;

      alertedPickupOrderIdsRef.current.add(alert.orderId);
      trimAlertedOrderIds();
      pendingOrderAlertsRef.current.push(alert);

      if (!alertBatchTimerRef.current) {
        alertBatchTimerRef.current = setTimeout(() => {
          flushPendingOrderAlerts();
        }, ORDER_ALERT_BATCH_WINDOW_MS);
      }
    },
    [flushPendingOrderAlerts, trimAlertedOrderIds],
  );

  useEffect(() => {
    return () => {
      if (alertBatchTimerRef.current) {
        clearTimeout(alertBatchTimerRef.current);
        alertBatchTimerRef.current = null;
      }
      pendingOrderAlertsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;

    const specs = [
      ...pickupSubscriptionSpecs,
      {
        table: "user_notifications",
        channelName: `owner_notification_alerts_${user.id}`,
        filter: `user_id=eq.${user.id}`,
      },
    ];

    if (specs.length === 0) return;

    const managed = subscribeToManagedTableSet({
      id: `owner_pickup_alerts_${user.id}`,
      specs,
      callback: (payload) => {
        if (payload.eventType !== "INSERT") return;
        if (payload.table === "pickup_orders") {
          const nextOrder = payload.new as {
            id?: string;
            status?: string;
            items_count?: number;
            total_amount?: number;
            customer_name?: string | null;
          } | null;

          if (!nextOrder?.id || nextOrder.status !== "pending") return;

          const customerName =
            typeof nextOrder.customer_name === "string" &&
            nextOrder.customer_name.trim().length > 0
              ? nextOrder.customer_name.trim()
              : "Customer";

          enqueueOwnerAlert(
            {
              orderId: nextOrder.id,
              focusOrderId: nextOrder.id,
              customerName,
              itemsCount:
                typeof nextOrder.items_count === "number"
                  ? nextOrder.items_count
                  : null,
              totalAmount:
                typeof nextOrder.total_amount === "number"
                  ? nextOrder.total_amount
                  : null,
              arrivedAt: Date.now(),
            },
            [
              `owner-order:${nextOrder.id}`,
              `event-key:pickup-owner:${user.id}:${nextOrder.id}:created`,
            ],
          );
          return;
        }

        if (payload.table !== "user_notifications") return;

        const notification = payload.new as {
          id?: string;
          notification_type?: string | null;
          deep_link?: string | null;
          metadata?: Record<string, unknown> | null;
        } | null;

        if (
          !notification?.id ||
          notification.notification_type?.toLowerCase() !== "owner_new_order"
        ) {
          return;
        }

        const metadata =
          notification.metadata && typeof notification.metadata === "object"
            ? notification.metadata
            : null;
        const focusOrderId =
          (typeof metadata?.orderId === "string" && metadata.orderId.trim()) ||
          extractFocusOrderId(notification.deep_link) ||
          null;
        const dedupeOrderId = focusOrderId || `notification:${notification.id}`;
        const customerName =
          (typeof metadata?.customerName === "string" &&
            metadata.customerName.trim()) ||
          (typeof metadata?.customer_name === "string" &&
            metadata.customer_name.trim()) ||
          "Customer";
        const message =
          (typeof metadata?.description === "string" &&
            metadata.description.trim()) ||
          (typeof metadata?.message === "string" && metadata.message.trim()) ||
          undefined;

        enqueueOwnerAlert(
          {
            orderId: dedupeOrderId,
            focusOrderId: focusOrderId || undefined,
            customerName,
            itemsCount: null,
            totalAmount: null,
            message,
            arrivedAt: Date.now(),
          },
          [
            `notification-id:${notification.id}`,
            focusOrderId
              ? `owner-order:${focusOrderId}`
              : `notification-owner-order:${notification.id}`,
            focusOrderId
              ? `event-key:pickup-owner:${user.id}:${focusOrderId}:created`
              : `notification-event-key:${notification.id}`,
          ],
        );

        if (message) {
          void scheduleLocalNotification("New Order", message, {
            notificationId: notification.id,
            orderId: focusOrderId,
            deepLink: notification.deep_link,
            type: "owner_new_order",
          });
        }
      },
      bufferMs: 300,
    });

    return () => {
      void managed.cleanup();
    };
  }, [
    enqueueOwnerAlert,
    extractFocusOrderId,
    flushPendingOrderAlerts,
    pickupSubscriptionSpecs,
    user?.id,
  ]);

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          gestureEnabled: true,
        }}
      />
    </>
  );
}
