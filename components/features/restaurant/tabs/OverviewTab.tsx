import OptimizedImage from "@/components/common/OptimizedImage";
import { DiningSpot } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { CampusService } from "@/types";
import { logger } from "@/utils/logger";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import {
  Animated,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// Union type for either dining spot or campus service
type SpotType = DiningSpot | CampusService;

// Helper to check if spot is a campus service
const isCampusService = (spot: SpotType): spot is CampusService => {
  return "service_category" in spot;
};

interface OverviewTabProps {
  spot: SpotType;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
  imageHeight?: Animated.AnimatedInterpolation<number>; // Animated height for collapsing effect
  imageOpacity?: Animated.AnimatedInterpolation<number>; // Animated opacity for fade effect
}

// Helper to display price range - prioritize actual prices over static ranges
const getPriceRangeDisplay = (spot: SpotType): string => {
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
  imageHeight,
  imageOpacity,
}: OverviewTabProps) {
  const { theme } = useTheme();

  // For BottomSheet context, just render content without scrolling (parent handles it)
  // For regular context, use ScrollView
  const content = (
    <View>
      {/* Restaurant Image - Only show in BottomSheet context and if image exists */}
      {useBottomSheet && spot.image_url && (
        <Animated.View
          style={[
            styles.imageContainer,
            imageHeight && { height: imageHeight },
            imageOpacity && { opacity: imageOpacity },
          ]}
        >
          <OptimizedImage
            source={spot.image_url}
            style={styles.image}
            contentFit="cover"
            fallbackIcon="restaurant"
          />
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.3)"]}
            style={styles.imageGradient}
          />
        </Animated.View>
      )}

      {/* Quick Info Cards Row - Price & Rating side by side for dining spots */}
      {!isCampusService(spot) && (
        <View style={styles.quickInfoRow}>
          {/* Price Card */}
          <View
            style={[
              styles.quickInfoCard,
              { backgroundColor: theme.colors.primary + "12" },
            ]}
          >
            <View style={styles.quickInfoIconWrapper}>
              <MaterialCommunityIcons
                name="tag-outline"
                size={18}
                color={theme.colors.primary}
              />
            </View>
            <Text
              style={[styles.quickInfoValue, { color: theme.colors.primary }]}
            >
              {getPriceRangeDisplay(spot)}
            </Text>
            <Text
              style={[
                styles.quickInfoLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              Price Range
            </Text>
          </View>

          {/* Rating Card */}
          {spot.average_rating !== undefined && spot.average_rating > 0 && (
            <View
              style={[styles.quickInfoCard, { backgroundColor: "#FFC10712" }]}
            >
              <View style={styles.quickInfoIconWrapper}>
                <Ionicons name="star" size={16} color="#FFC107" />
              </View>
              <Text style={[styles.quickInfoValue, { color: "#E6A800" }]}>
                {spot.average_rating.toFixed(1)}
              </Text>
              <Text
                style={[
                  styles.quickInfoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {spot.total_reviews || 0}{" "}
                {spot.total_reviews === 1 ? "review" : "reviews"}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Food Category Section - Only for dining spots */}
      {!isCampusService(spot) &&
        (spot as DiningSpot).food_category &&
        (() => {
          const categories = (spot as DiningSpot)
            .food_category!.split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View
                  style={[
                    styles.sectionIconWrapper,
                    { backgroundColor: theme.colors.warning + "18" },
                  ]}
                >
                  <Ionicons
                    name="restaurant"
                    size={18}
                    color={theme.colors.warning}
                  />
                </View>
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
                      { backgroundColor: theme.colors.primary + "15" },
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
      {isCampusService(spot) &&
        spot.service_category &&
        (() => {
          const categories = spot.service_category
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          return (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View
                  style={[
                    styles.sectionIconWrapper,
                    { backgroundColor: theme.colors.warning + "18" },
                  ]}
                >
                  <Ionicons
                    name="briefcase"
                    size={18}
                    color={theme.colors.warning}
                  />
                </View>
                <Text
                  style={[styles.sectionTitle, { color: theme.colors.text }]}
                >
                  Service {categories.length > 1 ? "Types" : "Type"}
                </Text>
              </View>
              <View style={styles.categoryChipsContainer}>
                {categories.map((category, index) => (
                  <View
                    key={index}
                    style={[
                      styles.categoryChip,
                      { backgroundColor: theme.colors.primary + "15" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        { color: theme.colors.primary },
                      ]}
                    >
                      {category
                        .replace(/_/g, " ")
                        .replace(/\b\w/g, (c) => c.toUpperCase())}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })()}

      {/* Description Section */}
      {spot.description && (
        <View
          style={[
            styles.descriptionCard,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.sectionHeader}>
            <View
              style={[
                styles.sectionIconWrapper,
                { backgroundColor: theme.colors.info + "18" },
              ]}
            >
              <Ionicons
                name="information-circle"
                size={18}
                color={theme.colors.info}
              />
            </View>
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

      {/* Contact & Location Info Card */}
      <View
        style={[
          styles.infoCard,
          {
            backgroundColor: theme.colors.background,
          },
        ]}
      >
        {/* Address Row */}
        {spot.address && (
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => {
              const query = encodeURIComponent(
                spot.address || `${spot.latitude},${spot.longitude}`,
              );
              const url = Platform.select({
                ios: `maps://app?q=${query}`,
                android: `geo:0,0?q=${query}`,
              });
              if (url) Linking.openURL(url).catch(() => {});
            }}
            activeOpacity={0.7}
          >
            <View
              style={[styles.infoIconWrapper, { backgroundColor: "#FF572218" }]}
            >
              <Ionicons name="location" size={18} color="#FF5722" />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Address
              </Text>
              <Text
                style={[styles.infoValue, { color: theme.colors.text }]}
                numberOfLines={2}
              >
                {spot.address}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        )}

        {/* Phone Row */}
        {spot.phone && (
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => Linking.openURL(`tel:${spot.phone}`).catch(() => {})}
            activeOpacity={0.7}
          >
            <View
              style={[
                styles.infoIconWrapper,
                { backgroundColor: theme.colors.success + "18" },
              ]}
            >
              <Ionicons name="call" size={18} color={theme.colors.success} />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Phone
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.primary }]}>
                {spot.phone}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        )}

        {/* Website Row */}
        {spot.website && (
          <TouchableOpacity
            style={styles.infoRow}
            onPress={() => {
              const url = spot.website?.startsWith("http")
                ? spot.website
                : `https://${spot.website}`;
              Linking.openURL(url).catch((err) =>
                logger.error("[OverviewTab] Failed to open URL:", err),
              );
            }}
            activeOpacity={0.7}
          >
            <View
              style={[
                styles.infoIconWrapper,
                { backgroundColor: theme.colors.info + "18" },
              ]}
            >
              <Ionicons name="globe" size={18} color={theme.colors.info} />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Website
              </Text>
              <Text
                style={[styles.infoValue, { color: theme.colors.primary }]}
                numberOfLines={1}
              >
                {spot.website}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        )}

        {/* Hours Row */}
        {spot.hours && (
          <View style={styles.infoRow}>
            <View
              style={[styles.infoIconWrapper, { backgroundColor: "#9C27B018" }]}
            >
              <Ionicons name="time" size={18} color="#9C27B0" />
            </View>
            <View style={styles.infoContent}>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Hours
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.text }]}>
                {spot.hours}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Foodpanda Button */}
      {spot.foodpanda_url && (
        <TouchableOpacity
          style={styles.foodpandaButton}
          onPress={() => {
            const cleaned = spot.foodpanda_url?.startsWith("http")
              ? spot.foodpanda_url
              : `https://${spot.foodpanda_url}`;
            if (cleaned) {
              Linking.openURL(cleaned).catch((err) =>
                logger.error(
                  "[OverviewTab] Failed to open Foodpanda URL:",
                  err,
                ),
              );
            }
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="fast-food" size={20} color="#fff" />
          <Text style={styles.foodpandaButtonText}>Order on Foodpanda</Text>
          <Ionicons name="open-outline" size={18} color="#fff" />
        </TouchableOpacity>
      )}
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
  imageContainer: {
    position: "relative",
    marginBottom: 16,
    borderRadius: 16,
    overflow: "hidden",
    height: 160,
  },
  image: {
    width: "100%",
    height: "100%",
    borderRadius: 16,
  },
  imageGradient: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 50,
  },
  // Quick Info Cards - Compact
  quickInfoRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
  },
  quickInfoCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  quickInfoIconWrapper: {
    marginBottom: 4,
  },
  quickInfoValue: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  quickInfoLabel: {
    fontSize: 10,
    fontWeight: "500",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  // Sections
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 10,
  },
  sectionIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  categoryChipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginLeft: 46,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  // Description Card
  descriptionCard: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
  },
  description: {
    fontSize: 15,
    lineHeight: 24,
    marginLeft: 46,
  },
  // Info Card - No border for consistent look
  infoCard: {
    borderRadius: 16,
    marginBottom: 20,
    overflow: "hidden",
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  infoIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: "500",
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: "500",
  },
  // Foodpanda Button
  foodpandaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#D70F64",
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 14,
    gap: 10,
    marginBottom: 20,
    shadowColor: "#D70F64",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  foodpandaButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
});
