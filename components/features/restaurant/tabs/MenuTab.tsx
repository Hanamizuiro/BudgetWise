import EmptyState from "@/components/common/EmptyState";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import { NutritionalInfoModal } from "@/components/features/restaurant/NutritionalInfoModal";
import PriceSparkline from "@/components/features/restaurant/PriceSparkline";
import { SmartFoodDescription } from "@/components/features/restaurant/SmartFoodDescription";
import { MenuTabSkeleton } from "@/components/features/restaurant/tabs/TabSkeletons";
import CustomAlert from "@/components/ui/CustomAlert";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { AnimatedCard } from "@/components/ui/motion";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import {
  getMenuVariantsForItems,
  getRestaurantMenuOffline,
  MenuCategoryWithItems,
  MenuItem,
  MenuItemVariant,
} from "@/services/menuService";
import { createPickupOrder } from "@/services/pickupOrderService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { menuItemLabel } from "@/utils/accessibility";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { formatPickupTimeTo12Hour } from "@/utils/pickupDateTime";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { FlashList } from "@shopify/flash-list";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface MenuTabProps {
  restaurantId: string;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
  highlightedItemId?: string; // Menu item to highlight and scroll to
  scrollEnabled?: boolean;
  onScrollTo?: (y: number) => void;
  showPickupActions?: boolean;
}

type CartLine = {
  id: string;
  itemId: string;
  itemName: string;
  variantId?: string;
  variantName?: string;
  unitPrice: number;
  quantity: number;
};

type KioskStep = 1 | 2 | 3;

const formatPickupDate = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatPickupTime = (date: Date) => {
  const hour = `${date.getHours()}`.padStart(2, "0");
  const minute = `${date.getMinutes()}`.padStart(2, "0");
  return `${hour}:${minute}`;
};

const getRoundedPickupDateTime = (now: Date) => {
  const rounded = new Date(now);
  const nextQuarterHour = Math.ceil(rounded.getMinutes() / 15) * 15;
  rounded.setMinutes(nextQuarterHour, 0, 0);
  return rounded;
};

const PICKUP_TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hour = `${Math.floor(index / 4)}`.padStart(2, "0");
  const minute = `${(index % 4) * 15}`.padStart(2, "0");
  return `${hour}:${minute}`;
});

export default function MenuTab({
  restaurantId,
  useBottomSheet = true,
  highlightedItemId,
  scrollEnabled = true,
  onScrollTo,
  showPickupActions = false,
}: MenuTabProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const bottomInset = Math.max(insets.bottom, 0);
  const isCompactScreen = screenWidth <= 360;
  const kioskPalette = useMemo(
    () => ({
      canvas: theme.isDark ? "#0F1115" : theme.colors.surface,
      card: theme.isDark ? "#171A20" : theme.colors.surface,
      cardBorder: theme.isDark ? "#232831" : theme.colors.border,
      subtle: theme.isDark ? "#1C2027" : theme.colors.background,
      subtleBorder: theme.isDark ? "#2B313B" : theme.colors.border,
      footer: theme.isDark ? "#14181E" : theme.colors.surface,
    }),
    [
      theme.isDark,
      theme.colors.surface,
      theme.colors.border,
      theme.colors.background,
    ],
  );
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
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [pickupModalVisible, setPickupModalVisible] = useState(false);
  const [kioskStep, setKioskStep] = useState<KioskStep>(1);
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [pickupNotes, setPickupNotes] = useState("");
  const [isSubmittingPickup, setIsSubmittingPickup] = useState(false);
  const [pickupAlertVisible, setPickupAlertVisible] = useState(false);
  const [pickupAlertTitle, setPickupAlertTitle] = useState("");
  const [pickupAlertMessage, setPickupAlertMessage] = useState("");
  const pickupTimeOptions = useMemo(() => PICKUP_TIME_OPTIONS, []);
  const scrollViewRef = useRef<ScrollView>(null);
  const containerRef = useRef<View>(null);
  const itemRefsMap = useRef<Record<string, View | null>>({});
  const categoryRefsMap = useRef<Record<string, View | null>>({});

  // Timeout refs for cleanup (prevents memory leaks)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasScrolledRef = useRef(false);

  // Reset hasScrolled flag if highlighted item ID changes
  useEffect(() => {
    if (highlightedItemId) {
      hasScrolledRef.current = false;
    }
  }, [highlightedItemId]);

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
              const variantsByItemId = await getMenuVariantsForItems(
                restaurantId,
                itemIds,
              );

              if (!isMountedRef.current) {
                return;
              }

              // Group variants by menu_item_id
              for (const [itemId, variants] of Object.entries(
                variantsByItemId,
              )) {
                variantsMap[itemId] = variants;
                const defaultVariant = variants.find(
                  (variant) => variant.is_default,
                );
                if (defaultVariant) {
                  defaultSelectionsMap[itemId] = defaultVariant.id;
                } else if (variants.length > 0) {
                  defaultSelectionsMap[itemId] = variants[0].id;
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
                setTimeout(
                  () => scrollToHighlightedItem(attemptsLeft - 1),
                  120,
                );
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
                setTimeout(
                  () => scrollToHighlightedItem(attemptsLeft - 1),
                  120,
                );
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
                setTimeout(
                  () => scrollToHighlightedItem(attemptsLeft - 1),
                  120,
                );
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

  useDomainRealtime({
    domain: "menu",
    subscriptions: [
      {
        table: "menu_items",
        channelName: "menu_items_changes",
        filter: `dining_spot_id=eq.${restaurantId}`,
      },
      {
        table: "menu_sections",
        channelName: "menu_sections_changes",
        filter: `dining_spot_id=eq.${restaurantId}`,
      },
      {
        table: "menu_item_variants",
        channelName: "menu_item_variants_changes",
      },
    ],
    onEvent: (payload) => {
      logger.log("[MenuTab] Realtime event:", payload.table, payload.eventType);
    },
    shouldRefresh: (payload) => {
      if (payload.table !== "menu_item_variants") return true;
      const variant = (payload.new || payload.old) as {
        menu_item_id?: string | null;
      } | null;
      if (!variant?.menu_item_id) return true;
      return menuItemIdsRef.current.has(variant.menu_item_id);
    },
    onRefresh: fetchMenu,
    bufferMs: 250,
  });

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

  const cartLines = Object.values(cart);
  const cartItemsCount = cartLines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  );
  const cartTotal = cartLines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );

  const buildLineId = (itemId: string, variantId?: string): string =>
    `${itemId}:${variantId || "base"}`;

  const addToCart = (
    item: MenuItem,
    currentPrice: number,
    variant?: MenuItemVariant,
  ) => {
    const lineId = buildLineId(item.id, variant?.id);
    setCart((prev) => {
      const existing = prev[lineId];
      if (existing) {
        return {
          ...prev,
          [lineId]: { ...existing, quantity: existing.quantity + 1 },
        };
      }

      return {
        ...prev,
        [lineId]: {
          id: lineId,
          itemId: item.id,
          itemName: item.name,
          variantId: variant?.id,
          variantName: variant?.name,
          unitPrice: currentPrice,
          quantity: 1,
        },
      };
    });
  };

  const removeFromCart = (lineId: string) => {
    setCart((prev) => {
      const existing = prev[lineId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const { [lineId]: _deleted, ...rest } = prev;
        return rest;
      }
      return {
        ...prev,
        [lineId]: { ...existing, quantity: existing.quantity - 1 },
      };
    });
  };

  const openPickupFlow = () => {
    const now = new Date();
    const roundedDateTime = getRoundedPickupDateTime(now);
    setKioskStep(1);
    setPickupDate(formatPickupDate(roundedDateTime));
    setPickupTime(formatPickupTime(roundedDateTime));
    setPickupModalVisible(true);
  };

  const jumpToCategory = (categoryId: string) => {
    const categoryRef = categoryRefsMap.current[categoryId];
    if (!categoryRef || !scrollViewRef.current) {
      return;
    }

    categoryRef.measureLayout(
      scrollViewRef.current as any,
      (_left, top) => {
        scrollViewRef.current?.scrollTo({
          y: Math.max(top - 12, 0),
          animated: true,
        });
      },
      () => {
        logger.warn("[MenuTab] Failed to jump to category:", categoryId);
      },
    );
  };

  const submitPickupOrder = async () => {
    const showPickupAlert = (title: string, message: string) => {
      setPickupAlertTitle(title);
      setPickupAlertMessage(message);
      setPickupAlertVisible(true);
    };

    const dateIsValid = /^\d{4}-\d{2}-\d{2}$/.test(pickupDate.trim());
    const timeIsValid = /^\d{2}:\d{2}$/.test(pickupTime.trim());

    if (cartItemsCount === 0) {
      showPickupAlert("Empty Cart", "Add at least one menu item for pickup.");
      return;
    }

    if (!dateIsValid || !timeIsValid) {
      showPickupAlert(
        "Pickup Details Required",
        "Pickup date and time are required before placing the order.",
      );
      return;
    }

    try {
      setIsSubmittingPickup(true);
      const result = await createPickupOrder({
        diningSpotId: restaurantId,
        pickupDate: pickupDate.trim(),
        pickupTime: pickupTime.trim(),
        notes: pickupNotes.trim(),
        items: cartLines.map((line) => ({
          itemId: line.itemId,
          variantId: line.variantId,
          itemName: line.itemName,
          variantName: line.variantName,
          unitPrice: line.unitPrice,
          quantity: line.quantity,
        })),
      });

      if (!result.success) {
        showPickupAlert(
          "Pickup Not Submitted",
          result.message || "Could not submit pickup order right now.",
        );
        return;
      }

      showPickupAlert(
        result.orderId ? "Pickup Submitted" : "Pickup Saved Offline",
        result.message || "Your pickup order was sent to the store.",
      );
      setPickupModalVisible(false);
      setKioskStep(1);
      setPickupDate("");
      setPickupTime("");
      setPickupNotes("");
      setCart({});
    } catch (error) {
      logger.error("[MenuTab] Unexpected pickup submit error:", error);
      showPickupAlert(
        "Pickup Not Submitted",
        "Unexpected error while submitting.",
      );
    } finally {
      setIsSubmittingPickup(false);
    }
  };

  const renderHeader = () => (
    <>
      <View style={styles.syncStatusRow}>
        <DomainSyncStatus domain="menu" />
      </View>
      {showPickupActions && menuCategories.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryChipsRow}
        >
          {menuCategories.map((category) => (
            <SimplePressable
              key={category.id}
              style={[
                styles.categoryChip,
                {
                  backgroundColor: showPickupActions
                    ? kioskPalette.subtle
                    : theme.colors.background,
                  borderColor: showPickupActions
                    ? kioskPalette.subtleBorder
                    : theme.colors.border,
                },
              ]}
              onPress={() => jumpToCategory(category.id)}
            >
              <Text
                style={[styles.categoryChipText, { color: theme.colors.text }]}
              >
                {category.name}
              </Text>
            </SimplePressable>
          ))}
        </ScrollView>
      ) : null}
      {menuCategories.length === 0 && !loading && (
        <EmptyState
          variant="empty"
          icon="restaurant-outline"
          title="Menu Not Available Yet"
          description="This stall has not published menu items yet. Check back soon."
          compact
        />
      )}
    </>
  );

  const renderCategory = ({
    item: category,
  }: {
    item: MenuCategoryWithItems;
  }) => (
    <View
      style={styles.categorySection}
      ref={(ref) => {
        categoryRefsMap.current[category.id] = ref;
      }}
    >
      <View style={styles.categoryHeader}>
        <Ionicons name="restaurant" size={20} color={theme.colors.primary} />
        <Text style={[styles.categoryName, { color: theme.colors.text }]}>
          {category.name}
        </Text>
      </View>
      {category.description ? (
        <Text
          style={[
            styles.categoryDescription,
            { color: theme.colors.textSecondary },
          ]}
        >
          {category.description}
        </Text>
      ) : null}

      {category.items.map((item, itemIndex) => {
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
          >
            <AnimatedCard
              delayIndex={itemIndex}
              style={[
                styles.menuItem,
                hasVariants && styles.menuItemWithVariants,
                {
                  backgroundColor: showPickupActions
                    ? kioskPalette.card
                    : theme.colors.surface,
                  borderColor: showPickupActions
                    ? kioskPalette.cardBorder
                    : theme.isDark
                      ? "rgba(255,255,255,0.08)"
                      : "rgba(15,23,42,0.08)",
                  shadowOpacity: showPickupActions
                    ? theme.isDark
                      ? 0.12
                      : 0.09
                    : theme.isDark
                      ? 0.14
                      : 0.08,
                  elevation: showPickupActions ? 6 : 5,
                },
                isHighlighted && {
                  borderColor: theme.colors.primary,
                  borderWidth: 2,
                },
                item.is_available === false && [
                  styles.unavailableItem,
                  { backgroundColor: theme.colors.background },
                ],
              ]}
            >
              <View style={styles.itemHeader}>
                <View style={styles.itemTitleRow}>
                  <Text style={[styles.itemName, { color: theme.colors.text }]}>
                    {item.name}
                  </Text>

                  <View style={styles.statusRow}>
                    {item.is_popular ? (
                      <View
                        style={[
                          styles.popularBadge,
                          { backgroundColor: theme.colors.primary + "15" },
                        ]}
                      >
                        <Ionicons
                          name="star"
                          size={10}
                          color={theme.colors.primary}
                        />
                        <Text
                          style={[
                            styles.popularText,
                            { color: theme.colors.primary },
                          ]}
                        >
                          Popular
                        </Text>
                      </View>
                    ) : null}
                    {item.is_available === false && (
                      <View
                        style={[
                          styles.unavailableBadge,
                          {
                            borderColor: theme.colors.border,
                            backgroundColor: theme.colors.background,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.unavailableText,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          Sold Out
                        </Text>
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
              {item.description ? (
                <SmartFoodDescription
                  description={item.description}
                  allergens={item.allergens}
                  maxLines={2}
                />
              ) : null}

              {/* Details Row (Calories, Spice, Dietary) */}
              <View style={styles.detailRow}>
                {item.calories != null && item.calories > 0 && (
                  <>
                    <Text
                      style={[
                        styles.detailText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {item.calories} kcal
                    </Text>
                    {item.spice_level != null ||
                    (item.dietary_tags && item.dietary_tags.length > 0) ? (
                      <Text
                        style={[
                          styles.detailSeparator,
                          { color: theme.colors.border },
                        ]}
                      >
                        •
                      </Text>
                    ) : null}
                  </>
                )}

                {item.spice_level != null && item.spice_level > 0 && (
                  <>
                    <Text
                      style={[
                        styles.detailText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {"🌶️".repeat(item.spice_level)}
                    </Text>
                    {item.dietary_tags && item.dietary_tags.length > 0 ? (
                      <Text
                        style={[
                          styles.detailSeparator,
                          { color: theme.colors.border },
                        ]}
                      >
                        •
                      </Text>
                    ) : null}
                  </>
                )}

                {item.dietary_tags && item.dietary_tags.length > 0
                  ? item.dietary_tags.map((tag, i) => (
                      <View
                        key={i}
                        style={[
                          styles.dietaryTag,
                          { backgroundColor: theme.colors.background },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dietaryTagText,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {tag}
                        </Text>
                      </View>
                    ))
                  : null}
              </View>

              {/* Variants */}
              {hasVariants ? (
                <View style={styles.variantSelector}>
                  <Text style={styles.variantLabel}>Options</Text>
                  <View style={styles.variantOptionsGrid}>
                    {variants.map((variant) => {
                      const isSelected =
                        selectedVariants[item.id] === variant.id;
                      const variantLabel = variant.size_value
                        ? `${variant.name} (${variant.size_value})`
                        : variant.name;
                      return (
                        <SimplePressable
                          key={variant.id}
                          style={[
                            styles.variantOption,
                            isCompactScreen && styles.variantOptionCompact,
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
                              isCompactScreen &&
                                styles.variantOptionTextCompact,
                              {
                                color: isSelected
                                  ? theme.colors.textInverse
                                  : theme.colors.text,
                              },
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {variantLabel}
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
                  </View>
                </View>
              ) : null}

              {/* Footer Link */}
              {hasNutritionData ? (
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
              ) : null}

              {showPickupActions && item.is_available !== false ? (
                <View style={styles.cartRow}>
                  {(() => {
                    const selectedVariant = hasVariants
                      ? variants.find((v) => v.id === selectedVariants[item.id])
                      : undefined;
                    const lineId = buildLineId(item.id, selectedVariant?.id);
                    const quantity = cart[lineId]?.quantity ?? 0;

                    return (
                      <View
                        style={[
                          styles.cartQtyControls,
                          {
                            borderColor: showPickupActions
                              ? kioskPalette.subtleBorder
                              : theme.colors.border,
                            backgroundColor: showPickupActions
                              ? kioskPalette.subtle
                              : theme.colors.background,
                          },
                        ]}
                      >
                        <SimplePressable
                          style={styles.qtyControlButton}
                          onPress={() => removeFromCart(lineId)}
                          disabled={quantity <= 0}
                        >
                          <Ionicons
                            name="remove"
                            size={16}
                            color={
                              quantity <= 0
                                ? theme.colors.border
                                : theme.colors.textSecondary
                            }
                          />
                        </SimplePressable>
                        <Text
                          style={[styles.qtyText, { color: theme.colors.text }]}
                        >
                          {quantity}
                        </Text>
                        <SimplePressable
                          style={styles.qtyControlButton}
                          onPress={() =>
                            addToCart(item, currentPrice, selectedVariant)
                          }
                        >
                          <Ionicons
                            name="add"
                            size={16}
                            color={theme.colors.text}
                          />
                        </SimplePressable>
                      </View>
                    );
                  })()}
                </View>
              ) : null}
            </AnimatedCard>
          </View>
        );
      })}
    </View>
  );

  if (loading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.colors.surface },
        ]}
      >
        <MenuTabSkeleton />
      </View>
    );
  }

  // In BottomSheet, render in ScrollView (parent handles outer scroll)
  // Outside BottomSheet, use FlatList
  if (useBottomSheet) {
    return (
      <View
        ref={containerRef}
        style={[
          styles.container,
          {
            backgroundColor: showPickupActions
              ? kioskPalette.canvas
              : theme.colors.surface,
          },
        ]}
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

        {showPickupActions && cartItemsCount > 0 ? (
          <View
            style={[
              styles.kioskFooter,
              {
                backgroundColor: kioskPalette.footer,
                borderColor: kioskPalette.subtleBorder,
                marginBottom: 8 + bottomInset,
              },
            ]}
          >
            <View>
              <Text
                style={[
                  styles.kioskFooterMeta,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {cartItemsCount} items in cart
              </Text>
              <Text
                style={[styles.kioskFooterTotal, { color: theme.colors.text }]}
              >
                ₱{cartTotal.toFixed(0)}
              </Text>
            </View>
            <SimplePressable
              style={[
                styles.kioskFooterButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={openPickupFlow}
            >
              <Text
                style={[
                  styles.kioskFooterButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Review Order
              </Text>
            </SimplePressable>
          </View>
        ) : null}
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
        <>
          {showPickupActions ? (
            <View
              ref={containerRef}
              style={[
                styles.container,
                { backgroundColor: kioskPalette.canvas },
              ]}
            >
              <ScrollView
                ref={scrollViewRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                  styles.kioskScrollContent,
                  { paddingBottom: 104 + bottomInset },
                ]}
              >
                {renderHeader()}
                {menuCategories.map((category) => (
                  <View key={category.id}>
                    {renderCategory({ item: category })}
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : (
            <FlashList
              data={menuCategories}
              keyExtractor={(item: MenuCategoryWithItems) => item.id}
              renderItem={renderCategory}
              ListHeaderComponent={renderHeader}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              estimatedItemSize={300}
              {...FLASHLIST_CONFIG}
            />
          )}
          {showPickupActions && cartItemsCount > 0 ? (
            <View
              style={[
                styles.kioskFooter,
                {
                  borderColor: kioskPalette.subtleBorder,
                  backgroundColor: kioskPalette.footer,
                  position: "absolute",
                  left: 16,
                  right: 16,
                  bottom: 16 + bottomInset,
                  marginHorizontal: 0,
                  marginBottom: 0,
                },
              ]}
            >
              <View>
                <Text
                  style={[
                    styles.kioskFooterMeta,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {cartItemsCount} items in cart
                </Text>
                <Text
                  style={[
                    styles.kioskFooterTotal,
                    { color: theme.colors.text },
                  ]}
                >
                  ₱{cartTotal.toFixed(0)}
                </Text>
              </View>
              <SimplePressable
                style={[
                  styles.kioskFooterButton,
                  { backgroundColor: theme.colors.primary },
                ]}
                onPress={openPickupFlow}
              >
                <Text
                  style={[
                    styles.kioskFooterButtonText,
                    { color: theme.colors.textInverse },
                  ]}
                >
                  Review Order
                </Text>
              </SimplePressable>
            </View>
          ) : null}
        </>
      ) : (
        <View ref={containerRef} style={styles.scrollContent}>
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

      {showPickupActions ? (
        <Modal
          visible={pickupModalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setPickupModalVisible(false)}
        >
          <KeyboardAvoidingView
            style={styles.kioskBackdrop}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
          >
            <View
              style={[
                styles.kioskModal,
                {
                  backgroundColor: kioskPalette.footer,
                  borderColor: kioskPalette.subtleBorder,
                  paddingBottom: 16 + bottomInset,
                },
              ]}
            >
              <ScrollView
                style={styles.kioskModalScroll}
                contentContainerStyle={[
                  styles.kioskModalScrollContent,
                  { paddingBottom: 8 + bottomInset },
                ]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.kioskHeader}>
                  <Text
                    style={[styles.kioskTitle, { color: theme.colors.text }]}
                  >
                    Pickup Hub
                  </Text>
                  <SimplePressable onPress={() => setPickupModalVisible(false)}>
                    <Ionicons
                      name="close"
                      size={22}
                      color={theme.colors.textSecondary}
                    />
                  </SimplePressable>
                </View>

                <Text
                  style={[
                    styles.kioskStep,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Step {kioskStep} of 3
                </Text>

                {kioskStep === 1 && (
                  <View style={styles.kioskBody}>
                    {cartLines.length === 0 ? (
                      <Text
                        style={[
                          styles.kioskEmptyText,
                          { color: theme.colors.textSecondary },
                        ]}
                      >
                        Your cart is empty. Add menu items first.
                      </Text>
                    ) : (
                      <ScrollView style={{ maxHeight: 240 }}>
                        {cartLines.map((line) => (
                          <View key={line.id} style={styles.kioskLine}>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[
                                  styles.kioskLineName,
                                  { color: theme.colors.text },
                                ]}
                              >
                                {line.itemName}
                              </Text>
                              {line.variantName ? (
                                <Text
                                  style={[
                                    styles.kioskLineMeta,
                                    { color: theme.colors.textSecondary },
                                  ]}
                                >
                                  {line.variantName}
                                </Text>
                              ) : null}
                            </View>
                            <Text
                              style={[
                                styles.kioskLineMeta,
                                { color: theme.colors.textSecondary },
                              ]}
                            >
                              x{line.quantity}
                            </Text>
                            <Text
                              style={[
                                styles.kioskLinePrice,
                                { color: theme.colors.text },
                              ]}
                            >
                              ₱{(line.quantity * line.unitPrice).toFixed(0)}
                            </Text>
                          </View>
                        ))}
                      </ScrollView>
                    )}
                    <Text
                      style={[
                        styles.kioskSummaryTotal,
                        { color: theme.colors.text },
                      ]}
                    >
                      Total: ₱{cartTotal.toFixed(0)}
                    </Text>
                  </View>
                )}

                {kioskStep === 2 && (
                  <View style={styles.kioskBody}>
                    <Text
                      style={[
                        styles.kioskFieldLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Pickup Date
                    </Text>
                    <View
                      style={[
                        styles.kioskStaticField,
                        {
                          borderColor: theme.colors.border,
                          backgroundColor: kioskPalette.subtle,
                        },
                      ]}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={16}
                        color={theme.colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.kioskStaticFieldText,
                          { color: theme.colors.text },
                        ]}
                      >
                        {pickupDate}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.kioskFieldLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Pickup Time
                    </Text>
                    <View
                      style={[
                        styles.kioskPickerWrapper,
                        {
                          borderColor: theme.colors.border,
                          backgroundColor: kioskPalette.subtle,
                        },
                      ]}
                    >
                      <Picker
                        selectedValue={pickupTime}
                        onValueChange={(value) => setPickupTime(value)}
                        style={[
                          styles.kioskPicker,
                          { color: theme.colors.text },
                        ]}
                      >
                        {pickupTimeOptions.map((timeOption) => (
                          <Picker.Item
                            key={timeOption}
                            label={formatPickupTimeTo12Hour(timeOption)}
                            value={timeOption}
                          />
                        ))}
                      </Picker>
                    </View>
                    <Text
                      style={[
                        styles.kioskFieldLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Notes (optional)
                    </Text>
                    <TextInput
                      value={pickupNotes}
                      onChangeText={setPickupNotes}
                      placeholder="No onions, extra spicy..."
                      placeholderTextColor={theme.colors.textSecondary}
                      style={[
                        styles.kioskInput,
                        styles.kioskInputMultiline,
                        {
                          borderColor: theme.colors.border,
                          color: theme.colors.text,
                        },
                      ]}
                      multiline
                    />
                  </View>
                )}

                {kioskStep === 3 && (
                  <View style={styles.kioskBody}>
                    <Text
                      style={[
                        styles.kioskConfirmText,
                        { color: theme.colors.text },
                      ]}
                    >
                      Confirm pickup order
                    </Text>
                    <Text
                      style={[
                        styles.kioskConfirmMeta,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {cartItemsCount} items • ₱{cartTotal.toFixed(0)}
                    </Text>
                    <Text
                      style={[
                        styles.kioskConfirmMeta,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {pickupDate || "--"} at{" "}
                      {pickupTime ? formatPickupTimeTo12Hour(pickupTime) : "--"}
                    </Text>
                    {pickupNotes ? (
                      <Text
                        style={[
                          styles.kioskConfirmMeta,
                          { color: theme.colors.textSecondary },
                        ]}
                      >
                        Notes: {pickupNotes}
                      </Text>
                    ) : null}
                  </View>
                )}

                <View
                  style={[styles.kioskActions, { paddingBottom: bottomInset }]}
                >
                  <SimplePressable
                    style={[
                      styles.kioskSecondaryBtn,
                      { borderColor: theme.colors.border },
                    ]}
                    onPress={() =>
                      setKioskStep((prev) =>
                        prev > 1 ? ((prev - 1) as KioskStep) : prev,
                      )
                    }
                  >
                    <Text
                      style={[
                        styles.kioskSecondaryBtnText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Back
                    </Text>
                  </SimplePressable>

                  {kioskStep < 3 ? (
                    <SimplePressable
                      style={[
                        styles.kioskPrimaryBtn,
                        { backgroundColor: theme.colors.primary },
                      ]}
                      onPress={() =>
                        setKioskStep((prev) =>
                          prev < 3 ? ((prev + 1) as KioskStep) : prev,
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.kioskPrimaryBtnText,
                          { color: theme.colors.textInverse },
                        ]}
                      >
                        Next
                      </Text>
                    </SimplePressable>
                  ) : (
                    <SimplePressable
                      style={[
                        styles.kioskPrimaryBtn,
                        { backgroundColor: theme.colors.primary },
                      ]}
                      onPress={submitPickupOrder}
                      disabled={isSubmittingPickup}
                    >
                      <Text
                        style={[
                          styles.kioskPrimaryBtnText,
                          { color: theme.colors.textInverse },
                        ]}
                      >
                        {isSubmittingPickup
                          ? "Submitting..."
                          : "Place Pickup Order"}
                      </Text>
                    </SimplePressable>
                  )}
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}
      <CustomAlert
        visible={pickupAlertVisible}
        title={pickupAlertTitle}
        message={pickupAlertMessage}
        onClose={() => setPickupAlertVisible(false)}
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
    paddingVertical: 8,
  },
  categorySection: {
    marginBottom: 32, // More space between sections
  },
  syncStatusRow: {
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  categoryChipsRow: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 8,
  },
  categoryChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  categoryName: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  categoryDescription: {
    fontSize: 15,
    marginBottom: 16,
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  menuItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    marginBottom: 12,
    marginHorizontal: 14,
    // Background color handled inline for theme support
    // Premium Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 5,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  menuItemWithVariants: {
    paddingVertical: 11,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  itemTitleRow: {
    flex: 1,
    marginRight: 12,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.3,
    lineHeight: 20,
    marginBottom: 4,
  },
  priceContainer: {
    alignItems: "flex-end",
    gap: 2,
    minWidth: 84,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    textAlign: "right",
  },
  itemDescription: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  popularBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100,
    // BG color handled inline
  },
  popularText: {
    fontSize: 10.5,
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
    gap: 5,
    marginTop: 2,
  },
  detailSeparator: {
    fontSize: 10,
    marginHorizontal: 2,
  },
  detailText: {
    fontSize: 12,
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
    marginTop: 8,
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
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  variantLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    marginBottom: 5,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  variantOptionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    gap: 5,
  },
  variantOption: {
    flexBasis: "48%",
    flexGrow: 0,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    minWidth: 108,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  variantOptionCompact: {
    flexBasis: "100%",
    minWidth: 0,
    paddingHorizontal: 10,
  },
  variantOptionText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 0,
    textAlign: "left",
    lineHeight: 15,
  },
  variantOptionTextCompact: {
    fontSize: 11.5,
    lineHeight: 14,
  },
  variantPrice: {
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  cartRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
  },
  cartQtyControls: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    minWidth: 128,
    gap: 6,
  },
  qtyControlButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyText: {
    minWidth: 24,
    textAlign: "center",
    fontSize: 12.5,
    fontWeight: "700",
  },
  kioskFooter: {
    marginTop: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kioskScrollContent: {
    paddingBottom: 104,
  },
  kioskFooterMeta: {
    fontSize: 12,
    fontWeight: "500",
  },
  kioskFooterTotal: {
    fontSize: 18,
    fontWeight: "800",
  },
  kioskFooterButton: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  kioskFooterButtonText: {
    color: "transparent",
    fontSize: 12,
    fontWeight: "700",
  },
  kioskBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  kioskModal: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    minHeight: 420,
    maxHeight: "90%",
  },
  kioskModalScroll: {
    flexGrow: 0,
  },
  kioskModalScrollContent: {
    paddingBottom: 8,
  },
  kioskHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  kioskTitle: {
    fontSize: 20,
    fontWeight: "800",
  },
  kioskStep: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 12,
  },
  kioskBody: {
    minHeight: 152,
    gap: 10,
  },
  kioskEmptyText: {
    fontSize: 14,
  },
  kioskLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  kioskLineName: {
    fontSize: 14,
    fontWeight: "700",
  },
  kioskLineMeta: {
    fontSize: 12,
    fontWeight: "500",
  },
  kioskLinePrice: {
    fontSize: 13,
    fontWeight: "700",
  },
  kioskSummaryTotal: {
    marginTop: 8,
    fontSize: 18,
    fontWeight: "800",
  },
  kioskFieldLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  kioskInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 14,
  },
  kioskInputMultiline: {
    minHeight: 82,
    textAlignVertical: "top",
  },
  kioskStaticField: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  kioskStaticFieldText: {
    fontSize: 14,
    fontWeight: "600",
  },
  kioskPickerWrapper: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: "hidden",
    minHeight: 44,
  },
  kioskPicker: {
    height: 48,
  },
  kioskConfirmText: {
    fontSize: 18,
    fontWeight: "800",
  },
  kioskConfirmMeta: {
    fontSize: 14,
    lineHeight: 20,
  },
  kioskActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
  },
  kioskSecondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  kioskSecondaryBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  kioskPrimaryBtn: {
    flex: 1.65,
    borderRadius: 12,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  kioskPrimaryBtnText: {
    color: "transparent",
    fontSize: 14,
    fontWeight: "800",
  },
  unavailableItem: {
    opacity: 0.7,
  },
});
