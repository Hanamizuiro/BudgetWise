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
  const menuItemIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchMenu = useCallback(
    async ({ showLoader = false }: { showLoader?: boolean } = {}) => {
      if (refreshInFlightRef.current) {
        refreshQueuedRef.current = true;
        return;
      }

      refreshInFlightRef.current = true;
      let shouldShowLoader = showLoader;

      try {
        do {
          refreshQueuedRef.current = false;
          if (shouldShowLoader && isMountedRef.current) {
            setLoading(true);
          }

          // Use offline-enabled function
          const menu = await getRestaurantMenuOffline(restaurantId);

          if (!isMountedRef.current) {
            return;
          }

          setMenuCategories(menu);
          menuItemIdsRef.current = new Set(
            menu.flatMap((category) => category.items.map((item) => item.id)),
          );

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

              if (!isMountedRef.current) {
                return;
              }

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

          if (!isMountedRef.current) {
            return;
          }

          setItemVariants(variantsMap);
          setSelectedVariants(defaultSelectionsMap);
          shouldShowLoader = false;
        } while (refreshQueuedRef.current);
      } catch (error) {
        logger.error("[MenuTab] Error fetching menu:", error);
      } finally {
        refreshInFlightRef.current = false;
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [restaurantId],
  );

  useEffect(() => {
    fetchMenu({ showLoader: true });
  }, [fetchMenu]);

  // Auto-scroll to highlighted item after menu loads
  useEffect(() => {
    if (highlightedItemId && !loading && menuCategories.length > 0) {
      const clearHighlightLater = () => {
        highlightTimerRef.current = setTimeout(
          () => setHighlightedItem(null),
          2000,
        );
      };

      const scrollToHighlightedItem = (attemptsLeft: number) => {
        if (hasScrolledRef.current) return;

        const itemRef = itemRefsMap.current[highlightedItemId];
        if (!itemRef) {
          if (attemptsLeft > 0) {
            setTimeout(() => scrollToHighlightedItem(attemptsLeft - 1), 150);
          } else {
            logger.warn("[MenuTab] Highlighted item ref unavailable");
          }
          return;
        }

        if (useBottomSheet && onScrollTo && containerRef.current) {
          itemRef.measureLayout(
            containerRef.current,
            (_left, top) => {
              hasScrolledRef.current = true;
              logger.log("[MenuTab] Scrolling to item at y:", top);
              onScrollTo(Math.max(top - 12, 0));
              clearHighlightLater();
            },
            () => {
              if (attemptsLeft > 0) {
                setTimeout(() => scrollToHighlightedItem(attemptsLeft - 1), 120);
              } else {
                logger.warn("[MenuTab] Failed to measure highlighted item");
              }
            },
          );
          return;
        }

        if (scrollViewRef.current) {
          itemRef.measureLayout(
            scrollViewRef.current as any,
            (_left, top) => {
              hasScrolledRef.current = true;
              scrollViewRef.current?.scrollTo({
                y: Math.max(top - 20, 0),
                animated: true,
              });
              clearHighlightLater();
            },
            () => {
              if (attemptsLeft > 0) {
                setTimeout(() => scrollToHighlightedItem(attemptsLeft - 1), 120);
              } else {
                logger.warn("[MenuTab] Failed to measure highlighted item");
              }
            },
          );
          return;
        }

        if (onScrollTo && containerRef.current) {
          itemRef.measureLayout(
            containerRef.current,
            (_left, top) => {
              hasScrolledRef.current = true;
              logger.log("[MenuTab] Calling parent onScrollTo with y:", top);
              onScrollTo(Math.max(top - 12, 0));
              clearHighlightLater();
            },
            () => {
              if (attemptsLeft > 0) {
                setTimeout(() => scrollToHighlightedItem(attemptsLeft - 1), 120);
              } else {
                logger.warn("[MenuTab] Failed to measure highlighted item");
              }
            },
          );
        }
      };

      // Delay initial attempt so layout has settled after tab switch/animation.
      const timer = setTimeout(() => {
        scrollToHighlightedItem(4);
      }, 420);

      return () => {
        clearTimeout(timer);
        // Also clear inner highlight timer to prevent memory leak
        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = null;
        }
      };
    }
  }, [highlightedItemId, loading, menuCategories, onScrollTo, useBottomSheet]);

  // Real-time synchronization: Refresh menu when admin updates it
  useEffect(() => {
    logger.log(
      "[MenuTab] Setting up real-time subscriptions for restaurant:",
      restaurantId,
    );

    // Subscribe to menu items changes
    const menuItemsChannel = subscribeToMenuItemsChanges(
      (payload) => {
        logger.log(
          "[MenuTab] Menu item changed, refreshing menu:",
          payload.eventType,
        );
        fetchMenu();
      },
      restaurantId,
    );

    // Subscribe to menu categories changes
    const categoriesChannel = subscribeToMenuCategoriesChanges(
      (payload) => {
        logger.log(
          "[MenuTab] Menu category changed, refreshing menu:",
          payload.eventType,
        );
        fetchMenu();
      },
      restaurantId,
    );

    // Subscribe to menu item variants changes
    const variantsChannel = subscribeToMenuItemVariantsChanges((payload) => {
      logger.log(
        "[MenuTab] Menu item variant changed, refreshing menu:",
        payload.eventType,
      );
      const variant = (payload.new || payload.old) as
        | { menu_item_id: string }
        | null;
      if (variant && menuItemIdsRef.current.has(variant.menu_item_id)) {
        fetchMenu();
      }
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
        const hasNutritionData =
          item.nutrition_source != null ||
          item.nutrition_fetched_at != null ||
          [
            item.calories,
            item.protein_g,
            item.carbs_g,
            item.fat_g,
            item.fiber_g,
            item.sugar_g,
            item.sodium_mg,
            item.saturated_fat_g,
            item.cholesterol_mg,
            item.serving_size_g,
          ].some((value) => value != null);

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
              item.is_available === false && [styles.unavailableItem, { backgroundColor: theme.colors.background }],
            ]}
          >
            <View style={styles.itemHeader}>
              <View style={styles.itemTitleRow}>
                <Text style={[styles.itemName, { color: theme.colors.text }]}>
                  {item.name}
                </Text>

                <View style={styles.statusRow}>
                  {item.is_popular && (
                    <View style={[styles.popularBadge, { backgroundColor: theme.colors.primary + '15' }]}>
                      <Ionicons name="star" size={10} color={theme.colors.primary} />
                      <Text style={[styles.popularText, { color: theme.colors.primary }]}>Popular</Text>
                    </View>
                  )}
                  {item.is_available === false && (
                    <View style={[styles.unavailableBadge, { borderColor: theme.colors.border, backgroundColor: theme.colors.background }]}>
                      <Text style={[styles.unavailableText, { color: theme.colors.textSecondary }]}>Sold Out</Text>
                    </View>
                  )}
                </View>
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
                  basePrice={item.base_price}
                  width={40}
                  height={16}
                />
              </View>
            </View>

            {/* Description */}
            {item.description && (
              <SmartFoodDescription
                description={item.description}
                allergens={item.allergens}
                maxLines={2}
              />
            )}

            {/* Details Row (Calories, Spice, Dietary) */}
            <View style={styles.detailRow}>
              {item.calories != null && item.calories > 0 && (
                <>
                  <Text style={[styles.detailText, { color: theme.colors.textSecondary }]}>{item.calories} kcal</Text>
                  {(item.spice_level != null || (item.dietary_tags && item.dietary_tags.length > 0)) && (
                    <Text style={[styles.detailSeparator, { color: theme.colors.border }]}>•</Text>
                  )}
                </>
              )}
              
              {item.spice_level != null && item.spice_level > 0 && (
                <>
                  <Text style={[styles.detailText, { color: theme.colors.textSecondary }]}>
                    {"🌶️".repeat(item.spice_level)}
                  </Text>
                  {(item.dietary_tags && item.dietary_tags.length > 0) && (
                    <Text style={[styles.detailSeparator, { color: theme.colors.border }]}>•</Text>
                  )}
                </>
              )}

              {item.dietary_tags && item.dietary_tags.length > 0 && (
                 item.dietary_tags.map((tag, i) => (
                    <View key={i} style={[styles.dietaryTag, { backgroundColor: theme.colors.background }]}>
                        <Text style={[styles.dietaryTagText, { color: theme.colors.textSecondary }]}>{tag}</Text>
                    </View>
                 ))
              )}
            </View>

            {/* Variants */}
            {hasVariants && (
              <View style={styles.variantSelector}>
                <Text style={styles.variantLabel}>Options</Text>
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
                              : "transparent",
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

            {/* Footer Link */}
            {hasNutritionData && (
              <SimplePressable
                style={styles.viewDetailsLink}
                onPress={() => {
                  setSelectedMenuItem(item);
                  setIsNutritionalModalVisible(true);
                }}
              >
                <Text
                  style={[
                    styles.viewDetailsLinkText,
                    { color: theme.colors.primary },
                  ]}
                >
                  View Nutrition Info
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={12}
                  color={theme.colors.primary}
                />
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
    marginHorizontal: 16,
    // Background color handled inline for theme support
    // Premium Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.03)",
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  itemTitleRow: {
    flex: 1,
    marginRight: 12,
  },
  itemName: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
    lineHeight: 22,
    marginBottom: 6,
  },
  priceContainer: {
    alignItems: "flex-end",
    gap: 4,
  },
  itemPrice: {
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  itemDescription: {
    fontSize: 14,
    lineHeight: 22,
    color: "#666",
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  popularBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
    // BG color handled inline
  },
  popularText: {
    fontSize: 11,
    fontWeight: "700",
    // Color handled inline
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  unavailableBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
    borderWidth: 1,
    // Colors handled inline
  },
  unavailableText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  detailSeparator: {
    fontSize: 10,
    marginHorizontal: 2,
  },
  detailText: {
    fontSize: 13,
    fontWeight: "500",
  },
  dietaryTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    // BG handled inline
  },
  dietaryTagText: {
    fontSize: 11,
    fontWeight: "600",
  },
  viewDetailsLink: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
  },
  viewDetailsLinkText: {
    fontSize: 13,
    fontWeight: "600",
  },
  variantSelector: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  variantLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  variantOptions: {
    flexDirection: "row",
    gap: 8,
  },
  variantOption: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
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
  unavailableItem: {
    opacity: 0.7,
  },
});
