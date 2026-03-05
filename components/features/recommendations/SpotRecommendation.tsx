/**
 * Spot Recommendation Component
 *
 * Consolidates Card and Section logic for Dining Spot recommendations.
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  SpotRecommendation,
  SpotRecommendationSection,
} from "@/services/menuRecommendationsService";
import { DiningSpot, formatPriceRange } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import { FlashList, FlashListRef } from "@shopify/flash-list";
import { LinearGradient } from "expo-linear-gradient";
import React, { memo, useCallback, useMemo } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

// ============================================================================
// Types
// ============================================================================

interface SpotRecommendationProps {
  section: SpotRecommendationSection;
  onSpotPress: (spot: DiningSpot) => void;
  isExpanded?: boolean;
  isLoadingExpanded?: boolean;
  expandedData?: SpotRecommendation[];
  onToggleExpand?: (sectionTitle: string) => void;
}

interface SpotRecommendationCardProps {
  recommendation: SpotRecommendation;
  onPress: (spot: DiningSpot) => void;
  cardIndex: number;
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
  coffee: ["#6F4E37", "#D4A574"],
  drinks: ["#4A90A4", "#7BC7D4"],
  "coffee & snacks": ["#8B7355", "#C4A77D"],
  filipino: ["#FF6B35", "#F7C59F"],
  siomai: ["#E85D04", "#FAA307"],
  "street food": ["#D62828", "#F77F00"],
  chinese: ["#C41E3A", "#FF6B6B"],
  japanese: ["#DC143C", "#FFB7B2"],
  korean: ["#E63946", "#FF9A8B"],
  noodles: ["#D84315", "#FF8A65"],
  bakery: ["#DEB887", "#F5DEB3"],
  chicken: ["#CD853F", "#DEB887"],
  snacks: ["#9C6644", "#D4A373"],
  shawarma: ["#8B4513", "#D2691E"],
  default: ["#4CAF50", "#81C784"],
};

function getCategoryGradient(category?: string | null): [string, string] {
  if (!category) return CATEGORY_GRADIENTS.default;
  const lowerCategory = category.toLowerCase();
  if (CATEGORY_GRADIENTS[lowerCategory]) {
    return CATEGORY_GRADIENTS[lowerCategory];
  }
  for (const [key, gradient] of Object.entries(CATEGORY_GRADIENTS)) {
    if (lowerCategory.includes(key) || key.includes(lowerCategory)) {
      return gradient;
    }
  }
  return CATEGORY_GRADIENTS.default;
}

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

function getCompactCategoryLabel(category?: string | null): string {
  if (!category) return "";

  let label = category.replace(/\s+/g, " ").trim();
  if (!label) return "";

  // Keep only the primary category segment to avoid long badge text.
  label = label
    .split(/,|\/|&|\|/)[0]
    .split(/\s+and\s+/i)[0]
    .trim();

  if (!label) return "";
  if (label.length <= 14) return label;
  return `${label.slice(0, 14).trimEnd()}...`;
}

// ============================================================================
// Spot Recommendation Card
// ============================================================================

const SpotRecommendationCard = memo(function SpotRecommendationCard({
  recommendation,
  onPress,
  cardIndex,
}: SpotRecommendationCardProps) {
  const { theme } = useTheme();
  const { spot, reason } = recommendation;

  const handlePress = useCallback(() => {
    onPress(spot);
  }, [onPress, spot]);

  const gradientColors = useMemo(
    () => getCategoryGradient(spot?.food_category),
    [spot?.food_category],
  );
  const categoryIcon = useMemo(
    () => getCategoryIcon(spot?.food_category),
    [spot?.food_category],
  );
  const categoryLabel = useMemo(
    () => getCompactCategoryLabel(spot?.food_category),
    [spot?.food_category],
  );
  const displayReason = useMemo(() => {
    const rawReason = (reason || "").trim();
    if (!rawReason) {
      return "Recommended";
    }

    // Normalize legacy copy so "Matches your ..." never appears in the For You card.
    return rawReason
      .replace(/^matches your\s+/i, "")
      .replace(/\s+interest in\s+/i, " • ")
      .replace(/'/g, "")
      .trim();
  }, [reason]);

  if (!spot || !spot.id) {
    return null;
  }

  const spotName = spot.name || "Unknown Spot";
  const hasImage = isValidImageUrl(spot.image_url);

  return (
    <Animated.View
      entering={FadeInDown.delay(cardIndex * 35).duration(280)}
      style={styles.cardWrapper}
    >
      <SimplePressable
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`${spotName}. ${displayReason}. ${spot.average_rating ? `Rating ${spot.average_rating.toFixed(1)} stars` : ""}`}
      >
        <View style={styles.imageContainer}>
          {hasImage ? (
            <OptimizedImage
              source={spot.image_url!}
              style={[
                styles.image,
                { backgroundColor: theme.colors.surfaceVariant },
              ]}
              usage="thumbnail"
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
                <Ionicons
                  name={categoryIcon}
                  size={28}
                  color={theme.colors.textInverse}
                />
              </View>
              <View style={styles.decorativePattern}>
                <View style={[styles.patternDot, styles.dotTopLeft]} />
                <View style={[styles.patternDot, styles.dotBottomRight]} />
              </View>
            </LinearGradient>
          )}

          {categoryLabel ? (
            <Animated.View
              entering={FadeIn.delay(60).duration(220)}
              style={[
                styles.categoryBadge,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.categoryText,
                  { color: theme.colors.textInverse },
                ]}
                numberOfLines={1}
              >
                {categoryLabel}
              </Text>
            </Animated.View>
          ) : null}

          {spot.average_rating && spot.average_rating > 0 ? (
            <Animated.View
              entering={FadeIn.delay(100).duration(220)}
              style={styles.ratingBadge}
            >
              <Ionicons name="star" size={10} color="#FFD700" />
              <Text style={[styles.ratingText, { color: "#FFFFFF" }]}>
                {spot.average_rating.toFixed(1)}
              </Text>
            </Animated.View>
          ) : null}
        </View>

        <View style={styles.cardContent}>
          <Text
            style={[styles.name, { color: theme.colors.text }]}
            numberOfLines={2}
          >
            {spotName}
          </Text>

          <View style={styles.metaChipWrap}>
            <View
              style={[
                styles.metaChip,
                {
                  backgroundColor: theme.colors.surfaceVariant,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Ionicons
                name="sparkles-outline"
                size={11}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.metaChipText,
                  { color: theme.colors.textSecondary },
                ]}
                numberOfLines={1}
              >
                {displayReason}
              </Text>
            </View>
          </View>

          <View
            style={[styles.priceRow, { borderTopColor: theme.colors.border }]}
          >
            <View style={styles.priceMeta}>
              <Ionicons
                name="wallet-outline"
                size={12}
                color={theme.colors.primary}
              />
              <Text
                style={[
                  styles.priceLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Price range
              </Text>
            </View>
            <Text style={[styles.price, { color: theme.colors.primary }]}>
              {formatPriceRange(spot) || "Price N/A"}
            </Text>
          </View>
        </View>
      </SimplePressable>
    </Animated.View>
  );
});

// ============================================================================
// See All Card
// ============================================================================

interface SeeAllCardProps {
  onPress: () => void;
  count: number;
}

const SeeAllCard = memo(function SeeAllCard({
  onPress,
  count,
}: SeeAllCardProps) {
  const { theme } = useTheme();

  return (
    <SimplePressable
      style={[styles.seeAllCard, { backgroundColor: theme.colors.surface }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`See more ${count} spots`}
    >
      <View
        style={[
          styles.seeAllIconCircle,
          { backgroundColor: theme.colors.primary + "15" },
        ]}
      >
        <Ionicons name="arrow-forward" size={24} color={theme.colors.primary} />
      </View>
      <Text style={[styles.seeAllText, { color: theme.colors.text }]}>
        See More
      </Text>
      <Text style={[styles.seeAllCount, { color: theme.colors.textSecondary }]}>
        +{count - 6} more
      </Text>
    </SimplePressable>
  );
});

// ============================================================================
// Spot Recommendation Main Component
// ============================================================================

function SpotRecommendationComponent({
  section,
  onSpotPress,
  isExpanded,
  isLoadingExpanded,
  expandedData,
  onToggleExpand,
}: SpotRecommendationProps) {
  const { theme } = useTheme();
  const iconName = ICON_MAP[section.icon] || "restaurant-outline";
  const flashListRef = React.useRef<FlashListRef<SpotRecommendation>>(null);
  const prevIsExpanded = React.useRef(isExpanded);

  const handleToggle = useCallback(() => {
    if (onToggleExpand) {
      onToggleExpand(section.title);
    }
  }, [onToggleExpand, section.title]);

  // Scroll to start when collapsing
  React.useEffect(() => {
    if (prevIsExpanded.current && !isExpanded) {
      // Collapsing - instant scroll to avoid layout glitches
      flashListRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
    prevIsExpanded.current = isExpanded;
  }, [isExpanded]);

  const renderItem = useCallback(
    ({ item, index }: { item: SpotRecommendation; index: number }) => (
      <SpotRecommendationCard
        recommendation={item}
        onPress={onSpotPress}
        cardIndex={index}
      />
    ),
    [onSpotPress],
  );

  const keyExtractor = useCallback(
    (item: SpotRecommendation, index: number) =>
      item.spot?.id || `spot-rec-${index}`,
    [],
  );

  if (!section.recommendations || section.recommendations.length === 0) {
    return null;
  }

  // Initial limit matches the one in for-you (6)
  const INITIAL_LIMIT = 6;
  const hasMore = section.recommendations.length > INITIAL_LIMIT;

  // If collapsed, show max 6. If expanded, show everything (or expandedData)
  const dataToShow = isExpanded
    ? expandedData && expandedData.length > 0
      ? expandedData
      : section.recommendations
    : section.recommendations.slice(0, INITIAL_LIMIT);

  // Only show "See All" if NOT expanded AND we actually have more items than the limit
  // const showSeeAllCard = !isExpanded && hasMore; // This line is removed
  return (
    <Animated.View entering={FadeInDown.duration(300)} style={styles.section}>
      {/* Section Header */}
      <View style={styles.sectionHeader}>
        <View style={styles.titleRow}>
          <Ionicons
            name={iconName}
            size={20}
            color={theme.colors.primary}
            style={styles.sectionIcon}
          />
          <View style={{ flex: 1 }}>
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

      {/* Content - Always Horizontal Scroll */}
      <FlashList<SpotRecommendation>
        ref={flashListRef}
        data={dataToShow}
        extraData={isExpanded}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContentVertical}
        style={styles.horizontalList}
        decelerationRate="fast"
        snapToInterval={186}
        ListHeaderComponent={<View style={styles.listLeftSpacer} />}
        ListFooterComponent={
          <>
            {/* Loading Indicator if expanding */}
            {isExpanded && isLoadingExpanded ? (
              <View
                style={[
                  styles.loadingCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <ActivityIndicator size="small" color={theme.colors.primary} />
              </View>
            ) : null}

            {/* See All Card (if collapsed) */}
            {!isExpanded && hasMore && onToggleExpand ? (
              <SeeAllCard
                onPress={handleToggle}
                count={section.recommendations.length}
              />
            ) : null}

            {/* Show Less Card (if expanded and done loading) */}
            {isExpanded && !isLoadingExpanded && onToggleExpand ? (
              <SimplePressable
                style={[
                  styles.seeAllCard,
                  { backgroundColor: theme.colors.surface },
                ]}
                onPress={handleToggle}
              >
                <View
                  style={[
                    styles.seeAllIconCircle,
                    { backgroundColor: theme.colors.surfaceVariant },
                  ]}
                >
                  <Ionicons
                    name="chevron-back"
                    size={24}
                    color={theme.colors.textSecondary}
                  />
                </View>
                <Text style={[styles.seeAllText, { color: theme.colors.text }]}>
                  Show Less
                </Text>
              </SimplePressable>
            ) : null}
            <View style={{ width: 40 }} />
          </>
        }
      />
    </Animated.View>
  );
}

function areSpotRecommendationSectionPropsEqual(
  prev: SpotRecommendationProps,
  next: SpotRecommendationProps,
): boolean {
  return (
    prev.section === next.section &&
    prev.onSpotPress === next.onSpotPress &&
    prev.isExpanded === next.isExpanded &&
    prev.isLoadingExpanded === next.isLoadingExpanded &&
    prev.expandedData === next.expandedData &&
    prev.onToggleExpand === next.onToggleExpand
  );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  section: {
    marginTop: 0,
    marginBottom: 16,
    paddingBottom: 0,
  },
  sectionHeader: {
    paddingHorizontal: 24,
    marginBottom: 4,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionIcon: {
    marginRight: 10,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  sectionSubtitle: {
    fontSize: 13,
    marginTop: 2,
    fontWeight: "500",
  },
  scrollContentVertical: {
    paddingVertical: 8,
  },
  listLeftSpacer: {
    width: 24,
  },
  horizontalList: {
    height: 260, // card height (244) + paddingVertical (8+8)
  },
  loadingCard: {
    width: 160,
    height: 224,
    marginRight: 12,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  cardWrapper: {
    marginRight: 16,
  },
  card: {
    width: 170,
    height: 244,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  imageContainer: {
    width: "100%",
    height: 104,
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
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255, 255, 255, 0.25)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.4)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  decorativePattern: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  patternDot: {
    position: "absolute",
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  dotTopLeft: {
    top: -15,
    left: -15,
  },
  dotBottomRight: {
    bottom: -15,
    right: -15,
  },
  ratingBadge: {
    position: "absolute",
    bottom: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100,
    gap: 4,
  },
  ratingText: {
    color: "transparent",
    fontSize: 12,
    fontWeight: "700",
  },
  categoryBadge: {
    position: "absolute",
    top: 7,
    left: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
    maxWidth: "70%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  categoryText: {
    color: "transparent",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  cardContent: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 6,
  },
  name: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 20,
    marginBottom: 0,
  },
  metaChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 6,
    rowGap: 6,
  },
  metaChip: {
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    columnGap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 100,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: "500",
    flexShrink: 1,
  },
  priceRow: {
    marginTop: "auto",
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 4,
  },
  priceMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  priceLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  price: {
    fontSize: 13,
    fontWeight: "700",
  },
  // See All Card styles
  seeAllCard: {
    width: 120,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    height: 236,
    marginRight: 16,
  },
  seeAllIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  seeAllText: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  seeAllCount: {
    fontSize: 12,
    fontWeight: "500",
  },
});

export default memo(
  SpotRecommendationComponent,
  areSpotRecommendationSectionPropsEqual,
);
