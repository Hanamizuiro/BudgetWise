/**
 * Menu Recommendation Component
 *
 * Consolidates Card and Section logic for Menu Item recommendations.
 */

import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  getEffectiveMenuItemPrice,
  MenuRecommendation,
  MenuRecommendationSection,
} from "@/services/menuRecommendationsService";
import { MenuItem } from "@/services/menuService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { FlashList, FlashListRef } from "@shopify/flash-list";
import React, { memo, useCallback } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

// ============================================================================
// Types
// ============================================================================

interface MenuRecommendationProps {
  section: MenuRecommendationSection;
  onItemPress: (item: MenuItem, spotId: string, spotName: string) => void;
  isExpanded?: boolean;
  isLoadingExpanded?: boolean;
  expandedData?: MenuRecommendation[];
  onToggleExpand?: (sectionTitle: string) => void;
}

interface MenuRecommendationCardProps {
  recommendation: MenuRecommendation;
  onPress: (item: MenuItem, spotId: string, spotName: string) => void;
  cardIndex: number;
}

// ============================================================================
// Icon Mapping
// ============================================================================

const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  sparkles: "sparkles",
  flame: "flame-outline",
  wallet: "wallet-outline",
  shuffle: "shuffle-outline",
  star: "star",
  heart: "heart-outline",
  restaurant: "restaurant-outline",
  "fast-food": "fast-food-outline",
};

// ============================================================================
// Menu Recommendation Card - Text-based design
// ============================================================================

const MenuRecommendationCard = memo(function MenuRecommendationCard({
  recommendation,
  onPress,
  cardIndex,
}: MenuRecommendationCardProps) {
  const { theme } = useTheme();
  const { item, spotName, spotId, reason } = recommendation;

  const handlePress = useCallback(() => {
    onPress(item, spotId, spotName);
  }, [onPress, item, spotId, spotName]);

  // Safety check
  if (!item || !item.id) {
    return null;
  }

  const itemName = item.name || "Unknown Item";
  const displayReason = reason || "Recommended for you";
  const effectivePrice = getEffectiveMenuItemPrice(item);
  const priceLabel = effectivePrice > 0 ? `₱${effectivePrice}` : "See variants";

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
        accessibilityLabel={`${itemName} from ${spotName}. ${displayReason}. Price: ${priceLabel}`}
      >
        <View style={styles.cardTopRow}>
          <Text
            style={[styles.itemName, { color: theme.colors.text }]}
            numberOfLines={2}
          >
            {itemName}
          </Text>
          {item.is_popular ? (
            <Animated.View
              entering={FadeIn.delay(80).duration(220)}
              style={styles.popularBadge}
            >
              <Ionicons
                name="flame"
                size={10}
                color={theme.colors.textInverse}
              />
              <Text
                style={[
                  styles.popularText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Hot
              </Text>
            </Animated.View>
          ) : null}
        </View>

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Ionicons
              name="storefront-outline"
              size={12}
              color={theme.colors.primary}
            />
            <Text
              style={[
                styles.metaRowPrimaryText,
                { color: theme.colors.primary },
              ]}
              numberOfLines={1}
            >
              {spotName}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons
              name="sparkles-outline"
              size={11}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[
                styles.metaRowSecondaryText,
                { color: theme.colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {displayReason}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.priceContainer,
            { borderTopColor: theme.colors.border },
          ]}
        >
          <View style={styles.priceLabelRow}>
            <Ionicons
              name="pricetag-outline"
              size={14}
              color={theme.colors.primary}
            />
            <Text
              style={[styles.priceLabel, { color: theme.colors.textSecondary }]}
            >
              Price
            </Text>
          </View>
          <Text style={[styles.price, { color: theme.colors.primary }]}>
            {priceLabel}
          </Text>
        </View>
      </SimplePressable>
    </Animated.View>
  );
});

// ============================================================================
// See All Card - Shown at the end of the scroll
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
      accessibilityLabel={`See more ${count} items`}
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
        +{count - 8} more
      </Text>
    </SimplePressable>
  );
});

// ============================================================================
// Menu Recommendation Main Component
// ============================================================================

function MenuRecommendationComponent({
  section,
  onItemPress,
  isExpanded,
  isLoadingExpanded,
  expandedData,
  onToggleExpand,
}: MenuRecommendationProps) {
  const { theme } = useTheme();
  const iconName = ICON_MAP[section.icon] || "sparkles";
  const flashListRef = React.useRef<FlashListRef<MenuRecommendation>>(null);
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
    ({ item, index }: { item: MenuRecommendation; index: number }) => (
      <MenuRecommendationCard
        recommendation={item}
        onPress={onItemPress}
        cardIndex={index}
      />
    ),
    [onItemPress],
  );

  const keyExtractor = useCallback(
    (item: MenuRecommendation, index: number) =>
      item.item?.id || `menu-rec-${index}`,
    [],
  );

  if (!section.recommendations || section.recommendations.length === 0) {
    return null;
  }

  // Initial limit for Menu is 8
  const INITIAL_LIMIT = 8;
  const hasMore = section.recommendations.length > INITIAL_LIMIT;

  // Decide what data to show: expandedData if expanded, otherwise initial section data (limited)
  const dataToShow = isExpanded
    ? expandedData && expandedData.length > 0
      ? expandedData
      : section.recommendations
    : section.recommendations.slice(0, INITIAL_LIMIT);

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

      {/* Content */}
      <FlashList<MenuRecommendation>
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
        snapToInterval={172}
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

function areMenuRecommendationSectionPropsEqual(
  prev: MenuRecommendationProps,
  next: MenuRecommendationProps,
): boolean {
  return (
    prev.section === next.section &&
    prev.onItemPress === next.onItemPress &&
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
    height: 188, // card height (172) + paddingVertical (8+8)
  },
  cardWrapper: {
    marginRight: 12,
  },
  card: {
    width: 160,
    height: 172,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 6,
    marginBottom: 8,
  },
  popularBadge: {
    backgroundColor: "#FF4500",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    zIndex: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
    flexShrink: 0,
  },
  popularText: {
    color: "transparent",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  loadingCard: {
    width: 152,
    height: 164,
    marginRight: 12,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  itemName: {
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 20,
    flex: 1,
  },
  metaList: {
    gap: 4,
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaRowPrimaryText: {
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
  },
  metaRowSecondaryText: {
    fontSize: 11,
    fontWeight: "500",
    flexShrink: 1,
    opacity: 0.95,
  },
  priceContainer: {
    gap: 4,
    marginTop: "auto",
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  priceLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  priceLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  price: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  // See All Card styles
  seeAllCard: {
    width: 112,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    height: 172,
    marginRight: 12,
  },
  seeAllIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 4,
  },
  seeAllCount: {
    fontSize: 12,
    fontWeight: "500",
  },
});

export default memo(
  MenuRecommendationComponent,
  areMenuRecommendationSectionPropsEqual,
);
