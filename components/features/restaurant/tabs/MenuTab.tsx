import { AllergenBadges } from "@/components/features/restaurant/AllergenBadges";
import { CalorieDisplay } from "@/components/features/restaurant/CalorieDisplay";
import { NutritionalInfoModal } from "@/components/features/restaurant/NutritionalInfoModal";
import PriceSparkline from "@/components/features/restaurant/PriceSparkline";
import { SmartFoodDescription } from "@/components/features/restaurant/SmartFoodDescription";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import {
    getRestaurantMenuOffline,
    MenuCategoryWithItems,
    MenuItem,
    MenuItemVariant,
} from "@/services/menuService";
import {
    subscribeToMenuCategoriesChanges,
    subscribeToMenuItemsChanges,
    subscribeToMenuItemVariantsChanges,
    unsubscribeChannel,
} from "@/services/realtimeSync";
import { supabase } from "@/services/supabase";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { menuItemLabel } from "@/utils/accessibility";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { RealtimeChannel } from "@supabase/supabase-js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    View
} from "react-native";

interface MenuTabProps {
  restaurantId: string;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
  highlightedItemId?: string; // Menu item to highlight and scroll to
  scrollEnabled?: boolean;
  onScrollTo?: (y: number) => void;
}

export default function MenuTab({
  restaurantId,
  useBottomSheet = true,
  highlightedItemId,
  scrollEnabled = true,
  onScrollTo,
}: MenuTabProps) {
  const { theme } = useTheme();
  const [menuCategories, setMenuCategories] = useState<MenuCategoryWithItems[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({}); // itemId -> variantId
  const [itemVariants, setItemVariants] = useState<
    Record<string, MenuItemVariant[]>
  >({}); // itemId -> variants[]
  const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(
    null,
  );
  const [isNutritionalModalVisible, setIsNutritionalModalVisible] =
    useState(false);
  const [highlightedItem, setHighlightedItem] = useState<string | null>(
    highlightedItemId || null,
  );
  const scrollViewRef = useRef<ScrollView>(null);
  const containerRef = useRef<View>(null);
  const itemRefsMap = useRef<Record<string, View | null>>({});

  // Timeout refs for cleanup (prevents memory leaks)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasScrolledRef = useRef(false);

  // Reset hasScrolled flag if highlighted item ID changes
  useEffect(() => {
    if (highlightedItemId) {
      hasScrolledRef.current = false;
    }
  }, [highlightedItemId]);

  // Real-time sync refs
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

  const fetchMenu = useCallback(async () => {
    let isMounted = true;

    try {
      setLoading(true);
      // Use offline-enabled function
      const menu = await getRestaurantMenuOffline(restaurantId);

      if (!isMounted) return;
      setMenuCategories(menu);

      // Load variants for items that have them - OPTIMIZED: Batch loading
      const variantsMap: Record<string, MenuItemVariant[]> = {};
      const defaultSelectionsMap: Record<string, string> = {};

      // Collect all items with variants
      const itemsWithVariants: { id: string }[] = [];
      for (const category of menu) {
        for (const item of category.items) {
          if (item.has_variants) {
            itemsWithVariants.push({ id: item.id });
          }
        }
      }

      // Batch load all variants in a single query
      if (itemsWithVariants.length > 0) {
        try {
          const itemIds = itemsWithVariants.map((item) => item.id);
          const { data: allVariants, error } = await supabase
            .from("menu_item_variants")
            .select("*")
            .in("menu_item_id", itemIds)
            .order("sort_order", { ascending: true });

          if (error) throw error;

          if (!isMounted) return;

          // Group variants by menu_item_id
          if (allVariants) {
            for (const variant of allVariants) {
              if (!variantsMap[variant.menu_item_id]) {
                variantsMap[variant.menu_item_id] = [];
              }
              variantsMap[variant.menu_item_id].push(variant);

              // Set default selections
              if (variant.is_default) {
                defaultSelectionsMap[variant.menu_item_id] = variant.id;
              }
            }

            // If no default was set, use first variant
            for (const itemId in variantsMap) {
              if (
                !defaultSelectionsMap[itemId] &&
                variantsMap[itemId].length > 0
              ) {
                defaultSelectionsMap[itemId] = variantsMap[itemId][0].id;
              }
            }
          }
        } catch (error) {
          logger.error("[MenuTab] Error loading variants in batch:", error);
        }
      }

      if (!isMounted) return;
      setItemVariants(variantsMap);
      setSelectedVariants(defaultSelectionsMap);
    } catch (error) {
      logger.error("[MenuTab] Error fetching menu:", error);
    } finally {
      if (isMounted) {
        setLoading(false);
      }
    }

    return () => {
      isMounted = false;
    };
  }, [restaurantId]);

  useEffect(() => {
    fetchMenu();
  }, [fetchMenu]);

  // Auto-scroll to highlighted item after menu loads
  useEffect(() => {
    if (highlightedItemId && !loading && menuCategories.length > 0) {
      // Small delay to ensure layout is complete
      const timer = setTimeout(() => {
        // Only scroll if we haven't already for this highlighted item
        if (hasScrolledRef.current) return;

        const itemRef = itemRefsMap.current[highlightedItemId];

        if (itemRef) {
          hasScrolledRef.current = true;
          if (useBottomSheet && onScrollTo && containerRef.current) {
            // Bottom Sheet Mode: Measure relative to container and ask parent to scroll
            itemRef.measureLayout(
              containerRef.current,
              (_left, top) => {
                logger.log("[MenuTab] Scrolling to item at y:", top);
                onScrollTo(top);
              },
              () => logger.warn("[MenuTab] Failed to measure highlighted item"),
            );
          } else if (scrollViewRef.current) {
            // Standard ScrollView Mode
            itemRef.measureLayout(
              scrollViewRef.current as any,
              (_left, top) => {
                scrollViewRef.current?.scrollTo({
                  y: top - 20,
                  animated: true,
                });
              },
              () => logger.warn("[MenuTab] Failed to measure highlighted item"),
            );
          } else if (onScrollTo) {
            // New Detail Screen Mode: Measure relative to root container
            const relativeRef = containerRef.current;
            if (relativeRef) {
              itemRef.measureLayout(
                relativeRef,
                (_left, top) => {
                  logger.log("[MenuTab] Calling parent onScrollTo with y:", top);
                  onScrollTo(top);
                },
                () => logger.warn("[MenuTab] Failed to measure highlighted item"),
              );
            }
          }
        }

        // Clear highlight after 2 seconds
        highlightTimerRef.current = setTimeout(
          () => setHighlightedItem(null),
          2000,
        );
      }, 600); // Slightly more delay to ensure layout stability on Android

      return () => {
        clearTimeout(timer);
        // Also clear inner highlight timer to prevent memory leak
        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = null;
        }
      };
    }
  }, [highlightedItemId, loading, menuCategories]);

  // Real-time synchronization: Refresh menu when admin updates it
  useEffect(() => {
    logger.log(
      "[MenuTab] Setting up real-time subscriptions for restaurant:",
      restaurantId,
    );

    // Subscribe to menu items changes
    const menuItemsChannel = subscribeToMenuItemsChanges((payload) => {
      logger.log(
        "[MenuTab] Menu item changed, refreshing menu:",
        payload.eventType,
      );
      // Only refresh if the change is for this restaurant
      const item = (payload.new || payload.old) as {
        dining_spot_id: string;
      } | null;
      if (item && item.dining_spot_id === restaurantId) {
        fetchMenu();
      }
    });

    // Subscribe to menu categories changes
    const categoriesChannel = subscribeToMenuCategoriesChanges((payload) => {
      logger.log(
        "[MenuTab] Menu category changed, refreshing menu:",
        payload.eventType,
      );
      // Only refresh if the change is for this restaurant
      const category = (payload.new || payload.old) as {
        dining_spot_id: string;
      } | null;
      if (category && category.dining_spot_id === restaurantId) {
        fetchMenu();
      }
    });

    // Subscribe to menu item variants changes
    const variantsChannel = subscribeToMenuItemVariantsChanges((payload) => {
      logger.log(
        "[MenuTab] Menu item variant changed, refreshing menu:",
        payload.eventType,
      );
      // Refresh menu when variants are added/updated/deleted
      fetchMenu();
    });

    realtimeChannelsRef.current = [
      menuItemsChannel,
      categoriesChannel,
      variantsChannel,
    ];

    // Cleanup subscriptions on unmount
    return () => {
      logger.log("[MenuTab] Cleaning up real-time subscriptions");
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, [restaurantId, fetchMenu]);

  // Helper function to get current price for an item
  const getCurrentPrice = (itemId: string, basePrice: number): number => {
    if (!itemVariants[itemId] || itemVariants[itemId].length === 0) {
      return basePrice;
    }

    const selectedVariantId = selectedVariants[itemId];
    if (!selectedVariantId) {
      return basePrice;
    }

    const variant = itemVariants[itemId].find(
      (v) => v.id === selectedVariantId,
    );
    return variant ? variant.price : basePrice;
  };

  const renderHeader = () => (
    <>
      {menuCategories.length === 0 && !loading && (
        <View
          style={[
            styles.noticeCard,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.primaryDark,
            },
          ]}
        >
          <Ionicons
            name="information-circle"
            size={24}
            color={theme.colors.textInverse}
          />
          <Text
            style={[styles.noticeText, { color: theme.colors.textInverse }]}
          >
            Menu not available yet. Owners can add their menu soon!
          </Text>
        </View>
      )}
    </>
  );

  const renderCategory = ({
    item: category,
  }: {
    item: MenuCategoryWithItems;
  }) => (
    <View style={styles.categorySection}>
      <View style={styles.categoryHeader}>
        <Ionicons name="restaurant" size={20} color={theme.colors.primary} />
        <Text style={[styles.categoryName, { color: theme.colors.text }]}>
          {category.name}
        </Text>
      </View>
      {category.description && (
        <Text
          style={[
            styles.categoryDescription,
            { color: theme.colors.textSecondary },
          ]}
        >
          {category.description}
        </Text>
      )}

      {category.items.map((item) => {
        const variants = itemVariants[item.id] || [];
        const hasVariants = item.has_variants && variants.length > 0;
        const currentPrice = hasVariants
          ? getCurrentPrice(item.id, item.base_price || item.price)
          : item.price;

        const isHighlighted = highlightedItem === item.id;

        return (
          <View
            key={item.id}
            ref={(ref) => {
              if (ref) {
                itemRefsMap.current[item.id] = ref;
              }
            }}
            accessible={true}
            accessibilityLabel={menuItemLabel(
              item.name,
              currentPrice,
              item.description ?? undefined,
              item.is_available ?? true,
              item.calories ?? undefined,
            )}
            accessibilityRole="text"
            style={[
              styles.menuItem,
              { backgroundColor: theme.colors.surface },
              isHighlighted && {
                borderColor: theme.colors.primary,
                borderWidth: 2,
              },
              item.is_available === false && styles.unavailableItem,
            ]}
          >
            <View style={styles.itemHeader}>
              <View style={styles.itemTitleRow}>
                <Text style={[styles.itemName, { color: theme.colors.text }]}>
                  {item.name}
                </Text>
              </View>
              <View style={styles.priceContainer}>
                <Text
                  style={[styles.itemPrice, { color: theme.colors.primary }]}
                >
                  {hasVariants ? "from " : ""}₱{currentPrice.toFixed(0)}
                </Text>
                <PriceSparkline
                  menuItemId={item.id}
                  currentPrice={currentPrice}
                  width={50}
                  height={20}
                />
              </View>
            </View>

            {/* Status Badges Row */}
            {(item.is_popular || item.is_available === false) && (
              <View style={styles.statusBadges}>
                {item.is_popular && (
                  <View
                    style={[
                      styles.popularBadge,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  >
                    <Ionicons
                      name="star"
                      size={12}
                      color={theme.colors.textInverse}
                    />
                    <Text
                      style={[
                        styles.popularText,
                        { color: theme.colors.textInverse },
                      ]}
                    >
                      Popular
                    </Text>
                  </View>
                )}
                {item.is_available === false && (
                  <View style={styles.unavailableBadge}>
                    <Ionicons
                      name="close-circle"
                      size={12}
                      color="#C53030"
                    />
                    <Text style={styles.unavailableText}>
                      Not Available
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* Variant Selector */}
            {hasVariants && (
              <View style={styles.variantSelector}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.variantOptions}
                >
                  {variants.map((variant) => {
                    const isSelected = selectedVariants[item.id] === variant.id;
                    return (
                      <SimplePressable
                        key={variant.id}
                        style={[
                          styles.variantOption,
                          {
                            backgroundColor: isSelected
                              ? theme.colors.primary
                              : theme.colors.background,
                            borderColor: isSelected
                              ? theme.colors.primary
                              : theme.colors.border,
                          },
                        ]}
                        onPress={() =>
                          setSelectedVariants((prev) => ({
                            ...prev,
                            [item.id]: variant.id,
                          }))
                        }
                      >
                        <Text
                          style={[
                            styles.variantOptionText,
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

            {/* Smart Food Description with allergen highlighting */}
            {item.description && (
              <SmartFoodDescription
                description={item.description}
                allergens={item.allergens}
                maxLines={3}
              />
            )}

            {/* Calorie Display */}
            {item.calories !== null &&
              item.calories !== undefined &&
              item.calories > 0 && (
                <View style={styles.calorieContainer}>
                  <CalorieDisplay calories={item.calories} compact />
                </View>
              )}

            {/* Allergen Badges */}
            {item.allergens && item.allergens.length > 0 && (
              <View style={styles.allergenContainer}>
                <AllergenBadges allergens={item.allergens} compact />
              </View>
            )}

            {/* Additional details */}
            <View style={styles.itemDetails}>
              {item.spice_level !== null && item.spice_level > 0 && (
                <View style={styles.detailBadge}>
                  <Ionicons name="flame-outline" size={14} color="#EF5350" />
                  <Text
                    style={[
                      styles.detailText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {"🌶️".repeat(item.spice_level)}
                  </Text>
                </View>
              )}
              {item.dietary_tags && item.dietary_tags.length > 0 && (
                <View style={styles.dietaryTags}>
                  {item.dietary_tags.map((tag, index) => (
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

            {/* View Nutritional Info Link */}
            {((item.calories !== null &&
              item.calories !== undefined &&
              item.calories > 0) ||
              (item.allergens && item.allergens.length > 0) ||
              (item.dietary_tags && item.dietary_tags.length > 0)) && (
              <SimplePressable
                style={[
                  styles.viewDetailsLink,
                  { 
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surfaceVariant,
                  },
                  item.is_available === false && { opacity: 0.5 },
                ]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={() => {
                  setSelectedMenuItem(item);
                  setIsNutritionalModalVisible(true);
                }}
                disabled={item.is_available === false}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={14}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.viewDetailsLinkText,
                    { color: theme.colors.primary },
                  ]}
                >
                  Nutritional Info
                </Text>
              </SimplePressable>
            )}
          </View>
        );
      })}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text
          style={[styles.loadingText, { color: theme.colors.textSecondary }]}
        >
          Loading menu...
        </Text>
      </View>
    );
  }

  // In BottomSheet, render in ScrollView (parent handles outer scroll)
  // Outside BottomSheet, use FlatList
  if (useBottomSheet) {
    return (
      <View
        ref={containerRef}
        style={[styles.container, { backgroundColor: theme.colors.surface }]}
      >
        {scrollEnabled ? (
          <ScrollView ref={scrollViewRef} showsVerticalScrollIndicator={false}>
            {renderHeader()}
            {menuCategories.map((category) => (
              <View key={category.id}>
                {renderCategory({ item: category })}
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.scrollContent}>
            {renderHeader()}
            {menuCategories.map((category) => (
              <View key={category.id}>
                {renderCategory({ item: category })}
              </View>
            ))}
          </View>
        )}
        <NutritionalInfoModal
          item={selectedMenuItem}
          isVisible={isNutritionalModalVisible}
          onClose={() => {
            setIsNutritionalModalVisible(false);
            setSelectedMenuItem(null);
          }}
        />
      </View>
    );
  }

  return (
    <>
      {scrollEnabled ? (
        <FlashList
          data={menuCategories}
          keyExtractor={(item: MenuCategoryWithItems) => item.id}
          renderItem={renderCategory}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          {...FLASHLIST_CONFIG}
        />
      ) : (
        <View
          ref={containerRef}
          style={styles.scrollContent}
        >
          {renderHeader()}
          {menuCategories.map((category) => (
            <View key={category.id}>{renderCategory({ item: category })}</View>
          ))}
        </View>
      )}
      <NutritionalInfoModal
        item={selectedMenuItem}
        isVisible={isNutritionalModalVisible}
        onClose={() => {
          setIsNutritionalModalVisible(false);
          setSelectedMenuItem(null);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 20,
    paddingHorizontal: 0, // Let items handle margins
    paddingBottom: 20,
  },
  verificationHeader: {
    marginBottom: 16,
    alignItems: "flex-start",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  loadingText: {
    fontSize: 16,
    marginTop: 12,
  },
  noticeCard: {
    flexDirection: "row",
    padding: 16,
    borderRadius: 16,
    backgroundColor: "white",
    borderWidth: 0,
    marginBottom: 24,
    marginHorizontal: 16,
    gap: 12,
    alignItems: "flex-start",
    // Premium Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  noticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
    color: "#444",
  },
  categorySection: {
    marginBottom: 32, // More space between sections
  },
  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  categoryName: {
    fontSize: 24, // Larger with editorial feel
    fontWeight: "800",
    color: "#1a1a1a",
    letterSpacing: -0.5,
  },
  categoryDescription: {
    fontSize: 15,
    marginBottom: 16,
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  menuItem: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    marginHorizontal: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  itemTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginRight: 12,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  itemPrice: {
    fontSize: 18,
    fontWeight: "700",
  },
  itemDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  popularBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  popularText: {
    fontSize: 11,
    fontWeight: "600",
  },
  statusBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
    marginTop: -4,
  },
  itemDetails: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  detailBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  detailText: {
    fontSize: 12,
  },
  dietaryTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  dietaryTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  dietaryTagText: {
    fontSize: 11,
    fontWeight: "600",
  },
  calorieContainer: {
    marginTop: 8,
    alignSelf: "flex-start",
  },
  allergenContainer: {
    marginTop: 8,
  },
  viewDetailsLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
    alignSelf: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 100,
    borderWidth: 1,
  },
  viewDetailsLinkText: {
    fontSize: 12,
    fontWeight: "600",
  },
  variantSelector: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
  },
  variantLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 8,
  },
  variantOptions: {
    flexDirection: "row",
    gap: 8,
  },
  variantOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    marginRight: 8,
    minWidth: 80,
    alignItems: "center",
  },
  variantOptionText: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
  variantPrice: {
    fontSize: 12,
    fontWeight: "500",
  },
  unavailableBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "#FFF5F5",
    borderWidth: 1,
    borderColor: "#FEB2B2",
  },
  unavailableText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#C53030",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  unavailableItem: {
    opacity: 0.6,
  },
});
