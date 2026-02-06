import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { PriceHistoryRecord } from "@/services/priceHistoryService";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface PriceHistoryChartsProps {
  priceHistory: PriceHistoryRecord[];
}

type ChartType = "line" | "bar";

export default function PriceHistoryCharts({
  priceHistory,
}: PriceHistoryChartsProps) {
  const { theme } = useTheme();
  const [chartType, setChartType] = useState<ChartType>("line");
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  // Process data for charts
  const chartData = useMemo(() => {
    // Group by item name
    const itemChanges: Record<
      string,
      {
        name: string;
        changes: PriceHistoryRecord[];
        oldestPrice: number;
        newestPrice: number;
      }
    > = {};

    priceHistory.forEach((record) => {
      if (!itemChanges[record.menu_item_name]) {
        itemChanges[record.menu_item_name] = {
          name: record.menu_item_name,
          changes: [],
          oldestPrice: record.old_price,
          newestPrice: record.new_price,
        };
      }
      itemChanges[record.menu_item_name].changes.push(record);
    });

    // Sort changes by date for each item
    Object.values(itemChanges).forEach((item) => {
      item.changes.sort(
        (a, b) =>
          new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime()
      );
      if (item.changes.length > 0) {
        item.oldestPrice = item.changes[0].old_price;
        item.newestPrice = item.changes[item.changes.length - 1].new_price;
      }
    });

    return itemChanges;
  }, [priceHistory]);

  // Get list of unique items
  const items = useMemo(() => Object.keys(chartData), [chartData]);

  // Data for bar chart (net changes)
  const barChartData = useMemo(() => {
    return Object.values(chartData).map((item, index) => ({
      x: index,
      label:
        item.name.length > 10 ? item.name.substring(0, 10) + "..." : item.name,
      change: item.newestPrice - item.oldestPrice,
      isPositive: item.newestPrice >= item.oldestPrice,
    }));
  }, [chartData]);

  // Data for line chart (price over time for selected item or all)
  const lineChartData = useMemo(() => {
    const targetItem = selectedItem || items[0];
    if (!targetItem || !chartData[targetItem]) return [];

    const item = chartData[targetItem];
    const points: { x: number; price: number; date: string }[] = [];

    // Add starting point
    if (item.changes.length > 0) {
      points.push({
        x: 0,
        price: item.changes[0].old_price,
        date: new Date(item.changes[0].changed_at).toLocaleDateString(),
      });
    }

    // Add all change points
    item.changes.forEach((change, idx) => {
      points.push({
        x: idx + 1,
        price: change.new_price,
        date: new Date(change.changed_at).toLocaleDateString(),
      });
    });

    return points;
  }, [chartData, selectedItem, items]);

  // Colors for chart
  const chartColors = [
    "#4F46E5",
    "#10B981",
    "#F59E0B",
    "#EF4444",
    "#8B5CF6",
    "#EC4899",
    "#06B6D4",
    "#84CC16",
  ];

  if (priceHistory.length === 0) {
    return null;
  }

  // Simple Line Chart Component
  const SimplePriceLineChart: React.FC<{
    data: { x: number; price: number; date: string }[];
    color: string;
    theme: any;
  }> = ({ data, color, theme: t }) => {
    const maxPrice = Math.max(...data.map((d) => d.price), 1);
    const minPrice = Math.min(...data.map((d) => d.price), 0);
    const range = maxPrice - minPrice || 1;
    const chartHeight = 160;

    // Y-axis labels
    const yLabels = useMemo(() => {
      const labels: string[] = [];
      for (let i = 4; i >= 0; i--) {
        const value = minPrice + (range / 4) * i;
        labels.push(`₱${Math.round(value)}`);
      }
      return labels;
    }, [minPrice, range]);

    return (
      <View style={simpleChartStyles.container}>
        <View style={simpleChartStyles.yAxis}>
          {yLabels.map((label, idx) => (
            <Text
              key={idx}
              style={[
                simpleChartStyles.yLabel,
                { color: t.colors.textSecondary },
              ]}
            >
              {label}
            </Text>
          ))}
        </View>
        <View style={simpleChartStyles.chartArea}>
          {/* Grid lines */}
          <View style={simpleChartStyles.gridContainer}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View
                key={i}
                style={[
                  simpleChartStyles.gridLine,
                  { borderBottomColor: t.colors.border + "40" },
                ]}
              />
            ))}
          </View>
          {/* Data points with lines */}
          <View style={simpleChartStyles.pointsContainer}>
            {data.map((point, idx) => {
              const y =
                chartHeight - ((point.price - minPrice) / range) * chartHeight;
              return (
                <View
                  key={idx}
                  style={[simpleChartStyles.pointWrapper, { flex: 1 }]}
                >
                  <View
                    style={{
                      height: chartHeight,
                      justifyContent: "flex-start",
                    }}
                  >
                    <View
                      style={[
                        simpleChartStyles.point,
                        {
                          backgroundColor: color,
                          marginTop: Math.max(0, y - 5),
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      simpleChartStyles.xLabel,
                      { color: t.colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {point.date}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    );
  };

  // Simple Bar Chart Component - shows price change amounts (all positive)
  const SimplePriceBarChart: React.FC<{
    data: { x: number; label: string; change: number; isPositive: boolean }[];
    theme: any;
  }> = ({ data, theme: t }) => {
    const maxChange = Math.max(...data.map((d) => Math.abs(d.change)), 1);
    const chartHeight = 160;

    // Y-axis labels (all positive values)
    const yLabels = useMemo(() => {
      const labels: string[] = [];
      for (let i = 4; i >= 0; i--) {
        const value = (maxChange / 4) * i;
        labels.push(`₱${Math.round(value)}`);
      }
      return labels;
    }, [maxChange]);

    return (
      <View style={simpleChartStyles.container}>
        <View style={simpleChartStyles.yAxis}>
          {yLabels.map((label, idx) => (
            <Text
              key={idx}
              style={[
                simpleChartStyles.yLabel,
                { color: t.colors.textSecondary },
              ]}
            >
              {label}
            </Text>
          ))}
        </View>
        <View style={simpleChartStyles.chartArea}>
          {/* Grid lines */}
          <View style={simpleChartStyles.gridContainer}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View
                key={i}
                style={[
                  simpleChartStyles.gridLine,
                  { borderBottomColor: t.colors.border + "40" },
                ]}
              />
            ))}
          </View>
          {/* Bars */}
          <View style={simpleChartStyles.barsRow}>
            {data.map((item, idx) => {
              const barHeight =
                (Math.abs(item.change) / maxChange) * chartHeight;
              const barColor = item.isPositive ? "#EF4444" : "#10B981";
              return (
                <View key={idx} style={simpleChartStyles.barColumn}>
                  <View style={{ flex: 1, justifyContent: "flex-end" }}>
                    <View
                      style={[
                        simpleChartStyles.barUp,
                        {
                          height: Math.max(barHeight, 4),
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      simpleChartStyles.xLabel,
                      { color: t.colors.textSecondary },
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

  return (
    <View style={styles.container}>
      {/* Chart Type Toggle */}
      <View style={styles.toggleContainer}>
        <SimplePressable
          style={[
            styles.toggleButton,
            chartType === "line" && { backgroundColor: theme.colors.primary },
          ]}
          onPress={() => setChartType("line")}
        >
          <Ionicons
            name="trending-up"
            size={18}
            color={chartType === "line" ? "#fff" : theme.colors.text}
          />
          <Text
            style={[
              styles.toggleText,
              { color: chartType === "line" ? "#fff" : theme.colors.text },
            ]}
          >
            Trend
          </Text>
        </SimplePressable>
        <SimplePressable
          style={[
            styles.toggleButton,
            chartType === "bar" && { backgroundColor: theme.colors.primary },
          ]}
          onPress={() => setChartType("bar")}
        >
          <Ionicons
            name="bar-chart"
            size={18}
            color={chartType === "bar" ? "#fff" : theme.colors.text}
          />
          <Text
            style={[
              styles.toggleText,
              { color: chartType === "bar" ? "#fff" : theme.colors.text },
            ]}
          >
            Changes
          </Text>
        </SimplePressable>
      </View>

      {/* Item Selector for Line Chart */}
      {chartType === "line" && items.length > 1 && (
        <View style={styles.itemSelector}>
          <Text
            style={[
              styles.selectorLabel,
              { color: theme.colors.textSecondary },
            ]}
          >
            Select Item:
          </Text>
          <View style={styles.itemChips}>
            {items.slice(0, 5).map((item, idx) => (
              <SimplePressable
                key={item}
                style={[
                  styles.itemChip,
                  {
                    backgroundColor:
                      (selectedItem || items[0]) === item
                        ? chartColors[idx % chartColors.length]
                        : theme.colors.background,
                    borderColor: chartColors[idx % chartColors.length],
                  },
                ]}
                onPress={() => setSelectedItem(item)}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color:
                        (selectedItem || items[0]) === item
                          ? "#fff"
                          : theme.colors.text,
                    },
                  ]}
                >
                  {item.length > 12 ? item.substring(0, 12) + "..." : item}
                </Text>
              </SimplePressable>
            ))}
          </View>
        </View>
      )}

      {/* Chart */}
      <View style={styles.chartWrapper}>
        {/* Y-Axis Label */}
        <Text
          style={[styles.yAxisLabel, { color: theme.colors.textSecondary }]}
        >
          {chartType === "line" ? "Price (₱)" : "Change (₱)"}
        </Text>

        <View
          style={[
            styles.chartContainer,
            { backgroundColor: theme.colors.background },
          ]}
        >
          {chartType === "line" && lineChartData.length > 0 ? (
            <SimplePriceLineChart
              data={lineChartData}
              color={
                chartColors[
                  items.indexOf(selectedItem || items[0]) % chartColors.length
                ]
              }
              theme={theme}
            />
          ) : chartType === "bar" && barChartData.length > 0 ? (
            <SimplePriceBarChart data={barChartData} theme={theme} />
          ) : (
            <View style={styles.noDataContainer}>
              <Text
                style={[
                  styles.noDataText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Select an item to view price trends
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Legend/Summary */}
      <View
        style={[
          styles.summaryContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Ionicons name="trending-up" size={16} color="#EF4444" />
            <Text style={[styles.summaryText, { color: theme.colors.text }]}>
              {barChartData.filter((d) => d.isPositive && d.change > 0).length}{" "}
              Increases
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Ionicons name="trending-down" size={16} color="#10B981" />
            <Text style={[styles.summaryText, { color: theme.colors.text }]}>
              {barChartData.filter((d) => !d.isPositive && d.change < 0).length}{" "}
              Decreases
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  toggleContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
  },
  toggleButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "transparent",
  },
  toggleText: {
    fontSize: 14,
    fontWeight: "600",
  },
  itemSelector: {
    marginBottom: 12,
  },
  selectorLabel: {
    fontSize: 12,
    marginBottom: 8,
  },
  itemChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  itemChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "500",
  },
  chartWrapper: {
    flexDirection: "row",
    alignItems: "center",
  },
  yAxisLabel: {
    fontSize: 10,
    fontWeight: "600",
    transform: [{ rotate: "-90deg" }],
    width: 60,
    textAlign: "center",
    marginLeft: -20,
  },
  xAxisLabel: {
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 4,
  },
  chartContainer: {
    flex: 1,
    height: 220,
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
  },
  noDataContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  noDataText: {
    fontSize: 14,
  },
  summaryContainer: {
    borderRadius: 8,
    padding: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  summaryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryText: {
    fontSize: 13,
    fontWeight: "500",
  },
});

// Styles for simple charts
const simpleChartStyles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: "row",
  },
  yAxis: {
    width: 40,
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingRight: 6,
    paddingBottom: 20,
  },
  yLabel: {
    fontSize: 9,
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
    bottom: 20,
    justifyContent: "space-between",
  },
  gridLine: {
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
  pointsContainer: {
    flex: 1,
    flexDirection: "row",
    paddingBottom: 20,
  },
  pointWrapper: {
    alignItems: "center",
  },
  point: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  xLabel: {
    fontSize: 8,
    marginTop: 4,
    textAlign: "center",
  },
  zeroLine: {
    position: "absolute",
    top: "50%",
    left: 0,
    right: 0,
    borderBottomWidth: 1,
  },
  barsRow: {
    flex: 1,
    flexDirection: "row",
    paddingBottom: 20,
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
  },
  barUp: {
    width: 16,
    borderRadius: 3,
  },
  barDown: {
    width: 16,
    borderRadius: 3,
  },
});

