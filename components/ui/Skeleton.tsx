/**
 * Skeleton Loading Components
 * Animated placeholder components for loading states
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  DimensionValue,
  Easing,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";

// ============================================================================
// Base Skeleton Component
// ============================================================================

interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  style?: ViewStyle;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = "100%",
  height = 16,
  borderRadius = 4,
  style,
}) => {
  const { theme } = useTheme();
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 100,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 100,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();

    return () => animation.stop();
  }, [animatedValue]);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.colors.border,
          opacity,
        },
        style,
      ]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
    />
  );
};

// ============================================================================
// Restaurant Card Skeleton
// ============================================================================

export const RestaurantCardSkeleton: React.FC = () => {
  const { theme } = useTheme();

  return (
    <View
      style={[styles.restaurantCard, { backgroundColor: theme.colors.surface }]}
    >
      {/* Image placeholder */}
      <Skeleton width="100%" height={150} borderRadius={8} />

      {/* Content */}
      <View style={styles.cardContent}>
        {/* Title */}
        <Skeleton width="70%" height={20} style={styles.marginBottom8} />

        {/* Address */}
        <Skeleton width="90%" height={14} style={styles.marginBottom8} />

        {/* Rating and price row */}
        <View style={styles.row}>
          <Skeleton width={60} height={14} />
          <View style={styles.spacer} />
          <Skeleton width={40} height={14} />
        </View>

        {/* Tags */}
        <View style={[styles.row, styles.marginTop8]}>
          <Skeleton width={60} height={24} borderRadius={12} />
          <View style={{ width: 8 }} />
          <Skeleton width={80} height={24} borderRadius={12} />
          <View style={{ width: 8 }} />
          <Skeleton width={50} height={24} borderRadius={12} />
        </View>
      </View>
    </View>
  );
};

// ============================================================================
// Menu Item Skeleton
// ============================================================================

export const MenuItemSkeleton: React.FC = () => {
  const { theme } = useTheme();

  return (
    <View style={[styles.menuItem, { backgroundColor: theme.colors.surface }]}>
      <View style={styles.menuItemContent}>
        {/* Name */}
        <Skeleton width="60%" height={18} style={styles.marginBottom8} />

        {/* Description */}
        <Skeleton width="100%" height={14} style={styles.marginBottom4} />
        <Skeleton width="80%" height={14} style={styles.marginBottom8} />

        {/* Price */}
        <Skeleton width={60} height={16} />
      </View>

      {/* Image placeholder */}
      <Skeleton width={80} height={80} borderRadius={8} />
    </View>
  );
};

// ============================================================================
// Review Skeleton
// ============================================================================

export const ReviewSkeleton: React.FC = () => {
  const { theme } = useTheme();

  return (
    <View
      style={[styles.reviewCard, { backgroundColor: theme.colors.surface }]}
    >
      {/* Header with avatar */}
      <View style={styles.row}>
        <Skeleton width={40} height={40} borderRadius={20} />
        <View style={styles.reviewHeader}>
          <Skeleton width={100} height={16} style={styles.marginBottom4} />
          <Skeleton width={80} height={12} />
        </View>
      </View>

      {/* Rating stars */}
      <View style={[styles.row, styles.marginTop8]}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton
            key={i}
            width={16}
            height={16}
            borderRadius={8}
            style={{ marginRight: 4 }}
          />
        ))}
      </View>

      {/* Comment */}
      <View style={styles.marginTop8}>
        <Skeleton width="100%" height={14} style={styles.marginBottom4} />
        <Skeleton width="95%" height={14} style={styles.marginBottom4} />
        <Skeleton width="60%" height={14} />
      </View>
    </View>
  );
};

// ============================================================================
// Category Section Skeleton
// ============================================================================

export const CategorySectionSkeleton: React.FC = () => {
  return (
    <View style={styles.categorySection}>
      {/* Category title */}
      <Skeleton width={120} height={22} style={styles.marginBottom12} />

      {/* Menu items */}
      <MenuItemSkeleton />
      <MenuItemSkeleton />
      <MenuItemSkeleton />
    </View>
  );
};

// ============================================================================
// Stats Card Skeleton
// ============================================================================

export const StatsCardSkeleton: React.FC = () => {
  const { theme } = useTheme();

  return (
    <View style={[styles.statsCard, { backgroundColor: theme.colors.surface }]}>
      <Skeleton
        width={24}
        height={24}
        borderRadius={12}
        style={styles.marginBottom8}
      />
      <Skeleton width={60} height={24} style={styles.marginBottom4} />
      <Skeleton width={80} height={12} />
    </View>
  );
};

// ============================================================================
// List Skeleton (Multiple items)
// ============================================================================

interface ListSkeletonProps {
  count?: number;
  ItemComponent: React.FC;
}

export const ListSkeleton: React.FC<ListSkeletonProps> = ({
  count = 3,
  ItemComponent,
}) => {
  return (
    <>
      {Array.from({ length: count }).map((_, index) => (
        <ItemComponent key={index} />
      ))}
    </>
  );
};

// ============================================================================
// Dashboard Skeleton
// ============================================================================

export const DashboardSkeleton: React.FC = () => {
  const { theme } = useTheme();

  return (
    <View style={styles.dashboardContainer}>
      {/* Header */}
      <Skeleton width={200} height={28} style={styles.marginBottom16} />

      {/* Stats row */}
      <View style={[styles.row, styles.marginBottom16]}>
        <StatsCardSkeleton />
        <View style={{ width: 12 }} />
        <StatsCardSkeleton />
        <View style={{ width: 12 }} />
        <StatsCardSkeleton />
      </View>

      {/* Chart placeholder */}
      <View
        style={[
          styles.chartPlaceholder,
          { backgroundColor: theme.colors.surface },
        ]}
      >
        <Skeleton width="100%" height={200} borderRadius={8} />
      </View>

      {/* Section title */}
      <Skeleton
        width={150}
        height={20}
        style={{ marginTop: 16, marginBottom: 12 }}
      />

      {/* List items */}
      <MenuItemSkeleton />
      <MenuItemSkeleton />
    </View>
  );
};

// ============================================================================
// Profile Skeleton
// ============================================================================

export const ProfileSkeleton: React.FC = () => {
  const { theme } = useTheme();

  return (
    <View style={styles.profileContainer}>
      {/* Avatar */}
      <View style={styles.profileHeader}>
        <Skeleton width={80} height={80} borderRadius={40} />
        <View style={styles.profileInfo}>
          <Skeleton width={150} height={22} style={styles.marginBottom8} />
          <Skeleton width={200} height={14} />
        </View>
      </View>

      {/* Stats */}
      <View style={[styles.row, styles.marginTop16]}>
        <View style={styles.profileStat}>
          <Skeleton width={40} height={24} style={styles.marginBottom4} />
          <Skeleton width={60} height={12} />
        </View>
        <View style={styles.profileStat}>
          <Skeleton width={40} height={24} style={styles.marginBottom4} />
          <Skeleton width={60} height={12} />
        </View>
        <View style={styles.profileStat}>
          <Skeleton width={40} height={24} style={styles.marginBottom4} />
          <Skeleton width={60} height={12} />
        </View>
      </View>

      {/* Menu items */}
      <View style={styles.marginTop16}>
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={[
              styles.profileMenuItem,
              { borderColor: theme.colors.border },
            ]}
          >
            <Skeleton width={24} height={24} borderRadius={4} />
            <Skeleton width={120} height={16} style={{ marginLeft: 12 }} />
          </View>
        ))}
      </View>
    </View>
  );
};

// ============================================================================
// Search Results Skeleton
// ============================================================================

export const SearchResultsSkeleton: React.FC = () => {
  return (
    <View style={styles.searchResults}>
      <Skeleton width={100} height={14} style={styles.marginBottom12} />
      <RestaurantCardSkeleton />
      <RestaurantCardSkeleton />
      <RestaurantCardSkeleton />
    </View>
  );
};

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  // Layout helpers
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  spacer: {
    flex: 1,
  },
  marginBottom4: {
    marginBottom: 4,
  },
  marginBottom8: {
    marginBottom: 8,
  },
  marginBottom12: {
    marginBottom: 12,
  },
  marginBottom16: {
    marginBottom: 16,
  },
  marginTop8: {
    marginTop: 8,
  },
  marginTop16: {
    marginTop: 16,
  },

  // Restaurant Card
  restaurantCard: {
    borderRadius: 12,
    marginBottom: 16,
    overflow: "hidden",
  },
  cardContent: {
    padding: 12,
  },

  // Menu Item
  menuItem: {
    flexDirection: "row",
    padding: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  menuItemContent: {
    flex: 1,
    marginRight: 12,
  },

  // Review
  reviewCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  reviewHeader: {
    marginLeft: 12,
    flex: 1,
  },

  // Category Section
  categorySection: {
    marginBottom: 24,
  },

  // Stats Card
  statsCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },

  // Dashboard
  dashboardContainer: {
    padding: 16,
  },
  chartPlaceholder: {
    borderRadius: 12,
    padding: 16,
  },

  // Profile
  profileContainer: {
    padding: 16,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileInfo: {
    marginLeft: 16,
    flex: 1,
  },
  profileStat: {
    flex: 1,
    alignItems: "center",
  },
  profileMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
  },

  // Search Results
  searchResults: {
    padding: 16,
  },
});
