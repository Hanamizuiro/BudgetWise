// import DiscussionTab from '@/components/features/restaurant/tabs/DiscussionTab';
import MenuTab from '@/components/features/restaurant/tabs/MenuTab';
import OverviewTab from '@/components/features/restaurant/tabs/OverviewTab';
import ReviewsTab from '@/components/features/restaurant/tabs/ReviewsTab';
import ReviewForm from '@/components/features/reviews/ReviewForm';
import { useFavorites } from '@/contexts/FavoritesContext';
import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot, getDiningSpotById } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface RestaurantBottomSheetProps {
    spot: DiningSpot | null;
    onGetDirections?: () => void;
    isLoadingDirections?: boolean;
    hasRoute?: boolean;
    onSpotUpdate?: (updatedSpot: DiningSpot) => void; // Callback to notify parent of updates
}

type TabType = 'overview' | 'menu' | 'reviews'; // 'discussion' commented out

export default function RestaurantBottomSheet({ 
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
    const [editingReview, setEditingReview] = useState<any>(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [spot, setSpot] = useState<DiningSpot | null>(initialSpot);

    // Update local spot when initialSpot changes
    useEffect(() => {
        setSpot(initialSpot);
    }, [initialSpot]);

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
            console.error('Failed to open Foodpanda link:', error);
        }
    };

    const handleToggleFavorite = async () => {
        setIsTogglingFavorite(true);
        try {
            await toggleFavorite(spot);
            // Silent success - no alert needed
        } catch (error) {
            console.error('Error toggling favorite:', error);
        } finally {
            setIsTogglingFavorite(false);
        }
    };

    const handleReviewSuccess = async () => {
        // Wait a bit for database trigger to complete
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Refresh spot data - only update rating fields to preserve other data
        const updatedSpot = await getDiningSpotById(spot.id);
        if (updatedSpot) {
            // Create updated spot with preserved data
            const newSpot = {
                ...spot,
                average_rating: updatedSpot.average_rating,
                total_reviews: updatedSpot.total_reviews
            };
            
            // Update local state
            setSpot(newSpot);
            
            // Notify parent component of the update
            if (onSpotUpdate) {
                onSpotUpdate(newSpot);
            }
        }
        
        // Trigger reviews list refresh
        setRefreshKey(prev => prev + 1);
        setEditingReview(null);
        setActiveTab('reviews');
    };

    const handleWriteReview = (existingReview?: any) => {
        setEditingReview(existingReview || null);
        setReviewFormVisible(true);
    };

    // Reordered: Overview, Menu, Reviews (Discussion commented out - no functionality yet)
    const tabs: { id: TabType; label: string; icon: string }[] = [
        { id: 'overview', label: 'Overview', icon: 'information-circle-outline' },
        { id: 'menu', label: 'Menu', icon: 'restaurant-outline' },
        { id: 'reviews', label: 'Reviews', icon: 'star-outline' },
        // { id: 'discussion', label: 'Discussion', icon: 'chatbubbles-outline' },
    ];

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
                        {/* Directions Button */}
                        {onGetDirections && (
                            <TouchableOpacity
                                style={[
                                    styles.actionButton,
                                    { backgroundColor: theme.colors.surface },
                                    hasRoute && { backgroundColor: theme.colors.primary }
                                ]}
                                onPress={onGetDirections}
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
                    {activeTab === 'menu' && <MenuTab restaurantId={spot.id} />}
                    {activeTab === 'reviews' && (
                        <ReviewsTab
                            restaurantId={spot.id}
                            onWriteReview={handleWriteReview}
                            refreshTrigger={refreshKey}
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
