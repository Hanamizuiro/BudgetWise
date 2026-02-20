/**
 * MenuListItem Component
 *
 * Memoized menu item for optimal FlashList performance.
 * Prevents unnecessary re-renders when scrolling through menus.
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import { AllergenBadges } from "@/components/features/restaurant/AllergenBadges";
import { CalorieDisplay } from "@/components/features/restaurant/CalorieDisplay";
import { SmartFoodDescription } from "@/components/features/restaurant/SmartFoodDescription";
import type { MenuItem, MenuItemVariant } from "@/services/menuService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { menuItemLabel } from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
        View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface MenuListItemProps {
  item: MenuItem;
  variants?: MenuItemVariant[];
  selectedVariantId?: string;
  onVariantSelect?: (variantId: string) => void;
  onNutritionPress?: () => void;
  isHighlighted?: boolean;
}

/**
 * Memoized menu list item component
 */
const MenuListItem = memo<MenuListItemProps>(
  ({
    item,
    variants = [],
    selectedVariantId,
    onVariantSelect,
    onNutritionPress,
    isHighlighted = false,
  }) => {
    const { theme } = useTheme();

    // Get active price (from variant or base item)
    const activePrice = selectedVariantId
      ? (variants.find((v) => v.id === selectedVariantId)?.price ?? item.price)
      : item.price;

    const handleVariantPress = useCallback(
      (variantId: string) => {
        onVariantSelect?.(variantId);
      },
      [onVariantSelect],
    );

    const handleNutritionPress = useCallback(() => {
      onNutritionPress?.();
    }, [onNutritionPress]);

    const accessibilityText = menuItemLabel(
      item.name,
      activePrice,
      item.description || undefined,
      item.is_available,
    );

    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.colors.surface,
            borderColor: isHighlighted
              ? theme.colors.primary
              : theme.colors.border,
          },
          isHighlighted && styles.highlighted,
        ]}
        accessibilityLabel={accessibilityText}
        accessibilityRole="button"
      >
        {/* Image */}
        {item.image_url && (
          <OptimizedImage
            source={item.image_url}
            style={styles.image}
            contentFit="cover"
            recyclingKey={`menu-${item.id}`}
            fallbackIcon="fast-food-outline"
          />
        )}

        {/* Content */}
        <View style={styles.content}>
          {/* Header Row */}
          <View style={styles.headerRow}>
            <View style={styles.nameContainer}>
              <Text
                style={[styles.name, { color: theme.colors.text }]}
                numberOfLines={2}
              >
                {item.name}
              </Text>
              {!item.is_available && (
                <View
                  style={[
                    styles.unavailableBadge,
                    { backgroundColor: theme.colors.error },
                  ]}
                >
                  <Text
                    style={[
                      styles.unavailableText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    Unavailable
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.price, { color: theme.colors.primary }]}>
              ₱{activePrice.toFixed(0)}
            </Text>
          </View>

          {/* Variants */}
          {variants.length > 0 && (
            <View style={styles.variantsContainer}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.variantsContent}
              >
                {variants.map((variant) => {
                  const isSelected = variant.id === selectedVariantId;
                  return (
                    <SimplePressable
                      key={variant.id}
                      style={[
                        styles.variantChip,
                        {
                          backgroundColor: isSelected
                            ? theme.colors.primary
                            : theme.colors.surfaceVariant,
                          borderColor: theme.colors.primary,
                        },
                      ]}
                      onPress={() => handleVariantPress(variant.id)}
                    >
                      <Text
                        style={[
                          styles.variantText,
                          {
                            color: isSelected
                              ? theme.colors.textInverse
                              : theme.colors.text,
                          },
                        ]}
                      >
                        {variant.name}
                        {variant.size_value ? ` (${variant.size_value})` : ""}
                      </Text>
                      <Text
                        style={[
                          styles.variantPrice,
                          {
                            color: isSelected
                              ? theme.colors.textInverse
                              : theme.colors.primary,
                          },
                        ]}
                      >
                        ₱{variant.price.toFixed(0)}
                      </Text>
                    </SimplePressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Description */}
          {item.description && (
            <SmartFoodDescription
              description={item.description}
              allergens={item.allergens}
              maxLines={3}
            />
          )}

          {/* Nutrition & Details Row */}
          <View style={styles.detailsRow}>
            {/* Calories */}
            {item.calories != null && item.calories > 0 && (
              <SimplePressable
                onPress={handleNutritionPress}
                style={styles.calorieButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <CalorieDisplay calories={item.calories} compact />
              </SimplePressable>
            )}

            {/* Spice Level */}
            {item.spice_level != null && item.spice_level > 0 && (
              <View style={styles.spiceIndicator}>
                <Ionicons name="flame-outline" size={14} color="#EF5350" />
                <Text
                  style={[
                    styles.spiceText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {"🌶️".repeat(item.spice_level)}
                </Text>
              </View>
            )}

            {/* Dietary Tags */}
            {item.dietary_tags && item.dietary_tags.length > 0 && (
              <View style={styles.dietaryTags}>
                {item.dietary_tags.slice(0, 2).map((tag, index) => (
                  <View
                    key={index}
                    style={[
                      styles.dietaryTag,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dietaryTagText,
                        { color: theme.colors.primary },
                      ]}
                    >
                      {tag}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Allergen Badges */}
          {item.allergens && item.allergens.length > 0 && (
            <View style={styles.allergenContainer}>
              <AllergenBadges allergens={item.allergens} compact />
            </View>
          )}
        </View>
      </View>
    );
  },
  // Custom comparison for memo
  (prevProps, nextProps) => {
    return (
      prevProps.item.id === nextProps.item.id &&
      prevProps.item.price === nextProps.item.price &&
      prevProps.item.is_available === nextProps.item.is_available &&
      prevProps.selectedVariantId === nextProps.selectedVariantId &&
      prevProps.isHighlighted === nextProps.isHighlighted &&
      prevProps.variants?.length === nextProps.variants?.length
    );
  },
);

MenuListItem.displayName = "MenuListItem";

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    backgroundColor: 'white', // Will be overridden by theme.colors.surface
    // Premium Card Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 0, // Remove border
  },
  highlighted: {
    borderColor: 'transparent', // Highlight handled by background or subtle border
    borderWidth: 2, // Only for highlighted state
  },
  image: {
    width: "100%",
    height: 180, // Taller image for better visual impact
  },
  content: {
    padding: 16,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  nameContainer: {
    flex: 1,
    marginRight: 16,
  },
  name: {
    fontSize: 18, // Larger title
    fontWeight: "700", // Bolder
    lineHeight: 24,
    marginBottom: 4,
  },
  unavailableBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100, // Pill shape
    marginTop: 6,
  },
  unavailableText: {
    fontSize: 11,
    color: "transparent",
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  price: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  variantsContainer: {
    marginBottom: 12,
    marginHorizontal: -16, // Bleed to edge for scroll
  },
  variantsContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  variantChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 100, // Pill shape
    borderWidth: 1,
    gap: 6,
  },
  variantText: {
    fontSize: 13,
    fontWeight: "600",
  },
  variantPrice: {
    fontSize: 13,
    fontWeight: "700",
  },
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12,
  },
  calorieButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: 'transparent',
  },
  spiceIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: '#FFEBEE', // Very light red background
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  spiceText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D32F2F',
  },
  dietaryTags: {
    flexDirection: "row",
    gap: 6,
  },
  dietaryTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    borderWidth: 1,
  },
  dietaryTagText: {
    fontSize: 11,
    fontWeight: "600",
  },
  allergenContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)', // Very subtle divider
  },
});

export default MenuListItem;

