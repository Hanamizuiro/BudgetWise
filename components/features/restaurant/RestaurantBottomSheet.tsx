import ReportModal from '@/components/common/ReportModal';
import MenuTab from '@/components/features/restaurant/tabs/MenuTab';
import OverviewTab from '@/components/features/restaurant/tabs/OverviewTab';
import ReviewsTab from '@/components/features/restaurant/tabs/ReviewsTab';
import ServiceItemsTab from '@/components/features/restaurant/tabs/ServiceItemsTab';
import ReviewForm from '@/components/features/reviews/ReviewForm';
import { useFavorites } from '@/contexts/FavoritesContext';
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { subscribeToDiningSpotsChanges, subscribeToReviewsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import { DiningSpot, getDiningSpotById } from '@/services/restaurantService';
import { DiningSpotWithHighlight, Review } from '@/types';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { RealtimeChannel } from '@supabase/supabase-js';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface RestaurantBottomSheetProps {
    spot: DiningSpot | DiningSpotWithHighlight | null;
    onGetDirections?: (spot: DiningSpot) => void;
    isLoadingDirections?: boolean;
    hasRoute?: boolean;
    onSpotUpdate?: (updatedSpot: DiningSpot) => void; // Callback to notify parent of updates
}

type TabType = 'overview' | 'menu' | 'reviews' | 'services'; // 'discussion' commented out

function RestaurantBottomSheet({ 
    spot: initialSpot, 
    onGetDirections, 
    isLoadingDirections = false,
    hasRoute = false,
    onSpotUpdate
}: RestaurantBottomSheetProps) {
    const { theme } = useTheme();
    const { isFavorite, toggleFavorite } = useFavorites();
    const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
    const [activeTab, setActiveTab] = useState<TabType>('overview');
    const [reviewFormVisible, setReviewFormVisible] = useState(false);
    const [editingReview, setEditingReview] = useState<Review | null>(null);
    const [reportModalVisible, setReportModalVisible] = useState(false);
    const [spot, setSpot] = useState<DiningSpot | null>(initialSpot);
    const highlightedMenuItemId = (initialSpot as DiningSpotWithHighlight)?._highlightedMenuItemId;
    const highlightedServiceItemId = (initialSpot as DiningSpotWithHighlight)?._highlightedServiceItemId;

    // Track component mount state to prevent state updates after unmount
    const isMountedRef = useRef(true);
    
    // Cleanup mounted ref on unmount
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Safe state setter that checks mount state
    const safeSetSpot = useCallback((spotOrUpdater: DiningSpot | null | ((prev: DiningSpot | null) => DiningSpot | null)) => {
        if (isMountedRef.current) {
            setSpot(spotOrUpdater);
        }
    }, []);

    // Auto-switch to menu tab if menu item is highlighted
    useEffect(() => {
        if (highlightedMenuItemId) {
            setActiveTab('menu');
        }
    }, [highlightedMenuItemId]);

    // Auto-switch to services tab if a campus service item is highlighted
    useEffect(() => {
        const spotWithHighlight = spot as DiningSpotWithHighlight | null;
        if (highlightedServiceItemId && spotWithHighlight?.spot_type === 'campus_service' && Boolean(spotWithHighlight?.has_items_list)) {
            setActiveTab('services');
        }
    }, [highlightedServiceItemId, spot]);
    
    // Real-time sync refs
    const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

    const spotId = spot?.id;

    // Update local spot when initialSpot changes
    useEffect(() => {
        if (initialSpot) {
            // Update if spot doesn't exist, ID changed, or any property changed
            if (!spot || initialSpot.id !== spot.id || JSON.stringify(initialSpot) !== JSON.stringify(spot)) {
                logger.log('[RestaurantBottomSheet] Updating spot from props:', initialSpot.id);
                setSpot(initialSpot);
            }
        }
    }, [initialSpot, spot]);

    // Real-time synchronization: Refresh spot when admin updates it or when reviews change
    useEffect(() => {
        if (!spotId) return;

        logger.log('[RestaurantBottomSheet] Setting up real-time subscriptions for spot:', spotId);

        // Subscribe to dining spots changes
        const diningSpotsChannel = subscribeToDiningSpotsChanges(async (payload) => {
            // Check mount state before processing
            if (!isMountedRef.current) return;
            
            const updatedSpotData = payload.new as { id: string } | null;
            
            // Only refresh if this is the spot we're viewing
            if (updatedSpotData && updatedSpotData.id === spotId) {
                logger.log('[RestaurantBottomSheet] Spot updated, refreshing data:', payload.eventType);
                
                // Fetch fresh data
                const freshSpot = await getDiningSpotById(spotId);
                
                // Check mount state again after async operation
                if (!isMountedRef.current) return;
                
                if (freshSpot) {
                    safeSetSpot(freshSpot);
                    
                    // Notify parent
                    if (onSpotUpdate) {
                        onSpotUpdate(freshSpot);
                    }
                }
            }
        });

        // Subscribe to reviews changes
        const reviewsChannel = subscribeToReviewsChanges(async (payload) => {
            // Check mount state before processing
            if (!isMountedRef.current) return;
            
            const reviewData = (payload.new || payload.old) as { restaurant_id: string } | null;
            
            // Only refresh if the review is for this restaurant
            if (reviewData && reviewData.restaurant_id === spotId) {
                logger.log('[RestaurantBottomSheet] Review changed, refreshing spot ratings:', payload.eventType);
                
                // Fetch fresh data to get updated ratings
                const freshSpot = await getDiningSpotById(spotId);
                
                // Check mount state again after async operation
                if (!isMountedRef.current) return;
                
                if (freshSpot) {
                    // Update the spot with new ratings
                    safeSetSpot(freshSpot);
                    
                    // Notify parent
                    if (onSpotUpdate) {
                        onSpotUpdate(freshSpot);
                    }
                }
            }
        });

        realtimeChannelsRef.current = [diningSpotsChannel, reviewsChannel];

        // Cleanup subscriptions
        return () => {
            logger.log('[RestaurantBottomSheet] Cleaning up real-time subscriptions');
            realtimeChannelsRef.current.forEach(channel => {
                unsubscribeChannel(channel);
            });
            realtimeChannelsRef.current = [];
        };
    }, [spotId, onSpotUpdate, safeSetSpot]);

    if (!spot) {
        return null;
    }

    const favorite = isFavorite(spot.id);

    const handleOpenFoodPanda = async () => {
        if (!spot.foodpanda_url) return;

        const normalized = spot.foodpanda_url.startsWith('http')
            ? spot.foodpanda_url
            : `https://${spot.foodpanda_url}`;

        try {
            const canOpen = await Linking.canOpenURL(normalized);
            if (canOpen) {
                await Linking.openURL(normalized);
            }
        } catch (error) {
            logger.error('[RestaurantBottomSheet] Failed to open Foodpanda link:', error);
        }
    };

    const handleToggleFavorite = async () => {
        setIsTogglingFavorite(true);
        try {
            await toggleFavorite(spot);
            // Silent success - no alert needed
        } catch (error) {
            logger.error('[RestaurantBottomSheet] Error toggling favorite:', error);
        } finally {
            setIsTogglingFavorite(false);
        }
    };

    const handleReviewSuccess = () => {
        // Real-time subscription will handle updating ratings automatically
        // Just close the form and switch to reviews tab
        setEditingReview(null);
        setReviewFormVisible(false);
        setActiveTab('reviews');
    };

    const handleWriteReview = (existingReview?: Review) => {
        setEditingReview(existingReview || null);
        setReviewFormVisible(true);
    };

    // Reordered: Overview, Menu, Reviews (Discussion commented out - no functionality yet)
    const allTabs: { id: TabType; label: string; icon: string }[] = useMemo(
        () => [
            { id: 'overview', label: 'Overview', icon: 'information-circle-outline' },
            { id: 'menu', label: 'Menu', icon: 'restaurant-outline' },
            { id: 'reviews', label: 'Reviews', icon: 'star-outline' },
            // { id: 'discussion', label: 'Discussion', icon: 'chatbubbles-outline' },
        ],
        []
    );

    // Filter tabs based on spot type
    // Campus services: show overview + services tab (if has_items_list is true)
    // Dining spots: show all tabs
    const tabs = useMemo(() => {
        if (spot.spot_type === 'campus_service') {
            const hasItemsList = Boolean((spot as any).has_items_list);
            return [
                { id: 'overview' as TabType, label: 'Overview', icon: 'information-circle-outline' },
                ...(hasItemsList
                    ? [{ id: 'services' as TabType, label: 'Services', icon: 'list-outline' }]
                    : []),
            ];
        }

        return allTabs;
    }, [spot.spot_type, (spot as any).has_items_list, allTabs]);

    // If the current active tab isn't available for this spot (e.g. Services disabled),
    // force-switch back to Overview so the services content can't remain visible.
    useEffect(() => {
        const isActiveTabValid = tabs.some((t) => t.id === activeTab);
        if (!isActiveTabValid) {
            setActiveTab('overview');
        }
    }, [tabs, activeTab]);

    return (
        <>
            <BottomSheetScrollView 
                style={{ backgroundColor: theme.colors.surface }}
                contentContainerStyle={styles.container}
                showsVerticalScrollIndicator={false}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={2}>
                        {spot.name}
                    </Text>
                    <View style={styles.headerButtons}>
                        {/* Favorite Button */}
                        <TouchableOpacity
                            style={[styles.actionButton, { backgroundColor: theme.colors.surface }]}
                            onPress={handleToggleFavorite}
                            disabled={isTogglingFavorite}
                            activeOpacity={0.7}
                        >
                            {isTogglingFavorite ? (
                                <ActivityIndicator size="small" color={theme.colors.primary} />
                            ) : (
                                <Ionicons
                                    name={favorite ? 'heart' : 'heart-outline'}
                                    size={24}
                                    color={favorite ? '#FF4444' : theme.colors.textSecondary}
                                />
                            )}
                        </TouchableOpacity>
                        {/* Directions Button */}
                        {onGetDirections && spot && (
                            <TouchableOpacity
                                style={[
                                    styles.actionButton,
                                    { backgroundColor: theme.colors.surface },
                                    hasRoute && { backgroundColor: theme.colors.primary }
                                ]}
                                onPress={() => onGetDirections(spot)}
                                disabled={isLoadingDirections}
                                activeOpacity={0.7}
                            >
                                {isLoadingDirections ? (
                                    <ActivityIndicator size="small" color={theme.colors.primary} />
                                ) : (
                                    <Ionicons
                                        name={hasRoute ? 'navigate' : 'navigate-outline'}
                                        size={24}
                                        color={hasRoute ? '#fff' : theme.colors.primary}
                                    />
                                )}
                            </TouchableOpacity>
                        )}
                        {/* Report Button */}
                        <TouchableOpacity
                            style={[styles.actionButton, { backgroundColor: theme.colors.surface }]}
                            onPress={() => setReportModalVisible(true)}
                            activeOpacity={0.7}
                        >
                            <Ionicons
                                name="flag-outline"
                                size={24}
                                color={theme.colors.textSecondary}
                            />
                        </TouchableOpacity>
                        {/* Foodpanda Button */}
                        {spot.foodpanda_url && (
                            <TouchableOpacity
                                style={[styles.actionButton, styles.foodpandaButton]}
                                onPress={handleOpenFoodPanda}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="fast-food" size={22} color="#fff" />
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* Tab Bar */}
                <View style={[styles.tabBar, { borderBottomColor: theme.colors.border }]}>
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <TouchableOpacity
                                key={tab.id}
                                style={[
                                    styles.tab,
                                    isActive && { borderBottomColor: theme.colors.primary }
                                ]}
                                onPress={() => setActiveTab(tab.id)}
                                activeOpacity={0.7}
                            >
                                <Ionicons
                                    name={tab.icon as any}
                                    size={20}
                                    color={isActive ? theme.colors.primary : theme.colors.textSecondary}
                                />
                                <Text
                                    style={[
                                        styles.tabLabel,
                                        { color: theme.colors.textSecondary },
                                        isActive && { color: theme.colors.primary, fontWeight: '600' }
                                    ]}
                                >
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Tab Content */}
                <View style={styles.tabContent}>
                    {activeTab === 'overview' && <OverviewTab spot={spot} />}
                    {activeTab === 'menu' && (
                        <MenuTab 
                            restaurantId={spot.id} 
                            highlightedItemId={highlightedMenuItemId}
                        />
                    )}
                    {activeTab === 'reviews' && (
                        <ReviewsTab
                            restaurantId={spot.id}
                            onWriteReview={handleWriteReview}
                        />
                    )}
                    {activeTab === 'services' && (
                        <ServiceItemsTab
                            diningSpotId={spot.id}
                            useBottomSheet={true}
                            isAdmin={false}
                            highlightedItemId={highlightedServiceItemId}
                        />
                    )}
                    {/* Discussion tab commented out - no functionality yet */}
                    {/* {activeTab === 'discussion' && <DiscussionTab restaurantId={spot.id} />} */}
                </View>
            </BottomSheetScrollView>

            <ReviewForm
                visible={reviewFormVisible}
                restaurantId={spot.id}
                restaurantName={spot.name}
                existingReview={editingReview}
                onClose={() => {
                    setReviewFormVisible(false);
                    setEditingReview(null);
                }}
                onSuccess={handleReviewSuccess}
            />

            <ReportModal
                visible={reportModalVisible}
                onClose={() => setReportModalVisible(false)}
                targetType="restaurant"
                targetId={spot.id}
                targetName={spot.name}
            />
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 20,
        paddingBottom: 150,
    },
    tabContent: {
        minHeight: 400,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 16,
        paddingTop: 8,
    },
    name: {
        flex: 1,
        fontSize: 24,
        fontWeight: 'bold',
        marginRight: 12,
    },
    headerButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    actionButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    foodpandaButton: {
        backgroundColor: '#D70F64',
    },
    tabBar: {
        flexDirection: 'row',
        borderBottomWidth: 1,
        marginBottom: 16,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        gap: 6,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    tabLabel: {
        fontSize: 14,
        fontWeight: '500',
    },

});

// Export with React.memo to prevent unnecessary re-renders (Performance Optimization)
// Only re-render when spot ID or rating changes
export default memo(RestaurantBottomSheet, (prevProps, nextProps) => {
    if (!prevProps.spot && !nextProps.spot) return true;
    if (!prevProps.spot || !nextProps.spot) return false;
    
    return (
        prevProps.spot.id === nextProps.spot.id &&
        prevProps.spot.average_rating === nextProps.spot.average_rating &&
        prevProps.spot.total_reviews === nextProps.spot.total_reviews &&
        prevProps.isLoadingDirections === nextProps.isLoadingDirections &&
        prevProps.hasRoute === nextProps.hasRoute
    );
});
