/**
 * ProfileHeaderSkeleton Component
 * 
 * Skeleton loader for user profile header.
 * Shows placeholder for avatar, name, bio, and stats.
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton } from './SkeletonLoader';

export function ProfileHeaderSkeleton() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {/* Avatar */}
      <View style={styles.avatarContainer}>
        <Skeleton width={100} height={100} borderRadius={50} />
      </View>

      {/* Name */}
      <View style={styles.nameContainer}>
        <Skeleton width={150} height={24} borderRadius={6} />
      </View>

      {/* Bio */}
      <View style={styles.bioContainer}>
        <Skeleton width="80%" height={14} borderRadius={4} />
        <View style={{ marginTop: 6 }}>
          <Skeleton width="60%" height={14} borderRadius={4} />
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Skeleton width={40} height={24} borderRadius={6} />
          <View style={{ marginTop: 6 }}>
            <Skeleton width={60} height={12} borderRadius={4} />
          </View>
        </View>
        
        <View style={styles.statItem}>
          <Skeleton width={40} height={24} borderRadius={6} />
          <View style={{ marginTop: 6 }}>
            <Skeleton width={60} height={12} borderRadius={4} />
          </View>
        </View>
        
        <View style={styles.statItem}>
          <Skeleton width={40} height={24} borderRadius={6} />
          <View style={{ marginTop: 6 }}>
            <Skeleton width={60} height={12} borderRadius={4} />
          </View>
        </View>
      </View>

      {/* Action buttons */}
      <View style={styles.actionsContainer}>
        <Skeleton width="48%" height={44} borderRadius={22} />
        <Skeleton width="48%" height={44} borderRadius={22} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  nameContainer: {
    marginBottom: 12,
    alignItems: 'center',
  },
  bioContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 24,
    paddingHorizontal: 20,
  },
  statItem: {
    alignItems: 'center',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 20,
  },
});
