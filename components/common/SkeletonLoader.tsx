/**
 * Skeleton Loading Components
 * Industry Standard: Used by Instagram, Twitter, LinkedIn for loading states
 * Provides smooth loading experience while content is being fetched
 */

import { useTheme } from '@/contexts/ThemeContext';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}

/**
 * Base Skeleton Component with shimmer animation
 */
export function Skeleton({ width = '100%', height = 20, borderRadius = 8, style }: SkeletonProps) {
  const { theme } = useTheme();
  const opacity = useSharedValue(0.3);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(1, { duration: 1000 }),
      -1,
      true
    );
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
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      {/* Image skeleton */}
      <Skeleton width="100%" height={160} borderRadius={12} style={{ marginBottom: 12 }} />
      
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
    <View style={[styles.listItem, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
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
    <View style={[styles.menuItem, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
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
    <View style={[styles.review, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
      {/* User info */}
      <View style={styles.reviewHeader}>
        <Skeleton width={40} height={40} borderRadius={20} />
        <View style={styles.reviewHeaderText}>
          <Skeleton width={120} height={16} style={{ marginBottom: 4 }} />
          <Skeleton width={80} height={12} />
        </View>
      </View>
      
      {/* Review content */}
      <Skeleton width="100%" height={14} style={{ marginTop: 12, marginBottom: 4 }} />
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
    <View style={[styles.profileHeader, { backgroundColor: theme.colors.surface }]}>
      {/* Avatar */}
      <Skeleton width={100} height={100} borderRadius={50} style={{ marginBottom: 16 }} />
      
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
 * Full Screen Loading Skeleton - for main content areas
 */
export function LoadingScreenSkeleton({ itemCount = 3 }: { itemCount?: number }) {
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  listItem: {
    flexDirection: 'row',
    padding: 12,
    borderBottomWidth: 1,
  },
  listContent: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'center',
  },
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
    flexDirection: 'row',
    alignItems: 'center',
  },
  reviewHeaderText: {
    marginLeft: 12,
    flex: 1,
  },
  profileHeader: {
    alignItems: 'center',
    padding: 24,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  loadingScreen: {
    flex: 1,
    padding: 16,
  },
});

export default {
  Skeleton,
  RestaurantCardSkeleton,
  RestaurantListItemSkeleton,
  MenuItemSkeleton,
  ReviewSkeleton,
  ProfileHeaderSkeleton,
  LoadingScreenSkeleton,
};
