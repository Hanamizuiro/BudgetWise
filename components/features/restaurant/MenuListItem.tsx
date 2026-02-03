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
  TouchableOpacity,
  View,
} from "react-native";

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
                  <Text style={styles.unavailableText}>Unavailable</Text>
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
                    <TouchableOpacity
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
                    </TouchableOpacity>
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
              <TouchableOpacity
                onPress={handleNutritionPress}
                style={styles.calorieButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <CalorieDisplay calories={item.calories} compact />
              </TouchableOpacity>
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
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  highlighted: {
    borderWidth: 2,
  },
  image: {
    width: "100%",
    height: 120,
  },
  content: {
    padding: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  nameContainer: {
    flex: 1,
    marginRight: 12,
  },
  name: {
    fontSize: 16,
    fontWeight: "600",
  },
  unavailableBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  unavailableText: {
    fontSize: 10,
    color: "#fff",
    fontWeight: "600",
  },
  price: {
    fontSize: 18,
    fontWeight: "700",
  },
  variantsContainer: {
    marginBottom: 8,
    marginHorizontal: -4,
  },
  variantsContent: {
    paddingHorizontal: 4,
    gap: 8,
  },
  variantChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  variantText: {
    fontSize: 12,
    fontWeight: "500",
  },
  variantPrice: {
    fontSize: 12,
    fontWeight: "600",
  },
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  calorieButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  spiceIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  spiceText: {
    fontSize: 12,
  },
  dietaryTags: {
    flexDirection: "row",
    gap: 4,
  },
  dietaryTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  dietaryTagText: {
    fontSize: 10,
    fontWeight: "500",
  },
  allergenContainer: {
    marginTop: 8,
  },
});

export default MenuListItem;
