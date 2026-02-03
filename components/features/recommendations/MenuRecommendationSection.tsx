/**
 * Menu Recommendation Section Component
 *
 * Horizontal scrolling section for MENU ITEM recommendations
 * Text-based card design for clean, minimal aesthetic
 */

import {
  MenuRecommendation,
  MenuRecommendationSection,
} from "@/services/menuRecommendationsService";
import { MenuItem } from "@/services/menuService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback } from "react";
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

interface MenuRecommendationSectionProps {
  section: MenuRecommendationSection;
  onItemPress: (item: MenuItem, spotId: string, spotName: string) => void;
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
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.colors.surface }]}
      onPress={handlePress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${itemName} from ${spotName}. ${displayReason}. Price: ${item.price} pesos`}
    >
      {/* Popular badge - top right corner */}
      {item.is_popular && (
        <View style={styles.popularBadge}>
          <Ionicons name="flame" size={10} color="#fff" />
          <Text style={styles.popularText}>Hot</Text>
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
    </TouchableOpacity>
  );
});

// ============================================================================
// Menu Recommendation Section
// ============================================================================

function MenuRecommendationSectionComponent({
  section,
  onItemPress,
}: MenuRecommendationSectionProps) {
  const { theme } = useTheme();
  const iconName = ICON_MAP[section.icon] || "sparkles";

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
        snapToInterval={172}
      >
        {section.recommendations.map((rec, index) => (
          <MenuRecommendationCard
            key={rec.item?.id || `menu-rec-${index}`}
            recommendation={rec}
            onPress={onItemPress}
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
    paddingVertical: 8,
    paddingRight: 32, // Extra padding at end for last card visibility
  },
  card: {
    width: 160,
    minHeight: 140,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    position: "relative",
  },
  popularBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FF6B35",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 2,
  },
  popularText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
  },
  itemName: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 20,
    marginBottom: 8,
    marginRight: 40, // Space for popular badge
  },
  storeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 6,
  },
  storeName: {
    fontSize: 12,
    fontWeight: "500",
    flex: 1,
  },
  reason: {
    fontSize: 11,
    lineHeight: 14,
    marginBottom: 10,
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: "auto",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  price: {
    fontSize: 16,
    fontWeight: "700",
  },
});

export default MenuRecommendationSectionComponent;
