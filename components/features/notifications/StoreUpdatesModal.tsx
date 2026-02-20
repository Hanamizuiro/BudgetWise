/**
 * Store Updates Modal
 *
 * Displays a modal when user opens the app showing updates
 * from stores they have favorited (price changes, new items, etc.)
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import {
  markAllUpdatesAsRead,
  markUpdateAsRead,
  UserStoreUpdate,
} from "@/services/storeUpdateService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface StoreUpdatesModalProps {
  visible: boolean;
  updates: UserStoreUpdate[];
  userId: string;
  onClose: () => void;
  onUpdatePress?: (update: UserStoreUpdate) => void;
}

const UPDATE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  price_change: "pricetag-outline",
  new_item: "add-circle-outline",
  item_removed: "remove-circle-outline",
  menu_update: "restaurant-outline",
};

const UPDATE_COLORS: Record<string, string> = {
  price_change: "#FF9800",
  new_item: "#4CAF50",
  item_removed: "#F44336",
  menu_update: "#2196F3",
};

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
  });
}

function UpdateCard({
  update,
  onPress,
}: {
  update: UserStoreUpdate;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const iconName =
    UPDATE_ICONS[update.updateType] || "information-circle-outline";
  const iconColor = UPDATE_COLORS[update.updateType] || theme.colors.primary;
  const hasImage = isValidImageUrl(update.diningSpotImage);

  return (
    <SimplePressable
      style={[
        styles.updateCard,
        {
          backgroundColor: theme.colors.surface,
          borderLeftColor: iconColor,
        },
        !update.isRead && styles.unreadCard,
      ]}
      onPress={onPress}
      >
      <View style={styles.cardContent}>
        {/* Store image or icon */}
        <View style={styles.imageContainer}>
          {hasImage ? (
            <OptimizedImage
              source={update.diningSpotImage!}
              style={styles.storeImage}
              contentFit="cover"
              fallbackIcon="storefront-outline"
            />
          ) : (
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: iconColor + "20" },
              ]}
            >
              <Ionicons name={iconName} size={24} color={iconColor} />
            </View>
          )}
        </View>

        {/* Content */}
        <View style={styles.textContent}>
          <View style={styles.headerRow}>
            <Text
              style={[styles.storeName, { color: theme.colors.text }]}
              numberOfLines={1}
            >
              {update.diningSpotName}
            </Text>
            <Text
              style={[styles.timeAgo, { color: theme.colors.textSecondary }]}
            >
              {formatTimeAgo(update.createdAt)}
            </Text>
          </View>

          <Text
            style={[styles.description, { color: theme.colors.textSecondary }]}
            numberOfLines={2}
          >
            {update.description}
          </Text>
        </View>

        {/* Unread indicator */}
        {!update.isRead && (
          <View style={[styles.unreadDot, { backgroundColor: iconColor }]} />
        )}
      </View>
    </SimplePressable>
  );
}

export default function StoreUpdatesModal({
  visible,
  updates,
  userId,
  onClose,
  onUpdatePress,
}: StoreUpdatesModalProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [localUpdates, setLocalUpdates] = useState(updates);
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false);

  // Update local state when props change
  React.useEffect(() => {
    setLocalUpdates(updates);
  }, [updates]);

  const unreadCount = localUpdates.filter((u) => !u.isRead).length;

  const handleUpdatePress = useCallback(
    async (update: UserStoreUpdate) => {
      // Mark as read
      if (!update.isRead) {
        setLocalUpdates((prev) =>
          prev.map((u) => (u.id === update.id ? { ...u, isRead: true } : u)),
        );
        try {
          await markUpdateAsRead(userId, update.id);
        } catch {
          setLocalUpdates((prev) =>
            prev.map((u) => (u.id === update.id ? { ...u, isRead: false } : u)),
          );
        }
      }

      // Call external handler if provided
      if (onUpdatePress) {
        onUpdatePress(update);
      }
    },
    [userId, onUpdatePress],
  );

  const handleMarkAllRead = useCallback(async () => {
    if (isMarkingAllRead) return;

    const previousUpdates = localUpdates;
    setIsMarkingAllRead(true);
    setLocalUpdates((prev) => prev.map((u) => ({ ...u, isRead: true })));
    try {
      await markAllUpdatesAsRead(userId);
    } catch {
      setLocalUpdates(previousUpdates);
    } finally {
      setIsMarkingAllRead(false);
    }
  }, [isMarkingAllRead, localUpdates, userId]);

  if (!visible || localUpdates.length === 0) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.container,
            {
              backgroundColor: theme.colors.background,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          {/* Header */}
          <View
            style={[styles.header, { borderBottomColor: theme.colors.border }]}
          >
            <View style={styles.headerLeft}>
              <Ionicons
                name="notifications"
                size={24}
                color={theme.colors.primary}
              />
              <Text style={[styles.title, { color: theme.colors.text }]}>
                Store Updates
              </Text>
              {unreadCount > 0 && (
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    {unreadCount}
                  </Text>
                </View>
              )}
            </View>
            <SimplePressable
              onPress={onClose}
              style={styles.closeButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons
                name="close"
                size={24}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          </View>

          {/* Subheader */}
          <View style={styles.subheader}>
            <Text
              style={[styles.subtitle, { color: theme.colors.textSecondary }]}
            >
              Updates from your favorite stores
            </Text>
            {unreadCount > 0 && (
              <SimplePressable onPress={handleMarkAllRead} disabled={isMarkingAllRead}>
                <Text
                  style={[
                    styles.markAllRead,
                    {
                      color: isMarkingAllRead
                        ? theme.colors.textSecondary
                        : theme.colors.primary,
                    },
                  ]}
                >
                  {isMarkingAllRead ? "Marking..." : "Mark all read"}
                </Text>
              </SimplePressable>
            )}
          </View>

          {/* Updates list */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {localUpdates.map((update) => (
              <UpdateCard
                key={update.id}
                update={update}
                onPress={() => handleUpdatePress(update)}
              />
            ))}
          </ScrollView>

          {/* Dismiss button */}
          <SimplePressable
            style={[
              styles.dismissButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={onClose}
          >
            <Text
              style={[
                styles.dismissButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Got it
            </Text>
          </SimplePressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  container: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "80%",
    minHeight: 300,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    minWidth: 24,
    alignItems: "center",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  closeButton: {
    padding: 4,
  },
  subheader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  subtitle: {
    fontSize: 13,
  },
  markAllRead: {
    fontSize: 13,
    fontWeight: "600",
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  updateCard: {
    borderRadius: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    overflow: "hidden",
  },
  unreadCard: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardContent: {
    flexDirection: "row",
    padding: 12,
    alignItems: "center",
  },
  imageContainer: {
    marginRight: 12,
  },
  storeImage: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  textContent: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  storeName: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
    marginRight: 8,
  },
  timeAgo: {
    fontSize: 11,
  },
  description: {
    fontSize: 13,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
  },
  dismissButton: {
    marginHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  dismissButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});

