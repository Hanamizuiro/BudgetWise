/**
 * RestaurantCard Component
 *
 * Memoized restaurant card for performance optimization in lists.
 * Prevents unnecessary re-renders when parent components update.
 *
 * Supports multiple variants:
 * - default: Standard vertical card with image on top
 * - compact: Smaller card for horizontal lists
 * - favorite: Card with heart overlay for favorites screen
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DiningSpot, formatPriceRange } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { restaurantCardLabel } from "@/utils/accessibility";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";

type CardVariant = "default" | "compact" | "favorite";

interface RestaurantCardProps {
  restaurant: DiningSpot;
  onPress: (restaurant: DiningSpot) => void;
  showDistance?: boolean;
  distance?: string;
  variant?: CardVariant;
  /** For favorite variant - callback when heart is pressed */
  onFavoritePress?: (restaurantId: string) => void;
  /** Whether this restaurant is favorited (for favorite variant) */
  isFavorite?: boolean;
}

/**
 * Restaurant card component - memoized to prevent re-renders
 */
const RestaurantCard = memo<RestaurantCardProps>(
  ({
    restaurant,
    onPress,
    showDistance = false,
    distance,
    variant = "default",
    onFavoritePress,
    isFavorite = true,
  }) => {
    const { theme } = useTheme();

    const handlePress = useCallback(() => {
      onPress(restaurant);
    }, [onPress, restaurant]);

    const handleFavoritePress = useCallback(() => {
      onFavoritePress?.(restaurant.id);
    }, [onFavoritePress, restaurant.id]);

    // Parse categories
    const categories = restaurant.food_category
      ? restaurant.food_category
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
      : [];
    const firstCategory = categories[0];
    const extraCount = categories.length - 1;

    const priceText = formatPriceRange(restaurant);

    const accessibilityText = restaurantCardLabel(
      restaurant.name || "Restaurant",
      restaurant.average_rating ?? undefined,
      priceText,
      distance,
    );

    return (
      <SimplePressable
        style={[styles.card, { backgroundColor: theme.colors.surface }]}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityText}
      >
        <View style={styles.imageContainer}>
          <OptimizedImage
            source={
              isValidImageUrl(restaurant.image_url)
                ? restaurant.image_url!
                : require("@/assets/images/logo-bg.png")
            }
            style={[
              styles.image,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
            contentFit="cover"
            fallbackIcon="restaurant-outline"
            recyclingKey={restaurant.id}
            priority="normal"
          />

          {/* Favorite heart overlay */}
          {variant === "favorite" && onFavoritePress ? (
            <SimplePressable
              style={[
                styles.favoriteOverlay,
                { backgroundColor: theme.colors.surface },
              ]}
              onPress={handleFavoritePress}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${restaurant.name} from favorites`}
            >
              <Ionicons
                name={isFavorite ? "heart" : "heart-outline"}
                size={20}
                color={theme.colors.error}
              />
            </SimplePressable>
          ) : null}

          {firstCategory ? (
            <View
              style={[
                styles.categoryBadge,
                { backgroundColor: theme.colors.overlay },
              ]}
            >
              <Text
                style={[
                  styles.categoryText,
                  { color: theme.colors.textInverse },
                ]}
              >
                {firstCategory}
                {extraCount > 0 ? ` +${extraCount}` : ""}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.info}>
          <Text
            style={[styles.name, { color: theme.colors.text }]}
            numberOfLines={2}
          >
            {restaurant.name || "Unknown"}
          </Text>

          {restaurant.address ? (
            <View style={styles.detailRow}>
              <Ionicons
                name="location-outline"
                size={14}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.detailText,
                  { color: theme.colors.textSecondary },
                ]}
                numberOfLines={1}
              >
                {restaurant.address}
              </Text>
            </View>
          ) : null}

          <View style={styles.metaRow}>
            {restaurant.average_rating !== null &&
              restaurant.average_rating !== undefined && (
                <View style={styles.ratingContainer}>
                  <Ionicons name="star" size={14} color="#FFB800" />
                  <Text
                    style={[styles.ratingText, { color: theme.colors.text }]}
                  >
                    {restaurant.average_rating.toFixed(1)}
                  </Text>
                </View>
              )}

            {priceText !== "Price not set" && (
              <Text
                style={[styles.priceRange, { color: theme.colors.success }]}
              >
                {priceText}
              </Text>
            )}

            {showDistance && distance ? (
              <Text
                style={[styles.distance, { color: theme.colors.textSecondary }]}
              >
                {distance}
              </Text>
            ) : null}
          </View>
        </View>
      </SimplePressable>
    );
  },
  // Custom comparison function for memoization
  (prevProps, nextProps) => {
    return (
      prevProps.restaurant.id === nextProps.restaurant.id &&
      prevProps.restaurant.name === nextProps.restaurant.name &&
      prevProps.restaurant.average_rating ===
        nextProps.restaurant.average_rating &&
      prevProps.restaurant.image_url === nextProps.restaurant.image_url &&
      prevProps.distance === nextProps.distance &&
      prevProps.variant === nextProps.variant &&
      prevProps.isFavorite === nextProps.isFavorite
    );
  },
);

RestaurantCard.displayName = "RestaurantCard";

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    overflow: "hidden",
    marginHorizontal: 16,
    marginBottom: 16,
  },
  imageContainer: {
    height: 160,
    width: "100%",
  },
  image: {
    height: "100%",
    width: "100%",
  },
  categoryBadge: {
    position: "absolute",
    bottom: 8,
    left: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: "600",
  },
  info: {
    padding: 12,
    gap: 6,
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  detailText: {
    fontSize: 13,
    flex: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 4,
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: "600",
  },
  priceRange: {
    fontSize: 14,
    fontWeight: "600",
  },
  distance: {
    fontSize: 13,
  },
  favoriteOverlay: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
});

export default RestaurantCard;
