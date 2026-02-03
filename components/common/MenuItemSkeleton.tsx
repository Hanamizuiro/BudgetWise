/**
 * MenuItemSkeleton Component
 * 
 * Skeleton loader for menu items in restaurant detail view.
 * Shows placeholder for menu item name, description, and price.
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton } from './SkeletonLoader';

export function MenuItemSkeleton() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      <View style={styles.content}>
        {/* Menu item name */}
        <Skeleton width="70%" height={18} borderRadius={4} />
        
        {/* Description */}
        <View style={{ marginTop: 8 }}>
          <Skeleton width="100%" height={14} borderRadius={4} />
          <View style={{ marginTop: 4 }}>
            <Skeleton width="85%" height={14} borderRadius={4} />
          </View>
        </View>
      </View>

      {/* Price */}
      <Skeleton width={60} height={24} borderRadius={12} />
    </View>
  );
}

export function MenuItemListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, index) => (
        <MenuItemSkeleton key={`menu-skeleton-${index}`} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  content: {
    flex: 1,
    marginRight: 12,
  },
});
