/**
 * Notification Context
 *
 * Provides notification management across the app:
 * - Push token registration
 * - Notification listeners
 * - Unread count tracking
 * - Navigation on notification tap
 */

import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { claimLiveEventBatch } from "@/services/liveEventDedupe";
import { subscribeToNetworkChanges } from "@/services/networkDetector";
import {
  addNotificationReceivedListener,
  addNotificationResponseListener,
  addPushTokenListener,
  clearBadgeCount,
  getLastNotificationResponse,
  getUserNotifications,
  getUserNotificationsSince,
  playInAppNotificationCue,
  refreshPushTokenIfNeeded,
  registerForPushNotifications,
  scheduleLocalNotification,
  savePushToken,
  setBadgeCount,
  triggerUnsentPushDelivery,
  type InAppNotificationCueType,
  type UserNotification,
} from "@/services/notificationService";
import { type RealtimePayload } from "@/services/realtimeSync";
import { logger } from "@/utils/logger";
import { useRouter } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useAuth } from "./AuthContext";

// ============================================================================
// Types
// ============================================================================

interface NotificationContextValue {
  /** Number of unread notifications */
  unreadCount: number;
  /** List of fetched notifications */
  notifications: UserNotification[];
  /** Refresh the unread count from server */
  refreshUnreadCount: () => Promise<void>;
  /** Whether notifications are enabled */
  notificationsEnabled: boolean;
  /** Whether push notifications are supported on this device */
  pushSupported: boolean;
}

const mapRealtimeType = (
  value: unknown,
): UserNotification["notificationType"] => {
  const normalized = typeof value === "string" ? value.toLowerCase() : "";
  if (
    normalized === "price_change" ||
    normalized === "new_menu_item" ||
    normalized === "new_restaurant" ||
    normalized === "favorite_spot_update" ||
    normalized === "promotion" ||
    normalized === "review_reply" ||
    normalized === "order_status" ||
    normalized === "owner_new_order" ||
    normalized === "admin_report" ||
    normalized === "admin_support"
  ) {
    return normalized;
  }
  return "new_restaurant";
};

const mapRealtimePriority = (value: unknown): UserNotification["priority"] => {
  if (
    value === "critical" ||
    value === "high" ||
    value === "normal" ||
    value === "low"
  ) {
    return value;
  }
  return "normal";
};

const shouldPlayLiveCue = (
  notificationType: UserNotification["notificationType"],
): notificationType is InAppNotificationCueType =>
  notificationType === "owner_new_order" ||
  notificationType === "admin_report" ||
  notificationType === "admin_support";

const shouldScheduleForegroundFallback = (
  notificationType: UserNotification["notificationType"],
): boolean =>
  notificationType === "owner_new_order" ||
  notificationType === "order_status" ||
  notificationType === "admin_report" ||
  notificationType === "admin_support";

const isSoundCueOnlyPayload = (data: unknown): boolean => {
  if (!data || typeof data !== "object") return false;
  const value = (data as Record<string, unknown>).__soundCueOnly;
  return value === true || value === "true";
};

const LIVE_EVENT_DEDUPE_TTL_MS = 15 * 60 * 1000;
const MAX_NOTIFICATIONS_IN_STATE = 250;

const toEpochMs = (value: string | null | undefined): number => {
  if (!value || typeof value !== "string") return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const resolveForegroundNotificationCopy = (
  notification: UserNotification,
): { title: string; body: string } | null => {
  const title =
    typeof notification.metadata?.title === "string" &&
    notification.metadata.title.trim().length > 0
      ? notification.metadata.title.trim()
      : notification.notificationType === "owner_new_order"
        ? "New Order"
        : notification.notificationType === "order_status"
          ? "Order Update"
          : notification.notificationType === "admin_report"
            ? "New Report"
            : notification.notificationType === "admin_support"
              ? "Support Update"
              : "New Notification";

  const body =
    typeof notification.metadata?.description === "string" &&
    notification.metadata.description.trim().length > 0
      ? notification.metadata.description.trim()
      : notification.restaurantName
        ? `${notification.restaurantName} has an update.`
        : "Open BudgetWise to view the latest update.";

  return body ? { title, body } : null;
};

// ============================================================================
// Context
// ============================================================================

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined,
);

// ============================================================================
// Provider
// ============================================================================

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, session } = useAuth();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const notificationListenerRef = useRef<any>(null);
  const responseListenerRef = useRef<any>(null);
  const isUnreadRefreshInProgressRef = useRef(false);
  const hasPendingUnreadRefreshRef = useRef(false);
  const latestNotificationCreatedAtRef = useRef<string | null>(null);
  const isCatchupInProgressRef = useRef(false);
  const hasPendingCatchupRef = useRef(false);
  const pushTokenChangeInFlightRef = useRef(false);
  const lastNativePushTokenRef = useRef<string | null>(null);
  const lastExpoPushTokenRef = useRef<string | null>(null);

  const extractOrderIdFromNotification = useCallback(
    (
      notification: Pick<
        UserNotification,
        "notificationType" | "metadata" | "deepLink"
      >,
    ): string | null => {
      if (notification.notificationType !== "owner_new_order") return null;

      const metadata = notification.metadata;
      const metadataOrderId =
        metadata && typeof metadata.orderId === "string"
          ? metadata.orderId.trim()
          : null;
      if (metadataOrderId) return metadataOrderId;

      const deepLink =
        notification.deepLink ||
        (metadata && typeof metadata.deepLink === "string"
          ? metadata.deepLink
          : null);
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
    },
    [],
  );

  const buildNotificationEventKeys = useCallback(
    (
      notification: Pick<
        UserNotification,
        "id" | "eventKey" | "notificationType" | "metadata" | "deepLink"
      >,
    ): string[] => {
      const keys: string[] = [`notification-id:${notification.id}`];

      if (notification.eventKey && notification.eventKey.trim().length > 0) {
        keys.push(`event-key:${notification.eventKey.trim()}`);
      }

      const orderId = extractOrderIdFromNotification(notification);
      if (orderId) {
        keys.push(`notification-owner-order:${orderId}`);
        if (user?.id) {
          keys.push(
            `notification-event-key:pickup-owner:${user.id}:${orderId}:created`,
          );
        }
      }

      return keys;
    },
    [extractOrderIdFromNotification, user?.id],
  );

  const claimNotificationEvent = useCallback(
    (
      notification: Pick<
        UserNotification,
        "id" | "eventKey" | "notificationType" | "metadata" | "deepLink"
      >,
    ) =>
      claimLiveEventBatch(
        buildNotificationEventKeys(notification),
        LIVE_EVENT_DEDUPE_TTL_MS,
      ),
    [buildNotificationEventKeys],
  );

  const claimNotificationPayloadEvent = useCallback(
    (data: unknown): boolean => {
      if (!data || typeof data !== "object") return true;
      const payload = data as Record<string, unknown>;
      const keys: string[] = [];

      const eventKeyCandidate =
        typeof payload.eventKey === "string"
          ? payload.eventKey
          : typeof payload.event_key === "string"
            ? payload.event_key
            : null;
      if (eventKeyCandidate && eventKeyCandidate.trim().length > 0) {
        keys.push(`event-key:${eventKeyCandidate.trim()}`);
      }

      const notificationIdCandidate =
        typeof payload.notificationId === "string"
          ? payload.notificationId
          : typeof payload.notification_id === "string"
            ? payload.notification_id
            : typeof payload.id === "string"
              ? payload.id
              : null;
      if (
        notificationIdCandidate &&
        notificationIdCandidate.trim().length > 0
      ) {
        keys.push(`notification-id:${notificationIdCandidate.trim()}`);
      }

      const type =
        typeof payload.type === "string" ? payload.type.toLowerCase() : "";
      const orderId =
        typeof payload.orderId === "string" && payload.orderId.trim().length > 0
          ? payload.orderId.trim()
          : typeof payload.pickupOrderId === "string" &&
              payload.pickupOrderId.trim().length > 0
            ? payload.pickupOrderId.trim()
            : null;
      let normalizedOrderId = orderId;
      if (!normalizedOrderId) {
        const deepLink =
          typeof payload.deepLink === "string" ? payload.deepLink : null;
        if (deepLink) {
          const match = /[?&]focusOrderId=([^&]+)/.exec(deepLink);
          if (match && match[1]) {
            try {
              normalizedOrderId = decodeURIComponent(match[1]).trim();
            } catch {
              normalizedOrderId = match[1].trim();
            }
          }
        }
      }

      if (type === "owner_new_order" && normalizedOrderId) {
        keys.push(`notification-owner-order:${normalizedOrderId}`);
        if (user?.id) {
          keys.push(
            `notification-event-key:pickup-owner:${user.id}:${normalizedOrderId}:created`,
          );
        }
      }

      if (keys.length === 0) return true;
      return claimLiveEventBatch(keys, LIVE_EVENT_DEDUPE_TTL_MS);
    },
    [user?.id],
  );

  const applyNotificationsUpdate = useCallback(
    (updater: (prev: UserNotification[]) => UserNotification[]) => {
      setNotifications((prev) => {
        const next = updater(prev).slice(0, MAX_NOTIFICATIONS_IN_STATE);

        for (const notification of next) {
          claimNotificationEvent(notification);
        }

        let latestCreatedAt: string | null =
          latestNotificationCreatedAtRef.current;
        let latestEpoch = toEpochMs(latestCreatedAt);
        for (const notification of next) {
          const epoch = toEpochMs(notification.createdAt);
          if (epoch > latestEpoch) {
            latestEpoch = epoch;
            latestCreatedAt = notification.createdAt;
          }
        }
        latestNotificationCreatedAtRef.current = latestCreatedAt;

        const count = next.filter(
          (notification) => !notification.isRead,
        ).length;
        setUnreadCount(count);
        void setBadgeCount(count);
        return next;
      });
    },
    [claimNotificationEvent],
  );

  const mapRealtimeNotification = useCallback(
    (row: Record<string, unknown> | null): UserNotification | null => {
      if (
        !row ||
        typeof row.id !== "string" ||
        typeof row.user_id !== "string"
      ) {
        return null;
      }
      const metadata =
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : undefined;
      const toNumber = (value: unknown): number | undefined => {
        if (typeof value === "number" && Number.isFinite(value)) return value;
        if (typeof value === "string") {
          const parsed = Number(value);
          if (Number.isFinite(parsed)) return parsed;
        }
        return undefined;
      };
      const metadataChangeType =
        typeof metadata?.changeType === "string"
          ? metadata.changeType
          : typeof metadata?.change_type === "string"
            ? metadata.change_type
            : undefined;

      return {
        id: row.id,
        userId: row.user_id,
        restaurantId:
          typeof row.restaurant_id === "string"
            ? row.restaurant_id
            : typeof metadata?.restaurantId === "string"
              ? metadata.restaurantId
              : "",
        restaurantName:
          typeof row.restaurant_name === "string" &&
          row.restaurant_name.length > 0
            ? row.restaurant_name
            : typeof metadata?.restaurantName === "string" &&
                metadata.restaurantName.length > 0
              ? metadata.restaurantName
              : "Store Update",
        notificationType: mapRealtimeType(
          row.notification_type ?? row.type ?? metadata?.type,
        ),
        menuItemId:
          typeof row.menu_item_id === "string"
            ? row.menu_item_id
            : typeof metadata?.menuItemId === "string"
              ? metadata.menuItemId
              : undefined,
        menuItemName:
          typeof row.menu_item_name === "string"
            ? row.menu_item_name
            : typeof metadata?.menuItemName === "string"
              ? metadata.menuItemName
              : undefined,
        oldPrice:
          toNumber(row.old_price) ??
          toNumber(metadata?.oldPrice) ??
          toNumber(metadata?.old_price),
        newPrice:
          toNumber(row.new_price) ??
          toNumber(metadata?.newPrice) ??
          toNumber(metadata?.new_price),
        changePercent:
          toNumber(row.change_percent) ??
          toNumber(metadata?.changePercent) ??
          toNumber(metadata?.change_percent),
        changeType:
          row.change_type === "increase" || row.change_type === "decrease"
            ? row.change_type
            : metadataChangeType === "increase" ||
                metadataChangeType === "decrease"
              ? metadataChangeType
              : undefined,
        isRead: Boolean(row.is_read),
        readAt: typeof row.read_at === "string" ? row.read_at : null,
        pushSent: Boolean(row.push_sent),
        pushSentAt:
          typeof row.push_sent_at === "string" ? row.push_sent_at : null,
        eventKey: typeof row.event_key === "string" ? row.event_key : undefined,
        collapseKey:
          typeof row.collapse_key === "string" ? row.collapse_key : undefined,
        deepLink: typeof row.deep_link === "string" ? row.deep_link : undefined,
        imageUrl: typeof row.image_url === "string" ? row.image_url : undefined,
        templateKey:
          typeof row.template_key === "string" ? row.template_key : undefined,
        templateParams:
          row.template_params && typeof row.template_params === "object"
            ? (row.template_params as Record<string, unknown>)
            : undefined,
        experimentVariant:
          typeof row.experiment_variant === "string"
            ? row.experiment_variant
            : undefined,
        priority: mapRealtimePriority(row.priority),
        createdAt:
          typeof row.created_at === "string"
            ? row.created_at
            : new Date().toISOString(),
        metadata,
      };
    },
    [],
  );

  const onNotificationRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      if (payload.eventType === "INSERT") {
        const notification = mapRealtimeNotification(
          payload.new as Record<string, unknown> | null,
        );
        if (!notification) return;
        if (!claimNotificationEvent(notification)) return;

        if (shouldPlayLiveCue(notification.notificationType)) {
          void playInAppNotificationCue(notification.notificationType);
        }
        if (
          AppState.currentState === "active" &&
          shouldScheduleForegroundFallback(notification.notificationType)
        ) {
          const copy = resolveForegroundNotificationCopy(notification);
          if (copy) {
            void scheduleLocalNotification(copy.title, copy.body, {
              deepLink: notification.deepLink,
              notificationId: notification.id,
              type: notification.notificationType,
            });
          }
        }
        applyNotificationsUpdate((prev) => {
          const deduped = prev.filter((item) => item.id !== notification.id);
          const merged = [notification, ...deduped];
          merged.sort(
            (a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt),
          );
          return merged;
        });
        return;
      }

      if (payload.eventType === "UPDATE") {
        const updated = mapRealtimeNotification(
          payload.new as Record<string, unknown> | null,
        );
        if (!updated) return;
        applyNotificationsUpdate((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        return;
      }

      if (payload.eventType === "DELETE") {
        const deletedId =
          payload.old &&
          typeof (payload.old as Record<string, unknown>).id === "string"
            ? ((payload.old as Record<string, unknown>).id as string)
            : null;
        if (!deletedId) return;
        applyNotificationsUpdate((prev) =>
          prev.filter((item) => item.id !== deletedId),
        );
      }
    },
    [applyNotificationsUpdate, claimNotificationEvent, mapRealtimeNotification],
  );

  // Handle navigation when notification is tapped
  const handleNotificationNavigation = useCallback(
    (data: any) => {
      if (!data) return;

      switch (data.type) {
        case "price_change":
        case "new_menu_item":
          // Navigate to the restaurant detail
          if (data.restaurantId) {
            router.push({
              pathname: "/(tabs)/map",
              params: { spotId: data.restaurantId },
            });
          }
          break;

        case "new_restaurant":
        case "favorite_spot_update":
          if (data.restaurantId) {
            router.push({
              pathname: "/(tabs)/map",
              params: { spotId: data.restaurantId },
            });
          }
          break;

        case "review_reply":
          // Navigate to reviews
          if (data.restaurantId) {
            router.push({
              pathname: "/(tabs)/map",
              params: { spotId: data.restaurantId, tab: "reviews" },
            });
          }
          break;

        case "order_status":
          router.push("/pickup-orders");
          break;
        case "owner_new_order":
          if (typeof data.deepLink === "string" && data.deepLink.length > 0) {
            router.push(data.deepLink);
          } else {
            router.push("/(owner)/pickup-orders");
          }
          break;
        case "admin_report":
          if (typeof data.deepLink === "string" && data.deepLink.length > 0) {
            router.push(data.deepLink);
          } else {
            router.push("/admin/reports");
          }
          break;
        case "admin_support":
          if (typeof data.deepLink === "string" && data.deepLink.length > 0) {
            router.push(data.deepLink);
          } else {
            router.push("/admin/support-messages");
          }
          break;

        default:
          if (typeof data.deepLink === "string" && data.deepLink.length > 0) {
            router.push(data.deepLink);
            break;
          }
          logger.log(
            "[NotificationContext] Unknown notification type:",
            data.type,
          );
      }
    },
    [router],
  );

  // Refresh unread notification count
  const refreshUnreadCount = useCallback(async () => {
    if (!user) return;

    if (isUnreadRefreshInProgressRef.current) {
      hasPendingUnreadRefreshRef.current = true;
      return;
    }

    isUnreadRefreshInProgressRef.current = true;
    do {
      hasPendingUnreadRefreshRef.current = false;
      try {
        const data = await getUserNotifications(user.id);
        applyNotificationsUpdate(() => data);
      } catch (error) {
        logger.error(
          "[NotificationContext] Failed to get notifications:",
          error,
        );
      }
    } while (hasPendingUnreadRefreshRef.current);
    isUnreadRefreshInProgressRef.current = false;
  }, [applyNotificationsUpdate, user]);

  const runReconnectCatchup = useCallback(async () => {
    if (!user?.id) return;

    if (isCatchupInProgressRef.current) {
      hasPendingCatchupRef.current = true;
      return;
    }

    isCatchupInProgressRef.current = true;
    do {
      hasPendingCatchupRef.current = false;
      try {
        const since = latestNotificationCreatedAtRef.current;
        if (!since) {
          await refreshUnreadCount();
          continue;
        }

        const missed = await getUserNotificationsSince(user.id, since, {
          pageSize: 120,
          maxPages: 25,
        });
        if (!missed || missed.length === 0) {
          continue;
        }

        const unseen = missed.filter((notification) =>
          claimNotificationEvent(notification),
        );
        if (unseen.length === 0) {
          continue;
        }

        applyNotificationsUpdate((prev) => {
          const byId = new Map(prev.map((item) => [item.id, item]));
          for (const notification of unseen) {
            byId.set(notification.id, notification);
          }

          const merged = Array.from(byId.values()).sort(
            (a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt),
          );
          return merged;
        });
      } catch (error) {
        logger.warn("[NotificationContext] Reconnect catch-up failed:", error);
      }
    } while (hasPendingCatchupRef.current);
    isCatchupInProgressRef.current = false;
  }, [
    applyNotificationsUpdate,
    claimNotificationEvent,
    refreshUnreadCount,
    user?.id,
  ]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: user?.id
      ? [{ table: "user_notifications", filter: `user_id=eq.${user.id}` }]
      : [],
    enabled: !!user,
    onEvent: onNotificationRealtimeEvent,
    onRefresh: () => refreshUnreadCount(),
  });

  useEffect(() => {
    if (!user?.id) return;

    const unsubscribe = subscribeToNetworkChanges((status) => {
      if (status === "online") {
        void runReconnectCatchup();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [runReconnectCatchup, user?.id]);

  // Register for push notifications when user logs in
  useEffect(() => {
    if (!user || !session) {
      return;
    }

    const setupNotifications = async () => {
      try {
        const pushToken = await registerForPushNotifications();

        if (pushToken) {
          setPushSupported(true);
          setNotificationsEnabled(true);
          lastExpoPushTokenRef.current = pushToken.token;

          // Save token to database
          const saved = await savePushToken(user.id, pushToken);
          if (saved) {
            logger.log("[NotificationContext] Push notifications enabled");
            // Trigger delivery of any notifications created while token was inactive
            void triggerUnsentPushDelivery(user.id);
          }
        } else {
          // Push not available, but in-app notifications still work!
          setPushSupported(false);
          setNotificationsEnabled(true); // In-app notifications are always enabled
          logger.log(
            "[NotificationContext] Using in-app notifications only (push not configured)",
          );
        }

        // Always refresh unread count - in-app notifications work regardless of push
        await refreshUnreadCount();
      } catch (error: any) {
        // Don't log as error for expected scenarios
        const errorCode = error?.code || error?.message;
        if (
          errorCode === "E_REGISTRATION_FAILED" ||
          errorCode === "ERR_NOTIFICATIONS_NOT_AVAILABLE"
        ) {
          // Still enable in-app notifications
          setNotificationsEnabled(true);
          logger.log(
            "[NotificationContext] Push not configured - using in-app notifications",
          );
        } else {
          logger.error(
            "[NotificationContext] Failed to setup notifications:",
            error,
          );
        }
      }
    };

    setupNotifications();
  }, [user, session, refreshUnreadCount]);

  // Re-register push token on app resume to keep it fresh
  // Expo push tokens can change after app updates, OS updates, etc.
  // If the token becomes stale, the edge function sends to a dead endpoint
  // and the user never receives notifications.
  useEffect(() => {
    if (!user || !session) return;

    const handleAppStateForToken = async (nextAppState: AppStateStatus) => {
      if (nextAppState === "active") {
        try {
          const refreshedToken = await refreshPushTokenIfNeeded(user.id);
          if (refreshedToken) {
            setPushSupported(true);
            setNotificationsEnabled(true);
            lastExpoPushTokenRef.current = refreshedToken.token;
            // Trigger delivery of any notifications missed while app was backgrounded
            void triggerUnsentPushDelivery(user.id);
          }
        } catch (error) {
          logger.warn(
            "[NotificationContext] Token refresh on resume failed:",
            error,
          );
        }
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateForToken,
    );
    return () => subscription.remove();
  }, [user, session]);

  // Listen for OS-level push token changes at runtime.
  // In rare cases the token may be rotated while the app is running.
  // Re-save immediately so the edge function always has the current token.
  useEffect(() => {
    if (!user || !session) return;

    const tokenSubscription = addPushTokenListener(async (deviceToken) => {
      const nativeTokenKey =
        typeof deviceToken.data === "string"
          ? deviceToken.data
          : JSON.stringify(deviceToken.data);

      if (pushTokenChangeInFlightRef.current) {
        return;
      }

      if (nativeTokenKey && nativeTokenKey === lastNativePushTokenRef.current) {
        return;
      }

      pushTokenChangeInFlightRef.current = true;
      lastNativePushTokenRef.current = nativeTokenKey;

      logger.log(
        "[NotificationContext] OS push token changed, re-registering...",
      );
      try {
        const pushToken = await registerForPushNotifications();
        if (pushToken) {
          if (pushToken.token === lastExpoPushTokenRef.current) {
            return;
          }

          const saved = await savePushToken(user.id, pushToken);
          if (saved) {
            lastExpoPushTokenRef.current = pushToken.token;
          }
        }
      } catch (error) {
        logger.warn(
          "[NotificationContext] Failed to re-register changed token:",
          error,
        );
      } finally {
        pushTokenChangeInFlightRef.current = false;
      }
    });

    return () => tokenSubscription.remove();
  }, [user, session]);

  // Setup notification listeners
  useEffect(() => {
    if (!user || !session) {
      return;
    }

    // Listener for notifications received while app is in foreground
    try {
      notificationListenerRef.current = addNotificationReceivedListener(
        (notification) => {
          const payload = notification.request.content.data;
          if (isSoundCueOnlyPayload(payload)) {
            return;
          }
          if (!claimNotificationPayloadEvent(payload)) return;

          logger.log(
            "[NotificationContext] Notification received:",
            notification.request.content.title,
          );

          // Refresh to reconcile with server-side ordering/preference filters.
          void refreshUnreadCount();
        },
      );

      // Listener for when user taps on a notification
      responseListenerRef.current = addNotificationResponseListener(
        (response) => {
          const data = response.notification.request.content.data;
          logger.log("[NotificationContext] Notification tapped:", data);

          // Navigate based on notification type
          handleNotificationNavigation(data);
        },
      );

      // Check if app was opened from a notification
      getLastNotificationResponse()
        .then((response) => {
          if (response) {
            const data = response.notification.request.content.data;
            logger.log(
              "[NotificationContext] App opened from notification:",
              data,
            );
            handleNotificationNavigation(data);
          }
        })
        .catch((error) => {
          logger.warn(
            "[NotificationContext] Failed to get last notification response:",
            error,
          );
        });
    } catch (error) {
      logger.error(
        "[NotificationContext] Failed to initialize notification listeners:",
        error,
      );
    }

    return () => {
      if (notificationListenerRef.current) {
        notificationListenerRef.current.remove();
        notificationListenerRef.current = null;
      }
      if (responseListenerRef.current) {
        responseListenerRef.current.remove();
        responseListenerRef.current = null;
      }
    };
  }, [
    claimNotificationPayloadEvent,
    handleNotificationNavigation,
    refreshUnreadCount,
    session,
    user,
  ]);

  // Fetch unread count when user changes
  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setNotifications([]);
      clearBadgeCount();
      return;
    }

    refreshUnreadCount();
  }, [user, refreshUnreadCount]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        notifications,
        refreshUnreadCount,
        notificationsEnabled,
        pushSupported,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

// ============================================================================
// Hook
// ============================================================================

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error(
      "useNotifications must be used within a NotificationProvider",
    );
  }
  return context;
}
