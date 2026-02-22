/**
 * Analytics Charts Component
 *
 * Displays analytics data in visual charts for owner dashboard
 */

import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import {
    AnalyticsSummary,
    DailyAnalytics,
    getAnalyticsSummary,
    getDailyAnalytics,
    getTrafficSources,
    TrafficSource,
} from "@/services/analyticsService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Dimensions,
    StyleSheet,
    Text,
    View,
} from "react-native";

const SCREEN_WIDTH = Dimensions.get("window").width;
const CHART_WIDTH = SCREEN_WIDTH - 80;
const CHART_HEIGHT = 120;

interface AnalyticsChartsProps {
  spotId: string;
  onRefresh?: () => void;
}

type TimeRange = "7d" | "30d" | "90d";

const TIME_RANGES: { value: TimeRange; label: string; days: number }[] = [
  { value: "7d", label: "7 Days", days: 7 },
  { value: "30d", label: "30 Days", days: 30 },
  { value: "90d", label: "90 Days", days: 90 },
];

function AnalyticsCharts({ spotId, onRefresh: _onRefresh }: AnalyticsChartsProps) {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>("30d");
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [dailyData, setDailyData] = useState<DailyAnalytics[]>([]);
  const [trafficSources, setTrafficSources] = useState<TrafficSource[]>([]);
  void _onRefresh;

  const realtimeSubscriptions = useMemo(
    () =>
      spotId
        ? [
            {
              table: "spot_analytics",
              channelName: "spot_analytics_changes",
              filter: `spot_id=eq.${spotId}`,
            },
            {
              table: "favorites",
              channelName: "favorites_changes",
              filter: `dining_spot_id=eq.${spotId}`,
            },
            {
              table: "reviews",
              channelName: "reviews_changes",
              filter: `dining_spot_id=eq.${spotId}`,
            },
          ]
        : [],
    [spotId],
  );

  const loadAnalytics = useCallback(async () => {
    if (!spotId) return;
    setLoading(true);

    try {
      const days = TIME_RANGES.find((t) => t.value === timeRange)?.days || 30;

      const [summaryData, daily, sources] = await Promise.all([
        getAnalyticsSummary(spotId, days),
        getDailyAnalytics(spotId, days),
        getTrafficSources(spotId, days),
      ]);

      setSummary(summaryData);
      setDailyData(daily);
      setTrafficSources(sources);
    } catch (error) {
      logger.error("[AnalyticsCharts] Error loading analytics:", error);
    } finally {
      setLoading(false);
    }
  }, [spotId, timeRange]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useRealtimeRefresh({
    tables: [],
    subscriptions: realtimeSubscriptions,
    onRefresh: loadAnalytics,
    enabled: realtimeSubscriptions.length > 0,
    debounceMs: 350,
  });

  const renderTrendIndicator = (trend: number) => {
    if (trend === 0) return null;

    const isPositive = trend > 0;
    return (
      <View
        style={[
          styles.trendBadge,
          {
            backgroundColor: isPositive
              ? theme.colors.successBackground
              : theme.colors.errorBackground,
          },
        ]}
      >
        <Ionicons
          name={isPositive ? "trending-up" : "trending-down"}
          size={12}
          color={isPositive ? theme.colors.success : theme.colors.error}
        />
        <Text
          style={[
            styles.trendText,
            { color: isPositive ? theme.colors.success : theme.colors.error },
          ]}
        >
          {Math.abs(trend)}%
        </Text>
      </View>
    );
  };

  const renderMiniChart = () => {
    if (dailyData.length === 0) return null;

    const maxViews = Math.max(...dailyData.map((d) => d.views), 1);
    const barWidth = Math.max(2, (CHART_WIDTH - 20) / dailyData.length - 2);

    return (
      <View style={styles.chartContainer}>
        <Text style={[styles.chartTitle, { color: theme.colors.text }]}>
          Views Over Time
        </Text>
        <View style={[styles.chart, { height: CHART_HEIGHT }]}>
          <View style={styles.barsContainer}>
            {dailyData.map((day, index) => {
              const height = (day.views / maxViews) * (CHART_HEIGHT - 20);
              return (
                <View
                  key={day.date}
                  style={[
                    styles.bar,
                    {
                      width: barWidth,
                      height: Math.max(2, height),
                      backgroundColor: theme.colors.primary,
                      opacity: 0.3 + (index / dailyData.length) * 0.7,
                    },
                  ]}
                />
              );
            })}
          </View>
          <View style={styles.chartLabels}>
            <Text
              style={[styles.chartLabel, { color: theme.colors.textSecondary }]}
            >
              {formatDate(dailyData[0]?.date)}
            </Text>
            <Text
              style={[styles.chartLabel, { color: theme.colors.textSecondary }]}
            >
              {formatDate(dailyData[dailyData.length - 1]?.date)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderTrafficSources = () => {
    if (trafficSources.length === 0) return null;

    const COLORS = [
      theme.semantic.chart.primary,
      theme.semantic.chart.secondary,
      theme.semantic.chart.tertiary,
      theme.semantic.chart.quaternary,
    ];

    return (
      <View style={styles.sourcesContainer}>
        <Text style={[styles.chartTitle, { color: theme.colors.text }]}>
          Traffic Sources
        </Text>
        <View style={styles.sourcesBar}>
          {trafficSources.map((source, index) => (
            <View
              key={source.source}
              style={[
                styles.sourceSegment,
                {
                  flex: source.percentage,
                  backgroundColor: COLORS[index % COLORS.length],
                },
              ]}
            />
          ))}
        </View>
        <View style={styles.sourcesLegend}>
          {trafficSources.map((source, index) => (
            <View key={source.source} style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: COLORS[index % COLORS.length] },
                ]}
              />
              <Text
                style={[
                  styles.legendText,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {source.source}: {source.count} ({source.percentage.toFixed(0)}
                %)
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.surface }]}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text
            style={[styles.loadingText, { color: theme.colors.textSecondary }]}
          >
            Loading analytics...
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.colors.text }]}>
          Analytics
        </Text>
        <View style={styles.timeRangeSelector}>
          {TIME_RANGES.map((range) => (
            <SimplePressable
              key={range.value}
              style={[
                styles.timeRangeButton,
                timeRange === range.value && {
                  backgroundColor: theme.colors.primary + "20",
                },
              ]}
              onPress={() => setTimeRange(range.value)}
            >
              <Text
                style={[
                  styles.timeRangeText,
                  {
                    color:
                      timeRange === range.value
                        ? theme.colors.primary
                        : theme.colors.textSecondary,
                  },
                ]}
              >
                {range.label}
              </Text>
            </SimplePressable>
          ))}
        </View>
      </View>

      {/* Summary Stats */}
      <View style={styles.statsGrid}>
        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.statHeader}>
            <Ionicons
              name="eye-outline"
              size={18}
              color={theme.colors.primary}
            />
            {renderTrendIndicator(summary?.viewTrend || 0)}
          </View>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {summary?.totalViews.toLocaleString() || "0"}
          </Text>
          <Text
            style={[styles.statLabel, { color: theme.colors.textSecondary }]}
          >
            Total Views
          </Text>
        </View>

        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.statHeader}>
            <Ionicons
              name="heart-outline"
              size={18}
              color={theme.colors.error}
            />
            {renderTrendIndicator(summary?.favoriteTrend || 0)}
          </View>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {summary?.totalFavorites.toLocaleString() || "0"}
          </Text>
          <Text
            style={[styles.statLabel, { color: theme.colors.textSecondary }]}
          >
            Net Favorites
          </Text>
        </View>

        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.statHeader}>
            <Ionicons
              name="chatbubble-outline"
              size={18}
              color={theme.colors.warning}
            />
            {renderTrendIndicator(summary?.reviewTrend || 0)}
          </View>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {summary?.totalReviews.toLocaleString() || "0"}
          </Text>
          <Text
            style={[styles.statLabel, { color: theme.colors.textSecondary }]}
          >
            New Reviews
          </Text>
        </View>
      </View>

      {/* Mini Chart */}
      {renderMiniChart()}

      {/* Traffic Sources */}
      {renderTrafficSources()}
    </View>
  );
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  loadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  timeRangeSelector: {
    flexDirection: "row",
    gap: 4,
  },
  timeRangeButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  timeRangeText: {
    fontSize: 12,
    fontWeight: "500",
  },
  statsGrid: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
  },
  statHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  statValue: {
    fontSize: 24,
    fontWeight: "700",
  },
  statLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  trendBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 2,
  },
  trendText: {
    fontSize: 10,
    fontWeight: "600",
  },
  chartContainer: {
    marginBottom: 16,
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 12,
  },
  chart: {
    justifyContent: "flex-end",
  },
  barsContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    height: "100%",
  },
  bar: {
    borderRadius: 2,
  },
  chartLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    marginTop: 8,
  },
  chartLabel: {
    fontSize: 10,
  },
  sourcesContainer: {
    marginTop: 4,
  },
  sourcesBar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  sourceSegment: {
    height: "100%",
  },
  sourcesLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 12,
    gap: 12,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
  },
});

export default memo(AnalyticsCharts);

