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
import {
    addNotificationReceivedListener,
    addNotificationResponseListener,
    clearBadgeCount,
    getLastNotificationResponse,
    getUserNotifications,
    registerForPushNotifications,
    savePushToken,
    setBadgeCount,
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
    normalized === "order_status"
  ) {
    return normalized;
  }
  return "new_restaurant";
};

const mapRealtimePriority = (
  value: unknown,
): UserNotification["priority"] => {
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

  const applyNotificationsUpdate = useCallback(
    (updater: (prev: UserNotification[]) => UserNotification[]) => {
      setNotifications((prev) => {
        const next = updater(prev);
        const count = next.filter((notification) => !notification.isRead).length;
        setUnreadCount(count);
        void setBadgeCount(count);
        return next;
      });
    },
    [],
  );

  const mapRealtimeNotification = useCallback(
    (row: Record<string, unknown> | null): UserNotification | null => {
      if (!row || typeof row.id !== "string" || typeof row.user_id !== "string") {
        return null;
      }

      return {
        id: row.id,
        userId: row.user_id,
        restaurantId:
          typeof row.restaurant_id === "string" ? row.restaurant_id : "",
        restaurantName:
          typeof row.restaurant_name === "string" && row.restaurant_name.length > 0
            ? row.restaurant_name
            : "Store Update",
        notificationType: mapRealtimeType(row.notification_type ?? row.type),
        menuItemId:
          typeof row.menu_item_id === "string" ? row.menu_item_id : undefined,
        menuItemName:
          typeof row.menu_item_name === "string"
            ? row.menu_item_name
            : undefined,
        oldPrice:
          typeof row.old_price === "number" ? row.old_price : undefined,
        newPrice:
          typeof row.new_price === "number" ? row.new_price : undefined,
        changePercent:
          typeof row.change_percent === "number" ? row.change_percent : undefined,
        changeType:
          row.change_type === "increase" || row.change_type === "decrease"
            ? row.change_type
            : undefined,
        isRead: Boolean(row.is_read),
        readAt: typeof row.read_at === "string" ? row.read_at : null,
        pushSent: Boolean(row.push_sent),
        pushSentAt:
          typeof row.push_sent_at === "string" ? row.push_sent_at : null,
        eventKey:
          typeof row.event_key === "string" ? row.event_key : undefined,
        collapseKey:
          typeof row.collapse_key === "string" ? row.collapse_key : undefined,
        deepLink:
          typeof row.deep_link === "string" ? row.deep_link : undefined,
        imageUrl:
          typeof row.image_url === "string" ? row.image_url : undefined,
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
        metadata:
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Record<string, unknown>)
            : undefined,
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
        applyNotificationsUpdate((prev) => {
          const deduped = prev.filter((item) => item.id !== notification.id);
          return [notification, ...deduped];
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
    [applyNotificationsUpdate, mapRealtimeNotification],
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

        default:
          if (typeof data.deepLink === "string" && data.deepLink.length > 0) {
            router.push(data.deepLink as any);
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
        logger.error("[NotificationContext] Failed to get notifications:", error);
      }
    } while (hasPendingUnreadRefreshRef.current);
    isUnreadRefreshInProgressRef.current = false;
  }, [applyNotificationsUpdate, user]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: user?.id
      ? [{ table: "user_notifications", filter: `user_id=eq.${user.id}` }]
      : [],
    enabled: !!user,
    onEvent: onNotificationRealtimeEvent,
    onRefresh: () => refreshUnreadCount(),
  });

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

          // Save token to database
          const saved = await savePushToken(user.id, pushToken);
          if (saved) {
            logger.log("[NotificationContext] Push notifications enabled");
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

  // Setup notification listeners
  useEffect(() => {
    if (!user || !session) {
      return;
    }

    // Listener for notifications received while app is in foreground
    try {
      notificationListenerRef.current = addNotificationReceivedListener(
        (notification) => {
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
            logger.log("[NotificationContext] App opened from notification:", data);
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
  }, [user, session, handleNotificationNavigation, refreshUnreadCount]);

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
