/**
 * Notifications Screen
 *
 * Displays user's notifications including price change alerts, new restaurants, and new menu items.
 */

import { NotificationItemSkeleton } from "@/components/common/SkeletonLoader";
import { PageHeader } from "@/components/ui/PageHeader";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { ThemedText } from "@/components/ui/ThemedText";
import { useAuth } from "@/contexts/AuthContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useRenderProfiler } from "@/hooks/useRenderProfiler";
import {
  getUserNotifications,
  logNotificationInteraction,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  UserNotification,
} from "@/services/notificationService";
import { type RealtimePayload } from "@/services/realtimeSync";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { Href, useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

type NotificationFilter = "all" | "unread";

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  useRenderProfiler("NotificationsScreen");

  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>("all");
  const [isMarkAllReadInProgress, setIsMarkAllReadInProgress] = useState(false);
  const isNotificationLoadInProgressRef = useRef(false);
  const hasPendingNotificationLoadRef = useRef(false);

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

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;

    if (isNotificationLoadInProgressRef.current) {
      hasPendingNotificationLoadRef.current = true;
      return;
    }

    isNotificationLoadInProgressRef.current = true;
    do {
      hasPendingNotificationLoadRef.current = false;
      try {
        const data = await getUserNotifications(user.id, 100);
        setNotifications(data);
      } catch (error) {
        logger.error("[Notifications] Error loading notifications:", error);
      } finally {
        setIsLoading(false);
      }
    } while (hasPendingNotificationLoadRef.current);
    isNotificationLoadInProgressRef.current = false;
  }, [user?.id]);

  const { isRefreshing, handleRefresh } = usePullToRefresh(loadNotifications);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const onNotificationRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      if (payload.eventType === "INSERT") {
        const nextNotification = mapRealtimeNotification(
          payload.new as Record<string, unknown> | null,
        );
        if (nextNotification) {
          setNotifications((prev) => {
            const deduped = prev.filter((n) => n.id !== nextNotification.id);
            return [nextNotification, ...deduped];
          });
        }
      } else if (payload.eventType === "UPDATE") {
        const updatedNotification = mapRealtimeNotification(
          payload.new as Record<string, unknown> | null,
        );
        if (updatedNotification) {
          setNotifications((prev) =>
            prev.map((item) =>
              item.id === updatedNotification.id ? updatedNotification : item,
            ),
          );
        }
      } else if (payload.eventType === "DELETE") {
        const deletedId =
          payload.old &&
          typeof (payload.old as Record<string, unknown>).id === "string"
            ? ((payload.old as Record<string, unknown>).id as string)
            : null;
        if (deletedId) {
          setNotifications((prev) =>
            prev.filter((item) => item.id !== deletedId),
          );
        }
      }
    },
    [mapRealtimeNotification],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!user?.id,
    debounceMs: 500,
    subscriptions: user?.id
      ? [{ table: "user_notifications", filter: `user_id=eq.${user.id}` }]
      : [],
    onEvent: onNotificationRealtimeEvent,
    onRefresh: () => {
      void loadNotifications();
    },
  });

  const handleNotificationPress = useCallback(
    async (notification: UserNotification) => {
      if (!user?.id) return;
      haptics.light();

      // Mark as read optimistically for snappy UX.
      if (!notification.isRead) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === notification.id ? { ...n, isRead: true } : n,
          ),
        );
        try {
          await markNotificationAsRead(user.id, notification.id);
        } catch (error) {
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === notification.id ? { ...n, isRead: false } : n,
            ),
          );
          logger.error(
            "[Notifications] Error marking notification as read:",
            error,
          );
        }
      }

      void logNotificationInteraction({
        userId: user.id,
        notificationId: notification.id,
        interactionType: "open",
        metadata: {
          type: notification.notificationType,
          restaurantId: notification.restaurantId || null,
        },
      });

      // Navigate to restaurant or specific item
      if (notification.deepLink) {
        router.push(notification.deepLink as Href);
        return;
      }

      if (
        notification.notificationType === "price_change" ||
        notification.notificationType === "new_menu_item" ||
        notification.notificationType === "new_restaurant" ||
        notification.notificationType === "favorite_spot_update"
      ) {
        if (notification.restaurantId) {
          router.push({
            pathname: "/(tabs)/map",
            params: { spotId: notification.restaurantId },
          });
        }
      } else if (notification.notificationType === "review_reply") {
        if (notification.restaurantId) {
          router.push({
            pathname: "/(tabs)/map",
            params: { spotId: notification.restaurantId, tab: "reviews" },
          });
        }
      } else if (notification.notificationType === "order_status") {
        router.push("/pickup-orders");
      } else if (notification.notificationType === "owner_new_order") {
        router.push("/(owner)/pickup-orders");
      } else if (notification.notificationType === "admin_report") {
        router.push("/admin/reports");
      } else if (notification.notificationType === "admin_support") {
        router.push("/admin/support-messages");
      }
    },
    [router, user?.id],
  );

  const handleMarkAllRead = async () => {
    if (!user?.id || isMarkAllReadInProgress) return;

    const previousNotifications = notifications;
    try {
      haptics.medium();
      setIsMarkAllReadInProgress(true);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      await markAllNotificationsAsRead(user.id);
      void logNotificationInteraction({
        userId: user.id,
        interactionType: "mark_all_read",
        metadata: {
          count: previousNotifications.filter((item) => !item.isRead).length,
        },
      });
    } catch (error) {
      setNotifications(previousNotifications);
      logger.error("[Notifications] Error marking all as read:", error);
    } finally {
      setIsMarkAllReadInProgress(false);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );
  const filteredNotifications = useMemo(() => {
    if (activeFilter === "unread") {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [activeFilter, notifications]);

  const formatTimeAgo = useCallback((dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }, []);

  const renderNotification = useCallback(
    ({ item, index }: { item: UserNotification; index: number }) => {
      const oldPriceValue =
        typeof item.oldPrice === "number" && Number.isFinite(item.oldPrice)
          ? item.oldPrice
          : null;
      const newPriceValue =
        typeof item.newPrice === "number" && Number.isFinite(item.newPrice)
          ? item.newPrice
          : null;
      const changePercentValue =
        typeof item.changePercent === "number" &&
        Number.isFinite(item.changePercent)
          ? item.changePercent
          : null;
      const hasValidPriceData =
        oldPriceValue !== null && newPriceValue !== null;

      // Legacy/new-stall payloads may arrive tagged as price_change but without prices.
      // Treat them as new_restaurant to avoid "X at X" display.
      const normalizedType =
        item.notificationType === "price_change" &&
        !hasValidPriceData &&
        (!item.menuItemName || item.menuItemName === item.restaurantName)
          ? "new_restaurant"
          : item.notificationType;

      const isPriceChange = normalizedType === "price_change";
      const isNewMenuItem = normalizedType === "new_menu_item";
      const isNewRestaurant = normalizedType === "new_restaurant";
      const isFavoriteSpotUpdate = normalizedType === "favorite_spot_update";
      const isOwnerNewOrder = normalizedType === "owner_new_order";
      const isAdminReport = normalizedType === "admin_report";
      const isAdminSupport = normalizedType === "admin_support";
      const isPriceDrop = isPriceChange && item.changeType === "decrease";

      let iconName: React.ComponentProps<typeof Ionicons>["name"] =
        "notifications";
      let iconColor = theme.colors.primary;
      let iconBg = theme.colors.primary + "20";
      let title = item.menuItemName || item.restaurantName || "Store Update";
      let description = "";

      if (isPriceChange) {
        iconName = isPriceDrop ? "trending-down" : "trending-up";
        iconColor = isPriceDrop ? theme.colors.success : theme.colors.error;
        iconBg = isPriceDrop
          ? theme.colors.success + "20"
          : theme.colors.error + "20";
        title = item.menuItemName || "Price Updated";
        description = item.restaurantName
          ? `at ${item.restaurantName}`
          : "Price updated";
        if (
          !hasValidPriceData &&
          typeof item.metadata?.description === "string" &&
          item.metadata.description.length > 0
        ) {
          description = item.metadata.description;
        }
      } else if (isNewMenuItem) {
        iconName = "restaurant";
        iconColor = theme.colors.warning;
        iconBg = theme.colors.warning + "20";
        description = `New item added at ${item.restaurantName}`;
      } else if (isNewRestaurant) {
        iconName = "storefront";
        iconColor = theme.colors.teal;
        iconBg = theme.colors.teal + "20";
        title = "New Stall Open!";
        description = `${item.restaurantName} is now visible`;
      } else if (isFavoriteSpotUpdate) {
        iconName = "heart";
        iconColor = theme.colors.error;
        iconBg = theme.colors.error + "20";
        title =
          (typeof item.metadata?.title === "string" && item.metadata.title) ||
          "Favorite Spot Update";
        description =
          (typeof item.metadata?.description === "string" &&
            item.metadata.description) ||
          `Update from ${item.restaurantName || "a favorite spot"}`;
      } else if (isOwnerNewOrder) {
        iconName = "receipt";
        iconColor = theme.colors.warning;
        iconBg = theme.colors.warning + "20";
        title =
          (typeof item.metadata?.title === "string" && item.metadata.title) ||
          "New Pickup Order";
        description =
          (typeof item.metadata?.description === "string" &&
            item.metadata.description) ||
          "A new pickup order was placed.";
      } else if (isAdminReport) {
        iconName = "flag";
        iconColor = theme.colors.error;
        iconBg = theme.colors.error + "20";
        title =
          (typeof item.metadata?.title === "string" && item.metadata.title) ||
          "New User Report";
        description =
          (typeof item.metadata?.description === "string" &&
            item.metadata.description) ||
          "A new report is pending admin review.";
      } else if (isAdminSupport) {
        iconName = "chatbox-ellipses";
        iconColor = theme.colors.primary;
        iconBg = theme.colors.primary + "20";
        title =
          (typeof item.metadata?.title === "string" && item.metadata.title) ||
          "New Support Message";
        description =
          (typeof item.metadata?.description === "string" &&
            item.metadata.description) ||
          "A new support message is waiting.";
      }
      const canRenderPriceRow = isPriceChange && hasValidPriceData;

      return (
        <Animated.View entering={FadeInDown.delay(index * 50).springify()}>
          <SimplePressable
            style={[
              styles.notificationItem,
              {
                backgroundColor: item.isRead
                  ? theme.colors.surface
                  : theme.colors.primary + "10",
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => handleNotificationPress(item)}
            accessibilityLabel={`${item.notificationType} notification. ${title}. ${description}. ${item.isRead ? "Read" : "Unread"}`}
            accessibilityRole="button"
          >
            {/* Icon */}
            <View
              style={[
                styles.iconContainer,
                {
                  backgroundColor: iconBg,
                },
              ]}
            >
              <Ionicons name={iconName} size={24} color={iconColor} />
            </View>

            {/* Content */}
            <View style={styles.contentContainer}>
              <View style={styles.headerRow}>
                <ThemedText
                  variant="body"
                  weight={!item.isRead ? "semiBold" : "medium"}
                  style={[
                    styles.title,
                    { color: theme.colors.text },
                    !item.isRead && styles.unreadTitle,
                  ]}
                  numberOfLines={1}
                >
                  {title}
                </ThemedText>
                {!item.isRead && (
                  <View
                    style={[
                      styles.unreadDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                )}
              </View>

              <ThemedText
                variant="small"
                color="secondary"
                style={styles.subtitle}
                numberOfLines={1}
              >
                {description}
              </ThemedText>

              {canRenderPriceRow ? (
                <View style={styles.priceRow}>
                  <ThemedText
                    variant="small"
                    color="secondary"
                    style={styles.oldPrice}
                  >
                    ₱{oldPriceValue.toFixed(0)}
                  </ThemedText>
                  <Ionicons
                    name="arrow-forward"
                    size={14}
                    color={theme.colors.textSecondary}
                  />
                  <ThemedText
                    variant="small"
                    weight="semiBold"
                    style={[
                      styles.newPrice,
                      {
                        color: isPriceDrop
                          ? theme.colors.success
                          : theme.colors.error,
                      },
                    ]}
                  >
                    ₱{newPriceValue.toFixed(0)}
                  </ThemedText>
                  <View
                    style={[
                      styles.changeBadge,
                      {
                        backgroundColor: isPriceDrop
                          ? theme.colors.success + "20"
                          : theme.colors.error + "20",
                      },
                    ]}
                  >
                    <ThemedText
                      variant="small"
                      weight="semiBold"
                      style={[
                        styles.changeText,
                        {
                          color: isPriceDrop
                            ? theme.colors.success
                            : theme.colors.error,
                        },
                      ]}
                    >
                      {isPriceDrop ? "" : "+"}
                      {changePercentValue !== null
                        ? `${changePercentValue.toFixed(0)}%`
                        : ""}
                    </ThemedText>
                  </View>
                </View>
              ) : null}

              <ThemedText
                variant="small"
                color="secondary"
                style={styles.timestamp}
              >
                {formatTimeAgo(item.createdAt)}
              </ThemedText>
            </View>
          </SimplePressable>
        </Animated.View>
      );
    },
    [formatTimeAgo, handleNotificationPress, theme.colors],
  );

  const renderEmpty = useCallback(
    () => (
      <Animated.View entering={FadeIn} style={styles.emptyContainer}>
        <Ionicons
          name="notifications-off-outline"
          size={64}
          color={theme.colors.textSecondary}
        />
        <ThemedText variant="h4" weight="bold" style={styles.emptyTitle}>
          {activeFilter === "unread"
            ? "No Unread Notifications"
            : "No Notifications"}
        </ThemedText>
        <ThemedText
          variant="body"
          color="secondary"
          style={styles.emptySubtitle}
        >
          {activeFilter === "unread"
            ? "You're all caught up."
            : "You'll be notified when menu prices change or new stall open!"}
        </ThemedText>
      </Animated.View>
    ),
    [activeFilter, theme.colors.textSecondary],
  );

  const renderLoading = useCallback(
    () => (
      <View style={styles.loadingContainer}>
        {[1, 2, 3, 4, 5].map((_, index) => (
          <NotificationItemSkeleton key={index} />
        ))}
      </View>
    ),
    [],
  );

  const notificationKeyExtractor = useCallback(
    (item: UserNotification) => item.id,
    [],
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      <PageHeader title="Notifications" align="center" />

      <View
        style={[
          styles.summaryBar,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.summaryCopy}>
          <View style={styles.summaryTitleRow}>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.summaryTitle}
            >
              {unreadCount > 0
                ? `${unreadCount} unread notification${unreadCount !== 1 ? "s" : ""}`
                : "No unread notifications"}
            </ThemedText>
          </View>
          <ThemedText
            variant="small"
            color="secondary"
            style={styles.summarySubtitle}
          >
            {unreadCount > 0
              ? "Latest activity from your notifications."
              : "New activity will appear here."}
          </ThemedText>
        </View>

        {unreadCount > 0 ? (
          <SimplePressable
            style={[
              styles.markAllPill,
              {
                backgroundColor: theme.colors.primary + "10",
                borderColor: theme.colors.primary + "28",
              },
            ]}
            onPress={handleMarkAllRead}
            disabled={isMarkAllReadInProgress}
            accessibilityLabel="Mark all notifications as read"
            accessibilityRole="button"
          >
            {isMarkAllReadInProgress ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : null}
            <ThemedText
              variant="small"
              weight="semiBold"
              style={[styles.markAllPillText, { color: theme.colors.primary }]}
            >
              {isMarkAllReadInProgress ? "Updating..." : "Mark all read"}
            </ThemedText>
          </SimplePressable>
        ) : null}
      </View>

      <View style={styles.filterRow}>
        <SimplePressable
          style={[
            styles.filterChip,
            {
              borderColor: theme.colors.border,
              backgroundColor:
                activeFilter === "all"
                  ? theme.colors.primary + "20"
                  : theme.colors.surface,
            },
          ]}
          onPress={() => setActiveFilter("all")}
          accessibilityRole="button"
          accessibilityLabel="Show all notifications"
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            style={[
              styles.filterChipText,
              {
                color:
                  activeFilter === "all"
                    ? theme.colors.primary
                    : theme.colors.textSecondary,
              },
            ]}
          >
            All ({notifications.length})
          </ThemedText>
        </SimplePressable>
        <SimplePressable
          style={[
            styles.filterChip,
            {
              borderColor: theme.colors.border,
              backgroundColor:
                activeFilter === "unread"
                  ? theme.colors.primary + "20"
                  : theme.colors.surface,
            },
          ]}
          onPress={() => setActiveFilter("unread")}
          accessibilityRole="button"
          accessibilityLabel="Show unread notifications"
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            style={[
              styles.filterChipText,
              {
                color:
                  activeFilter === "unread"
                    ? theme.colors.primary
                    : theme.colors.textSecondary,
              },
            ]}
          >
            Unread ({unreadCount})
          </ThemedText>
        </SimplePressable>
      </View>

      {/* List */}
      {isLoading ? (
        renderLoading()
      ) : (
        <FlashList
          data={filteredNotifications}
          renderItem={renderNotification}
          keyExtractor={notificationKeyExtractor}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
              progressBackgroundColor={theme.colors.surface}
            />
          }
          {...FLASHLIST_CONFIG}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  summaryBar: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  summaryCopy: {
    flex: 1,
    gap: 4,
  },
  summaryTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  summaryTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  summarySubtitle: {
    lineHeight: 18,
  },
  markAllPill: {
    minHeight: 38,
    borderRadius: 999,
    paddingHorizontal: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  markAllPillText: {
    fontSize: 13,
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 0,
    marginBottom: 6,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  loadingContainer: {
    padding: 16,
    gap: 12,
  },
  notificationItem: {
    flexDirection: "row",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    gap: 12,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  contentContainer: {
    flex: 1,
    gap: 4,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 15,
    fontWeight: "500",
    flex: 1,
  },
  unreadTitle: {
    fontWeight: "700",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
  },
  subtitle: {
    fontSize: 13,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  oldPrice: {
    fontSize: 14,
    textDecorationLine: "line-through",
  },
  newPrice: {
    fontSize: 15,
    fontWeight: "700",
  },
  changeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 4,
  },
  changeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  timestamp: {
    fontSize: 12,
    marginTop: 4,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 100,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 16,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
});
