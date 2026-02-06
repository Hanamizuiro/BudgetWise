/**
 * Recommendation Section Component
 *
 * Horizontal scrolling section for recommendations
 * Used in "For You" tab to display different recommendation categories
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import {
  Recommendation,
  RecommendationSection,
} from "@/services/recommendationsService";
import { DiningSpot, formatPriceRange } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

// ============================================================================
// Types
// ============================================================================

interface RecommendationSectionProps {
  section: RecommendationSection;
  onSpotPress: (spot: DiningSpot) => void;
}

interface RecommendationCardProps {
  recommendation: Recommendation;
  onPress: (spot: DiningSpot) => void;
}

// ============================================================================
// Icon Mapping
// ============================================================================

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  sparkles: "sparkles",
  location: "location-outline",
  "trending-up": "trending-up-outline",
  wallet: "wallet-outline",
  star: "star",
  heart: "heart-outline",
  flame: "flame-outline",
  restaurant: "restaurant-outline",
};

// ============================================================================
// Recommendation Card
// ============================================================================

const RecommendationCard = memo(function RecommendationCard({
  recommendation,
  onPress,
}: RecommendationCardProps) {
  const { theme } = useTheme();
  const { spot, reason } = recommendation;

  const handlePress = useCallback(() => {
    onPress(spot);
  }, [onPress, spot]);

  // Safety check: ensure spot and required fields exist
  if (!spot || !spot.id) {
    return null;
  }

  const spotName = spot.name || "Unknown Spot";
  const displayReason = reason || "Recommended for you";

  return (
    <SimplePressable
      style={[styles.card, { backgroundColor: theme.colors.surface }]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${spotName}. ${displayReason}. ${spot.average_rating ? `Rating ${spot.average_rating.toFixed(1)} stars` : ""}`}
    >
      {/* Image */}
      <View style={styles.imageContainer}>
        <OptimizedImage
          source={
            isValidImageUrl(spot.image_url)
              ? spot.image_url!
              : require("@/assets/images/logo-bg.png")
          }
          style={[
            styles.image,
            { backgroundColor: theme.colors.surfaceVariant },
          ]}
          contentFit="cover"
          fallbackIcon="restaurant-outline"
          recyclingKey={spot.id}
          priority="normal"
        />

        {/* Rating badge */}
        {spot.average_rating && spot.average_rating > 0 ? (
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={10} color="#FFD700" />
            <Text
              style={[styles.ratingText, { color: theme.colors.textInverse }]}
            >
              {spot.average_rating.toFixed(1)}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Content */}
      <View style={styles.cardContent}>
        <Text
          style={[styles.name, { color: theme.colors.text }]}
          numberOfLines={2}
        >
          {spotName}
        </Text>

        <Text
          style={[styles.reason, { color: theme.colors.textSecondary }]}
          numberOfLines={1}
        >
          {displayReason}
        </Text>

        {/* Price */}
        <View style={styles.priceRow}>
          <Ionicons
            name="wallet-outline"
            size={12}
            color={theme.colors.primary}
          />
          <Text style={[styles.price, { color: theme.colors.primary }]}>
            {formatPriceRange(spot) || "Price N/A"}
          </Text>
        </View>
      </View>
    </SimplePressable>
  );
});

// ============================================================================
// Recommendation Section
// ============================================================================

function RecommendationSectionComponent({
  section,
  onSpotPress,
}: RecommendationSectionProps) {
  const { theme } = useTheme();
  const iconName = ICON_MAP[section.icon] || "sparkles";

  return (
    <View style={styles.section}>
      {/* Section Header */}
      <View style={styles.sectionHeader}>
        <View style={styles.titleRow}>
          <Ionicons
            name={iconName}
            size={20}
            color={theme.colors.primary}
            style={styles.sectionIcon}
          />
          <View>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              {section.title}
            </Text>
            <Text
              style={[
                styles.sectionSubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              {section.subtitle}
            </Text>
          </View>
        </View>
      </View>

      {/* Horizontal Scroll */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        decelerationRate="fast"
        snapToInterval={156} // Card width + margin
      >
        {section.recommendations.map((rec) => (
          <RecommendationCard
            key={rec.spot.id}
            recommendation={rec}
            onPress={onSpotPress}
          />
        ))}
      </ScrollView>
    </View>
  );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionIcon: {
    marginRight: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  card: {
    width: 144,
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  imageContainer: {
    width: "100%",
    height: 96,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  ratingBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 3,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: "600",
  },
  cardContent: {
    padding: 10,
  },
  name: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 16,
    marginBottom: 4,
  },
  reason: {
    fontSize: 11,
    lineHeight: 14,
    marginBottom: 6,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  price: {
    fontSize: 11,
    fontWeight: "500",
  },
});

export default memo(RecommendationSectionComponent);

