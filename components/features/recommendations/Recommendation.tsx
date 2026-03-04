/**
 * Recommendation Component
 *
 * Consolidates Card and Section logic for general recommendations.
 * Used in "For You" tab to display different recommendation categories.
 */

import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  Recommendation,
  RecommendationSection,
} from "@/services/menuRecommendationsService";
import { DiningSpot } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import React, { memo, useCallback } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

// ============================================================================
// Types
// ============================================================================

// ============================================================================
// Types
// ============================================================================

interface RecommendationSectionProps {
  section: RecommendationSection;
  onSpotPress: (spot: DiningSpot) => void;
  isExpanded?: boolean;
  isLoadingExpanded?: boolean;
  expandedData?: Recommendation[];
  onToggleExpand?: (sectionTitle: string) => void;
}

const ICON_MAP: Record<string, any> = {
  sparkles: "sparkles",
  restaurant: "restaurant",
  flame: "flame",
  wallet: "wallet",
  shuffle: "shuffle",
  compass: "compass",
};

const RecommendationCard = memo(function RecommendationCard({
  recommendation,
  onPress,
}: {
  recommendation: Recommendation;
  onPress: (spot: DiningSpot) => void;
}) {
  const { theme } = useTheme();
  const { spot, reason } = recommendation;

  return (
    <SimplePressable
      style={[styles.card, { backgroundColor: theme.colors.surface }]}
      onPress={() => onPress(spot)}
    >
      <View style={styles.imageContainer}>
        {spot.image_url ? (
          <Image source={{ uri: spot.image_url }} style={styles.image} />
        ) : (
          <View
            style={[
              styles.image,
              {
                backgroundColor: theme.colors.surfaceVariant,
                alignItems: "center",
                justifyContent: "center",
              },
            ]}
          >
            <Ionicons
              name="restaurant"
              size={32}
              color={theme.colors.textSecondary}
            />
          </View>
        )}
        {spot.average_rating > 0 && (
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={10} color="#FFD700" />
            <Text
              style={[styles.ratingText, { color: theme.colors.textInverse }]}
            >
              {spot.average_rating.toFixed(1)}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.cardContent}>
        <Text
          style={[styles.name, { color: theme.colors.text }]}
          numberOfLines={1}
        >
          {spot.name}
        </Text>
        <Text
          style={[styles.reason, { color: theme.colors.textSecondary }]}
          numberOfLines={2}
        >
          {reason || "Recommended for you"}
        </Text>
        <View style={styles.priceRow}>
          <Ionicons
            name="location-outline"
            size={12}
            color={theme.colors.primary}
          />
          <Text style={[styles.price, { color: theme.colors.primary }]}>
            {spot.food_category || "Dining Spot"}
          </Text>
        </View>
      </View>
    </SimplePressable>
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
// Recommendation Main Component
// ============================================================================

export default function RecommendationComponent({
  section,
  onSpotPress,
  isExpanded,
  isLoadingExpanded,
  expandedData,
  onToggleExpand,
}: RecommendationSectionProps) {
  const { theme } = useTheme();
  const iconName = ICON_MAP[section.icon] || "sparkles";
  const flashListRef = React.useRef<any>(null);
  const prevIsExpanded = React.useRef(isExpanded);

  const handleToggle = useCallback(() => {
    if (onToggleExpand) {
      onToggleExpand(section.title);
    }
  }, [onToggleExpand, section.title]);

  // Scroll to start when collapsing
  React.useEffect(() => {
    if (prevIsExpanded.current && !isExpanded) {
      flashListRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
    prevIsExpanded.current = isExpanded;
  }, [isExpanded]);

  const renderItem = useCallback(
    ({ item }: { item: Recommendation }) => (
      <View style={isExpanded ? styles.gridItemContainer : undefined}>
        <RecommendationCard recommendation={item} onPress={onSpotPress} />
      </View>
    ),
    [isExpanded, onSpotPress],
  );
  const keyExtractor = useCallback(
    (item: Recommendation, index: number) => item.spot.id || `rec-${index}`,
    [],
  );

  if (!section.recommendations || section.recommendations.length === 0) {
    return null;
  }

  // Decide what data to show: expandedData if expanded, otherwise initial section data
  const dataToShow =
    isExpanded && expandedData && expandedData.length > 0
      ? expandedData
      : section.recommendations;
  const hasMore = section.recommendations.length > 6;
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

      {/* Content */}
      <FlashList<Recommendation>
        ref={flashListRef}
        data={dataToShow}
        numColumns={isExpanded ? 2 : 1}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        horizontal={!isExpanded}
        estimatedItemSize={isExpanded ? 200 : 160}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={isExpanded}
        contentContainerStyle={
          isExpanded ? styles.gridContent : styles.scrollContent
        }
        decelerationRate="fast"
        snapToInterval={!isExpanded ? 160 : undefined}
        ListHeaderComponent={
          !isExpanded ? <View style={{ width: 20 }} /> : null
        }
        ListFooterComponent={
          <>
            {/* Loading Indicator if expanding */}
            {isExpanded && isLoadingExpanded && (
              <View
                style={[
                  styles.loadingCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <ActivityIndicator size="small" color={theme.colors.primary} />
              </View>
            )}

            {/* See All Card (if collapsed) */}
            {!isExpanded && hasMore && onToggleExpand && (
              <SeeAllCard
                onPress={handleToggle}
                count={section.recommendations.length}
              />
            )}

            {/* Show Less Card (if expanded and done loading) */}
            {isExpanded && !isLoadingExpanded && onToggleExpand && (
              <View style={styles.showLessContainer}>
                <SimplePressable
                  style={[
                    styles.showLessButton,
                    { backgroundColor: theme.colors.surface },
                  ]}
                  onPress={handleToggle}
                >
                  <View
                    style={[
                      styles.seeAllIconCircle,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        marginBottom: 0,
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                      },
                    ]}
                  >
                    <Ionicons
                      name="chevron-up"
                      size={24}
                      color={theme.colors.textSecondary}
                    />
                  </View>
                  <Text
                    style={[
                      styles.seeAllText,
                      {
                        color: theme.colors.text,
                        marginBottom: 0,
                        marginLeft: 8,
                      },
                    ]}
                  >
                    Show Less
                  </Text>
                </SimplePressable>
              </View>
            )}
            {!isExpanded && <View style={{ width: 40 }} />}
            {isExpanded && <View style={{ height: 40 }} />}
          </>
        }
      />
    </View>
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
    marginBottom: 12,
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
  scrollContent: {
    paddingVertical: 4,
  },
  loadingCard: {
    width: 144,
    height: 190,
    marginRight: 12,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  card: {
    width: 144,
    height: 200,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    marginRight: 16,
  },
  imageContainer: {
    width: "100%",
    height: 110,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  ratingBadge: {
    position: "absolute",
    top: 8,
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
    fontSize: 11,
    fontWeight: "700",
  },
  cardContent: {
    padding: 12,
  },
  name: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
    marginBottom: 4,
  },
  reason: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 6,
    opacity: 0.8,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  price: {
    fontSize: 11,
    fontWeight: "600",
  },
  // See All Card styles
  seeAllCard: {
    width: 120,
    borderRadius: 16,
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
    height: 200,
    marginRight: 16,
  },
  seeAllIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 4,
  },
  seeAllCount: {
    fontSize: 11,
    fontWeight: "500",
  },
  gridContent: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  gridItemContainer: {
    flex: 1,
    marginBottom: 16,
    alignItems: "center",
  },
  showLessContainer: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  showLessButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.05)",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
});
