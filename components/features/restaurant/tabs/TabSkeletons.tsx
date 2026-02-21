import { Skeleton } from "@/components/ui/Skeleton";
import { DesignTokens } from "@/constants/designTokens";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { StyleSheet, View } from "react-native";

function TabSkeletonCard({ children }: { children: React.ReactNode }) {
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
      {children}
    </View>
  );
}

export function MenuTabSkeleton() {
  return (
    <View style={styles.container}>
      {[0, 1, 2].map((index) => (
        <TabSkeletonCard key={`menu-skeleton-${index}`}>
          <View style={styles.rowBetween}>
            <View style={styles.flexOne}>
              <Skeleton width="62%" height={20} style={styles.spaceBottom8} />
              <Skeleton width="88%" height={14} style={styles.spaceBottom4} />
              <Skeleton width="72%" height={14} />
            </View>
            <Skeleton width={74} height={20} />
          </View>
          <View style={styles.optionsRow}>
            <Skeleton width={90} height={34} borderRadius={12} />
            <Skeleton width={90} height={34} borderRadius={12} />
            <Skeleton width={90} height={34} borderRadius={12} />
          </View>
        </TabSkeletonCard>
      ))}
    </View>
  );
}

export function ReviewsTabSkeleton() {
  return (
    <View style={styles.container}>
      {[0, 1, 2].map((index) => (
        <TabSkeletonCard key={`review-skeleton-${index}`}>
          <View style={styles.row}>
            <Skeleton width={42} height={42} borderRadius={21} />
            <View style={styles.flexOne}>
              <Skeleton width="38%" height={16} style={styles.spaceBottom6} />
              <Skeleton width="30%" height={12} />
            </View>
          </View>
          <Skeleton width="100%" height={14} style={styles.spaceTop12} />
          <Skeleton width="92%" height={14} style={styles.spaceTop6} />
          <Skeleton width="72%" height={14} style={styles.spaceTop6} />
        </TabSkeletonCard>
      ))}
    </View>
  );
}

export function ServiceItemsTabSkeleton() {
  return (
    <View style={styles.container}>
      {[0, 1, 2].map((index) => (
        <TabSkeletonCard key={`service-skeleton-${index}`}>
          <View style={styles.rowBetween}>
            <View style={styles.flexOne}>
              <Skeleton width="64%" height={20} style={styles.spaceBottom8} />
              <Skeleton width="86%" height={14} />
            </View>
            <Skeleton width={58} height={20} />
          </View>
          <View style={styles.spaceTop12}>
            <Skeleton width={96} height={30} borderRadius={999} />
          </View>
        </TabSkeletonCard>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.base,
    gap: DesignTokens.spacing.sm,
  },
  card: {
    borderRadius: DesignTokens.radius.lg,
    borderWidth: 1,
    padding: DesignTokens.spacing.base,
    minHeight: 120,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: DesignTokens.spacing.sm,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: DesignTokens.spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  optionsRow: {
    marginTop: DesignTokens.spacing.sm,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: DesignTokens.spacing.xs,
  },
  spaceBottom4: {
    marginBottom: 4,
  },
  spaceBottom6: {
    marginBottom: 6,
  },
  spaceBottom8: {
    marginBottom: 8,
  },
  spaceTop6: {
    marginTop: 6,
  },
  spaceTop12: {
    marginTop: 12,
  },
});
