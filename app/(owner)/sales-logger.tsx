/**
 * Sales Logger Screen
 * Simple tap-to-log sales interface for restaurant owners
 * Offline-first with sync when back online
 */

import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getRestaurantMenuOffline, MenuCategoryWithItems, MenuItem } from '@/services/menuService';
import { isOnline, subscribeToNetworkChanges } from '@/services/networkDetector';
import {
  DailySummary,
  getOfflineSales,
  getTodaySummary,
  logSale,
  SaleItem,
  syncOfflineSales,
} from '@/services/salesService';
import { getOwnerStatus, getUserSubmissions, SpotSubmission } from '@/services/spotSubmissionService';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { safePush } from '@/utils/router';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_ITEM_SIZE = (SCREEN_WIDTH - 48 - 16) / 3; // 3 columns with gaps

interface CartItem extends SaleItem {
    id: string;
}

export default function SalesLoggerScreen() {
    const { user } = useAuth();
    const { theme } = useTheme();
    const colors = theme.colors;
    const router = useRouter();
    const { showAlert, AlertComponent } = useCustomAlert();

    // State
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [restaurant, setRestaurant] = useState<SpotSubmission | null>(null);
    const [menuCategories, setMenuCategories] = useState<MenuCategoryWithItems[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [todaySummary, setTodaySummary] = useState<DailySummary | null>(null);
    const [pendingSalesCount, setPendingSalesCount] = useState(0);
    const [isSyncing, setIsSyncing] = useState(false);
    const [isNetworkOnline, setIsNetworkOnline] = useState(isOnline());
    const [isCompletingSale, setIsCompletingSale] = useState(false);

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
            return menuCategories.flatMap(cat => cat.items);
        }
        const category = menuCategories.find(cat => cat.id === selectedCategory);
        return category?.items || [];
    }, [menuCategories, selectedCategory]);

    // Load restaurant and menu
    const loadData = useCallback(async () => {
        if (!user) return;

        try {
            // Get owner status
            const ownerStatus = await getOwnerStatus(user.id);
            if (!ownerStatus || ownerStatus.verification_status !== 'approved') {
                showAlert({
                    title: 'Access Denied',
                    message: 'You need to be an approved restaurant owner to access sales logging.',
                    buttons: [{ text: 'OK', onPress: () => router.back() }],
                });
                return;
            }

            // Get approved submissions
            const submissions = await getUserSubmissions(ownerStatus.id);
            const approved = submissions.filter(s => s.submission_status === 'approved');

            if (approved.length === 0) {
                showAlert({
                    title: 'No Restaurant',
                    message: 'You need an approved restaurant to log sales.',
                    buttons: [{ text: 'OK', onPress: () => router.back() }],
                });
                return;
            }

            const selectedRestaurant = approved[0];
            setRestaurant(selectedRestaurant);

            const restaurantId = selectedRestaurant.dining_spot_id || selectedRestaurant.restaurant_id;

            if (restaurantId) {
                // Load menu
                const menu = await getRestaurantMenuOffline(restaurantId);
                setMenuCategories(menu);

                // Load today's summary
                const summary = await getTodaySummary(restaurantId);
                setTodaySummary(summary);

                // Check pending offline sales
                const offlineSales = await getOfflineSales(restaurantId);
                const pendingCount = offlineSales.filter(s => !s.synced).length;
                setPendingSalesCount(pendingCount);
            }
        } catch (error) {
            logger.error('[SalesLogger] Error loading data:', error);
            showAlert({
                title: 'Error',
                message: 'Failed to load data. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user, router, showAlert]);

    // Sync offline sales
    const handleSyncOfflineSales = useCallback(async () => {
        const restaurantId = restaurant?.dining_spot_id || restaurant?.restaurant_id;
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
            const pendingCount = offlineSales.filter(s => !s.synced).length;
            setPendingSalesCount(pendingCount);
        } catch (error) {
            logger.error('[SalesLogger] Sync error:', error);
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
            const online = status === 'online';
            setIsNetworkOnline(online);
            if (online && pendingSalesCount > 0) {
                handleSyncOfflineSales();
            }
        });

        return () => unsubscribe();
    }, [pendingSalesCount, handleSyncOfflineSales]);

    // Add item to cart
    const handleAddItem = (item: MenuItem) => {
        haptics.light();

        setCart(prevCart => {
            const existingIndex = prevCart.findIndex(
                cartItem => cartItem.menuItemId === item.id
            );

            if (existingIndex >= 0) {
                // Increment quantity
                const updated = [...prevCart];
                updated[existingIndex] = {
                    ...updated[existingIndex],
                    quantity: updated[existingIndex].quantity + 1,
                    subtotal: (updated[existingIndex].quantity + 1) * updated[existingIndex].unitPrice,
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

        setCart(prevCart => {
            const existingIndex = prevCart.findIndex(item => item.id === cartItemId);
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
            title: 'Clear Cart',
            message: 'Are you sure you want to clear all items?',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Clear',
                    style: 'destructive',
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
                title: 'Empty Cart',
                message: 'Add items to the cart before completing a sale.',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        const restaurantId = restaurant?.dining_spot_id || restaurant?.restaurant_id;
        if (!restaurantId) return;

        setIsCompletingSale(true);

        try {
            const saleItems: SaleItem[] = cart.map(item => ({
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
                    setPendingSalesCount(prev => prev + 1);
                }

                showAlert({
                    title: 'Sale Logged! 🎉',
                    message: `₱${cartTotal.toFixed(2)} - ${result.sale?.synced ? 'Synced' : 'Saved offline'}`,
                    buttons: [{ text: 'OK' }],
                });
            }
        } catch (error) {
            logger.error('[SalesLogger] Error completing sale:', error);
            haptics.error();
            showAlert({
                title: 'Error',
                message: 'Failed to complete sale. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsCompletingSale(false);
        }
    };

    // Render menu item
    const renderMenuItem = ({ item }: { item: MenuItem }) => {
        const cartItem = cart.find(c => c.menuItemId === item.id);
        const quantity = cartItem?.quantity || 0;

        return (
            <TouchableOpacity
                style={[
                    styles.menuItem,
                    {
                        backgroundColor: colors.surface,
                        borderColor: quantity > 0 ? colors.primary : colors.border,
                        borderWidth: quantity > 0 ? 2 : 1,
                    },
                ]}
                onPress={() => handleAddItem(item)}
                activeOpacity={0.7}
            >
                {quantity > 0 && (
                    <View style={[styles.quantityBadge, { backgroundColor: colors.primary }]}>
                        <Text style={styles.quantityBadgeText}>{quantity}</Text>
                    </View>
                )}
                <ThemedText
                    variant="small"
                    weight="semiBold"
                    numberOfLines={2}
                    style={styles.menuItemName}
                >
                    {item.name}
                </ThemedText>
                <ThemedText variant="small" style={{ color: colors.primary, fontWeight: 'bold' }}>
                    ₱{item.price.toFixed(0)}
                </ThemedText>
            </TouchableOpacity>
        );
    };

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={colors.primary} />
                <ThemedText variant="body" style={{ marginTop: 16 }}>
                    Loading...
                </ThemedText>
            </View>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {AlertComponent}

            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.headerCenter}>
                    <ThemedText variant="h4" weight="bold">Sales Logger</ThemedText>
                    <ThemedText variant="small" color="secondary">
                        {restaurant?.name}
                    </ThemedText>
                </View>
                <View style={styles.headerRight}>
                    {/* Network indicator */}
                    <View
                        style={[
                            styles.networkIndicator,
                            { backgroundColor: isNetworkOnline ? colors.success : colors.warning },
                        ]}
                    />
                    {/* Pending sales badge */}
                    {pendingSalesCount > 0 && (
                        <TouchableOpacity
                            style={[styles.pendingBadge, { backgroundColor: colors.error }]}
                            onPress={handleSyncOfflineSales}
                            disabled={isSyncing}
                        >
                            {isSyncing ? (
                                <ActivityIndicator size="small" color={colors.textInverse} />
                            ) : (
                                <>
                                    <Ionicons name="cloud-upload" size={14} color="white" />
                                    <Text style={styles.pendingBadgeText}>{pendingSalesCount}</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* Today's Summary Strip */}
            {todaySummary && (
                <TouchableOpacity
                    style={[styles.summaryStrip, { backgroundColor: colors.surface }]}
                    onPress={() => safePush('/(owner)/sales-history' as any)}
                >
                    <View style={styles.summaryItem}>
                        <ThemedText variant="small" color="secondary">Today</ThemedText>
                        <ThemedText variant="body" weight="bold" style={{ color: colors.primary }}>
                            ₱{todaySummary.totalRevenue.toFixed(0)}
                        </ThemedText>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryItem}>
                        <ThemedText variant="small" color="secondary">Sales</ThemedText>
                        <ThemedText variant="body" weight="bold">
                            {todaySummary.totalTransactions}
                        </ThemedText>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryItem}>
                        <ThemedText variant="small" color="secondary">Items</ThemedText>
                        <ThemedText variant="body" weight="bold">
                            {todaySummary.totalItemsSold}
                        </ThemedText>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
            )}

            {/* Category Tabs */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.categoryTabs}
                contentContainerStyle={styles.categoryTabsContent}
            >
                <TouchableOpacity
                    style={[
                        styles.categoryTab,
                        {
                            backgroundColor: selectedCategory === null ? colors.primary : colors.surface,
                            borderColor: colors.border,
                        },
                    ]}
                    onPress={() => setSelectedCategory(null)}
                >
                    <ThemedText
                        variant="small"
                        weight="semiBold"
                        style={{ color: selectedCategory === null ? 'white' : colors.text }}
                    >
                        All
                    </ThemedText>
                </TouchableOpacity>
                {menuCategories.map(category => (
                    <TouchableOpacity
                        key={category.id}
                        style={[
                            styles.categoryTab,
                            {
                                backgroundColor: selectedCategory === category.id ? colors.primary : colors.surface,
                                borderColor: colors.border,
                            },
                        ]}
                        onPress={() => setSelectedCategory(category.id)}
                    >
                        <ThemedText
                            variant="small"
                            weight="semiBold"
                            style={{ color: selectedCategory === category.id ? 'white' : colors.text }}
                        >
                            {category.name}
                        </ThemedText>
                    </TouchableOpacity>
                ))}
            </ScrollView>

            {/* Menu Grid */}
            <FlatList
                data={currentCategoryItems}
                renderItem={renderMenuItem}
                keyExtractor={item => item.id}
                numColumns={3}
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
                    <View style={styles.emptyMenu}>
                        <Ionicons name="restaurant-outline" size={48} color={colors.textSecondary} />
                        <ThemedText variant="body" color="secondary" style={{ marginTop: 12 }}>
                            No menu items found
                        </ThemedText>
                    </View>
                }
                {...FLATLIST_CONFIG}
            />

            {/* Cart & Payment */}
            <View style={[styles.cartSection, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
                {/* Cart items count */}
                <View style={styles.cartHeader}>
                    <View style={styles.cartInfo}>
                        <Ionicons name="cart" size={20} color={colors.text} />
                        <ThemedText variant="body" weight="semiBold">
                            {cartItemsCount} items
                        </ThemedText>
                    </View>
                    {cart.length > 0 && (
                        <TouchableOpacity onPress={handleClearCart}>
                            <ThemedText variant="small" style={{ color: colors.error }}>
                                Clear
                            </ThemedText>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Cart items preview */}
                {cart.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.cartItems}>
                        {cart.map(item => (
                            <TouchableOpacity
                                key={item.id}
                                style={[styles.cartItem, { backgroundColor: colors.background }]}
                                onPress={() => handleRemoveItem(item.id)}
                            >
                                <Text style={[styles.cartItemQty, { color: colors.primary }]}>
                                    {item.quantity}x
                                </Text>
                                <Text style={[styles.cartItemName, { color: colors.text }]} numberOfLines={1}>
                                    {item.menuItemName}
                                </Text>
                                <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                )}

                {/* Complete sale button */}
                <TouchableOpacity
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
                                style={{ color: cart.length > 0 ? 'white' : colors.textSecondary }}
                            >
                                Complete Sale
                            </ThemedText>
                            <ThemedText
                                variant="h4"
                                weight="bold"
                                style={{ color: cart.length > 0 ? 'white' : colors.textSecondary }}
                            >
                                ₱{cartTotal.toFixed(0)}
                            </ThemedText>
                        </>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    backButton: { padding: 4 },
    headerCenter: { flex: 1, marginLeft: 12 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    networkIndicator: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    pendingBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    pendingBadgeText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    summaryStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        marginHorizontal: 16,
        marginTop: 12,
        borderRadius: 12,
    },
    summaryItem: { flex: 1, alignItems: 'center' },
    summaryDivider: { width: 1, height: 30, backgroundColor: '#E0E0E0' },
    categoryTabs: { maxHeight: 50, marginTop: 12 },
    categoryTabsContent: { paddingHorizontal: 16, gap: 8 },
    categoryTab: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
    },
    menuGrid: { padding: 16, paddingBottom: 200 },
    menuRow: { gap: 8, marginBottom: 8 },
    menuItem: {
        width: GRID_ITEM_SIZE,
        height: GRID_ITEM_SIZE,
        borderRadius: 12,
        padding: 8,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    menuItemName: { textAlign: 'center', marginBottom: 4 },
    quantityBadge: {
        position: 'absolute',
        top: -6,
        right: -6,
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    quantityBadgeText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    emptyMenu: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
    cartSection: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: 16,
        borderTopWidth: 1,
    },
    cartHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    cartInfo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cartItems: { maxHeight: 44, marginBottom: 8 },
    cartItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 16,
        marginRight: 8,
    },
    cartItemQty: { fontSize: 12, fontWeight: 'bold' },
    cartItemName: { fontSize: 12, maxWidth: 80 },
    completeSaleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderRadius: 12,
        marginTop: 8,
    },
});
