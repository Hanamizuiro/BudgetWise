import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SearchResult } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

interface SuggestionItemProps {
  result: SearchResult;
  onPress: (result: SearchResult) => void;
  isFirst?: boolean;
}

export default function SuggestionItem({
  result,
  onPress,
  isFirst = false,
}: SuggestionItemProps) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isCompactScreen = width <= 360;

  const isRestaurant = result.type === "restaurant";
  const isMenuItem = result.type === "menu_item";
  const isServiceItem = result.type === "service_item";

  const item = isRestaurant
    ? result.restaurant
    : isMenuItem
      ? result.menuItem
      : result.serviceItem;
  const menuPriceLabel =
    isMenuItem && result.menuItem
      ? result.menuItem.price > 0
        ? `₱${result.menuItem.price}`
        : "See variants"
      : null;

  if (!item) return null;

  return (
    <SimplePressable
      style={[
        styles.container,
        isCompactScreen && styles.containerCompact,
        {
          borderBottomColor: theme.colors.border,
          backgroundColor: isFirst
            ? theme.colors.primary + "08"
            : "transparent",
        },
      ]}
      onPress={() => onPress(result)}
    >
      <View
        style={[
          styles.icon,
          {
            backgroundColor: isRestaurant
              ? theme.colors.primary + "15"
              : isMenuItem
                ? theme.colors.accent + "15"
                : theme.colors.info + "15",
          },
        ]}
      >
        <Ionicons
          name={
            isRestaurant
              ? "storefront"
              : isMenuItem
                ? "fast-food"
                : "cube-outline"
          }
          size={18}
          color={
            isRestaurant
              ? theme.colors.primary
              : isMenuItem
                ? theme.colors.accent
                : theme.colors.info
          }
        />
      </View>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text
            style={[styles.name, { color: theme.colors.text }]}
            numberOfLines={isCompactScreen ? 2 : 1}
          >
            {item.name}
          </Text>
        </View>
        {isMenuItem && result.menuItem ? (
          <Text
            style={[
              styles.restaurantName,
              isCompactScreen && styles.restaurantNameCompact,
              { color: theme.colors.textSecondary },
            ]}
            numberOfLines={isCompactScreen ? 2 : 1}
          >
            at {result.menuItem.restaurantName}
          </Text>
        ) : null}
        {isServiceItem && result.serviceItem ? (
          <Text
            style={[
              styles.restaurantName,
              isCompactScreen && styles.restaurantNameCompact,
              { color: theme.colors.textSecondary },
            ]}
            numberOfLines={isCompactScreen ? 2 : 1}
          >
            at {result.serviceItem.spotName}
          </Text>
        ) : null}
        <View style={[styles.meta, isCompactScreen && styles.metaCompact]}>
          {isMenuItem && result.menuItem ? (
            <Text style={[styles.price, { color: theme.colors.primary }]}>
              {menuPriceLabel}
            </Text>
          ) : null}
          {isServiceItem &&
            result.serviceItem &&
            result.serviceItem.price !== null ? (
              <Text style={[styles.price, { color: theme.colors.primary }]}>
                ₱{result.serviceItem.price}
              </Text>
            ) : null}
          {isMenuItem && result.menuItem?.calories ? (
            <Text
              style={[styles.calorie, { color: theme.colors.textSecondary }]}
            >
              {result.menuItem.calories} cal
            </Text>
          ) : null}
          {isServiceItem && result.serviceItem?.category ? (
            <Text
              style={[styles.calorie, { color: theme.colors.textSecondary }]}
            >
              {result.serviceItem.category}
            </Text>
          ) : null}
          {isRestaurant &&
            result.restaurant?.price_range_text &&
            !("service_category" in result.restaurant) ? (
              <Text
                style={[styles.priceRange, { color: theme.colors.textSecondary }]}
              >
                {result.restaurant.price_range_text}
              </Text>
            ) : null}
          {result.distanceText ? (
            <View style={styles.distanceContainer}>
              <Ionicons
                name="location"
                size={12}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[styles.distance, { color: theme.colors.textSecondary }]}
              >
                {result.distanceText}
              </Text>
            </View>
          ) : null}
        </View>
        {item.matchReason ? (
          <Text
            style={[styles.matchReason, { color: theme.colors.textTertiary }]}
            numberOfLines={1}
          >
            {item.matchReason}
          </Text>
        ) : null}
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={theme.colors.textSecondary}
      />
    </SimplePressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    gap: 12,
    minHeight: 84,
  },
  containerCompact: {
    paddingVertical: 10,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    gap: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  restaurantName: {
    fontSize: 12,
    marginTop: -1,
  },
  restaurantNameCompact: {
    marginTop: 2,
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 1,
    flexWrap: "wrap",
  },
  metaCompact: {
    gap: 8,
  },
  price: {
    fontSize: 14,
    fontWeight: "700",
  },
  calorie: {
    fontSize: 12,
  },
  priceRange: {
    fontSize: 12,
  },
  distanceContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  distance: {
    fontSize: 11,
  },
  matchReason: {
    fontSize: 11,
    marginTop: 2,
    fontStyle: "italic",
    opacity: 0.8,
  },
});
