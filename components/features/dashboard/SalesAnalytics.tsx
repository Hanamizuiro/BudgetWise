/**
 * Interactive Sales Analytics Component
 * Features: Date range picker, drill-down charts, comparison mode
 */

import { useTheme } from "@/contexts/ThemeContext";
import {
  DailySummary,
  getSalesByDateRange,
  getTopSellers,
  TopSellerItem,
} from "@/services/salesService";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { Circle } from "@shopify/react-native-skia";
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
import { CartesianChart, Line } from "victory-native";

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

export const SalesAnalytics: React.FC<SalesAnalyticsProps> = ({
  diningSpotId,
}) => {
  const { theme } = useTheme();
  // Font is optional for charts - Skia will use default system font if null
  const font = null;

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
    "revenue"
  );
  const [comparisonMode, setComparisonMode] = useState(false);
  const [previousPeriodData, setPreviousPeriodData] = useState<DailySummary[]>(
    []
  );

  // Calculate previous period for comparison
  const previousPeriod = useMemo(() => {
    const daysDiff = Math.ceil(
      (dateRange.end.getTime() - dateRange.start.getTime()) /
        (1000 * 60 * 60 * 24)
    );
    const prevEnd = new Date(dateRange.start);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - daysDiff);
    return { start: prevStart, end: prevEnd };
  }, [dateRange]);

  // Load data
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [summaries, sellers] = await Promise.all([
        getSalesByDateRange(
          diningSpotId,
          dateRange.start.toISOString().split("T")[0],
          dateRange.end.toISOString().split("T")[0]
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
          previousPeriod.end.toISOString().split("T")[0]
        );
        setPreviousPeriodData(prevData);
      }
    } catch (error) {
      console.error("Error loading analytics:", error);
    } finally {
      setIsLoading(false);
    }
  }, [diningSpotId, dateRange, comparisonMode, previousPeriod]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Chart data
  const revenueChartData = useMemo(() => {
    return dailySummaries.map((day, index) => ({
      x: index,
      date: day.date,
      value: day.totalRevenue,
      label: new Date(day.date).toLocaleDateString("en-PH", {
        weekday: "short",
      }),
    }));
  }, [dailySummaries]);

  const transactionChartData = useMemo(() => {
    return dailySummaries.map((day, index) => ({
      x: index,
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
      0
    );
    const totalTransactions = dailySummaries.reduce(
      (sum, d) => sum + d.totalTransactions,
      0
    );
    const totalItems = dailySummaries.reduce(
      (sum, d) => sum + d.totalItemsSold,
      0
    );
    const avgOrder =
      totalTransactions > 0 ? totalRevenue / totalTransactions : 0;

    // Calculate changes vs previous period
    const prevTotalRevenue = previousPeriodData.reduce(
      (sum, d) => sum + d.totalRevenue,
      0
    );
    const prevTotalTransactions = previousPeriodData.reduce(
      (sum, d) => sum + d.totalTransactions,
      0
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
      <View
        style={[styles.container, { backgroundColor: theme.colors.surface }]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.surface }]}
      showsVerticalScrollIndicator={false}
    >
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

      {/* Main Chart */}
      <View
        style={[
          styles.chartContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        {(chartType === "revenue" ? revenueChartData : transactionChartData)
          .length > 0 ? (
          <CartesianChart
            data={
              chartType === "revenue" ? revenueChartData : transactionChartData
            }
            xKey="x"
            yKeys={["value"]}
            domainPadding={{ left: 20, right: 20, top: 20 }}
            axisOptions={{
              font,
              tickCount: 5,
              formatXLabel: (value) => {
                const dataPoint =
                  chartType === "revenue"
                    ? revenueChartData[Math.round(value)]
                    : transactionChartData[Math.round(value)];
                return dataPoint?.label || "";
              },
              formatYLabel: (value) =>
                chartType === "revenue"
                  ? `₱${(value / 1000).toFixed(0)}k`
                  : value.toString(),
              labelColor: theme.colors.textSecondary,
              lineColor: theme.colors.border,
            }}
            onChartBoundsChange={() => {}}
          >
            {({ points }) => (
              <>
                {/* Current period line */}
                <Line
                  points={points.value}
                  color={theme.colors.primary}
                  strokeWidth={3}
                  curveType="natural"
                />
                {/* Data points */}
                {points.value.map(
                  (point, index) =>
                    point.y !== undefined &&
                    point.y !== null && (
                      <Circle
                        key={index}
                        cx={point.x}
                        cy={point.y as number}
                        r={6}
                        color={theme.colors.primary}
                      />
                    )
                )}
              </>
            )}
          </CartesianChart>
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
    </ScrollView>
  );
};

// Summary Card Component
const SummaryCard: React.FC<{
  title: string;
  value: string;
  change?: number;
  icon: string;
  theme: any;
}> = ({ title, value, change, icon, theme }) => (
  <View
    style={[styles.summaryCard, { backgroundColor: theme.colors.background }]}
  >
    <View style={styles.summaryHeader}>
      <Ionicons name={icon as any} size={20} color={theme.colors.primary} />
      {change !== undefined && (
        <View
          style={[
            styles.changeBadge,
            { backgroundColor: change >= 0 ? "#4CAF5020" : "#F4433620" },
          ]}
        >
          <Ionicons
            name={change >= 0 ? "trending-up" : "trending-down"}
            size={12}
            color={change >= 0 ? "#4CAF50" : "#F44336"}
          />
          <Text
            style={{ color: change >= 0 ? "#4CAF50" : "#F44336", fontSize: 11 }}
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
    flex: 1,
    padding: 16,
    borderRadius: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    flexWrap: "wrap",
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  comparisonToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  dateRangeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  dateRangeText: {
    fontSize: 14,
    fontWeight: "500",
  },
  summaryRow: {
    paddingBottom: 8,
    gap: 12,
  },
  summaryCard: {
    width: 140,
    padding: 14,
    borderRadius: 12,
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  changeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 2,
  },
  summaryLabel: {
    fontSize: 12,
  },
  chartControls: {
    marginVertical: 16,
  },
  chartTypeToggle: {
    flexDirection: "row",
    borderRadius: 8,
    padding: 4,
    alignSelf: "flex-start",
  },
  chartTypeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  chartTypeText: {
    fontSize: 14,
    fontWeight: "500",
  },
  chartContainer: {
    height: 250,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  noDataContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  noDataText: {
    fontSize: 14,
    marginTop: 8,
  },
  legendContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
    marginBottom: 16,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
  },
  section: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
  },
  topSellerItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  topSellerRank: {
    width: 36,
  },
  rankNumber: {
    fontSize: 14,
    fontWeight: "700",
  },
  topSellerInfo: {
    flex: 1,
  },
  topSellerName: {
    fontSize: 14,
    fontWeight: "500",
  },
  topSellerStats: {
    fontSize: 12,
    marginTop: 2,
  },
  miniBarContainer: {
    width: 60,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.05)",
    overflow: "hidden",
  },
  miniBar: {
    height: "100%",
    borderRadius: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 20,
  },
  dateOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginBottom: 8,
  },
  dateOptionText: {
    fontSize: 16,
  },
  closeButton: {
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 10,
    marginTop: 8,
  },
  dayStats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    marginBottom: 20,
  },
  dayStat: {
    width: "45%",
    padding: 12,
  },
  dayStatValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  dayStatLabel: {
    fontSize: 12,
    marginTop: 4,
  },
});

export default SalesAnalytics;
