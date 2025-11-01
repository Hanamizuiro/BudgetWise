import MenuTab from '@/components/features/restaurant/tabs/MenuTab';
import OverviewTab from '@/components/features/restaurant/tabs/OverviewTab';
import ReviewsTab from '@/components/features/restaurant/tabs/ReviewsTab';
import ReviewForm from '@/components/features/reviews/ReviewForm';
import { useMapFocus } from '@/contexts/MapFocusContext';
import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot, getDiningSpotById } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface RestaurantDetailScreenProps {
    spot: DiningSpot;
    onClose: () => void;
    onSpotUpdate?: (updatedSpot: DiningSpot) => void; // Callback to notify parent of updates
    onLocateOnMap?: () => void;
}

type TabType = 'overview' | 'menu' | 'reviews';

export default function RestaurantDetailScreen({ spot: initialSpot, onClose, onSpotUpdate, onLocateOnMap }: RestaurantDetailScreenProps) {
    const { theme } = useTheme();
    const router = useRouter();
    const { focusOnSpot } = useMapFocus();
    const [activeTab, setActiveTab] = useState<TabType>('overview');
    const [reviewFormVisible, setReviewFormVisible] = useState(false);
    const [editingReview, setEditingReview] = useState<any>(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [spot, setSpot] = useState<DiningSpot>(initialSpot);

    // Update spot when initialSpot changes (e.g., when opening modal with different restaurant)
    useEffect(() => {
        setSpot(initialSpot);
        
        // Fetch fresh data to ensure we have price_range_text
        const fetchFreshData = async () => {
            const updatedSpot = await getDiningSpotById(initialSpot.id);
            if (updatedSpot) {
                setSpot(updatedSpot);
            }
        };
        
        fetchFreshData();
    }, [initialSpot]);

    // Refresh spot data when reviews are updated
    useEffect(() => {
        const refreshSpotData = async () => {
            const updatedSpot = await getDiningSpotById(spot.id);
            if (updatedSpot) {
                // Only update rating-related fields, preserve all other existing data like foodpanda_url
                setSpot(prevSpot => ({
                    ...prevSpot,
                    average_rating: updatedSpot.average_rating,
                    total_reviews: updatedSpot.total_reviews
                }));
            }
        };

        if (refreshKey > 0) {
            refreshSpotData();
        }
    }, [refreshKey, spot.id]);

    const handleNavigate = () => {
        console.log('[RestaurantDetail] "Locate on Map" pressed for:', {
            id: spot.id,
            name: spot.name,
            latitude: spot.latitude,
            longitude: spot.longitude,
        });

        // Ask the map to focus on this restaurant the next time it is visible
        focusOnSpot({
            spotId: spot.id,
            latitude: spot.latitude,
            longitude: spot.longitude,
            spotName: spot.name,
        });

        // Close the modal to avoid stacking multiple screens
        onClose();

        // Give the modal a moment to animate closed, then jump to the map tab
        setTimeout(() => {
            if (onLocateOnMap) {
                onLocateOnMap();
            } else {
                router.replace('/(tabs)/Map' as any);
            }
        }, 120);
    };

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

    // Helper to display price range - prioritize actual prices over static ranges
    const getPriceRangeDisplay = (spot: DiningSpot): string => {
        // Prioritize calculated price_range_text from menu items
        if (spot.price_range_text && spot.price_range_text.trim() !== '') {
            return spot.price_range_text;
        }
        
        // If we have min_price and max_price but no text, format it
        if (spot.min_price != null && spot.max_price != null) {
            return `₱${Math.floor(spot.min_price)} - ₱${Math.floor(spot.max_price)}`;
        }
        
        // Fallback to the old static price range mapping
        const priceRangeMap: { [key: number]: string } = {
            1: '₱0-100',       // Budget
            2: '₱101-300',     // Moderate
            3: '₱301-600',     // Expensive
            4: '₱601+'         // Premium
        };
        return priceRangeMap[spot.price_range] || 'Price not set';
    };

    const tabs: { id: TabType; label: string; icon: string }[] = [
        { id: 'overview', label: 'Details', icon: 'information-circle' },
        { id: 'menu', label: 'Menu', icon: 'restaurant' },
        { id: 'reviews', label: 'Reviews', icon: 'star' },
    ];

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Hero Image Header */}
            <View style={styles.heroContainer}>
                <Image
                    source={{ uri: spot.image_url || 'https://via.placeholder.com/400x300' }}
                    style={styles.heroImage}
                />
                {/* Gradient Overlay - Using Views instead of LinearGradient */}
                <View style={styles.gradientTop} />
                <View style={styles.gradientBottom} />
                
                {/* Back Button */}
                <TouchableOpacity 
                    onPress={onClose} 
                    style={[styles.backButton, theme.shadows.sm]}
                >
                    <Ionicons name="arrow-back" size={24} color="#fff" />
                </TouchableOpacity>

                {/* Restaurant Info Overlay */}
                <View style={styles.heroInfo}>
                    <Text style={styles.heroTitle} numberOfLines={2}>
                        {spot.name}
                    </Text>
                    <View style={styles.heroMetadata}>
                        <View style={styles.priceTag}>
                            <Ionicons name="pricetag" size={14} color="#fff" />
                            <Text style={styles.priceTagText}>
                                {getPriceRangeDisplay(spot)}
                            </Text>
                        </View>
                        {spot.average_rating > 0 && (
                            <View style={styles.ratingTag}>
                                <Ionicons name="star" size={14} color="#FFC107" />
                                <Text style={styles.ratingTagText}>
                                    {spot.average_rating.toFixed(1)} ({spot.total_reviews})
                                </Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>

            {/* Segmented Control Tabs */}
            <View style={[styles.segmentedControl, { backgroundColor: theme.colors.surface }]}>
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                        <TouchableOpacity
                            key={tab.id}
                            style={[
                                styles.segment,
                                { backgroundColor: theme.colors.surface },
                                isActive && [styles.activeSegment, { backgroundColor: theme.colors.primary }]
                            ]}
                            onPress={() => setActiveTab(tab.id)}
                            activeOpacity={0.7}
                        >
                            <Ionicons
                                name={tab.icon as any}
                                size={18}
                                color={isActive ? '#fff' : theme.colors.textSecondary}
                            />
                            <Text
                                style={[
                                    styles.segmentLabel,
                                    { color: theme.colors.textSecondary },
                                    isActive && styles.activeSegmentLabel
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
                {activeTab === 'overview' && <OverviewTab spot={spot} useBottomSheet={false} />}
                {activeTab === 'menu' && <MenuTab restaurantId={spot.id} useBottomSheet={false} />}
                {activeTab === 'reviews' && (
                    <ReviewsTab
                        restaurantId={spot.id}
                        onWriteReview={handleWriteReview}
                        useBottomSheet={false}
                        refreshTrigger={refreshKey}
                    />
                )}
            </View>

            {/* Floating Action Buttons */}
            <View style={styles.floatingActions}>
                {spot.foodpanda_url && (
                    <TouchableOpacity
                        onPress={handleOpenFoodPanda}
                        style={[styles.floatingAction, styles.foodpandaAction, theme.shadows.lg]}
                        activeOpacity={0.9}
                    >
                        <Ionicons name="fast-food" size={22} color="#fff" />
                        <Text style={styles.floatingActionText}>Order via Foodpanda</Text>
                    </TouchableOpacity>
                )}
                <TouchableOpacity 
                    onPress={handleNavigate}
                    style={[styles.floatingAction, { backgroundColor: theme.colors.primary }, theme.shadows.lg]}
                    activeOpacity={0.9}
                >
                    <Ionicons name="location" size={24} color="#fff" />
                    <Text style={styles.floatingActionText}>Locate on Map</Text>
                </TouchableOpacity>
            </View>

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
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    
    // Hero Image Section
    heroContainer: {
        position: 'relative',
        width: '100%',
        height: 280,
    },
    heroImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    gradientTop: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 100,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    gradientBottom: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 140,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    backButton: {
        position: 'absolute',
        top: 50,
        left: 16,
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroInfo: {
        position: 'absolute',
        bottom: 20,
        left: 20,
        right: 20,
    },
    heroTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#fff',
        marginBottom: 8,
        textShadowColor: 'rgba(0, 0, 0, 0.75)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 4,
    },
    heroMetadata: {
        flexDirection: 'row',
        gap: 12,
    },
    priceTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(76, 175, 80, 0.9)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    priceTagText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
    },
    ratingTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    ratingTagText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
    },
    
    // Segmented Control Tabs
    segmentedControl: {
        flexDirection: 'row',
        padding: 8,
        gap: 8,
        borderRadius: 16,
        margin: 16,
    },
    segment: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 12,
        gap: 6,
    },
    activeSegment: {
        // Active segment gets primary color background
    },
    segmentLabel: {
        fontSize: 13,
        fontWeight: '600',
    },
    activeSegmentLabel: {
        color: '#fff',
    },
    
    // Tab Content
    tabContent: {
        flex: 1,
    },
    
    // Floating Action Buttons
    floatingActions: {
        position: 'absolute',
        bottom: 24,
        left: 20,
        right: 20,
        flexDirection: 'row',
        gap: 12,
    },
    floatingAction: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        paddingHorizontal: 20,
        borderRadius: 28,
        gap: 10,
    },
    floatingActionText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: 'bold',
    },
    foodpandaAction: {
        backgroundColor: '#D70F64',
    },
});
