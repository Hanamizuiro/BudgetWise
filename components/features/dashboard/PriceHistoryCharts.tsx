import { useTheme } from "@/contexts/ThemeContext";
import { PriceHistoryRecord } from "@/services/priceHistoryService";
import { Ionicons } from "@expo/vector-icons";
import { Circle } from "@shopify/react-native-skia";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Bar, CartesianChart, Line } from "victory-native";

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

  return (
    <View style={styles.container}>
      {/* Chart Type Toggle */}
      <View style={styles.toggleContainer}>
        <TouchableOpacity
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
        </TouchableOpacity>
        <TouchableOpacity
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
        </TouchableOpacity>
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
              <TouchableOpacity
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
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Chart */}
      <View
        style={[
          styles.chartContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        {chartType === "line" && lineChartData.length > 0 ? (
          <CartesianChart
            data={lineChartData}
            xKey="x"
            yKeys={["price"]}
            domainPadding={{ left: 20, right: 20, top: 20, bottom: 10 }}
            axisOptions={{
              font: null,
              tickCount: { x: Math.min(lineChartData.length, 5), y: 5 },
              formatXLabel: (value) => {
                const point = lineChartData[Math.round(value)];
                return point?.date || "";
              },
              formatYLabel: (value) => `₱${value.toFixed(0)}`,
              labelColor: theme.colors.textSecondary,
              lineColor: theme.colors.border,
            }}
          >
            {({ points }) => (
              <>
                <Line
                  points={points.price}
                  color={
                    chartColors[
                      items.indexOf(selectedItem || items[0]) %
                        chartColors.length
                    ]
                  }
                  strokeWidth={3}
                  curveType="natural"
                  animate={{ type: "spring" }}
                />
                {points.price.map((point, index) => {
                  if (point.y === undefined || point.y === null) return null;
                  return (
                    <Circle
                      key={index}
                      cx={point.x}
                      cy={point.y}
                      r={5}
                      color={
                        chartColors[
                          items.indexOf(selectedItem || items[0]) %
                            chartColors.length
                        ]
                      }
                    />
                  );
                })}
              </>
            )}
          </CartesianChart>
        ) : chartType === "bar" && barChartData.length > 0 ? (
          <CartesianChart
            data={barChartData}
            xKey="x"
            yKeys={["change"]}
            domainPadding={{ left: 30, right: 30, top: 20, bottom: 10 }}
            axisOptions={{
              font: null,
              tickCount: { x: Math.min(barChartData.length, 6), y: 5 },
              formatXLabel: (value) => {
                const item = barChartData[Math.round(value)];
                return item?.label || "";
              },
              formatYLabel: (value) => `₱${value.toFixed(0)}`,
              labelColor: theme.colors.textSecondary,
              lineColor: theme.colors.border,
            }}
          >
            {({ points, chartBounds }) => (
              <>
                {points.change.map((point, index) => {
                  const item = barChartData[index];
                  const barColor = item?.isPositive ? "#EF4444" : "#10B981";
                  const barWidth = 24;

                  return (
                    <Bar
                      key={index}
                      points={[point]}
                      chartBounds={chartBounds}
                      color={barColor}
                      barWidth={barWidth}
                      roundedCorners={{ topLeft: 4, topRight: 4 }}
                      animate={{ type: "spring" }}
                    />
                  );
                })}
              </>
            )}
          </CartesianChart>
        ) : (
          <View style={styles.noDataContainer}>
            <Text
              style={[styles.noDataText, { color: theme.colors.textSecondary }]}
            >
              Select an item to view price trends
            </Text>
          </View>
        )}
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
  chartContainer: {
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
