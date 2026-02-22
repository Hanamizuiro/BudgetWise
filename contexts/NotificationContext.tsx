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
        setNotifications(data);
        const count = data.filter((n) => !n.isRead).length;
        setUnreadCount(count);
        setBadgeCount(count);
      } catch (error) {
        logger.error("[NotificationContext] Failed to get notifications:", error);
      }
    } while (hasPendingUnreadRefreshRef.current);
    isUnreadRefreshInProgressRef.current = false;
  }, [user]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: user?.id
      ? [{ table: "user_notifications", filter: `user_id=eq.${user.id}` }]
      : [],
    enabled: !!user,
    onRefresh: () => {
      logger.log("[NotificationContext] Real-time notification event detected, refreshing...");
      refreshUnreadCount();
    },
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

          // Update unread count
          setUnreadCount((prev) => prev + 1);
          // Also refresh all notifications to get the new one
          refreshUnreadCount();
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
