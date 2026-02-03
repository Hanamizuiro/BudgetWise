/**
 * ReviewSkeleton Component
 * 
 * Skeleton loader for restaurant reviews.
 * Shows placeholder for user avatar, name, rating, date, and review text.
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton } from './SkeletonLoader';

export function ReviewSkeleton() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <View style={styles.header}>
        {/* User avatar */}
        <Skeleton width={40} height={40} borderRadius={20} />
        
        <View style={styles.headerInfo}>
          {/* User name */}
          <Skeleton width={120} height={16} borderRadius={4} />
          
          {/* Rating stars + date */}
          <View style={styles.ratingRow}>
            <Skeleton width={80} height={14} borderRadius={4} />
            <Skeleton width={60} height={12} borderRadius={4} />
          </View>
        </View>
      </View>

      {/* Review text */}
      <View style={styles.reviewText}>
        <Skeleton width="100%" height={14} borderRadius={4} />
        <View style={{ marginTop: 6 }}>
          <Skeleton width="95%" height={14} borderRadius={4} />
        </View>
        <View style={{ marginTop: 6 }}>
          <Skeleton width="70%" height={14} borderRadius={4} />
        </View>
      </View>
    </View>
  );
}

export function ReviewListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, index) => (
        <ReviewSkeleton key={`review-skeleton-${index}`} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerInfo: {
    marginLeft: 12,
    flex: 1,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  reviewText: {
    marginTop: 4,
  },
});
