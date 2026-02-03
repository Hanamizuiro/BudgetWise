/**
 * Spot Recommendation Section Component
 *
 * Horizontal scrolling section for DINING SPOT recommendations
 * Used in "For You" tab alongside menu item recommendations
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import {
  SpotRecommendation,
  SpotRecommendationSection,
} from "@/services/menuRecommendationsService";
import { DiningSpot, formatPriceRange } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { memo, useCallback, useMemo } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// ============================================================================
// Types
// ============================================================================

interface SpotRecommendationSectionProps {
  section: SpotRecommendationSection;
  onSpotPress: (spot: DiningSpot) => void;
}

interface SpotRecommendationCardProps {
  recommendation: SpotRecommendation;
  onPress: (spot: DiningSpot) => void;
}

// ============================================================================
// Icon Mapping
// ============================================================================

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  sparkles: "sparkles",
  restaurant: "restaurant-outline",
  compass: "compass-outline",
  star: "star",
  heart: "heart-outline",
  flame: "flame-outline",
  location: "location-outline",
};

// ============================================================================
// Category-based Gradient Colors
// ============================================================================

const CATEGORY_GRADIENTS: Record<string, [string, string]> = {
  // Coffee & Drinks
  coffee: ["#6F4E37", "#D4A574"],
  drinks: ["#4A90A4", "#7BC7D4"],
  "coffee & snacks": ["#8B7355", "#C4A77D"],
  // Filipino
  filipino: ["#FF6B35", "#F7C59F"],
  siomai: ["#E85D04", "#FAA307"],
  "street food": ["#D62828", "#F77F00"],
  // Asian
  chinese: ["#C41E3A", "#FF6B6B"],
  japanese: ["#DC143C", "#FFB7B2"],
  korean: ["#E63946", "#FF9A8B"],
  noodles: ["#D84315", "#FF8A65"],
  // Others
  bakery: ["#DEB887", "#F5DEB3"],
  chicken: ["#CD853F", "#DEB887"],
  snacks: ["#9C6644", "#D4A373"],
  shawarma: ["#8B4513", "#D2691E"],
  default: ["#4CAF50", "#81C784"],
};

/**
 * Get gradient colors based on food category
 */
function getCategoryGradient(category?: string | null): [string, string] {
  if (!category) return CATEGORY_GRADIENTS.default;

  const lowerCategory = category.toLowerCase();

  // Check for exact match first
  if (CATEGORY_GRADIENTS[lowerCategory]) {
    return CATEGORY_GRADIENTS[lowerCategory];
  }

  // Check for partial matches
  for (const [key, gradient] of Object.entries(CATEGORY_GRADIENTS)) {
    if (lowerCategory.includes(key) || key.includes(lowerCategory)) {
      return gradient;
    }
  }

  return CATEGORY_GRADIENTS.default;
}

/**
 * Get appropriate icon for food category
 */
function getCategoryIcon(
  category?: string | null,
): keyof typeof Ionicons.glyphMap {
  if (!category) return "restaurant-outline";

  const lowerCategory = category.toLowerCase();

  if (lowerCategory.includes("coffee") || lowerCategory.includes("drinks")) {
    return "cafe-outline";
  }
  if (lowerCategory.includes("bakery")) {
    return "storefront-outline";
  }
  if (lowerCategory.includes("noodles")) {
    return "restaurant-outline";
  }
  if (lowerCategory.includes("snacks") || lowerCategory.includes("street")) {
    return "fast-food-outline";
  }
  if (lowerCategory.includes("chicken")) {
    return "restaurant-outline";
  }

  return "restaurant-outline";
}

// ============================================================================
// Spot Recommendation Card
// ============================================================================

const SpotRecommendationCard = memo(function SpotRecommendationCard({
  recommendation,
  onPress,
}: SpotRecommendationCardProps) {
  const { theme } = useTheme();
  const { spot, reason } = recommendation;

  const handlePress = useCallback(() => {
    onPress(spot);
  }, [onPress, spot]);

  // Safety check
  if (!spot || !spot.id) {
    return null;
  }

  const spotName = spot.name || "Unknown Spot";
  const displayReason = reason || "Recommended for you";
  const hasImage = isValidImageUrl(spot.image_url);

  // Get gradient colors and icon based on food category
  const gradientColors = useMemo(
    () => getCategoryGradient(spot.food_category),
    [spot.food_category],
  );
  const categoryIcon = useMemo(
    () => getCategoryIcon(spot.food_category),
    [spot.food_category],
  );

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.colors.surface }]}
      onPress={handlePress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${spotName}. ${displayReason}. ${spot.average_rating ? `Rating ${spot.average_rating.toFixed(1)} stars` : ""}`}
    >
      {/* Image */}
      <View style={styles.imageContainer}>
        {hasImage ? (
          <OptimizedImage
            source={spot.image_url!}
            style={[
              styles.image,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
            contentFit="cover"
            fallbackIcon="restaurant-outline"
            recyclingKey={spot.id}
            priority="normal"
          />
        ) : (
          <LinearGradient
            colors={gradientColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.image, styles.noImageGradient]}
          >
            <View style={styles.iconCircle}>
              <Ionicons name={categoryIcon} size={28} color="#FFFFFF" />
            </View>
            {/* Decorative elements */}
            <View style={styles.decorativePattern}>
              <View style={[styles.patternDot, styles.dotTopLeft]} />
              <View style={[styles.patternDot, styles.dotBottomRight]} />
            </View>
          </LinearGradient>
        )}

        {/* Rating badge */}
        {spot.average_rating && spot.average_rating > 0 ? (
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={10} color="#FFD700" />
            <Text style={styles.ratingText}>
              {spot.average_rating.toFixed(1)}
            </Text>
          </View>
        ) : null}

        {/* Food category badge */}
        {spot.food_category ? (
          <View
            style={[
              styles.categoryBadge,
              { backgroundColor: theme.colors.primary },
            ]}
          >
            <Text style={styles.categoryText} numberOfLines={1}>
              {spot.food_category}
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

        {/* Price Range */}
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
    </TouchableOpacity>
  );
});

// ============================================================================
// Spot Recommendation Section
// ============================================================================

function SpotRecommendationSectionComponent({
  section,
  onSpotPress,
}: SpotRecommendationSectionProps) {
  const { theme } = useTheme();
  const iconName = ICON_MAP[section.icon] || "restaurant-outline";

  if (!section.recommendations || section.recommendations.length === 0) {
    return null;
  }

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
        snapToInterval={168}
      >
        {section.recommendations.map((rec, index) => (
          <SpotRecommendationCard
            key={rec.spot?.id || `spot-rec-${index}`}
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
    paddingVertical: 8,
    gap: 12,
    paddingRight: 32,
  },
  card: {
    width: 156,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  imageContainer: {
    width: "100%",
    height: 100,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  noImageGradient: {
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(255, 255, 255, 0.25)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  decorativePattern: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  patternDot: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  dotTopLeft: {
    top: -10,
    left: -10,
  },
  dotBottomRight: {
    bottom: -10,
    right: -10,
  },
  ratingBadge: {
    position: "absolute",
    bottom: 6,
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
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  categoryBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    maxWidth: 100,
  },
  categoryText: {
    color: "#fff",
    fontSize: 10,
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
    fontSize: 10,
    lineHeight: 13,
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

export default SpotRecommendationSectionComponent;
