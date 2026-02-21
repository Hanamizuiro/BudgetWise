/**
 * Menu Recommendation Component
 *
 * Consolidates Card and Section logic for Menu Item recommendations.
 */

import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
  MenuRecommendation,
  MenuRecommendationSection,
} from "@/services/menuRecommendationsService";
import { MenuItem } from "@/services/menuService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import React, { memo, useCallback } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from "react-native";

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

  return (
    <SimplePressable
      style={[
        styles.card, 
        { backgroundColor: theme.colors.surface }
      ]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${itemName} from ${spotName}. ${displayReason}. Price: ${item.price} pesos`}
    >
      {/* Popular badge - top right corner */}
      {item.is_popular && (
        <View style={styles.popularBadge}>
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
        </View>
      )}

      {/* Menu Item Name */}
      <Text
        style={[styles.itemName, { color: theme.colors.text }]}
        numberOfLines={2}
      >
        {itemName}
      </Text>

      {/* Store Name with icon */}
      <View style={styles.storeRow}>
        <Ionicons
          name="storefront-outline"
          size={12}
          color={theme.colors.primary}
        />
        <Text
          style={[styles.storeName, { color: theme.colors.primary }]}
          numberOfLines={1}
        >
          {spotName}
        </Text>
      </View>

      {/* Reason/Match text */}
      <Text
        style={[styles.reason, { color: theme.colors.textSecondary }]}
        numberOfLines={1}
      >
        {displayReason}
      </Text>

      {/* Price - prominent at bottom */}
      <View style={styles.priceContainer}>
        <Ionicons
          name="pricetag-outline"
          size={14}
          color={theme.colors.primary}
        />
        <Text style={[styles.price, { color: theme.colors.primary }]}>
          ₱{item.price}
        </Text>
      </View>
    </SimplePressable>
  );
});

// ============================================================================
// See All Card - Shown at the end of the scroll
// ============================================================================

interface SeeAllCardProps {
  onPress: () => void;
  count: number;
}

const SeeAllCard = memo(function SeeAllCard({ onPress, count }: SeeAllCardProps) {
  const { theme } = useTheme();

  return (
    <SimplePressable
      style={[styles.seeAllCard, { backgroundColor: theme.colors.surface }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`See more ${count} items`}
    >
      <View style={[styles.seeAllIconCircle, { backgroundColor: theme.colors.primary + "15" }]}>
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
        // Collapsing - instant scroll to avoid layout glitches
        flashListRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
    prevIsExpanded.current = isExpanded;
  }, [isExpanded]);

  const renderItem = useCallback(
    ({ item }: { item: MenuRecommendation }) => (
      <MenuRecommendationCard recommendation={item} onPress={onItemPress} />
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
    ? (expandedData && expandedData.length > 0 ? expandedData : section.recommendations) 
    : section.recommendations.slice(0, INITIAL_LIMIT);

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
      <FlashList<MenuRecommendation>
        ref={flashListRef}
        data={dataToShow}
        extraData={isExpanded}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        decelerationRate="fast"
        snapToInterval={186}
        ListHeaderComponent={<View style={{ width: 20 }} />}
        ListFooterComponent={
          <>
            {/* Loading Indicator if expanding */}
            {isExpanded && isLoadingExpanded && (
                <View style={[styles.loadingCard, { backgroundColor: theme.colors.surface }]}>
                    <ActivityIndicator size="small" color={theme.colors.primary} />
                </View>
            )}

            {/* See All Card (if collapsed) */}
            {!isExpanded && hasMore && onToggleExpand && (
              <SeeAllCard onPress={handleToggle} count={section.recommendations.length} />
            )}

             {/* Show Less Card (if expanded and done loading) */}
            {isExpanded && !isLoadingExpanded && onToggleExpand && (
                <SimplePressable
                    style={[styles.seeAllCard, { backgroundColor: theme.colors.surface }]}
                    onPress={handleToggle}
                >
                    <View style={[styles.seeAllIconCircle, { backgroundColor: theme.colors.surfaceVariant }]}>
                        <Ionicons name="chevron-back" size={24} color={theme.colors.textSecondary} />
                    </View>
                    <Text style={[styles.seeAllText, { color: theme.colors.text }]}>Show Less</Text>
                </SimplePressable>
            )}
            <View style={{ width: 40 }} />
          </>
        }
      />
    </View>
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
  scrollContent: {
    paddingVertical: 4,
  },
  card: {
    width: 170,
    height: 200,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    marginRight: 16,
    padding: 14,
  },
  popularBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "#FF4500",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    zIndex: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  popularText: {
    color: "transparent",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  loadingCard: {
    width: 160,
    height: 190,
    marginRight: 12,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  itemName: {
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 22,
    marginBottom: 8,
    marginRight: 20,
  },
  storeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  storeName: {
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
    opacity: 0.9,
  },
  reason: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 12,
    fontStyle: "italic",
    opacity: 0.8,
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: "auto",
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  price: {
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.5,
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
    height: 200,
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
  MenuRecommendationComponent,
  areMenuRecommendationSectionPropsEqual,
);
