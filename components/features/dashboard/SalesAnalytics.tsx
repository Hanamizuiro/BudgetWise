/**
 * Interactive Sales Analytics Component
 * Features: Date range picker, simple bar charts, comparison mode
 * Uses pure React Native Views for charts (no victory-native dependency)
 */

import {
  DailySummary,
  getSalesByDateRange,
  getTopSellers,
  TopSellerItem,
} from "@/services/salesService";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

// Date range presets
type DateRangePreset = "today" | "7days" | "30days" | "thisMonth" | "custom";

interface DateRange {
  start: Date;
  end: Date;
  preset: DateRangePreset;
}

interface SalesAnalyticsProps {
  diningSpotId: string;
}

type LoadDataOptions = {
  showLoader?: boolean;
};

export const SalesAnalytics: React.FC<SalesAnalyticsProps> = ({
  diningSpotId,
}) => {
  const { theme } = useTheme();

  // State
  const [isLoading, setIsLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 7);
    return { start, end, preset: "7days" };
  });
  const [dailySummaries, setDailySummaries] = useState<DailySummary[]>([]);
  const [topSellers, setTopSellers] = useState<TopSellerItem[]>([]);
  const [selectedDay, setSelectedDay] = useState<DailySummary | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [chartType, setChartType] = useState<"revenue" | "transactions">(
    "revenue",
  );
  const [comparisonMode, setComparisonMode] = useState(false);
  const [previousPeriodData, setPreviousPeriodData] = useState<DailySummary[]>(
    [],
  );

  const realtimeSubscriptions = useMemo(
    () =>
      diningSpotId
        ? [
            {
              table: "sales_transactions",
              channelName: "sales_transactions_changes",
              filter: `dining_spot_id=eq.${diningSpotId}`,
            },
          ]
        : [],
    [diningSpotId],
  );

  // Calculate previous period for comparison
  const previousPeriod = useMemo(() => {
    const daysDiff = Math.ceil(
      (dateRange.end.getTime() - dateRange.start.getTime()) /
        (1000 * 60 * 60 * 24),
    );
    const prevEnd = new Date(dateRange.start);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - daysDiff);
    return { start: prevStart, end: prevEnd };
  }, [dateRange]);

  // Load data
  const loadData = useCallback(
    async ({ showLoader = true }: LoadDataOptions = {}) => {
      if (showLoader) {
        setIsLoading(true);
      }
      try {
        const [summaries, sellers] = await Promise.all([
          getSalesByDateRange(
            diningSpotId,
            dateRange.start.toISOString().split("T")[0],
            dateRange.end.toISOString().split("T")[0],
          ),
          getTopSellers(diningSpotId, 10),
        ]);
        setDailySummaries(summaries);
        setTopSellers(sellers);

        // Load comparison data if in comparison mode
        if (comparisonMode) {
          const prevData = await getSalesByDateRange(
            diningSpotId,
            previousPeriod.start.toISOString().split("T")[0],
            previousPeriod.end.toISOString().split("T")[0],
          );
          setPreviousPeriodData(prevData);
        } else {
          setPreviousPeriodData([]);
        }
      } catch (error) {
        logger.error("[SalesAnalytics] Error loading analytics:", error);
      } finally {
        setIsLoading(false);
      }
    },
    [diningSpotId, dateRange, comparisonMode, previousPeriod],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: realtimeSubscriptions,
    onRefresh: async () => {
      await loadData({ showLoader: false });
    },
    enabled: realtimeSubscriptions.length > 0,
    debounceMs: 350,
  });

  // Chart data
  const revenueChartData = useMemo(() => {
    return dailySummaries.map((day) => ({
      date: day.date,
      value: day.totalRevenue,
      label: new Date(day.date).toLocaleDateString("en-PH", {
        weekday: "short",
      }),
    }));
  }, [dailySummaries]);

  const transactionChartData = useMemo(() => {
    return dailySummaries.map((day) => ({
      date: day.date,
      value: day.totalTransactions,
      label: new Date(day.date).toLocaleDateString("en-PH", {
        weekday: "short",
      }),
    }));
  }, [dailySummaries]);

  // Comparison data is calculated inline when needed

  // Summary calculations
  const totals = useMemo(() => {
    const totalRevenue = dailySummaries.reduce(
      (sum, d) => sum + d.totalRevenue,
      0,
    );
    const totalTransactions = dailySummaries.reduce(
      (sum, d) => sum + d.totalTransactions,
      0,
    );
    const totalItems = dailySummaries.reduce(
      (sum, d) => sum + d.totalItemsSold,
      0,
    );
    const avgOrder =
      totalTransactions > 0 ? totalRevenue / totalTransactions : 0;

    // Calculate changes vs previous period
    const prevTotalRevenue = previousPeriodData.reduce(
      (sum, d) => sum + d.totalRevenue,
      0,
    );
    const prevTotalTransactions = previousPeriodData.reduce(
      (sum, d) => sum + d.totalTransactions,
      0,
    );

    const revenueChange =
      prevTotalRevenue > 0
        ? ((totalRevenue - prevTotalRevenue) / prevTotalRevenue) * 100
        : 0;
    const transactionsChange =
      prevTotalTransactions > 0
        ? ((totalTransactions - prevTotalTransactions) /
            prevTotalTransactions) *
          100
        : 0;

    return {
      totalRevenue,
      totalTransactions,
      totalItems,
      avgOrder,
      revenueChange,
      transactionsChange,
    };
  }, [dailySummaries, previousPeriodData]);

  // Date range selection
  const selectDateRange = (preset: DateRangePreset) => {
    haptics.light();
    const end = new Date();
    let start = new Date();

    switch (preset) {
      case "today":
        start = new Date();
        break;
      case "7days":
        start.setDate(end.getDate() - 7);
        break;
      case "30days":
        start.setDate(end.getDate() - 30);
        break;
      case "thisMonth":
        start = new Date(end.getFullYear(), end.getMonth(), 1);
        break;
    }

    setDateRange({ start, end, preset });
    setShowDatePicker(false);
  };

  const formatCurrency = (value: number) => `₱${value.toLocaleString("en-PH")}`;

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header with Date Range */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.colors.text }]}>
          Sales Analytics
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            style={[
              styles.comparisonToggle,
              comparisonMode && {
                backgroundColor: theme.colors.primary + "20",
              },
            ]}
            onPress={() => {
              haptics.light();
              setComparisonMode(!comparisonMode);
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: comparisonMode }}
            accessibilityLabel="Compare with previous period"
          >
            <Ionicons
              name="git-compare"
              size={18}
              color={
                comparisonMode
                  ? theme.colors.primary
                  : theme.colors.textSecondary
              }
            />
          </Pressable>
          <Pressable
            style={[
              styles.dateRangeButton,
              { borderColor: theme.colors.border },
            ]}
            onPress={() => setShowDatePicker(true)}
            accessibilityRole="button"
            accessibilityLabel="Select date range"
          >
            <Ionicons
              name="calendar-outline"
              size={18}
              color={theme.colors.primary}
            />
            <Text style={[styles.dateRangeText, { color: theme.colors.text }]}>
              {dateRange.preset === "custom"
                ? `${dateRange.start.toLocaleDateString()} - ${dateRange.end.toLocaleDateString()}`
                : dateRange.preset === "today"
                  ? "Today"
                  : dateRange.preset === "7days"
                    ? "Last 7 Days"
                    : dateRange.preset === "30days"
                      ? "Last 30 Days"
                      : "This Month"}
            </Text>
            <Ionicons
              name="chevron-down"
              size={16}
              color={theme.colors.textSecondary}
            />
          </Pressable>
        </View>
      </View>

      {/* Summary Cards */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.summaryRow}
      >
        <SummaryCard
          title="Total Revenue"
          value={formatCurrency(totals.totalRevenue)}
          change={comparisonMode ? totals.revenueChange : undefined}
          icon="cash-outline"
          theme={theme}
        />
        <SummaryCard
          title="Transactions"
          value={totals.totalTransactions.toString()}
          change={comparisonMode ? totals.transactionsChange : undefined}
          icon="receipt-outline"
          theme={theme}
        />
        <SummaryCard
          title="Items Sold"
          value={totals.totalItems.toString()}
          icon="cube-outline"
          theme={theme}
        />
        <SummaryCard
          title="Avg Order"
          value={formatCurrency(totals.avgOrder)}
          icon="analytics-outline"
          theme={theme}
        />
      </ScrollView>

      {/* Chart Type Toggle */}
      <View style={styles.chartControls}>
        <View
          style={[
            styles.chartTypeToggle,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <Pressable
            style={[
              styles.chartTypeButton,
              chartType === "revenue" && {
                backgroundColor: theme.colors.primary,
              },
            ]}
            onPress={() => {
              haptics.light();
              setChartType("revenue");
            }}
          >
            <Text
              style={[
                styles.chartTypeText,
                {
                  color:
                    chartType === "revenue"
                      ? "#FFF"
                      : theme.colors.textSecondary,
                },
              ]}
            >
              Revenue
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.chartTypeButton,
              chartType === "transactions" && {
                backgroundColor: theme.colors.primary,
              },
            ]}
            onPress={() => {
              haptics.light();
              setChartType("transactions");
            }}
          >
            <Text
              style={[
                styles.chartTypeText,
                {
                  color:
                    chartType === "transactions"
                      ? "#FFF"
                      : theme.colors.textSecondary,
                },
              ]}
            >
              Orders
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Chart Axis Labels */}
      <View style={styles.axisLabelsContainer}>
        <Text
          style={[styles.yAxisLabel, { color: theme.colors.textSecondary }]}
        >
          {chartType === "revenue" ? "Revenue (₱)" : "Orders"}
        </Text>
      </View>

      {/* Main Chart - Simple Bar Chart */}
      <View
        style={[
          styles.chartContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        {(chartType === "revenue" ? revenueChartData : transactionChartData)
          .length > 0 ? (
          <SimpleBarChart
            data={
              chartType === "revenue" ? revenueChartData : transactionChartData
            }
            chartType={chartType}
            theme={theme}
          />
        ) : (
          <View style={styles.noDataContainer}>
            <Ionicons
              name="bar-chart-outline"
              size={48}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.noDataText, { color: theme.colors.textSecondary }]}
            >
              No sales data for this period
            </Text>
          </View>
        )}
      </View>

      {/* Comparison legend */}
      {comparisonMode && (
        <View style={styles.legendContainer}>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                { backgroundColor: theme.colors.primary },
              ]}
            />
            <Text style={[styles.legendText, { color: theme.colors.text }]}>
              Current Period
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: "#9E9E9E" }]} />
            <Text style={[styles.legendText, { color: theme.colors.text }]}>
              Previous Period
            </Text>
          </View>
        </View>
      )}

      {/* Top Sellers */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
          Top Selling Items
        </Text>
        {topSellers.length > 0 ? (
          topSellers.slice(0, 5).map((item, index) => (
            <View
              key={item.menuItemId || index}
              style={[
                styles.topSellerItem,
                { borderBottomColor: theme.colors.border },
              ]}
            >
              <View style={styles.topSellerRank}>
                <Text
                  style={[
                    styles.rankNumber,
                    {
                      color:
                        index < 3
                          ? theme.colors.primary
                          : theme.colors.textSecondary,
                    },
                  ]}
                >
                  #{index + 1}
                </Text>
              </View>
              <View style={styles.topSellerInfo}>
                <Text
                  style={[styles.topSellerName, { color: theme.colors.text }]}
                >
                  {item.menuItemName}
                </Text>
                <Text
                  style={[
                    styles.topSellerStats,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {item.totalQuantity} sold •{" "}
                  {formatCurrency(item.totalRevenue)}
                </Text>
              </View>
              {/* Mini bar visualization */}
              <View style={styles.miniBarContainer}>
                <View
                  style={[
                    styles.miniBar,
                    {
                      backgroundColor: theme.colors.primary,
                      width: `${(item.totalQuantity / topSellers[0].totalQuantity) * 100}%`,
                    },
                  ]}
                />
              </View>
            </View>
          ))
        ) : (
          <Text
            style={[styles.noDataText, { color: theme.colors.textSecondary }]}
          >
            No sales data available
          </Text>
        )}
      </View>

      {/* Date Range Picker Modal */}
      <Modal visible={showDatePicker} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              Select Date Range
            </Text>
            {(
              [
                { key: "today", label: "Today" },
                { key: "7days", label: "Last 7 Days" },
                { key: "30days", label: "Last 30 Days" },
                { key: "thisMonth", label: "This Month" },
              ] as { key: DateRangePreset; label: string }[]
            ).map((option) => (
              <Pressable
                key={option.key}
                style={[
                  styles.dateOption,
                  dateRange.preset === option.key && {
                    backgroundColor: theme.colors.primary + "15",
                  },
                ]}
                onPress={() => selectDateRange(option.key)}
              >
                <Text
                  style={[
                    styles.dateOptionText,
                    {
                      color:
                        dateRange.preset === option.key
                          ? theme.colors.primary
                          : theme.colors.text,
                    },
                  ]}
                >
                  {option.label}
                </Text>
                {dateRange.preset === option.key && (
                  <Ionicons
                    name="checkmark"
                    size={20}
                    color={theme.colors.primary}
                  />
                )}
              </Pressable>
            ))}
            <Pressable
              style={[
                styles.closeButton,
                { backgroundColor: theme.colors.background },
              ]}
              onPress={() => setShowDatePicker(false)}
            >
              <Text style={{ color: theme.colors.text }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Day Detail Modal (Drill-down) */}
      <Modal visible={!!selectedDay} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            {selectedDay && (
              <>
                <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                  {new Date(selectedDay.date).toLocaleDateString("en-PH", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </Text>
                <View style={styles.dayStats}>
                  <DayStat
                    label="Revenue"
                    value={formatCurrency(selectedDay.totalRevenue)}
                    theme={theme}
                  />
                  <DayStat
                    label="Transactions"
                    value={selectedDay.totalTransactions.toString()}
                    theme={theme}
                  />
                  <DayStat
                    label="Items Sold"
                    value={selectedDay.totalItemsSold.toString()}
                    theme={theme}
                  />
                  <DayStat
                    label="Avg Order"
                    value={formatCurrency(selectedDay.averageOrderValue)}
                    theme={theme}
                  />
                </View>
                <Pressable
                  style={[
                    styles.closeButton,
                    { backgroundColor: theme.colors.background },
                  ]}
                  onPress={() => setSelectedDay(null)}
                >
                  <Text style={{ color: theme.colors.text }}>Close</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

// Simple Bar Chart Component using pure React Native Views
const SimpleBarChart: React.FC<{
  data: { date: string; value: number; label: string }[];
  chartType: "revenue" | "transactions";
  theme: any;
}> = ({ data, chartType, theme }) => {
  const maxValue = Math.max(...data.map((d) => d.value), 1);
  const chartHeight = 180;

  // Generate Y-axis labels
  const yAxisLabels = useMemo(() => {
    const labels: string[] = [];
    const step = maxValue / 4;
    for (let i = 4; i >= 0; i--) {
      const value = Math.round(step * i);
      if (chartType === "revenue") {
        labels.push(
          value >= 1000 ? `₱${(value / 1000).toFixed(0)}k` : `₱${value}`,
        );
      } else {
        labels.push(value.toString());
      }
    }
    return labels;
  }, [maxValue, chartType]);

  return (
    <View style={simpleChartStyles.container}>
      {/* Y-Axis Labels */}
      <View style={simpleChartStyles.yAxis}>
        {yAxisLabels.map((label, index) => (
          <Text
            key={index}
            style={[
              simpleChartStyles.yAxisLabel,
              { color: theme.colors.textSecondary },
            ]}
          >
            {label}
          </Text>
        ))}
      </View>

      {/* Chart Area */}
      <View style={simpleChartStyles.chartArea}>
        {/* Horizontal Grid Lines */}
        <View style={simpleChartStyles.gridContainer}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={[
                simpleChartStyles.gridLine,
                { borderBottomColor: theme.colors.border + "40" },
              ]}
            />
          ))}
        </View>

        {/* Bars */}
        <View style={simpleChartStyles.barsContainer}>
          {data.map((item, index) => {
            const barHeight = (item.value / maxValue) * chartHeight;
            return (
              <View key={index} style={simpleChartStyles.barWrapper}>
                <View
                  style={[
                    simpleChartStyles.bar,
                    {
                      height: barHeight,
                      backgroundColor: theme.colors.primary,
                    },
                  ]}
                />
                <Text
                  style={[
                    simpleChartStyles.xAxisLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const simpleChartStyles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: "row",
    paddingTop: 8,
  },
  yAxis: {
    width: 45,
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingRight: 8,
    paddingBottom: 24,
  },
  yAxisLabel: {
    fontSize: 10,
    fontWeight: "500",
  },
  chartArea: {
    flex: 1,
    position: "relative",
  },
  gridContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 24,
    justifyContent: "space-between",
  },
  gridLine: {
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
  barsContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-around",
    paddingBottom: 24,
    paddingHorizontal: 4,
  },
  barWrapper: {
    flex: 1,
    alignItems: "center",
    maxWidth: 40,
    marginHorizontal: 2,
  },
  bar: {
    width: "80%",
    borderRadius: 4,
    minHeight: 4,
  },
  xAxisLabel: {
    fontSize: 9,
    fontWeight: "500",
    marginTop: 6,
    textAlign: "center",
  },
});

// Summary Card Component
const SummaryCard: React.FC<{
  title: string;
  value: string;
  change?: number;
  icon: string;
  theme: any;
}> = ({ title, value, change, icon, theme }) => (
  <View
    style={[
      styles.summaryCard,
      {
        backgroundColor: theme.colors.background,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
    ]}
  >
    <View style={styles.summaryHeader}>
      <View
        style={[
          styles.summaryIconContainer,
          { backgroundColor: `${theme.colors.primary}15` },
        ]}
      >
        <Ionicons name={icon as any} size={18} color={theme.colors.primary} />
      </View>
      {change !== undefined && (
        <View
          style={[
            styles.changeBadge,
            { backgroundColor: change >= 0 ? "#4CAF5015" : "#F4433615" },
          ]}
        >
          <Ionicons
            name={change >= 0 ? "trending-up" : "trending-down"}
            size={12}
            color={change >= 0 ? "#4CAF50" : "#F44336"}
          />
          <Text
            style={{
              color: change >= 0 ? "#4CAF50" : "#F44336",
              fontSize: 11,
              fontWeight: "600",
            }}
          >
            {change >= 0 ? "+" : ""}
            {change.toFixed(1)}%
          </Text>
        </View>
      )}
    </View>
    <Text style={[styles.summaryValue, { color: theme.colors.text }]}>
      {value}
    </Text>
    <Text style={[styles.summaryLabel, { color: theme.colors.textSecondary }]}>
      {title}
    </Text>
  </View>
);

// Day Stat Component
const DayStat: React.FC<{ label: string; value: string; theme: any }> = ({
  label,
  value,
  theme,
}) => (
  <View style={styles.dayStat}>
    <Text style={[styles.dayStatValue, { color: theme.colors.text }]}>
      {value}
    </Text>
    <Text style={[styles.dayStatLabel, { color: theme.colors.textSecondary }]}>
      {label}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    // No flex: 1 - let content determine height
  },
  loadingContainer: {
    padding: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    flexWrap: "wrap",
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  comparisonToggle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dateRangeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  dateRangeText: {
    fontSize: 14,
    fontWeight: "600",
  },
  summaryRow: {
    paddingBottom: 12,
    gap: 12,
  },
  summaryCard: {
    width: 130,
    padding: 16,
    borderRadius: 16,
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  summaryIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  changeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 4,
    letterSpacing: -0.5,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  chartControls: {
    marginVertical: 20,
  },
  chartTypeToggle: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    alignSelf: "flex-start",
  },
  chartTypeButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  chartTypeText: {
    fontSize: 14,
    fontWeight: "600",
  },
  chartContainer: {
    height: 280,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  axisLabelsContainer: {
    marginBottom: 4,
  },
  yAxisLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  xAxisLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    textAlign: "center",
    marginTop: 8,
  },
  noDataContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  noDataText: {
    fontSize: 14,
    marginTop: 12,
    fontWeight: "500",
  },
  legendContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
    marginBottom: 20,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 13,
    fontWeight: "500",
  },
  section: {
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 16,
    letterSpacing: -0.3,
  },
  topSellerItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  topSellerRank: {
    width: 40,
  },
  rankNumber: {
    fontSize: 15,
    fontWeight: "700",
  },
  topSellerInfo: {
    flex: 1,
  },
  topSellerName: {
    fontSize: 15,
    fontWeight: "600",
  },
  topSellerStats: {
    fontSize: 13,
    marginTop: 3,
  },
  miniBarContainer: {
    width: 70,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(0,0,0,0.06)",
    overflow: "hidden",
  },
  miniBar: {
    height: "100%",
    borderRadius: 3,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 24,
    letterSpacing: -0.3,
  },
  dateOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 14,
    marginBottom: 8,
  },
  dateOptionText: {
    fontSize: 16,
    fontWeight: "500",
  },
  closeButton: {
    alignItems: "center",
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 12,
  },
  dayStats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 24,
  },
  dayStat: {
    width: "45%",
    padding: 14,
  },
  dayStatValue: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  dayStatLabel: {
    fontSize: 13,
    marginTop: 6,
    fontWeight: "500",
  },
});

export default SalesAnalytics;
