/**
 * PriceSparkline Component
 *
 * A minimal inline chart showing price history trend for menu items.
 * Shows up/down trend and price change percentage.
 */

import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  getMenuItemPriceHistory,
  PriceHistoryRecord,
} from "@/services/priceHistoryService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

interface PriceSparklineProps {
  /** Menu item ID to fetch price history for */
  menuItemId: string;
  /** Current price of the item */
  currentPrice: number;
  /** Base price of the item (fallback for calculation) */
  basePrice?: number;
  /** Width of the sparkline chart */
  width?: number;
  /** Height of the sparkline chart */
  height?: number;
  /** Callback when user taps for more details */
  onPress?: () => void;
  period?: "24h" | "7d" | "30d" | "all";
  showTrendText?: boolean;
  showTrendIcon?: boolean;
}

/**
 * Generate SVG path data for sparkline
 */
function generateSparklinePath(
  prices: number[],
  width: number,
  height: number,
): string {
  if (prices.length < 2) return "";

  const padding = 4;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const priceRange = maxPrice - minPrice || 1;

  const points = prices.map((price, index) => {
    const x = padding + (index / (prices.length - 1)) * chartWidth;
    const y =
      padding + chartHeight - ((price - minPrice) / priceRange) * chartHeight;
    return { x, y };
  });

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    path += ` L ${points[i].x} ${points[i].y}`;
  }

  return path;
}

/**
 * PriceSparkline Component
 */
const PriceSparkline: React.FC<PriceSparklineProps> = ({
  menuItemId,
  currentPrice,
  basePrice: initialBasePrice,
  width = 60,
  height = 24,
  onPress,
  showTrendText = true,
  showTrendIcon = true,
}) => {
  const { theme } = useTheme();
  const [priceHistory, setPriceHistory] = useState<PriceHistoryRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadHistory = async () => {
      try {
        const history = await getMenuItemPriceHistory(menuItemId);
        if (active) {
          setPriceHistory(history.slice(0, 10)); // Last 10 changes
        }
      } catch (error) {
        logger.error("[PriceSparkline] Error loading price history:", error);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadHistory();
    return () => {
      active = false;
    };
  }, [menuItemId]);

  // Build price array (oldest to newest, ending with current price)
  const prices = [
    ...priceHistory
      .slice()
      .reverse()
      .map((h) => h.new_price),
  ];
  const hasPriceHistory = priceHistory.length > 0;

  // Calculate overall trend
  const oldestRecord = priceHistory[priceHistory.length - 1]; // Assuming history is Newest -> Oldest
  const baselinePrice = oldestRecord
    ? oldestRecord.old_price
    : (initialBasePrice ?? currentPrice);

  const totalChange = currentPrice - baselinePrice;
  const changePercent =
    baselinePrice > 0
      ? ((currentPrice - baselinePrice) / baselinePrice) * 100
      : 0;

  // Avoid flashing a placeholder trend before history loads.
  if (isLoading) {
    return null;
  }

  // Only show sparkline/trend when the item actually has price history.
  if (!hasPriceHistory && changePercent === 0) {
    return null;
  }

  const isUp = totalChange > 0;
  const isDown = totalChange < 0;
  const trendColor = isDown
    ? theme.colors.success // Green for price drop (good for buyer)
    : isUp
      ? theme.colors.error // Red for price increase
      : theme.colors.textSecondary;

  const sparklinePath = generateSparklinePath(prices, width, height);

  const Container = onPress ? SimplePressable : View;

  return (
    <Container
      style={styles.container}
      onPress={onPress}
      accessibilityLabel={`Price ${isDown ? "decreased" : isUp ? "increased" : "unchanged"} by ${Math.abs(changePercent).toFixed(1)}%`}
      accessibilityRole="button"
    >
      {/* Sparkline Chart */}
      <View style={styles.chartContainer}>
        <Svg width={width} height={height}>
          <Path
            d={sparklinePath}
            stroke={trendColor}
            strokeWidth={1.5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Current price dot */}
          {prices.length > 0 && (
            <Circle
              cx={width - 4}
              cy={
                4 +
                (height - 8) -
                ((currentPrice - Math.min(...prices)) /
                  (Math.max(...prices) - Math.min(...prices) || 1)) *
                  (height - 8)
              }
              r={2.5}
              fill={trendColor}
            />
          )}
        </Svg>
      </View>

      {(showTrendIcon || showTrendText) && (
        <View style={styles.trendContainer}>
          {showTrendIcon && (isUp || isDown) && (
            <Ionicons
              name={isDown ? "trending-down" : "trending-up"}
              size={12}
              color={trendColor}
            />
          )}
          {showTrendText && (
            <Text style={[styles.changeText, { color: trendColor }]}>
              {isDown ? "" : isUp ? "+" : ""}
              {changePercent.toFixed(0)}%
            </Text>
          )}
        </View>
      )}
    </Container>
  );
};

/**
 * Compact price change badge (for list views)
 */
export const PriceChangeBadge: React.FC<{
  oldPrice: number;
  newPrice: number;
  size?: "small" | "medium";
}> = ({ oldPrice, newPrice, size = "small" }) => {
  const { theme } = useTheme();

  if (oldPrice === newPrice) return null;

  const change = newPrice - oldPrice;
  const changePercent = oldPrice > 0 ? (change / oldPrice) * 100 : 0;
  const isDown = change < 0;

  const fontSize = size === "small" ? 10 : 12;
  const iconSize = size === "small" ? 10 : 14;
  const padding = size === "small" ? 4 : 6;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: isDown
            ? `${theme.colors.success}15`
            : `${theme.colors.error}15`,
          paddingHorizontal: padding,
          paddingVertical: padding / 2,
        },
      ]}
    >
      <Ionicons
        name={isDown ? "arrow-down" : "arrow-up"}
        size={iconSize}
        color={isDown ? theme.colors.success : theme.colors.error}
      />
      <Text
        style={[
          styles.badgeText,
          {
            fontSize,
            color: isDown ? theme.colors.success : theme.colors.error,
          },
        ]}
      >
        {Math.abs(changePercent).toFixed(0)}%
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  chartContainer: {
    overflow: "hidden",
  },
  trendContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  changeText: {
    fontSize: 10,
    fontWeight: "600",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 4,
    gap: 2,
  },
  badgeText: {
    fontWeight: "600",
  },
});

export default PriceSparkline;
