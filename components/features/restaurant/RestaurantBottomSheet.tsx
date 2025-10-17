import ReviewForm from '@/components/features/reviews/ReviewForm';
import DiscussionTab from '@/components/features/restaurant/tabs/DiscussionTab';
import OverviewTab from '@/components/features/restaurant/tabs/OverviewTab';
import ReviewsTab from '@/components/features/restaurant/tabs/ReviewsTab';
import { useFavorites } from '@/contexts/FavoritesContext';
import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface RestaurantBottomSheetProps {
    spot: DiningSpot | null;
    onGetDirections?: () => void;
    isLoadingDirections?: boolean;
    hasRoute?: boolean;
}

type TabType = 'overview' | 'reviews' | 'discussion';

export default function RestaurantBottomSheet({ 
    spot, 
    onGetDirections, 
    isLoadingDirections = false,
    hasRoute = false 
}: RestaurantBottomSheetProps) {
    const { theme } = useTheme();
    const { isFavorite, toggleFavorite } = useFavorites();
    const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
    const [activeTab, setActiveTab] = useState<TabType>('overview');
    const [reviewFormVisible, setReviewFormVisible] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    if (!spot) {
        return null;
    }

    const favorite = isFavorite(spot.dining_spot_id);

    const handleToggleFavorite = async () => {
        setIsTogglingFavorite(true);
        try {
            const success = await toggleFavorite(spot);
            if (success) {
                const message = favorite ? 'Removed from favorites' : 'Added to favorites';
                Alert.alert('Success', message);
            } else {
                Alert.alert('Error', 'Failed to update favorites. Please try again.');
            }
        } catch (error) {
            console.error('Error toggling favorite:', error);
            Alert.alert('Error', 'An unexpected error occurred');
        } finally {
            setIsTogglingFavorite(false);
        }
    };

    const handleReviewSuccess = () => {
        setRefreshKey((prev) => prev + 1);
        setActiveTab('reviews');
    };

    const tabs: { id: TabType; label: string; icon: string }[] = [
        { id: 'overview', label: 'Overview', icon: 'information-circle-outline' },
        { id: 'reviews', label: 'Reviews', icon: 'star-outline' },
        { id: 'discussion', label: 'Discussion', icon: 'chatbubbles-outline' },
    ];

    return (
        <>
            <BottomSheetView style={[styles.contentContainer, { backgroundColor: theme.colors.surface }]}>
                <View style={styles.header}>
                    <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={2}>
                        {spot.name}
                    </Text>
                    <View style={styles.headerButtons}>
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

                <View style={styles.tabContent}>
                    {activeTab === 'overview' && <OverviewTab spot={spot} />}
                    {activeTab === 'reviews' && (
                        <ReviewsTab
                            key={refreshKey}
                            diningSpotId={spot.dining_spot_id}
                            onWriteReview={() => setReviewFormVisible(true)}
                        />
                    )}
                    {activeTab === 'discussion' && <DiscussionTab diningSpotId={spot.dining_spot_id} />}
                </View>
            </BottomSheetView>

            <ReviewForm
                visible={reviewFormVisible}
                diningSpotId={spot.dining_spot_id}
                diningSpotName={spot.name}
                onClose={() => setReviewFormVisible(false)}
                onSuccess={handleReviewSuccess}
            />
        </>
    );
}

const styles = StyleSheet.create({
    contentContainer: {
        flex: 1,
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 16,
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
    tabContent: {
        flex: 1,
    },
});
