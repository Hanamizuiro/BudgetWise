import OptimizedImage from "@/components/common/OptimizedImage";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  getPlatformGrowthData,
  getPlatformSalesOverview,
  getTopPerformingSpots,
  PlatformGrowthData,
  PlatformSalesOverview,
  TopPerformingSpot,
} from "@/services/adminService";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { Circle } from "@shopify/react-native-skia";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CartesianChart, Line } from "victory-native";

const screenWidth = Dimensions.get("window").width;

type DateRange = "7d" | "30d" | "90d" | "all";

const DATE_RANGE_OPTIONS: { label: string; value: DateRange }[] = [
  { label: "7 Days", value: "7d" },
  { label: "30 Days", value: "30d" },
  { label: "90 Days", value: "90d" },
  { label: "All Time", value: "all" },
];

const getDateRange = (range: DateRange): { start: string; end: string } => {
  const end = new Date();
  const start = new Date();

  switch (range) {
    case "7d":
      start.setDate(start.getDate() - 7);
      break;
    case "30d":
      start.setDate(start.getDate() - 30);
      break;
    case "90d":
      start.setDate(start.getDate() - 90);
      break;
    case "all":
      start.setFullYear(2020); // Far past date
      break;
  }

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
};

const formatCurrency = (amount: number): string => {
  return `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatNumber = (num: number): string => {
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`;
  }
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toString();
};

export default function PlatformAnalytics() {
  const { theme } = useTheme();
  const metricPalettes = {
    revenue: {
      bg: theme.isDark ? `${theme.colors.success}22` : "#E8F5E9",
      fg: theme.colors.success,
    },
    transactions: {
      bg: theme.isDark ? `${theme.colors.info}22` : "#E3F2FD",
      fg: theme.colors.info,
    },
    items: {
      bg: theme.isDark ? `${theme.colors.warning}22` : "#FFF3E0",
      fg: theme.colors.warning,
    },
    trend: {
      bg: theme.isDark ? `${theme.colors.purple}22` : "#FCE4EC",
      fg: theme.colors.purple,
    },
  };
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange>("30d");
  const [overview, setOverview] = useState<PlatformSalesOverview | null>(null);
  const [topSpots, setTopSpots] = useState<TopPerformingSpot[]>([]);
  const [growthData, setGrowthData] = useState<PlatformGrowthData[]>([]);

  const realtimeSubscriptions = useMemo(
    () => [
      { table: "sales_transactions", channelName: "sales_transactions_changes" },
      { table: "dining_spots", channelName: "dining_spots_changes" },
    ],
    [],
  );

  const loadData = useCallback(async () => {
    try {
      const { start, end } = getDateRange(dateRange);

      const [overviewData, spotsData, chartData] = await Promise.all([
        getPlatformSalesOverview(start, end),
        getTopPerformingSpots(start, end, 5),
        getPlatformGrowthData(start, end),
      ]);

      setOverview(overviewData);
      setTopSpots(spotsData);
      setGrowthData(chartData);
    } catch (error) {
      logger.error("[PlatformAnalytics] Error loading data:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [dateRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: realtimeSubscriptions,
    onRefresh: () => {
      logger.log(
        "[PlatformAnalytics] Real-time update detected, reloading data...",
      );
      return loadData();
    },
    debounceMs: 300,
  });

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadData();
  };

  const handleDateRangeChange = (range: DateRange) => {
    setDateRange(range);
    setIsLoading(true);
  };

  // Prepare chart data for Victory Native
  const chartData = useMemo(() => {
    const recentData = growthData.slice(-7);
    return recentData.map((d, index) => {
      const date = new Date(d.date);
      return {
        x: index,
        value: d.revenue,
        label: `${date.getMonth() + 1}/${date.getDate()}`,
      };
    });
  }, [growthData]);

  // Font is optional for charts - Skia will use default system font if null
  const font = null;

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={[styles.loadingText, { color: theme.colors.text }]}>
          Loading analytics...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          colors={[theme.colors.primary]}
          tintColor={theme.colors.primary}
        />
      }
    >
      {/* Date Range Selector */}
      <View style={styles.dateRangeContainer}>
        {DATE_RANGE_OPTIONS.map((option) => (
          <SimplePressable
            key={option.value}
            style={[
              styles.dateRangeButton,
              {
                backgroundColor:
                  dateRange === option.value
                    ? theme.colors.primary
                    : theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => handleDateRangeChange(option.value)}
          >
            <Text
              style={[
                styles.dateRangeText,
                {
                  color:
                    dateRange === option.value
                      ? theme.colors.textInverse
                      : theme.colors.text,
                },
              ]}
            >
              {option.label}
            </Text>
          </SimplePressable>
        ))}
      </View>

      {/* Overview Cards */}
      <View style={styles.section}>
        <ThemedText variant="h3" style={styles.sectionTitle}>
          Platform Overview
        </ThemedText>

        <View style={styles.statsGrid}>
          <View
            style={[
              styles.statCard,
              { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
            ]}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: metricPalettes.revenue.bg },
              ]}
            >
              <Ionicons name="cash" size={24} color={metricPalettes.revenue.fg} />
            </View>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {formatCurrency(overview?.totalRevenue || 0)}
            </Text>
            <Text
              style={[styles.statLabel, { color: theme.colors.textSecondary }]}
            >
              Total Revenue
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
            ]}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: metricPalettes.transactions.bg },
              ]}
            >
              <Ionicons
                name="receipt"
                size={24}
                color={metricPalettes.transactions.fg}
              />
            </View>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {formatNumber(overview?.totalTransactions || 0)}
            </Text>
            <Text
              style={[styles.statLabel, { color: theme.colors.textSecondary }]}
            >
              Transactions
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
            ]}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: metricPalettes.items.bg },
              ]}
            >
              <Ionicons name="cart" size={24} color={metricPalettes.items.fg} />
            </View>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {formatNumber(overview?.totalItemsSold || 0)}
            </Text>
            <Text
              style={[styles.statLabel, { color: theme.colors.textSecondary }]}
            >
              Items Sold
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
            ]}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: metricPalettes.trend.bg },
              ]}
            >
              <Ionicons
                name="trending-up"
                size={24}
                color={metricPalettes.trend.fg}
              />
            </View>
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {formatCurrency(overview?.averageOrderValue || 0)}
            </Text>
            <Text
              style={[styles.statLabel, { color: theme.colors.textSecondary }]}
            >
              Avg Order
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.activeStoresCard,
            { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
          ]}
        >
          <Ionicons name="storefront" size={28} color={theme.colors.primary} />
          <View style={styles.activeStoresContent}>
            <Text
              style={[styles.activeStoresValue, { color: theme.colors.text }]}
            >
              {overview?.activeStores || 0}
            </Text>
            <Text
              style={[
                styles.activeStoresLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              Active Stores with Sales
            </Text>
          </View>
        </View>
      </View>

      {/* Revenue Chart */}
      <View style={styles.section}>
        <ThemedText variant="h3" style={styles.sectionTitle}>
          Revenue Trend
        </ThemedText>

        <View
          style={[
            styles.chartContainer,
            { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
          ]}
        >
          {chartData.length > 0 ? (
            <CartesianChart
              data={chartData}
              xKey="x"
              yKeys={["value"]}
              domainPadding={{ left: 20, right: 20, top: 20 }}
              axisOptions={{
                font,
                tickCount: 5,
                formatXLabel: (value) => {
                  const dataPoint = chartData[Math.round(value)];
                  return dataPoint?.label || "";
                },
                formatYLabel: (value) =>
                  value >= 1000
                    ? `₱${(value / 1000).toFixed(0)}k`
                    : `₱${value}`,
                labelColor: theme.colors.textSecondary,
                lineColor: theme.colors.border,
              }}
            >
              {({ points }) => (
                <>
                  <Line
                    points={points.value}
                    color={theme.colors.success}
                    strokeWidth={3}
                    curveType="natural"
                  />
                  {points.value.map(
                    (point, index) =>
                      point.y !== undefined &&
                      point.y !== null && (
                        <Circle
                          key={index}
                          cx={point.x}
                          cy={point.y as number}
                          r={5}
                          color={theme.colors.success}
                        />
                      ),
                  )}
                </>
              )}
            </CartesianChart>
          ) : (
            <View style={styles.chartEmptyState}>
              <Ionicons
                name="bar-chart-outline"
                size={40}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.chartEmptyText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                No revenue data for this period
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Top Performing Stores */}
      <View style={styles.section}>
        <ThemedText variant="h3" style={styles.sectionTitle}>
          Top Performing Stores
        </ThemedText>

        {topSpots.length === 0 ? (
          <View
            style={[
              styles.emptyState,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Ionicons
              name="analytics-outline"
              size={48}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              No sales data available for this period
            </Text>
          </View>
        ) : (
          topSpots.map((spot, index) => (
            <View
              key={spot.id}
              style={[
                styles.spotCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
            >
              <View style={styles.spotRank}>
                <Text
                  style={[
                    styles.rankNumber,
                    {
                      color:
                        index === 0
                          ? "#FFD700"
                          : index === 1
                            ? "#C0C0C0"
                            : index === 2
                              ? "#CD7F32"
                              : theme.colors.textSecondary,
                    },
                  ]}
                >
                  #{index + 1}
                </Text>
              </View>

              {spot.image_url ? (
                <OptimizedImage
                  source={spot.image_url}
                  style={styles.spotImage}
                  contentFit="cover"
                  fallbackIcon="restaurant"
                  fallbackIconSize={20}
                />
              ) : (
                <View
                  style={[
                    styles.spotImagePlaceholder,
                    { backgroundColor: theme.colors.border },
                  ]}
                >
                  <Ionicons
                    name="restaurant"
                    size={20}
                    color={theme.colors.textSecondary}
                  />
                </View>
              )}

              <View style={styles.spotInfo}>
                <Text
                  style={[styles.spotName, { color: theme.colors.text }]}
                  numberOfLines={1}
                >
                  {spot.name}
                </Text>
                <Text
                  style={[
                    styles.spotStats,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {spot.totalTransactions} orders • Avg{" "}
                  {formatCurrency(spot.averageOrderValue)}
                </Text>
              </View>

              <View style={styles.spotRevenue}>
                <Text
                  style={[
                    styles.revenueValue,
                    { color: metricPalettes.revenue.fg },
                  ]}
                >
                  {formatCurrency(spot.totalRevenue)}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  dateRangeContainer: {
    flexDirection: "row",
    padding: 16,
    gap: 8,
  },
  dateRangeButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
  },
  dateRangeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 16,
    fontWeight: "700",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statCard: {
    width: (screenWidth - 44) / 2,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  statValue: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    textAlign: "center",
  },
  activeStoresCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    marginTop: 12,
    gap: 16,
  },
  activeStoresContent: {
    flex: 1,
  },
  activeStoresValue: {
    fontSize: 24,
    fontWeight: "700",
  },
  activeStoresLabel: {
    fontSize: 14,
  },
  chartContainer: {
    padding: 16,
    borderRadius: 12,
    height: 250,
    width: "100%",
  },
  chart: {
    borderRadius: 12,
  },
  chartEmptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  chartEmptyText: {
    fontSize: 14,
    textAlign: "center",
  },
  emptyState: {
    padding: 32,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    marginTop: 12,
    fontSize: 14,
    textAlign: "center",
  },
  spotCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    gap: 12,
  },
  spotRank: {
    width: 32,
    alignItems: "center",
  },
  rankNumber: {
    fontSize: 16,
    fontWeight: "700",
  },
  spotImage: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
  spotImagePlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  spotInfo: {
    flex: 1,
  },
  spotName: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
  },
  spotStats: {
    fontSize: 12,
  },
  spotRevenue: {
    alignItems: "flex-end",
  },
  revenueValue: {
    fontSize: 16,
    fontWeight: "700",
  },
});
