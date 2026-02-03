/**
 * Skeleton Loading Components
 * Industry Standard: Used by Instagram, Twitter, LinkedIn for loading states
 * Provides smooth loading experience while content is being fetched
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from "react-native-reanimated";

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}

/**
 * Base Skeleton Component with shimmer animation
 */
export function Skeleton({
  width = "100%",
  height = 20,
  borderRadius = 8,
  style,
}: SkeletonProps) {
  const { theme } = useTheme();
  const opacity = useSharedValue(0.3);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 1000 }), -1, true);
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.colors.border,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

/**
 * Restaurant Card Skeleton - for-you tab, search results
 */
export function RestaurantCardSkeleton() {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      {/* Image skeleton */}
      <Skeleton
        width="100%"
        height={160}
        borderRadius={12}
        style={{ marginBottom: 12 }}
      />

      {/* Content */}
      <View style={styles.content}>
        {/* Title */}
        <Skeleton width="70%" height={20} style={{ marginBottom: 8 }} />

        {/* Subtitle */}
        <Skeleton width="50%" height={16} style={{ marginBottom: 12 }} />

        {/* Rating and price row */}
        <View style={styles.row}>
          <Skeleton width={80} height={16} />
          <Skeleton width={60} height={16} />
        </View>
      </View>
    </View>
  );
}

/**
 * Restaurant List Skeleton - map bottom sheet
 */
export function RestaurantListItemSkeleton() {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.listItem,
        {
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      {/* Image */}
      <Skeleton width={80} height={80} borderRadius={8} />

      {/* Content */}
      <View style={styles.listContent}>
        <Skeleton width="80%" height={18} style={{ marginBottom: 6 }} />
        <Skeleton width="60%" height={14} style={{ marginBottom: 6 }} />
        <Skeleton width="40%" height={14} />
      </View>
    </View>
  );
}

/**
 * Menu Item Skeleton - menu tab
 */
export function MenuItemSkeleton() {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.menuItem,
        {
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      <View style={styles.menuContent}>
        <Skeleton width="70%" height={18} style={{ marginBottom: 6 }} />
        <Skeleton width="90%" height={14} style={{ marginBottom: 8 }} />
        <Skeleton width="30%" height={16} />
      </View>

      {/* Optional image */}
      <Skeleton width={60} height={60} borderRadius={8} />
    </View>
  );
}

/**
 * Review Card Skeleton - reviews tab
 */
export function ReviewSkeleton() {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.review,
        {
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      {/* User info */}
      <View style={styles.reviewHeader}>
        <Skeleton width={40} height={40} borderRadius={20} />
        <View style={styles.reviewHeaderText}>
          <Skeleton width={120} height={16} style={{ marginBottom: 4 }} />
          <Skeleton width={80} height={12} />
        </View>
      </View>

      {/* Review content */}
      <Skeleton
        width="100%"
        height={14}
        style={{ marginTop: 12, marginBottom: 4 }}
      />
      <Skeleton width="95%" height={14} style={{ marginBottom: 4 }} />
      <Skeleton width="80%" height={14} />
    </View>
  );
}

/**
 * Profile Header Skeleton - profile screen
 */
export function ProfileHeaderSkeleton() {
  const { theme } = useTheme();

  return (
    <View
      style={[styles.profileHeader, { backgroundColor: theme.colors.surface }]}
    >
      {/* Avatar */}
      <Skeleton
        width={100}
        height={100}
        borderRadius={50}
        style={{ marginBottom: 16 }}
      />

      {/* Name */}
      <Skeleton width={150} height={24} style={{ marginBottom: 8 }} />

      {/* Email */}
      <Skeleton width={200} height={16} style={{ marginBottom: 16 }} />

      {/* Stats */}
      <View style={styles.statsRow}>
        <Skeleton width={80} height={40} borderRadius={8} />
        <Skeleton width={80} height={40} borderRadius={8} />
        <Skeleton width={80} height={40} borderRadius={8} />
      </View>
    </View>
  );
}

/**
 * Dashboard Stats Skeleton - owner dashboard
 */
export function DashboardStatsSkeleton() {
  const { theme } = useTheme();

  return (
    <View style={styles.dashboardSkeleton}>
      {/* Header */}
      <View style={styles.dashboardHeader}>
        <Skeleton width={180} height={28} style={{ marginBottom: 8 }} />
        <Skeleton width={120} height={16} />
      </View>

      {/* Stats Cards Row */}
      <View style={styles.statsCardsRow}>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Skeleton
            width={40}
            height={40}
            borderRadius={8}
            style={{ marginBottom: 8 }}
          />
          <Skeleton width={60} height={24} style={{ marginBottom: 4 }} />
          <Skeleton width={80} height={14} />
        </View>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Skeleton
            width={40}
            height={40}
            borderRadius={8}
            style={{ marginBottom: 8 }}
          />
          <Skeleton width={60} height={24} style={{ marginBottom: 4 }} />
          <Skeleton width={80} height={14} />
        </View>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Skeleton
            width={40}
            height={40}
            borderRadius={8}
            style={{ marginBottom: 8 }}
          />
          <Skeleton width={60} height={24} style={{ marginBottom: 4 }} />
          <Skeleton width={80} height={14} />
        </View>
      </View>

      {/* Chart placeholder */}
      <View
        style={[
          styles.chartSkeleton,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <Skeleton width={140} height={20} style={{ marginBottom: 16 }} />
        <Skeleton width="100%" height={150} borderRadius={8} />
      </View>

      {/* Action buttons */}
      <View style={styles.actionButtons}>
        <Skeleton width="48%" height={48} borderRadius={12} />
        <Skeleton width="48%" height={48} borderRadius={12} />
      </View>
    </View>
  );
}

/**
 * Notification Item Skeleton - notifications inbox
 */
export function NotificationItemSkeleton() {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.notificationItem,
        {
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      {/* Icon */}
      <Skeleton width={44} height={44} borderRadius={12} />

      {/* Content */}
      <View style={styles.notificationContent}>
        <Skeleton width="70%" height={16} style={{ marginBottom: 6 }} />
        <Skeleton width="90%" height={14} style={{ marginBottom: 4 }} />
        <Skeleton width={80} height={12} />
      </View>
    </View>
  );
}

/**
 * For You Screen Skeleton - matches the For You page UI with header and horizontal sections
 */
export function ForYouSkeleton() {
  const { theme } = useTheme();

  // Single horizontal section skeleton
  const renderSectionSkeleton = (key: number) => (
    <View key={key} style={styles.forYouSection}>
      {/* Section Header */}
      <View style={styles.forYouSectionHeader}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Skeleton
            width={24}
            height={24}
            borderRadius={12}
            style={{ marginRight: 10 }}
          />
          <View>
            <Skeleton width={100} height={18} style={{ marginBottom: 4 }} />
            <Skeleton width={140} height={12} />
          </View>
        </View>
      </View>

      {/* Horizontal Cards */}
      <View style={styles.forYouScrollContent}>
        {[1, 2, 3].map((cardKey) => (
          <View
            key={cardKey}
            style={[
              styles.forYouCard,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            {/* Card Icon Header */}
            <View
              style={{
                flexDirection: "row",
                padding: 10,
                alignItems: "center",
              }}
            >
              <Skeleton width={32} height={32} borderRadius={16} />
            </View>
            {/* Card Content */}
            <View style={{ padding: 10, paddingTop: 0 }}>
              <Skeleton width={100} height={14} style={{ marginBottom: 6 }} />
              <Skeleton width={70} height={12} style={{ marginBottom: 8 }} />
              <Skeleton width={50} height={16} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {/* Header Skeleton */}
      <View
        style={[
          styles.forYouHeader,
          {
            backgroundColor: theme.colors.background,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          {/* Title */}
          <Skeleton width={120} height={32} style={{ marginBottom: 4 }} />
        </View>

        {/* View Toggle Buttons */}
        <View style={{ flexDirection: "row", gap: 2 }}>
          <Skeleton width={34} height={34} borderRadius={8} />
          <Skeleton width={34} height={34} borderRadius={8} />
        </View>

        {/* Edit Button */}
        <Skeleton width={70} height={40} borderRadius={24} />
      </View>

      {/* Sections Content */}
      <View style={{ flex: 1, paddingTop: 16 }}>
        {[1, 2, 3].map((sectionKey) => renderSectionSkeleton(sectionKey))}
      </View>
    </View>
  );
}

/**
 * Full Screen Loading Skeleton - for main content areas
 */
export function LoadingScreenSkeleton({
  itemCount = 3,
}: {
  itemCount?: number;
}) {
  return (
    <View style={styles.loadingScreen}>
      {Array.from({ length: itemCount }).map((_, index) => (
        <RestaurantCardSkeleton key={index} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
  },
  content: {
    flex: 1,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  listItem: {
    flexDirection: "row",
    padding: 12,
    borderBottomWidth: 1,
  },
  listContent: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "center",
  },
  menuItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: 1,
  },
  menuContent: {
    flex: 1,
    marginRight: 12,
  },
  review: {
    padding: 16,
    borderBottomWidth: 1,
  },
  reviewHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  reviewHeaderText: {
    marginLeft: 12,
    flex: 1,
  },
  profileHeader: {
    alignItems: "center",
    padding: 24,
  },
  statsRow: {
    flexDirection: "row",
    gap: 16,
  },
  loadingScreen: {
    flex: 1,
    padding: 16,
  },
  forYouHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    gap: 12,
  },
  forYouSection: {
    marginBottom: 24,
  },
  forYouSectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  forYouScrollContent: {
    flexDirection: "row",
    paddingHorizontal: 20,
    gap: 12,
  },
  forYouCard: {
    width: 144,
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  dashboardSkeleton: {
    padding: 16,
  },
  dashboardHeader: {
    marginBottom: 20,
  },
  statsCardsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 4,
    alignItems: "center",
  },
  chartSkeleton: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  actionButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  notificationItem: {
    flexDirection: "row",
    padding: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  notificationContent: {
    flex: 1,
  },
});

export default {
  Skeleton,
  RestaurantCardSkeleton,
  RestaurantListItemSkeleton,
  MenuItemSkeleton,
  ReviewSkeleton,
  ProfileHeaderSkeleton,
  DashboardStatsSkeleton,
  NotificationItemSkeleton,
  LoadingScreenSkeleton,
  ForYouSkeleton,
};
