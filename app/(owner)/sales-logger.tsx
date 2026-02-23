/**
 * Sales Logger Screen
 * Simple tap-to-log sales interface for restaurant owners
 * Offline-first with sync when back online
 */

import EmptyState from "@/components/common/EmptyState";
import { SalesLoggerSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import { AnimatedCard } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import { DesignTokens } from "@/constants/designTokens";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { checkIsAdmin } from "@/services/adminService";
import {
  getRestaurantMenuOffline,
  MenuCategoryWithItems,
  MenuItem,
} from "@/services/menuService";
import {
  isOnline,
  subscribeToNetworkChanges,
} from "@/services/networkDetector";
import {
  DiningSpot,
  getDiningSpotById,
  getOwnedRestaurants,
} from "@/services/restaurantService";
import {
  DailySummary,
  getOfflineSales,
  getTodaySummary,
  logSale,
  SaleItem,
  syncOfflineSales,
} from "@/services/salesService";
import {
  getOwnerStatus,
  getUserSubmissions,
  SpotSubmission,
} from "@/services/spotSubmissionService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLATLIST_CONFIG } from "@/utils/performance";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

interface CartItem extends SaleItem {
  id: string;
}

// Extended type that can hold either SpotSubmission or DiningSpot
type RestaurantData = SpotSubmission | DiningSpot;

export default function SalesLoggerScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const colors = theme.colors;
  const isCompact = width <= DesignTokens.density.compactWidth;
  const numColumns = isCompact ? 2 : 3;
  const gridPadding = DesignTokens.spacing.base;
  const gridGap = isCompact ? DesignTokens.spacing.sm : DesignTokens.spacing.sm + 2;
  const gridItemSize = useMemo(
    () => (width - gridPadding * 2 - gridGap * (numColumns - 1)) / numColumns,
    [gridGap, gridPadding, numColumns, width],
  );
  const styles = useMemo(
    () => createStyles(theme, gridItemSize, isCompact, insets.bottom),
    [theme, gridItemSize, isCompact, insets.bottom],
  );
  const router = useRouter();
  const params = useLocalSearchParams<{
    adminMode?: string;
    restaurantId?: string;
  }>();
  const isAdminMode = params.adminMode === "true";
  const { showAlert, AlertComponent } = useCustomAlert();

  // State
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryWithItems[]>(
    [],
  );
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [todaySummary, setTodaySummary] = useState<DailySummary | null>(null);
  const [pendingSalesCount, setPendingSalesCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isNetworkOnline, setIsNetworkOnline] = useState(isOnline());
  const [isCompletingSale, setIsCompletingSale] = useState(false);
  const isRealtimeRefreshInProgressRef = React.useRef(false);
  const hasPendingRealtimeRefreshRef = React.useRef(false);

  // Calculate cart total
  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.subtotal, 0);
  }, [cart]);

  const cartItemsCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  // Get items for selected category
  const currentCategoryItems = useMemo(() => {
    if (!selectedCategory) {
      // Show all items flattened
      return menuCategories.flatMap((cat) => cat.items);
    }
    const category = menuCategories.find((cat) => cat.id === selectedCategory);
    return category?.items || [];
  }, [menuCategories, selectedCategory]);

  // Helper to get restaurant ID from either type
  const getRestaurantId = (rest: RestaurantData | null): string | null => {
    if (!rest) return null;
    // DiningSpot has 'id', SpotSubmission has 'dining_spot_id' or 'restaurant_id'
    if ("dining_spot_id" in rest && rest.dining_spot_id)
      return rest.dining_spot_id;
    if ("restaurant_id" in rest && rest.restaurant_id)
      return rest.restaurant_id;
    if ("id" in rest) return rest.id;
    return null;
  };

  // Load restaurant and menu
  const loadData = useCallback(async () => {
    if (!user) return;

    try {
      // Admin mode: verify admin and load restaurant by ID
      if (isAdminMode && params.restaurantId) {
        const isAdmin = await checkIsAdmin(user.id);
        if (!isAdmin) {
          showAlert({
            title: "Access Denied",
            message: "You do not have admin privileges.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        // Load restaurant directly by ID
        const diningSpot = await getDiningSpotById(params.restaurantId);
        if (!diningSpot) {
          showAlert({
            title: "Error",
            message: "Restaurant not found.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        setRestaurant(diningSpot);

        // Load menu
        const menu = await getRestaurantMenuOffline(params.restaurantId);
        setMenuCategories(menu);

        // Load today's summary
        const summary = await getTodaySummary(params.restaurantId);
        setTodaySummary(summary);

        // Check pending offline sales
        const offlineSales = await getOfflineSales(params.restaurantId);
        const pendingCount = offlineSales.filter((s) => !s.synced).length;
        setPendingSalesCount(pendingCount);
      } else {
        // Owner mode: first try to load owned restaurants directly
        const ownedRestaurants = await getOwnedRestaurants(true, true, {
          forceRefresh: true,
        });

        if (ownedRestaurants.length > 0) {
          const selectedRestaurant = ownedRestaurants[0];
          setRestaurant(selectedRestaurant);

          const restaurantId = selectedRestaurant.id;

          // Load menu
          const menu = await getRestaurantMenuOffline(restaurantId);
          setMenuCategories(menu);

          // Load today's summary
          const summary = await getTodaySummary(restaurantId);
          setTodaySummary(summary);

          // Check pending offline sales
          const offlineSales = await getOfflineSales(restaurantId);
          const pendingCount = offlineSales.filter((s) => !s.synced).length;
          setPendingSalesCount(pendingCount);

          setIsLoading(false);
          setIsRefreshing(false);
          return;
        }

        // Fallback: check owner status via spot submissions
        const ownerStatus = await getOwnerStatus(user.id);
        if (!ownerStatus || ownerStatus.verification_status !== "approved") {
          showAlert({
            title: "Access Denied",
            message:
              "You need to be an approved restaurant owner to access sales logging.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        // Get approved submissions
        const submissions = await getUserSubmissions(ownerStatus.id);
        const approved = submissions.filter(
          (s) => s.submission_status === "approved",
        );

        if (approved.length === 0) {
          showAlert({
            title: "No Restaurant",
            message: "You need an approved restaurant to log sales.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        const selectedRestaurant = approved[0];
        setRestaurant(selectedRestaurant);

        const restaurantId =
          selectedRestaurant.dining_spot_id || selectedRestaurant.restaurant_id;

        if (restaurantId) {
          // Load menu
          const menu = await getRestaurantMenuOffline(restaurantId);
          setMenuCategories(menu);

          // Load today's summary
          const summary = await getTodaySummary(restaurantId);
          setTodaySummary(summary);

          // Check pending offline sales
          const offlineSales = await getOfflineSales(restaurantId);
          const pendingCount = offlineSales.filter((s) => !s.synced).length;
          setPendingSalesCount(pendingCount);
        }
      }
    } catch (error) {
      logger.error("[SalesLogger] Error loading data:", error);
      showAlert({
        title: "Error",
        message: "Failed to load data. Please try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user, router, showAlert, isAdminMode, params.restaurantId]);

  // Sync offline sales
  const handleSyncOfflineSales = useCallback(async () => {
    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId || isSyncing) return;

    setIsSyncing(true);
    try {
      const result = await syncOfflineSales(restaurantId);
      if (result.synced > 0) {
        haptics.success();
        // Refresh summary
        const summary = await getTodaySummary(restaurantId);
        setTodaySummary(summary);
      }

      // Update pending count
      const offlineSales = await getOfflineSales(restaurantId);
      const pendingCount = offlineSales.filter((s) => !s.synced).length;
      setPendingSalesCount(pendingCount);
    } catch (error) {
      logger.error("[SalesLogger] Sync error:", error);
    } finally {
      setIsSyncing(false);
    }
  }, [restaurant, isSyncing]);

  // Initial load
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Subscribe to network changes
  useEffect(() => {
    const unsubscribe = subscribeToNetworkChanges((status) => {
      const online = status === "online";
      setIsNetworkOnline(online);
      if (online && pendingSalesCount > 0) {
        handleSyncOfflineSales();
      }
    });

    return () => unsubscribe();
  }, [pendingSalesCount, handleSyncOfflineSales]);

  const refreshFromRealtime = useCallback(async () => {
    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId) return;

    if (isRealtimeRefreshInProgressRef.current) {
      hasPendingRealtimeRefreshRef.current = true;
      return;
    }

    do {
      hasPendingRealtimeRefreshRef.current = false;
      isRealtimeRefreshInProgressRef.current = true;

      const [summary, offlineSales] = await Promise.all([
        getTodaySummary(restaurantId),
        getOfflineSales(restaurantId),
      ]);
      setTodaySummary(summary);
      setPendingSalesCount(offlineSales.filter((s) => !s.synced).length);

      isRealtimeRefreshInProgressRef.current = false;
    } while (hasPendingRealtimeRefreshRef.current);
  }, [restaurant]);

  const salesRealtimeSubscriptions = useMemo(
    () => {
      const restaurantId = getRestaurantId(restaurant);
      if (!restaurantId) return [];
      return [
        {
          table: "sales_transactions",
          channelName: "sales_transactions_changes",
          filter: `dining_spot_id=eq.${restaurantId}`,
        },
      ];
    },
    [restaurant],
  );

  useDomainRealtime({
    domain: "sales",
    subscriptions: salesRealtimeSubscriptions,
    onRefresh: refreshFromRealtime,
    enabled: salesRealtimeSubscriptions.length > 0,
    bufferMs: 350,
  });

  // Add item to cart
  const handleAddItem = (item: MenuItem) => {
    haptics.light();

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex(
        (cartItem) => cartItem.menuItemId === item.id,
      );

      if (existingIndex >= 0) {
        // Increment quantity
        const updated = [...prevCart];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + 1,
          subtotal:
            (updated[existingIndex].quantity + 1) *
            updated[existingIndex].unitPrice,
        };
        return updated;
      }

      // Add new item
      return [
        ...prevCart,
        {
          id: `cart_${Date.now()}_${item.id}`,
          menuItemId: item.id,
          menuItemName: item.name,
          quantity: 1,
          unitPrice: item.price,
          subtotal: item.price,
        },
      ];
    });
  };

  // Remove item from cart
  const handleRemoveItem = (cartItemId: string) => {
    haptics.light();

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex(
        (item) => item.id === cartItemId,
      );
      if (existingIndex < 0) return prevCart;

      const item = prevCart[existingIndex];
      if (item.quantity > 1) {
        // Decrement quantity
        const updated = [...prevCart];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: item.quantity - 1,
          subtotal: (item.quantity - 1) * item.unitPrice,
        };
        return updated;
      }

      // Remove item
      return prevCart.filter((_, i) => i !== existingIndex);
    });
  };

  // Clear cart
  const handleClearCart = () => {
    if (cart.length === 0) return;

    showAlert({
      title: "Clear Cart",
      message: "Are you sure you want to clear all items?",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => {
            haptics.warning();
            setCart([]);
          },
        },
      ],
    });
  };

  // Complete sale
  const handleCompleteSale = async () => {
    if (cart.length === 0) {
      haptics.warning();
      showAlert({
        title: "Empty Cart",
        message: "Add items to the cart before completing a sale.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId) return;

    setIsCompletingSale(true);

    try {
      const saleItems: SaleItem[] = cart.map((item) => ({
        menuItemId: item.menuItemId,
        menuItemName: item.menuItemName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
      }));

      const result = await logSale({
        diningSpotId: restaurantId,
        totalAmount: cartTotal,
        itemsCount: cartItemsCount,
        items: saleItems,
        soldAt: new Date().toISOString(),
      });

      if (result.success) {
        haptics.success();

        // Clear cart
        setCart([]);

        // Refresh summary
        const summary = await getTodaySummary(restaurantId);
        setTodaySummary(summary);

        // Update pending count if sale wasn't synced
        if (!result.sale?.synced) {
          setPendingSalesCount((prev) => prev + 1);
        }

        showAlert({
          title: "Sale Logged!",
          message: `₱${cartTotal.toFixed(2)}`,
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      logger.error("[SalesLogger] Error completing sale:", error);
      haptics.error();
      showAlert({
        title: "Error",
        message: "Failed to complete sale. Please try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsCompletingSale(false);
    }
  };

  // Render menu item
  const renderMenuItem = ({ item, index }: { item: MenuItem; index: number }) => {
    const cartItem = cart.find((c) => c.menuItemId === item.id);
    const quantity = cartItem?.quantity || 0;

    return (
      <AnimatedCard
        delayIndex={index % numColumns}
        style={[
          styles.menuItem,
          {
            backgroundColor: colors.surface,
            borderColor: quantity > 0 ? colors.primary : colors.border,
            borderWidth: quantity > 0 ? 2.5 : 1,
          },
        ]}
      >
        {quantity > 0 && (
          <View
            style={[styles.quantityBadge, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.quantityBadgeText}>{quantity}</Text>
          </View>
        )}
        <View style={styles.menuItemContent}>
          <ThemedText
            variant="small"
            weight="semiBold"
            numberOfLines={2}
            style={styles.menuItemName}
          >
            {item.name}
          </ThemedText>
          <ThemedText
            variant="small"
            weight="bold"
            style={{ color: colors.primary }}
          >
            ₱{item.price.toFixed(0)}
          </ThemedText>
        </View>

        {/* Plus/Minus Buttons */}
        <View style={styles.menuItemControls}>
          {quantity > 0 && (
            <SimplePressable
              style={[
                styles.controlButton,
                styles.minusButton,
                {
                  backgroundColor: colors.error + "15",
                  borderColor: colors.error,
                },
              ]}
              onPress={() => cartItem && handleRemoveItem(cartItem.id)}
            >
              <Ionicons name="remove" size={18} color={colors.error} />
            </SimplePressable>
          )}
          <SimplePressable
            style={[
              styles.controlButton,
              styles.plusButton,
              {
                backgroundColor: colors.primary + "15",
                borderColor: colors.primary,
              },
              ]}
              onPress={() => handleAddItem(item)}
            >
            <Ionicons name="add" size={18} color={colors.primary} />
          </SimplePressable>
        </View>
      </AnimatedCard>
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <SalesLoggerSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {AlertComponent}

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </SimplePressable>
        <View style={styles.headerContent}>
          <ThemedText variant="h4" weight="bold">
            Sales Logger
          </ThemedText>
          {isAdminMode && (
            <ThemedText variant="small" color="secondary">
              {restaurant?.name}
            </ThemedText>
          )}
        </View>
        <View style={styles.headerRight}>
          {/* Network indicator */}
          <View
            style={[
              styles.networkIndicator,
              {
                backgroundColor: isNetworkOnline
                  ? colors.success
                  : colors.warning,
              },
            ]}
          />
          {/* Pending sales badge */}
          {pendingSalesCount > 0 && (
            <SimplePressable
              style={[styles.pendingBadge, { backgroundColor: colors.error }]}
              onPress={handleSyncOfflineSales}
              disabled={isSyncing}
            >
              {isSyncing ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <>
                  <Ionicons name="cloud-upload" size={14} color="white" />
                  <Text style={styles.pendingBadgeText}>
                    {pendingSalesCount}
                  </Text>
                </>
              )}
            </SimplePressable>
          )}
        </View>
      </View>
      <View style={styles.syncStatusWrap}>
        <DomainSyncStatus domain="sales" />
      </View>

      {/* Today's Summary Strip */}
      {todaySummary && (
        <SimplePressable
          style={[styles.summaryStrip, { backgroundColor: colors.surface }]}
          onPress={() => {
            const restaurantId = getRestaurantId(restaurant);
            if (isAdminMode && restaurantId) {
              safePush(
                `/(owner)/sales-history?adminMode=true&restaurantId=${restaurantId}` as any,
              );
            } else {
              safePush("/(owner)/sales-history" as any);
            }
          }}
        >
          <View style={styles.summaryItem}>
            <ThemedText variant="small" color="secondary">
              Today
            </ThemedText>
            <ThemedText
              variant="body"
              weight="bold"
              style={{ color: colors.primary }}
            >
              ₱{todaySummary.totalRevenue.toFixed(0)}
            </ThemedText>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <ThemedText variant="small" color="secondary">
              Sales
            </ThemedText>
            <ThemedText variant="body" weight="bold">
              {todaySummary.totalTransactions}
            </ThemedText>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <ThemedText variant="small" color="secondary">
              Items
            </ThemedText>
            <ThemedText variant="body" weight="bold">
              {todaySummary.totalItemsSold}
            </ThemedText>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textSecondary}
          />
        </SimplePressable>
      )}

      {/* Category Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoryTabs}
        contentContainerStyle={styles.categoryTabsContent}
      >
        <SimplePressable
          style={[
            styles.categoryTab,
            {
              backgroundColor:
                selectedCategory === null ? colors.primary : colors.surface,
              borderColor: colors.border,
            },
          ]}
          onPress={() => setSelectedCategory(null)}
        >
          <ThemedText
            variant="small"
            weight="semiBold"
            style={{ color: selectedCategory === null ? "white" : colors.text }}
          >
            All
          </ThemedText>
        </SimplePressable>
        {menuCategories.map((category) => (
          <SimplePressable
            key={category.id}
            style={[
              styles.categoryTab,
              {
                backgroundColor:
                  selectedCategory === category.id
                    ? colors.primary
                    : colors.surface,
                borderColor: colors.border,
              },
            ]}
            onPress={() => setSelectedCategory(category.id)}
          >
            <ThemedText
              variant="small"
              weight="semiBold"
              style={{
                color: selectedCategory === category.id ? "white" : colors.text,
              }}
            >
              {category.name}
            </ThemedText>
          </SimplePressable>
        ))}
      </ScrollView>

      {/* Menu Grid */}
      <FlatList
        key={`sales-grid-${numColumns}`}
        data={currentCategoryItems}
        renderItem={renderMenuItem}
        keyExtractor={(item) => item.id}
        numColumns={numColumns}
        contentContainerStyle={styles.menuGrid}
        columnWrapperStyle={styles.menuRow}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadData();
            }}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            variant={isNetworkOnline ? "empty" : "offline"}
            icon="restaurant-outline"
            title="No menu items found"
            description={
              isNetworkOnline
                ? "Add menu items to start logging sales."
                : "You're offline and this stall has no cached menu yet."
            }
            compact
          />
        }
        {...FLATLIST_CONFIG}
      />

      {/* Cart & Payment */}
      <View
        style={[
          styles.cartSection,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      >
        {/* Cart items count */}
        <View style={styles.cartHeader}>
          <View style={styles.cartInfo}>
            <Ionicons name="cart" size={20} color={colors.text} />
            <ThemedText variant="body" weight="semiBold">
              {cartItemsCount} items
            </ThemedText>
          </View>
          {cart.length > 0 && (
            <SimplePressable onPress={handleClearCart}>
              <ThemedText variant="small" style={{ color: colors.error }}>
                Clear
              </ThemedText>
            </SimplePressable>
          )}
        </View>

        {/* Cart items preview */}
        {cart.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.cartItems}
          >
            {cart.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.cartItem,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <SimplePressable
                  style={[
                    styles.cartControlBtn,
                    { backgroundColor: colors.error + "15" },
                  ]}
                  onPress={() => handleRemoveItem(item.id)}
                >
                  <Ionicons name="remove" size={14} color={colors.error} />
                </SimplePressable>
                <View style={styles.cartItemInfo}>
                  <Text
                    style={[styles.cartItemName, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {item.menuItemName}
                  </Text>
                  <Text style={[styles.cartItemQty, { color: colors.primary }]}>
                    ×{item.quantity}
                  </Text>
                </View>
                <SimplePressable
                  style={[
                    styles.cartControlBtn,
                    { backgroundColor: colors.primary + "15" },
                  ]}
                  onPress={() => {
                    const menuItem =
                      currentCategoryItems.find(
                        (m) => m.id === item.menuItemId,
                      ) ||
                      menuCategories
                        .flatMap((c) => c.items)
                        .find((m) => m.id === item.menuItemId);
                    if (menuItem) handleAddItem(menuItem);
                  }}
                >
                  <Ionicons name="add" size={14} color={colors.primary} />
                </SimplePressable>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Complete sale button */}
        <SimplePressable
          style={[
            styles.completeSaleButton,
            {
              backgroundColor: cart.length > 0 ? colors.primary : colors.border,
            },
          ]}
          onPress={handleCompleteSale}
          disabled={cart.length === 0 || isCompletingSale}
        >
          {isCompletingSale ? (
            <ActivityIndicator size="small" color="white" />
          ) : (
            <>
              <ThemedText
                variant="body"
                weight="bold"
                style={{
                  color:
                    cart.length > 0
                      ? theme.colors.textInverse
                      : colors.textSecondary,
                }}
              >
                Complete Sale
              </ThemedText>
              <ThemedText
                variant="h4"
                weight="bold"
                style={{
                  color:
                    cart.length > 0
                      ? theme.colors.textInverse
                      : colors.textSecondary,
                }}
              >
                ₱{cartTotal.toFixed(0)}
              </ThemedText>
            </>
          )}
        </SimplePressable>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (
  theme: { colors: Record<string, string>; shadows?: Record<string, object> },
  gridItemSize: number,
  isCompact: boolean,
  bottomInset: number,
) =>
  StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: DesignTokens.spacing.base,
      paddingVertical: DesignTokens.spacing.sm + 4,
      borderBottomWidth: 1,
    },
    syncStatusWrap: {
      paddingHorizontal: DesignTokens.spacing.base,
      paddingTop: DesignTokens.spacing.xs + 2,
    },
    backButton: { padding: 4 },
    headerContent: { flex: 1, alignItems: "center" },
    headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
    networkIndicator: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    pendingBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 14,
    },
    pendingBadgeText: {
      color: theme.colors.textInverse,
      fontSize: 12,
      fontWeight: "bold",
    },
    summaryStrip: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: DesignTokens.spacing.md,
      marginHorizontal: DesignTokens.spacing.base,
      marginTop: DesignTokens.spacing.sm + 4,
      borderRadius: DesignTokens.radius.lg,
      ...(theme.shadows?.sm || {}),
    },
    summaryItem: { flex: 1, alignItems: "center" },
    summaryDivider: {
      width: 1,
      height: 32,
      backgroundColor: theme.colors.border,
    },
    categoryTabs: {
      flexGrow: 0,
      flexShrink: 0,
      marginTop: DesignTokens.spacing.sm + 4,
      marginBottom: 8,
    },
    categoryTabsContent: {
      paddingHorizontal: DesignTokens.spacing.base,
      paddingVertical: 8,
      gap: DesignTokens.spacing.sm + 2,
    },
    categoryTab: {
      paddingHorizontal: isCompact ? DesignTokens.spacing.md : DesignTokens.spacing.lg,
      paddingVertical: DesignTokens.spacing.sm + 2,
      borderRadius: DesignTokens.radius.full,
      borderWidth: 1,
    },
    menuGrid: {
      padding: DesignTokens.spacing.base,
      paddingTop: 8,
      paddingBottom: 220 + Math.max(bottomInset, 0),
    },
    menuRow: {
      gap: isCompact ? DesignTokens.spacing.sm : DesignTokens.spacing.sm + 2,
      marginBottom: isCompact ? DesignTokens.spacing.sm : DesignTokens.spacing.sm + 2,
    },
    menuItem: {
      width: gridItemSize,
      aspectRatio: 1,
      borderRadius: DesignTokens.radius.lg,
      padding: isCompact ? DesignTokens.spacing.sm : DesignTokens.spacing.sm + 2,
      paddingBottom: 8,
      position: "relative",
      minHeight: isCompact
        ? DesignTokens.density.compactCardMinHeight
        : DesignTokens.density.comfyCardMinHeight,
      ...(theme.shadows?.sm || {}),
    },
    menuItemContent: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      width: "100%",
    },
    menuItemName: {
      textAlign: "center",
      marginBottom: 4,
      lineHeight: 16,
      fontSize: isCompact
        ? DesignTokens.typography.fontSize.xs
        : DesignTokens.typography.fontSize.sm,
    },
    menuItemControls: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 8,
      marginTop: 4,
    },
    controlButton: {
      width: 30,
      height: 30,
      borderRadius: 15,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1.5,
    },
    plusButton: {},
    minusButton: {},
    quantityBadge: {
      position: "absolute",
      top: -8,
      right: -8,
      minWidth: 26,
      height: 26,
      borderRadius: 13,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 6,
      elevation: 3,
      shadowColor: theme.colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 3,
    },
    quantityBadgeText: {
      color: theme.colors.textInverse,
      fontSize: 13,
      fontWeight: "bold",
    },
    emptyMenu: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 60,
    },
    cartSection: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      paddingHorizontal: DesignTokens.spacing.base,
      paddingTop: DesignTokens.spacing.base,
      paddingBottom: DesignTokens.spacing.xl + Math.max(bottomInset, 0),
      borderTopWidth: 1,
      borderTopLeftRadius: DesignTokens.radius.xl,
      borderTopRightRadius: DesignTokens.radius.xl,
      ...(theme.shadows?.xl || {}),
    },
    cartHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    cartInfo: { flexDirection: "row", alignItems: "center", gap: 8 },
    cartItems: { maxHeight: 48, marginBottom: 10 },
    cartItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 6,
      paddingVertical: 6,
      borderRadius: 24,
      marginRight: 10,
      borderWidth: 1,
    },
    cartControlBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
    },
    cartItemInfo: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    cartItemQty: { fontSize: 13, fontWeight: "bold" },
    cartItemName: { fontSize: 13, maxWidth: 80 },
    completeSaleButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: DesignTokens.spacing.xl,
      paddingVertical: DesignTokens.spacing.base + 2,
      borderRadius: DesignTokens.radius.lg,
      marginTop: 4,
      ...(theme.shadows?.md || {}),
    },
  });

