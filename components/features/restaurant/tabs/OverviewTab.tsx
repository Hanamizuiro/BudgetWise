import OptimizedImage from "@/components/common/OptimizedImage";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { DiningSpot } from "@/services/restaurantService";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
    Linking,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

interface OverviewTabProps {
  spot: DiningSpot;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
}

// Helper to display price range - prioritize actual prices over static ranges
const getPriceRangeDisplay = (spot: DiningSpot): string => {
  // Prioritize calculated price_range_text from menu items
  if (spot.price_range_text && spot.price_range_text.trim() !== "") {
    return spot.price_range_text;
  }

  // If we have min_price and max_price but no text, format it
  if (spot.min_price != null && spot.max_price != null) {
    return `₱${Math.floor(spot.min_price)} - ₱${Math.floor(spot.max_price)}`;
  }

  // Fallback to the old static price range mapping
  const priceRangeMap: { [key: number]: string } = {
    1: "₱0-100", // Budget
    2: "₱101-300", // Moderate
    3: "₱301-600", // Expensive
    4: "₱601+", // Premium
  };
  return priceRangeMap[spot.price_range] || "Price not set";
};

export default function OverviewTab({
  spot,
  useBottomSheet = true,
}: OverviewTabProps) {
  const { theme } = useTheme();

  // For BottomSheet context, just render content without scrolling (parent handles it)
  // For regular context, use ScrollView
  const content = (
    <View>
      {/* Restaurant Image - Only show in BottomSheet context and if image exists */}
      {useBottomSheet && spot.image_url && (
        <OptimizedImage
          source={spot.image_url}
          style={styles.image}
          contentFit="cover"
          fallbackIcon="restaurant"
        />
      )}

      {/* Price Range Section - Only for dining spots */}
      {spot.spot_type !== "campus_service" && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons
              name="cash-outline"
              size={24}
              color={theme.colors.primary}
            />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Price Range
            </Text>
          </View>
          <View style={styles.priceContainer}>
            <Text style={[styles.priceValue, { color: theme.colors.primary }]}>
              {getPriceRangeDisplay(spot)}
            </Text>
            {spot.min_price && spot.max_price && (
              <Text
                style={[
                  styles.priceSubtext,
                  { color: theme.colors.textSecondary },
                ]}
              ></Text>
            )}
          </View>
        </View>
      )}

      {/* Food Category Section - Only for dining spots */}
      {spot.spot_type !== "campus_service" &&
        spot.food_category &&
        (() => {
          const categories = spot.food_category
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="restaurant-outline"
                  size={24}
                  color={theme.colors.warning}
                />
                <Text
                  style={[styles.sectionTitle, { color: theme.colors.text }]}
                >
                  Food Category
                </Text>
              </View>
              <View style={styles.categoryChipsContainer}>
                {categories.map((category, index) => (
                  <View
                    key={index}
                    style={[
                      styles.categoryChip,
                      { backgroundColor: theme.colors.primary + "20" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        { color: theme.colors.primary },
                      ]}
                    >
                      {category}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })()}

      {/* Service Category Section - Only for campus services */}
      {spot.spot_type === "campus_service" &&
        spot.service_category &&
        (() => {
          const categories = spot.service_category
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="briefcase-outline"
                  size={24}
                  color={theme.colors.warning}
                />
                <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                  Service {categories.length > 1 ? "Types" : "Type"}
                </Text>
              </View>
              <View style={styles.categoryChipsContainer}>
                {categories.map((category, index) => (
                  <View
                    key={index}
                    style={[
                      styles.categoryChip,
                      { backgroundColor: theme.colors.primary + "20" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        { color: theme.colors.primary },
                      ]}
                    >
                      {category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })()}

      {/* Rating Section - Only for dining spots */}
      {spot.spot_type !== "campus_service" &&
        spot.average_rating !== undefined &&
        spot.average_rating > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="star" size={24} color="#FFC107" />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Rating
            </Text>
          </View>
          <View style={styles.ratingContainer}>
            <Text style={[styles.ratingValue, { color: theme.colors.text }]}>
              {spot.average_rating.toFixed(1)}
            </Text>
            <Text
              style={[
                styles.ratingReviews,
                { color: theme.colors.textSecondary },
              ]}
            >
              ({spot.total_reviews || 0}{" "}
              {spot.total_reviews === 1 ? "review" : "reviews"})
            </Text>
          </View>
        </View>
      )}

      {/* Description Section */}
      {spot.description && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons
              name="information-circle-outline"
              size={24}
              color={theme.colors.info}
            />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              About
            </Text>
          </View>
          <Text
            style={[styles.description, { color: theme.colors.textSecondary }]}
          >
            {spot.description}
          </Text>
        </View>
      )}

      {/* Address Section */}
      {spot.address && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="location-outline" size={24} color="#FF5722" />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Address
            </Text>
          </View>
          <Text
            style={[styles.infoText, { color: theme.colors.textSecondary }]}
          >
            {spot.address}
          </Text>
        </View>
      )}

      {/* Phone Section */}
      {spot.phone && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons
              name="call-outline"
              size={24}
              color={theme.colors.success}
            />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Phone
            </Text>
          </View>
          <Text style={[styles.infoText, { color: theme.colors.primary }]}>
            {spot.phone}
          </Text>
        </View>
      )}

      {/* Website Section */}
      {spot.website && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons
              name="globe-outline"
              size={24}
              color={theme.colors.info}
            />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Website
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              if (spot.website) {
                const url = spot.website.startsWith("http")
                  ? spot.website
                  : `https://${spot.website}`;
                Linking.openURL(url).catch((err) =>
                  logger.error("[OverviewTab] Failed to open URL:", err)
                );
              }
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.infoText,
                styles.linkText,
                { color: theme.colors.primary },
              ]}
              numberOfLines={1}
            >
              {spot.website}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Foodpanda Section */}
      {spot.foodpanda_url && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="fast-food-outline" size={24} color="#D70F64" />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Order on Foodpanda
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              const cleaned = spot.foodpanda_url?.startsWith("http")
                ? spot.foodpanda_url
                : `https://${spot.foodpanda_url}`;
              if (cleaned) {
                Linking.openURL(cleaned).catch((err) =>
                  logger.error(
                    "[OverviewTab] Failed to open Foodpanda URL:",
                    err
                  )
                );
              }
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.infoText, styles.linkText, { color: "#D70F64" }]}
              numberOfLines={1}
            >
              {spot.foodpanda_url}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Hours Section */}
      {spot.hours && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="time-outline" size={24} color="#9C27B0" />
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Hours
            </Text>
          </View>
          <Text
            style={[styles.infoText, { color: theme.colors.textSecondary }]}
          >
            {spot.hours}
          </Text>
        </View>
      )}

      {/* Location Coordinates */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Ionicons name="navigate-outline" size={24} color="#607D8B" />
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Coordinates
          </Text>
        </View>
        <Text
          style={[styles.coordinates, { color: theme.colors.textSecondary }]}
        >
          {spot.latitude.toFixed(6)}, {spot.longitude.toFixed(6)}
        </Text>
      </View>
    </View>
  );

  // In BottomSheet, parent ScrollView handles scrolling
  if (useBottomSheet) {
    return content;
  }

  // Outside BottomSheet, wrap in ScrollView
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 100,
  },
  image: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    marginBottom: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "baseline",
    marginLeft: 32,
    gap: 12,
  },
  priceValue: {
    fontSize: 28,
    fontWeight: "bold",
  },
  priceSubtext: {
    fontSize: 16,
  },
  ratingContainer: {
    flexDirection: "row",
    alignItems: "baseline",
    marginLeft: 32,
    gap: 8,
  },
  ratingValue: {
    fontSize: 32,
    fontWeight: "bold",
  },
  ratingReviews: {
    fontSize: 16,
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    marginLeft: 32,
  },
  infoText: {
    fontSize: 16,
    lineHeight: 22,
    marginLeft: 32,
  },
  categoryChipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginLeft: 32,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  categoryChipText: {
    fontSize: 14,
    fontWeight: "600",
  },
  linkText: {
    textDecorationLine: "underline",
  },
  coordinates: {
    fontSize: 14,
    marginLeft: 32,
    fontFamily: "monospace",
  },
});
