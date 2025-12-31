import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getRestaurantFavoritesCount } from '@/services/favoritesService';
import { getMenuNutritionStats, NutritionStats } from '@/services/menuService';
import { getPriceHistory, PriceHistoryRecord } from '@/services/priceHistoryService';
import { DiningSpot, getOwnedRestaurants } from '@/services/restaurantService';
import { getReviewStats } from '@/services/reviewsService';
import { getDiningSpotVisibility, getOwnerStatus, getUserSubmissions, SpotSubmission, toggleDiningSpotVisibility } from '@/services/spotSubmissionService';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';
import { safePush } from '@/utils/router';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type RestaurantStats = {
    averageRating: number;
    totalReviews: number;
    favoritesCount: number;
};

// Extended type for admin mode that can hold either SpotSubmission or DiningSpot
type RestaurantData = SpotSubmission | DiningSpot;

export default function OwnerDashboardScreen() {
    const { user } = useAuth();
    const { theme } = useTheme();
    const colors = theme.colors;
    const router = useRouter();
    const params = useLocalSearchParams<{ adminMode?: string }>();
    const isAdminMode = params.adminMode === 'true';
    const { showAlert, AlertComponent } = useCustomAlert();

    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [restaurants, setRestaurants] = useState<RestaurantData[]>([]);
    const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantData | null>(null);
    const [priceHistory, setPriceHistory] = useState<PriceHistoryRecord[]>([]);
    const [loadingPriceHistory, setLoadingPriceHistory] = useState(false);
    const [isVisible, setIsVisible] = useState(true);
    const [togglingVisibility, setTogglingVisibility] = useState(false);
    const [nutritionStats, setNutritionStats] = useState<NutritionStats | null>(null);
    const [restaurantStats, setRestaurantStats] = useState<RestaurantStats | null>(null);

    // Bottom sheet for price history
    const bottomSheetRef = useRef<BottomSheet>(null);
    const snapPoints = useMemo(() => ['65%', '90%'], []);

    // Helper to get restaurant ID from either type
    const getRestaurantId = (restaurant: RestaurantData | null): string | null => {
        if (!restaurant) return null;
        // DiningSpot has 'id', SpotSubmission has 'dining_spot_id' or 'restaurant_id'
        if ('dining_spot_id' in restaurant && restaurant.dining_spot_id) return restaurant.dining_spot_id;
        if ('restaurant_id' in restaurant && restaurant.restaurant_id) return restaurant.restaurant_id;
        if ('id' in restaurant) return restaurant.id;
        return null;
    };

    const loadRestaurants = useCallback(async () => {
        if (!user) return;

        try {
            // Admin mode: load all restaurants
            if (isAdminMode) {
                const allRestaurants = await getOwnedRestaurants(false); // false = admin sees all
                setRestaurants(allRestaurants);
                // Don't auto-select in admin mode - let them choose
                setIsLoading(false);
                setIsRefreshing(false);
                return;
            }

            // Owner mode: load only their approved restaurants
            // First get the owner record for this user
            const ownerStatus = await getOwnerStatus(user.id);
            if (!ownerStatus || ownerStatus.verification_status !== 'approved') {
                setRestaurants([]);
                setIsLoading(false);
                setIsRefreshing(false);
                return;
            }

            // Get all approved submissions for this owner
            const submissions = await getUserSubmissions(ownerStatus.id);
            const approved = submissions.filter(s => s.submission_status === 'approved');
            setRestaurants(approved);

            if (approved.length > 0 && !selectedRestaurant) {
                setSelectedRestaurant(approved[0]);
            }

            // Load visibility status for selected restaurant
            if (approved.length > 0) {
                const restaurantId = approved[0].dining_spot_id || approved[0].restaurant_id;
                if (restaurantId) {
                    const { isVisible: visible } = await getDiningSpotVisibility(restaurantId);
                    setIsVisible(visible ?? true);
                    
                    // Load nutrition stats
                    const stats = await getMenuNutritionStats(restaurantId);
                    setNutritionStats(stats);
                    
                    // Load restaurant stats (rating, reviews, favorites)
                    const reviewStats = await getReviewStats(restaurantId);
                    const { count: favCount } = await getRestaurantFavoritesCount(restaurantId);
                    setRestaurantStats({
                        averageRating: reviewStats.average_rating,
                        totalReviews: reviewStats.total_reviews,
                        favoritesCount: favCount,
                    });
                }
            }
        } catch (error) {
            logger.error('[OwnerDashboard] Error loading restaurants:', error);
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user, selectedRestaurant, isAdminMode]);

    // Load restaurant details when selected in admin mode
    const handleSelectRestaurant = useCallback(async (restaurant: RestaurantData) => {
        setSelectedRestaurant(restaurant);
        
        const restaurantId = getRestaurantId(restaurant);
        if (restaurantId) {
            try {
                const { isVisible: visible } = await getDiningSpotVisibility(restaurantId);
                setIsVisible(visible ?? true);
                
                const stats = await getMenuNutritionStats(restaurantId);
                setNutritionStats(stats);
                
                const reviewStats = await getReviewStats(restaurantId);
                const { count: favCount } = await getRestaurantFavoritesCount(restaurantId);
                setRestaurantStats({
                    averageRating: reviewStats.average_rating,
                    totalReviews: reviewStats.total_reviews,
                    favoritesCount: favCount,
                });
            } catch (error) {
                logger.error('[OwnerDashboard] Error loading restaurant details:', error);
            }
        }
    }, []);

    useEffect(() => {
        loadRestaurants();
    }, [loadRestaurants]);

    const handleToggleVisibility = async () => {
        const restaurantId = getRestaurantId(selectedRestaurant);
        if (!restaurantId) {
            haptics.warning();
            showAlert({
                title: 'No Restaurant Selected',
                message: 'Please select a restaurant first',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        const newVisibility = !isVisible;
        setTogglingVisibility(true);

        const { success, error } = await toggleDiningSpotVisibility(restaurantId, newVisibility);

        if (success) {
            setIsVisible(newVisibility);
            haptics.success();
            showAlert({
                title: 'Success',
                message: `Restaurant ${newVisibility ? 'shown' : 'hidden'} successfully. Changes will sync across all devices.`,
                buttons: [{ text: 'OK' }],
            });
        } else {
            haptics.error();
            showAlert({
                title: 'Error',
                message: error || 'Failed to update visibility',
                buttons: [{ text: 'OK' }],
            });
        }

        setTogglingVisibility(false);
    };

        const handleRefresh = () => {
        setIsRefreshing(true);
        loadRestaurants();
    };

    const handleViewPriceHistory = async () => {
        const restaurantId = getRestaurantId(selectedRestaurant);
        if (!restaurantId) {
            haptics.warning();
            showAlert({
                title: 'No Restaurant Selected',
                message: 'Please select a restaurant first',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        setLoadingPriceHistory(true);
        const history = await getPriceHistory(restaurantId);
        setPriceHistory(history);
        setLoadingPriceHistory(false);

        if (history.length === 0) {
            haptics.warning();
            showAlert({
                title: 'No Price Changes',
                message: 'No price changes have been recorded for this restaurant yet.',
                buttons: [{ text: 'OK' }],
            });
        } else {
            bottomSheetRef.current?.expand();
        }
    };

    const handleExportPriceHistory = async () => {
        if (priceHistory.length === 0) return;

        const csvContent = generateCSV();
        
        try {
            if (Platform.OS === 'web') {
                // Web: Download as file
                const blob = new Blob([csvContent], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `price-history-${selectedRestaurant?.name || 'restaurant'}-${new Date().toISOString().split('T')[0]}.csv`;
                a.click();
                URL.revokeObjectURL(url);
                haptics.success();
            } else {
                // Mobile: Share
                await Share.share({
                    message: csvContent,
                    title: `Price History - ${selectedRestaurant?.name}`,
                });
                haptics.success();
            }
        } catch (error) {
            logger.error('[OwnerDashboard] Error exporting:', error);
            haptics.error();
            showAlert({
                title: 'Export Failed',
                message: 'Failed to export price history. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        }
    };

    const generateCSV = (): string => {
        const header = 'Menu Item,Old Price,New Price,Change,Change %,Date,Changed By\n';
        const rows = priceHistory.map(record => {
            const date = new Date(record.changed_at).toLocaleString();
            const changedBy = record.changed_by_email || 'System';
            return `"${record.menu_item_name}",₱${record.old_price.toFixed(2)},₱${record.new_price.toFixed(2)},₱${record.price_change.toFixed(2)},${record.price_change_percent.toFixed(1)}%,${date},${changedBy}`;
        }).join('\n');
        return header + rows;
    };

    const renderBackdrop = useCallback(
        (props: any) => (
            <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.5} />
        ),
        []
    );

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    // Admin mode: Show restaurant selection if no restaurant selected
    if (isAdminMode && !selectedRestaurant) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
                {AlertComponent}
                <View style={[styles.header, { borderBottomColor: colors.border }]}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <ThemedText variant="h3" weight="bold">Select Restaurant</ThemedText>
                    <View style={styles.backButton} />
                </View>
                <ScrollView style={styles.content}>
                    <ThemedText variant="body" color="secondary" style={{ marginBottom: 16 }}>
                        Select a restaurant to manage as admin
                    </ThemedText>
                    {restaurants.map((restaurant) => (
                        <TouchableOpacity
                            key={restaurant.id}
                            style={[styles.restaurantCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                            onPress={() => handleSelectRestaurant(restaurant)}
                        >
                            <View style={styles.restaurantInfo}>
                                <Ionicons name="storefront" size={24} color={colors.primary} />
                                <View style={styles.restaurantDetails}>
                                    <ThemedText variant="body" weight="bold">
                                        {restaurant.name}
                                    </ThemedText>
                                    <ThemedText variant="small" color="secondary">
                                        {restaurant.address}
                                    </ThemedText>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </SafeAreaView>
        );
    }

    if (restaurants.length === 0) {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
                {AlertComponent}
                <View style={[styles.header, { borderBottomColor: colors.border }]}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <ThemedText variant="h3" weight="bold">Owner Dashboard</ThemedText>
                    <View style={styles.backButton} />
                </View>
                <View style={styles.emptyContainer}>
                    <Ionicons name="storefront-outline" size={80} color={colors.textSecondary} />
                    <ThemedText variant="h4" weight="bold" style={styles.emptyTitle}>
                        No Approved Restaurants
                    </ThemedText>
                    <ThemedText variant="body" color="secondary" style={styles.emptyText}>
                        You don't have any approved restaurants yet. Submit a restaurant to get started!
                    </ThemedText>
                    <TouchableOpacity
                        style={[styles.submitButton, { backgroundColor: colors.primary }]}
                        onPress={() => safePush('/submit-spot')}
                    >
                        <Ionicons name="add-circle-outline" size={24} color="white" />
                        <Text style={styles.submitButtonText}>Submit Restaurant</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {AlertComponent}
            
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <ThemedText variant="h3" weight="bold">
                    {isAdminMode ? 'Restaurant Dashboard' : 'Owner Dashboard'}
                </ThemedText>
                <View style={styles.backButton} />
            </View>

            <ScrollView
                style={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={handleRefresh}
                        tintColor={colors.primary}
                    />
                }
            >
                {/* Restaurant Selector */}
                <View style={[styles.card, { backgroundColor: colors.surface }]}>
                    <ThemedText variant="body" weight="semiBold" style={styles.sectionLabel}>
                        Selected Restaurant
                    </ThemedText>
                    <View style={styles.restaurantSelector}>
                        <View style={styles.restaurantInfo}>
                            <Ionicons name="storefront" size={24} color={colors.primary} />
                            <View style={styles.restaurantDetails}>
                                <ThemedText variant="body" weight="bold">
                                    {selectedRestaurant?.name}
                                </ThemedText>
                                <ThemedText variant="small" color="secondary">
                                    {selectedRestaurant?.address}
                                </ThemedText>
                            </View>
                        </View>
                        {/* Admin mode: show change button, Owner mode: show swap if multiple */}
                        {isAdminMode ? (
                            <TouchableOpacity onPress={() => setSelectedRestaurant(null)}>
                                <Ionicons name="swap-horizontal" size={24} color={colors.primary} />
                            </TouchableOpacity>
                        ) : restaurants.length > 1 ? (
                            <TouchableOpacity
                                onPress={() => {
                                    const currentIndex = restaurants.findIndex(r => r.id === selectedRestaurant?.id);
                                    const nextIndex = (currentIndex + 1) % restaurants.length;
                                    setSelectedRestaurant(restaurants[nextIndex]);
                                }}
                            >
                                <Ionicons name="swap-horizontal" size={24} color={colors.primary} />
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>

                {/* Visibility Toggle */}
                <View style={[styles.card, { backgroundColor: colors.surface }]}>
                    <ThemedText variant="body" weight="semiBold" style={styles.sectionLabel}>
                        Restaurant Visibility
                    </ThemedText>
                    <View style={[styles.visibilityContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
                        <View style={styles.visibilityLeft}>
                            <Ionicons 
                                name={isVisible ? "eye" : "eye-off"} 
                                size={24} 
                                color={isVisible ? colors.primary : colors.textSecondary} 
                            />
                            <View style={styles.visibilityTextContainer}>
                                <ThemedText variant="body" weight="semiBold">
                                    {isVisible ? 'Visible to Users' : 'Hidden from Users'}
                                </ThemedText>
                                <ThemedText variant="small" color="secondary">
                                    {isVisible 
                                        ? 'Your restaurant is visible on the map' 
                                        : 'Your restaurant is hidden from the map'}
                                </ThemedText>
                            </View>
                        </View>
                        {togglingVisibility ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <Switch
                                value={isVisible}
                                onValueChange={handleToggleVisibility}
                                trackColor={{ false: '#767577', true: colors.primary + '80' }}
                                thumbColor={isVisible ? colors.primary : '#f4f3f4'}
                            />
                        )}
                    </View>
                    {!isVisible && (
                        <View style={[styles.warningBanner, { backgroundColor: '#FFF3E0', borderColor: '#FF9800' }]}>
                            <Ionicons name="warning" size={20} color="#FF9800" />
                            <ThemedText variant="small" style={{ color: '#FF9800', flex: 1 }}>
                                Your restaurant is currently hidden and won't appear in search results
                            </ThemedText>
                        </View>
                    )}
                </View>

                {/* Quick Actions */}
                <View style={styles.actionsGrid}>
                    <TouchableOpacity
                        style={[styles.actionCard, { backgroundColor: colors.surface }]}
                        onPress={() => safePush('/(owner)/sales-logger' as any)}
                    >
                        <View style={[styles.actionIconContainer, { backgroundColor: '#E8F5E9' }]}>
                            <Ionicons name="receipt" size={28} color="#4CAF50" />
                        </View>
                        <ThemedText variant="body" weight="semiBold" style={styles.actionTitle}>
                            Log Sales
                        </ThemedText>
                        <ThemedText variant="small" color="secondary" style={styles.actionSubtitle}>
                            Tap to record sales
                        </ThemedText>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionCard, { backgroundColor: colors.surface }]}
                        onPress={() => safePush('/(owner)/sales-history' as any)}
                    >
                        <View style={[styles.actionIconContainer, { backgroundColor: '#FFF3E0' }]}>
                            <Ionicons name="bar-chart" size={28} color="#FF9800" />
                        </View>
                        <ThemedText variant="body" weight="semiBold" style={styles.actionTitle}>
                            Sales Reports
                        </ThemedText>
                        <ThemedText variant="small" color="secondary" style={styles.actionSubtitle}>
                            History & PDF export
                        </ThemedText>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionCard, { backgroundColor: colors.surface }]}
                        onPress={() => safePush('/admin/menu-management?ownerOnly=true' as any)}
                    >
                        <View style={[styles.actionIconContainer, { backgroundColor: '#E3F2FD' }]}>
                            <Ionicons name="restaurant" size={28} color="#2196F3" />
                        </View>
                        <ThemedText variant="body" weight="semiBold" style={styles.actionTitle}>
                            Manage Menu
                        </ThemedText>
                        <ThemedText variant="small" color="secondary" style={styles.actionSubtitle}>
                            Edit items & prices
                        </ThemedText>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionCard, { backgroundColor: colors.surface }]}
                        onPress={handleViewPriceHistory}
                    >
                        <View style={[styles.actionIconContainer, { backgroundColor: '#FCE4EC' }]}>
                            <Ionicons name="trending-up" size={28} color="#E91E63" />
                        </View>
                        <ThemedText variant="body" weight="semiBold" style={styles.actionTitle}>
                            Price History
                        </ThemedText>
                        <ThemedText variant="small" color="secondary" style={styles.actionSubtitle}>
                            View & export changes
                        </ThemedText>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.actionCard, { backgroundColor: colors.surface }]}
                        onPress={() => safePush('/(owner)/edit-restaurant' as any)}
                    >
                        <View style={[styles.actionIconContainer, { backgroundColor: '#F3E5F5' }]}>
                            <Ionicons name="create" size={28} color="#9C27B0" />
                        </View>
                        <ThemedText variant="body" weight="semiBold" style={styles.actionTitle}>
                            Edit Info
                        </ThemedText>
                        <ThemedText variant="small" color="secondary" style={styles.actionSubtitle}>
                            Restaurant details
                        </ThemedText>
                    </TouchableOpacity>
                </View>

                {/* Restaurant Stats */}
                <View style={[styles.card, { backgroundColor: colors.surface }]}>
                    <ThemedText variant="body" weight="semiBold" style={styles.sectionLabel}>
                        Restaurant Performance
                    </ThemedText>
                    <View style={styles.statsRow}>
                        <View style={styles.statItem}>
                            <Ionicons name="star" size={24} color="#FFB300" />
                            <ThemedText variant="h4" weight="bold" style={styles.statValue}>
                                {restaurantStats?.averageRating ? restaurantStats.averageRating.toFixed(1) : '-'}
                            </ThemedText>
                            <ThemedText variant="small" color="secondary">
                                Rating
                            </ThemedText>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Ionicons name="chatbubbles" size={24} color="#2196F3" />
                            <ThemedText variant="h4" weight="bold" style={styles.statValue}>
                                {restaurantStats?.totalReviews ?? '-'}
                            </ThemedText>
                            <ThemedText variant="small" color="secondary">
                                Reviews
                            </ThemedText>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Ionicons name="heart" size={24} color="#F44336" />
                            <ThemedText variant="h4" weight="bold" style={styles.statValue}>
                                {restaurantStats?.favoritesCount ?? '-'}
                            </ThemedText>
                            <ThemedText variant="small" color="secondary">
                                Favorites
                            </ThemedText>
                        </View>
                    </View>
                </View>

                {/* Nutrition Coverage Card */}
                {nutritionStats && nutritionStats.total_items > 0 && (
                    <View style={[styles.card, { backgroundColor: colors.surface }]}>
                        <View style={styles.nutritionHeader}>
                            <ThemedText variant="body" weight="semiBold">
                                Nutrition Coverage
                            </ThemedText>
                            <TouchableOpacity 
                                style={styles.nutritionFetchAllButton}
                                onPress={() => safePush('/admin/menu-management?ownerOnly=true' as any)}
                            >
                                <Ionicons name="nutrition" size={16} color={colors.primary} />
                                <Text style={[styles.nutritionFetchText, { color: colors.primary }]}>
                                    Manage
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Progress Bar */}
                        <View style={styles.nutritionProgressContainer}>
                            <View style={[styles.nutritionProgressBar, { backgroundColor: colors.border }]}>
                                <View 
                                    style={[
                                        styles.nutritionProgressFill, 
                                        { 
                                            width: `${nutritionStats.nutrition_coverage_percent}%`,
                                            backgroundColor: nutritionStats.nutrition_coverage_percent >= 80 
                                                ? '#4CAF50' 
                                                : nutritionStats.nutrition_coverage_percent >= 50 
                                                    ? '#FF9800' 
                                                    : '#F44336'
                                        }
                                    ]} 
                                />
                            </View>
                            <ThemedText variant="small" weight="semiBold" style={styles.nutritionPercentText}>
                                {nutritionStats.nutrition_coverage_percent}%
                            </ThemedText>
                        </View>

                        {/* Stats Row */}
                        <View style={styles.nutritionStatsRow}>
                            <View style={styles.nutritionStatItem}>
                                <View style={[styles.nutritionStatDot, { backgroundColor: '#4CAF50' }]} />
                                <ThemedText variant="small" color="secondary">
                                    With nutrition: {nutritionStats.items_with_nutrition}
                                </ThemedText>
                            </View>
                            <View style={styles.nutritionStatItem}>
                                <View style={[styles.nutritionStatDot, { backgroundColor: '#F44336' }]} />
                                <ThemedText variant="small" color="secondary">
                                    Missing: {nutritionStats.items_without_nutrition}
                                </ThemedText>
                            </View>
                        </View>

                        {/* Low coverage warning */}
                        {nutritionStats.nutrition_coverage_percent < 50 && (
                            <View style={[styles.nutritionWarning, { backgroundColor: '#FFF3E0', borderColor: '#FF9800' }]}>
                                <Ionicons name="alert-circle" size={16} color="#FF9800" />
                                <Text style={styles.nutritionWarningText}>
                                    Add nutrition data to help students make informed choices!
                                </Text>
                            </View>
                        )}
                    </View>
                )}
            </ScrollView>

            {/* Price History Bottom Sheet */}
            <BottomSheet
                ref={bottomSheetRef}
                index={-1}
                snapPoints={snapPoints}
                enablePanDownToClose
                backdropComponent={renderBackdrop}
                backgroundStyle={{ backgroundColor: colors.surface }}
                handleIndicatorStyle={{ backgroundColor: colors.border }}
            >
                <View style={styles.sheetHeader}>
                    <ThemedText variant="h4" weight="bold">
                        Price History
                    </ThemedText>
                    <TouchableOpacity
                        onPress={handleExportPriceHistory}
                        style={[styles.exportButton, { backgroundColor: colors.primary }]}
                    >
                        <Ionicons name="share-outline" size={20} color="white" />
                        <Text style={styles.exportButtonText}>Export</Text>
                    </TouchableOpacity>
                </View>

                <BottomSheetScrollView style={styles.sheetContent}>
                    {loadingPriceHistory ? (
                        <View style={styles.loadingSection}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : priceHistory.length === 0 ? (
                        <View style={styles.emptySection}>
                            <Ionicons name="document-text-outline" size={48} color={colors.textSecondary} />
                            <ThemedText variant="body" color="secondary" style={styles.emptySheetText}>
                                No price changes recorded yet
                            </ThemedText>
                        </View>
                    ) : (
                        priceHistory.map((record) => (
                            <View key={record.id} style={[styles.historyCard, { backgroundColor: colors.background }]}>
                                <View style={styles.historyHeader}>
                                    <ThemedText variant="body" weight="semiBold" style={styles.itemName}>
                                        {record.menu_item_name}
                                    </ThemedText>
                                    <View
                                        style={[
                                            styles.changeBadge,
                                            { backgroundColor: record.price_change >= 0 ? '#FFEBEE' : '#E8F5E9' }
                                        ]}
                                    >
                                        <Ionicons
                                            name={record.price_change >= 0 ? 'trending-up' : 'trending-down'}
                                            size={14}
                                            color={record.price_change >= 0 ? '#D32F2F' : '#4CAF50'}
                                        />
                                        <Text
                                            style={[
                                                styles.changeText,
                                                { color: record.price_change >= 0 ? '#D32F2F' : '#4CAF50' }
                                            ]}
                                        >
                                            {record.price_change >= 0 ? '+' : ''}
                                            {record.price_change_percent.toFixed(1)}%
                                        </Text>
                                    </View>
                                </View>
                                <View style={styles.priceRow}>
                                    <ThemedText variant="small" color="secondary">
                                        ₱{record.old_price.toFixed(2)}
                                    </ThemedText>
                                    <Ionicons name="arrow-forward" size={14} color={colors.textSecondary} />
                                    <ThemedText variant="body" weight="semiBold">
                                        ₱{record.new_price.toFixed(2)}
                                    </ThemedText>
                                </View>
                                <ThemedText variant="small" color="secondary" style={styles.timestamp}>
                                    {new Date(record.changed_at).toLocaleString()}
                                    {record.changed_by_email && ` • ${record.changed_by_email}`}
                                </ThemedText>
                            </View>
                        ))
                    )}
                </BottomSheetScrollView>
            </BottomSheet>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    backButton: { padding: 4, width: 32 },
    content: { flex: 1, padding: 20 },
    card: { borderRadius: 16, padding: 20, marginBottom: 16 },
    sectionLabel: { marginBottom: 12 },
    restaurantSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    restaurantInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    restaurantDetails: { flex: 1 },
    actionsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 16,
    },
    actionCard: {
        flex: 1,
        minWidth: '47%',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    actionIconContainer: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    actionTitle: { textAlign: 'center', marginBottom: 4 },
    actionSubtitle: { textAlign: 'center' },
    statsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
    },
    statItem: { alignItems: 'center', gap: 8 },
    statValue: { marginTop: 4 },
    statDivider: { width: 1, height: 60, backgroundColor: '#E0E0E0' },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    emptyTitle: { marginTop: 16, marginBottom: 8, textAlign: 'center' },
    emptyText: { textAlign: 'center', marginBottom: 24, lineHeight: 22 },
    submitButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 12,
    },
    submitButtonText: { color: 'white', fontSize: 16, fontWeight: '600' },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#E0E0E0',
    },
    exportButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8,
    },
    exportButtonText: { color: 'white', fontSize: 14, fontWeight: '600' },
    sheetContent: { paddingHorizontal: 24, paddingTop: 16 },
    loadingSection: { paddingVertical: 40, alignItems: 'center' },
    emptySection: { paddingVertical: 40, alignItems: 'center' },
    emptySheetText: { marginTop: 12, textAlign: 'center' },
    historyCard: {
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
    },
    historyHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    itemName: { flex: 1, marginRight: 12 },
    changeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    changeText: { fontSize: 12, fontWeight: '600' },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    timestamp: { marginTop: 4 },
    visibilityContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
        marginTop: 8,
    },
    visibilityLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    visibilityTextContainer: {
        flex: 1,
    },
    warningBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        marginTop: 12,
    },
    nutritionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    nutritionFetchAllButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: 'rgba(76, 175, 80, 0.1)',
    },
    nutritionFetchText: {
        fontSize: 12,
        fontWeight: '600',
    },
    nutritionProgressContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    nutritionProgressBar: {
        flex: 1,
        height: 8,
        borderRadius: 4,
        overflow: 'hidden',
    },
    nutritionProgressFill: {
        height: '100%',
        borderRadius: 4,
    },
    nutritionPercentText: {
        minWidth: 36,
        textAlign: 'right',
    },
    nutritionStatsRow: {
        flexDirection: 'row',
        gap: 16,
    },
    nutritionStatItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    nutritionStatDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    nutritionWarning: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        marginTop: 12,
    },
    nutritionWarningText: {
        fontSize: 12,
        color: '#F57C00',
        flex: 1,
    },
    restaurantCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
        marginBottom: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
});
