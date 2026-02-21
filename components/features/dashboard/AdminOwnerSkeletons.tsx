import { Skeleton } from "@/components/ui/Skeleton";
import { DesignTokens } from "@/constants/designTokens";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { StyleSheet, View } from "react-native";

function SurfaceCard({ children }: { children: React.ReactNode }) {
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

export function OwnerPickupOrdersSkeleton() {
  return (
    <View style={styles.page}>
      <View style={styles.rowWrap}>
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={`pickup-filter-${index}`} width={82} height={34} borderRadius={999} />
        ))}
      </View>
      {[0, 1, 2].map((index) => (
        <SurfaceCard key={`pickup-order-${index}`}>
          <View style={styles.rowBetween}>
            <View style={styles.flexOne}>
              <Skeleton width="52%" height={16} style={styles.spaceBottom8} />
              <Skeleton width="36%" height={12} />
            </View>
            <Skeleton width={78} height={24} borderRadius={999} />
          </View>
          <Skeleton width="68%" height={13} style={styles.spaceTop12} />
          <Skeleton width="42%" height={13} style={styles.spaceTop8} />
          <Skeleton width="100%" height={64} borderRadius={DesignTokens.radius.md} style={styles.spaceTop12} />
          <View style={[styles.row, styles.spaceTop12]}>
            <Skeleton width="48%" height={40} borderRadius={DesignTokens.radius.md} />
            <Skeleton width="48%" height={40} borderRadius={DesignTokens.radius.md} />
          </View>
        </SurfaceCard>
      ))}
    </View>
  );
}

export function SalesLoggerSkeleton() {
  return (
    <View style={styles.page}>
      <SurfaceCard>
        <View style={styles.rowBetween}>
          <Skeleton width="24%" height={14} />
          <Skeleton width="20%" height={14} />
          <Skeleton width="20%" height={14} />
        </View>
      </SurfaceCard>
      <View style={styles.rowWrap}>
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={`sales-cat-${index}`} width={90} height={36} borderRadius={999} />
        ))}
      </View>
      <View style={styles.grid}>
        {Array.from({ length: 6 }).map((_, index) => (
          <View key={`sales-grid-${index}`} style={styles.gridItem}>
            <Skeleton width="84%" height={14} style={styles.spaceBottom6} />
            <Skeleton width="38%" height={14} />
            <View style={styles.spaceTop12}>
              <Skeleton width={64} height={28} borderRadius={DesignTokens.radius.full} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function SalesHistorySkeleton() {
  return (
    <View style={styles.page}>
      <View style={styles.row}>
        <Skeleton width="31%" height={34} borderRadius={DesignTokens.radius.md} />
        <Skeleton width="31%" height={34} borderRadius={DesignTokens.radius.md} />
        <Skeleton width="31%" height={34} borderRadius={DesignTokens.radius.md} />
      </View>
      <SurfaceCard>
        <View style={styles.rowBetween}>
          <Skeleton width="26%" height={16} />
          <Skeleton width="26%" height={16} />
          <Skeleton width="26%" height={16} />
        </View>
      </SurfaceCard>
      {[0, 1, 2].map((index) => (
        <SurfaceCard key={`sales-day-${index}`}>
          <View style={styles.rowBetween}>
            <Skeleton width="40%" height={16} />
            <Skeleton width={56} height={20} borderRadius={999} />
          </View>
          <View style={[styles.rowBetween, styles.spaceTop12]}>
            <Skeleton width="28%" height={22} />
            <Skeleton width="18%" height={20} />
            <Skeleton width="18%" height={20} />
          </View>
        </SurfaceCard>
      ))}
    </View>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <View style={styles.page}>
      <View style={styles.grid}>
        {Array.from({ length: 4 }).map((_, index) => (
          <View key={`admin-stat-${index}`} style={styles.gridItem}>
            <Skeleton width={26} height={26} borderRadius={13} style={styles.spaceBottom8} />
            <Skeleton width="46%" height={24} style={styles.spaceBottom6} />
            <Skeleton width="62%" height={12} />
          </View>
        ))}
      </View>
      {Array.from({ length: 5 }).map((_, index) => (
        <SurfaceCard key={`admin-action-${index}`}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <Skeleton width={42} height={42} borderRadius={21} />
              <View>
                <Skeleton width={156} height={14} style={styles.spaceBottom6} />
                <Skeleton width={132} height={12} />
              </View>
            </View>
            <Skeleton width={20} height={20} borderRadius={10} />
          </View>
        </SurfaceCard>
      ))}
    </View>
  );
}

export function MenuManagementSkeleton() {
  return (
    <View style={styles.page}>
      <SurfaceCard>
        <Skeleton width="48%" height={16} style={styles.spaceBottom8} />
        <Skeleton width="72%" height={12} />
      </SurfaceCard>
      {[0, 1, 2].map((index) => (
        <SurfaceCard key={`menu-section-${index}`}>
          <Skeleton width="42%" height={16} style={styles.spaceBottom8} />
          <Skeleton width="80%" height={12} style={styles.spaceBottom12} />
          <View style={styles.row}>
            <Skeleton width="52%" height={14} />
            <Skeleton width="26%" height={14} />
          </View>
        </SurfaceCard>
      ))}
    </View>
  );
}

export function AdminListSkeleton() {
  return (
    <View style={styles.page}>
      <View style={styles.rowWrap}>
        {[0, 1, 2].map((index) => (
          <Skeleton
            key={`admin-list-chip-${index}`}
            width={94}
            height={34}
            borderRadius={DesignTokens.radius.full}
          />
        ))}
      </View>
      {[0, 1, 2, 3].map((index) => (
        <SurfaceCard key={`admin-list-card-${index}`}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <Skeleton width={40} height={40} borderRadius={20} />
              <View>
                <Skeleton width={148} height={14} style={styles.spaceBottom6} />
                <Skeleton width={114} height={12} />
              </View>
            </View>
            <Skeleton width={20} height={20} borderRadius={10} />
          </View>
          <Skeleton width="88%" height={12} style={styles.spaceTop12} />
          <Skeleton width="62%" height={12} style={styles.spaceTop8} />
        </SurfaceCard>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.base,
    gap: DesignTokens.spacing.sm,
  },
  card: {
    borderRadius: DesignTokens.radius.lg,
    borderWidth: 1,
    padding: DesignTokens.spacing.base,
    minHeight: DesignTokens.density.comfyCardMinHeight,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: DesignTokens.spacing.sm,
  },
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: DesignTokens.spacing.xs,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: DesignTokens.spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: DesignTokens.spacing.sm,
  },
  gridItem: {
    width: "48%",
    borderRadius: DesignTokens.radius.lg,
    borderWidth: 1,
    borderColor: "transparent",
    padding: DesignTokens.spacing.base,
    minHeight: DesignTokens.density.compactCardMinHeight,
  },
  spaceBottom6: {
    marginBottom: 6,
  },
  spaceBottom8: {
    marginBottom: 8,
  },
  spaceBottom12: {
    marginBottom: 12,
  },
  spaceTop8: {
    marginTop: 8,
  },
  spaceTop12: {
    marginTop: 12,
  },
});
