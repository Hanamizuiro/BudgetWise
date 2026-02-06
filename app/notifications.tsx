/**
 * Notifications Screen
 *
 * Displays user's notifications including price change alerts.
 */

import { NotificationItemSkeleton } from "@/components/common/SkeletonLoader";
import { useAuth } from "@/contexts/AuthContext";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  getPriceChangeNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  PriceChangeNotification,
} from "@/services/notificationService";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshControl,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();

  const [notifications, setNotifications] = useState<PriceChangeNotification[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;

    try {
      const data = await getPriceChangeNotifications(user.id, 100);
      setNotifications(data);
    } catch (error) {
      logger.error("[Notifications] Error loading notifications:", error);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  const { isRefreshing, handleRefresh } = usePullToRefresh(loadNotifications);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleNotificationPress = async (
    notification: PriceChangeNotification,
  ) => {
    haptics.light();

    // Mark as read if not already
    if (!notification.isRead) {
      await markNotificationAsRead(notification.id);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, isRead: true } : n,
        ),
      );
    }

    // Navigate to restaurant
    // Note: The actual navigation would depend on your app structure
    // This is a placeholder that you can modify based on how you open restaurant details
    router.back();
  };

  const handleMarkAllRead = async () => {
    if (!user?.id) return;

    haptics.medium();
    await markAllNotificationsAsRead(user.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const formatTimeAgo = (dateString: string): string => {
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
  };

  const renderNotification = ({
    item,
    index,
  }: {
    item: PriceChangeNotification;
    index: number;
  }) => {
    const isPriceDrop = item.changeType === "decrease";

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
          accessibilityLabel={`Price ${isPriceDrop ? "drop" : "increase"} notification for ${item.menuItemName} at ${item.restaurantName}. ${isPriceDrop ? "Decreased" : "Increased"} by ${Math.abs(item.changePercent).toFixed(0)} percent. ${item.isRead ? "Read" : "Unread"}`}
          accessibilityRole="button"
        >
          {/* Icon */}
          <View
            style={[
              styles.iconContainer,
              {
                backgroundColor: isPriceDrop
                  ? theme.colors.success + "20"
                  : theme.colors.error + "20",
              },
            ]}
          >
            <Ionicons
              name={isPriceDrop ? "trending-down" : "trending-up"}
              size={24}
              color={isPriceDrop ? theme.colors.success : theme.colors.error}
            />
          </View>

          {/* Content */}
          <View style={styles.contentContainer}>
            <View style={styles.headerRow}>
              <Text
                style={[
                  styles.title,
                  { color: theme.colors.text },
                  !item.isRead && styles.unreadTitle,
                ]}
                numberOfLines={1}
              >
                {item.menuItemName}
              </Text>
              {!item.isRead && (
                <View
                  style={[
                    styles.unreadDot,
                    { backgroundColor: theme.colors.primary },
                  ]}
                />
              )}
            </View>

            <Text
              style={[styles.subtitle, { color: theme.colors.textSecondary }]}
              numberOfLines={1}
            >
              at {item.restaurantName}
            </Text>

            <View style={styles.priceRow}>
              <Text
                style={[styles.oldPrice, { color: theme.colors.textSecondary }]}
              >
                ₱{item.oldPrice.toFixed(0)}
              </Text>
              <Ionicons
                name="arrow-forward"
                size={14}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.newPrice,
                  {
                    color: isPriceDrop
                      ? theme.colors.success
                      : theme.colors.error,
                  },
                ]}
              >
                ₱{item.newPrice.toFixed(0)}
              </Text>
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
                <Text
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
                  {item.changePercent.toFixed(0)}%
                </Text>
              </View>
            </View>

            <Text
              style={[styles.timestamp, { color: theme.colors.textSecondary }]}
            >
              {formatTimeAgo(item.createdAt)}
            </Text>
          </View>
        </SimplePressable>
      </Animated.View>
    );
  };

  const renderEmpty = () => (
    <Animated.View entering={FadeIn} style={styles.emptyContainer}>
      <Ionicons
        name="notifications-off-outline"
        size={64}
        color={theme.colors.textSecondary}
      />
      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
        No Notifications
      </Text>
      <Text
        style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}
      >
        {"You'll be notified when menu prices change at your favorite spots"}
      </Text>
    </Animated.View>
  );

  const renderLoading = () => (
    <View style={styles.loadingContainer}>
      {[1, 2, 3, 4, 5].map((_, index) => (
        <NotificationItemSkeleton key={index} />
      ))}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <SimplePressable
          style={styles.backButton}
          onPress={() => router.back()}
          accessibilityLabel="Go back"
          accessibilityRole="button"
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </SimplePressable>

        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Notifications
        </Text>

        {unreadCount > 0 ? (
          <SimplePressable
            style={styles.markAllButton}
            onPress={handleMarkAllRead}
            accessibilityLabel="Mark all notifications as read"
            accessibilityRole="button"
          >
            <Text style={[styles.markAllText, { color: theme.colors.primary }]}>
              Mark all read
            </Text>
          </SimplePressable>
        ) : (
          <View style={styles.backButton} />
        )}
      </View>

      {/* Unread count badge */}
      {unreadCount > 0 && (
        <View
          style={[
            styles.unreadBanner,
            { backgroundColor: theme.colors.primary + "15" },
          ]}
        >
          <Ionicons name="mail-unread" size={18} color={theme.colors.primary} />
          <Text
            style={[styles.unreadBannerText, { color: theme.colors.primary }]}
          >
            {unreadCount} unread notification{unreadCount !== 1 ? "s" : ""}
          </Text>
        </View>
      )}

      {/* List */}
      {isLoading ? (
        renderLoading()
      ) : (
        <FlashList
          data={notifications}
          renderItem={renderNotification}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmpty}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 80,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    flex: 1,
  },
  markAllButton: {
    width: 80,
    alignItems: "flex-end",
  },
  markAllText: {
    fontSize: 14,
    fontWeight: "600",
  },
  unreadBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 8,
  },
  unreadBannerText: {
    fontSize: 14,
    fontWeight: "600",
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

