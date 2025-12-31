import { RestaurantCardSkeleton } from '@/components/common/SkeletonLoader';
import RestaurantDetailScreen from '@/components/features/restaurant/RestaurantDetailScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { hasCompletedPreferences, hasSelectedPreferences } from '@/services/preferencesService';
import { subscribeToDiningSpotsChanges, subscribeToReviewsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import {
    DiningSpot,
    formatPriceRange,
    getPersonalizedRecommendationsOffline,
    getTopReviewedRestaurants
} from '@/services/restaurantService';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { Ionicons } from '@expo/vector-icons';
import { RealtimeChannel } from '@supabase/supabase-js';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Modal, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

/**
 * For You Screen - Personalized Restaurant Recommendations
 * 
 * ROUTER-BASED PREFERENCES:
 * 1. Check AsyncStorage ONCE when component mounts
 * 2. If not complete, navigate to EditPreferences screen
 * 3. User completes preferences and navigates back
 * 4. Use a simple flag to prevent re-checking
 */
const RecommendedScreen: React.FC = () => {
    const { theme } = useTheme();
    const { user } = useAuth();
    const router = useRouter();
    const [recommendations, setRecommendations] = useState<DiningSpot[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [selectedRestaurant, setSelectedRestaurant] = useState<DiningSpot | null>(null);
    const [detailModalVisible, setDetailModalVisible] = useState(false);
    const [hasPreferences, setHasPreferences] = useState<boolean>(false); // Track if user has preferences
    const isLoadingRef = useRef(false);
    const isMountedRef = useRef(true); // Track if component is mounted
    const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
    const hasCheckedPreferences = useRef(false); // One-time check per mount

    // Cleanup on unmount
    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Check preferences ONCE on mount - Industry standard pattern
    useEffect(() => {
        // Skip if already checked or no user
        if (!user?.id || hasCheckedPreferences.current) {
            return;
        }
        
        const checkPreferences = async () => {
            try {
                // Mark as checked immediately (prevents double-check)
                hasCheckedPreferences.current = true;
                
                logger.log('[ForYou] Checking if user has completed preferences');
                
                // Single source of truth: check database
                const hasCompletedPrefs = await hasCompletedPreferences(user.id);
                setHasPreferences(hasCompletedPrefs);
                
                if (!hasCompletedPrefs) {
                    logger.log('[ForYou] User needs to complete preferences');
                    
                    // Navigate to preferences setup
                    // Use requestAnimationFrame for smooth navigation
                    requestAnimationFrame(() => {
                        router.push('/(tabs)/preferences?firstTime=true');
                    });
                } else {
                    logger.log('[ForYou] User has completed preferences');
                }
            } catch (error) {
                logger.error('[ForYou] Error checking preferences:', error);
            }
        };
        
        checkPreferences();
    }, [user?.id, router]);

    const loadRecommendations = useCallback(async (showLoader = true) => {
        if (isLoadingRef.current) return;
        try {
            isLoadingRef.current = true;
            if (showLoader && isMountedRef.current) setIsLoading(true);
            let spots: DiningSpot[] = [];
            if (user) {
                spots = await getPersonalizedRecommendationsOffline(user.id, 10);
                // Sort by average rating (highest first), then by review count (most reviewed first)
                spots.sort((a, b) => {
                    const ratingA = a.average_rating || 0;
                    const ratingB = b.average_rating || 0;
                    
                    // Primary sort: by rating (descending)
                    if (ratingB !== ratingA) {
                        return ratingB - ratingA;
                    }
                    
                    // Secondary sort: by review count (descending)
                    const reviewsA = a.total_reviews || 0;
                    const reviewsB = b.total_reviews || 0;
                    return reviewsB - reviewsA;
                });
            } else {
                spots = await getTopReviewedRestaurants(10);
            }
            if (isMountedRef.current) {
                setRecommendations(spots);
            }
        } catch (error) {
            logger.error('[ForYou] Error loading recommendations:', error);
            if (isMountedRef.current) {
                setRecommendations([]);
            }
        } finally {
            if (isMountedRef.current) {
                setIsLoading(false);
            }
            isLoadingRef.current = false;
        }
    }, [user]);

    const handleRefresh = useCallback(async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        await loadRecommendations(false);
        setIsRefreshing(false);
    }, [loadRecommendations, isRefreshing]);

    useFocusEffect(
        useCallback(() => {
            logger.log('[ForYou] Screen focused, reloading recommendations');
            
            // Don't reset the preferences check flag - it should only run once on mount
            // The useEffect above handles the initial check
            
            // Recheck if user has SELECTED preferences (for UI display only)
            if (user?.id) {
                hasSelectedPreferences(user.id).then(setHasPreferences);
            }
            
            // Load recommendations immediately when screen comes into focus
            // This ensures fresh data after preferences changes
            loadRecommendations(true);
            
            return () => {
                // Cleanup if needed
            };
        }, [loadRecommendations, user?.id])
    );

    useEffect(() => {
        if (!user) return;
        const spotsChannel = subscribeToDiningSpotsChanges(
            () => loadRecommendations(false)
        );
        const reviewsChannel = subscribeToReviewsChanges(
            () => loadRecommendations(false)
        );
        realtimeChannelsRef.current = [spotsChannel, reviewsChannel];
        return () => {
            realtimeChannelsRef.current.forEach(channel => {
                if (channel) unsubscribeChannel(channel);
            });
            realtimeChannelsRef.current = [];
        };
    }, [user, loadRecommendations]);

    const handleRestaurantPress = useCallback((restaurant: DiningSpot) => {
        setSelectedRestaurant(restaurant);
        setDetailModalVisible(true);
    }, []);

    const renderRestaurantCard = useCallback(({ item }: { item: DiningSpot }) => (
        <TouchableOpacity 
            style={[styles.restaurantCard, { backgroundColor: theme.colors.surface }]}
            onPress={() => handleRestaurantPress(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`View ${item.name || 'restaurant'} details. ${item.average_rating ? `Rating ${item.average_rating.toFixed(1)} stars` : ''}`}
        >
            <View style={styles.imageContainer}>
                <Image 
                    source={{ uri: item.image_url || undefined }} 
                    style={[styles.restaurantImage, { backgroundColor: theme.colors.surfaceVariant }]}
                    resizeMode="cover"
                    defaultSource={require('@/assets/images/logo-bg.png')}
                />
                {item.food_category && (() => {
                    const categories = item.food_category.split(',').map(c => c.trim()).filter(Boolean);
                    const firstCategory = categories[0];
                    const extraCount = categories.length - 1;
                    return (
                        <View style={[styles.categoryBadge, { backgroundColor: 'rgba(0, 0, 0, 0.7)' }]}>
                            <Text style={[styles.categoryText, { color: theme.colors.textInverse }]}>
                                {firstCategory}{extraCount > 0 ? ` +${extraCount}` : ''}
                            </Text>
                        </View>
                    );
                })()}
            </View>
            <View style={styles.restaurantInfo}>
                <Text style={[styles.restaurantName, { color: theme.colors.text }]} numberOfLines={2}>
                    {item.name || 'Unknown'}
                </Text>
                {item.address && (
                    <View style={[styles.detailRow, { marginBottom: 8 }]}>
                        <Ionicons name="location-outline" size={16} color={theme.colors.textSecondary} />
                        <Text style={[styles.addressText, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                            {item.address}
                        </Text>
                    </View>
                )}
                <View style={styles.restaurantDetails}>
                    <View style={styles.detailRow}>
                        <Ionicons name="wallet" size={18} color={theme.colors.primary} />
                        <Text style={[styles.detailText, { color: theme.colors.text }]}>
                            {formatPriceRange(item) || 'Price not set'}
                        </Text>
                    </View>
                    {(item.average_rating !== null && item.average_rating !== undefined) && (
                        <View style={styles.detailRow}>
                            <Ionicons name="star" size={18} color={theme.colors.accent} />
                            <Text style={[styles.detailText, { color: theme.colors.text }]}>
                                {item.average_rating.toFixed(1)}
                            </Text>
                            {item.total_reviews !== null && item.total_reviews !== undefined && item.total_reviews > 0 && (
                                <Text style={[styles.reviewCount, { color: theme.colors.textSecondary }]}>
                                    ({item.total_reviews})
                                </Text>
                            )}
                        </View>
                    )}
                </View>
            </View>
        </TouchableOpacity>
    ), [theme, handleRestaurantPress]);

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <View style={[styles.emptyIconContainer, { backgroundColor: theme.colors.surface }]}>
                <Ionicons name="restaurant-outline" size={48} color={theme.colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
                {user ? "No Recommendations Yet" : "Welcome to BudgetWise"}
            </Text>
            <Text style={[styles.emptyDescription, { color: theme.colors.textSecondary }]}>
                {user 
                    ? "Complete your preferences to discover personalized dining spots just for you" 
                    : "Sign in to get personalized restaurant recommendations"}
            </Text>
            {user ? (
                <TouchableOpacity
                    style={[styles.preferencesButton, { backgroundColor: theme.colors.primary }]}
                    onPress={() => {
                        router.push('/(tabs)/preferences?firstTime=true');
                    }}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Set your dining preferences"
                >
                    <Ionicons name="options" size={20} color={theme.colors.textInverse} style={{ marginRight: 8 }} />
                    <Text style={[styles.preferencesButtonText, { color: theme.colors.textInverse }]}>Set Preferences</Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );

    if (isLoading && recommendations.length === 0) {
        return (
            <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
                <RestaurantCardSkeleton />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header with Edit Preferences */}
            {user && recommendations.length > 0 ? (
                <View style={[styles.header, { backgroundColor: theme.colors.background, borderBottomColor: theme.colors.border }]}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
                            {hasPreferences ? 'For You' : 'Popular Spots'}
                        </Text>
                        {!hasPreferences && (
                            <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
                                Top-rated restaurants by the community
                            </Text>
                        )}
                    </View>
                    <TouchableOpacity
                        onPress={() => {
                            router.push('/(tabs)/preferences');
                        }}
                        style={[styles.editButton, { backgroundColor: theme.colors.surface }]}
                    >
                        <Ionicons name="options-outline" size={20} color={theme.colors.primary} />
                        <Text style={[styles.editButtonText, { color: theme.colors.primary }]}>
                            Edit
                        </Text>
                    </TouchableOpacity>
                </View>
            ) : null}
            
            <FlatList
                data={recommendations}
                renderItem={renderRestaurantCard}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={handleRefresh}
                        tintColor={theme.colors.primary}
                        colors={[theme.colors.primary]}
                    />
                }
                ListEmptyComponent={renderEmptyState}
                showsVerticalScrollIndicator={false}
                {...FLATLIST_CONFIG}
            />
            <Modal
                visible={detailModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setDetailModalVisible(false)}
            >
                {selectedRestaurant ? (
                    <RestaurantDetailScreen
                        spot={selectedRestaurant}
                        onClose={() => {
                            setDetailModalVisible(false);
                            setSelectedRestaurant(null);
                        }}
                    />
                ) : null}
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 16,
        borderBottomWidth: 1,
        gap: 12,
    },
    headerTitle: {
        fontSize: 32,
        fontWeight: '800',
        letterSpacing: -0.5,
    },
    headerSubtitle: {
        fontSize: 13,
        marginTop: 4,
        opacity: 0.7,
    },
    editButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 24,
        gap: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 2,
    },
    editButtonText: {
        fontSize: 14,
        fontWeight: '700',
    },
    listContent: { 
        padding: 20, 
        paddingBottom: 40,
        paddingTop: 16,
    },
    restaurantCard: { 
        borderRadius: 20, 
        marginBottom: 20, 
        overflow: 'hidden', 
        elevation: 4, 
        shadowColor: '#000', 
        shadowOffset: { width: 0, height: 4 }, 
        shadowOpacity: 0.12, 
        shadowRadius: 12,
    },
    imageContainer: {
        position: 'relative',
    },
    restaurantImage: { 
        width: '100%', 
        height: 220,
        // backgroundColor set dynamically via style prop
    },
    categoryBadge: {
        position: 'absolute',
        top: 12,
        left: 12,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backdropFilter: 'blur(10px)',
    },
    categoryText: {
        // color set dynamically via style prop for dark mode support
        fontSize: 13,
        fontWeight: '700',
        textTransform: 'capitalize',
    },
    restaurantInfo: { 
        padding: 20,
        paddingTop: 16,
    },
    restaurantName: { 
        fontSize: 22, 
        fontWeight: '800', 
        marginBottom: 8,
        letterSpacing: -0.3,
    },
    addressText: {
        fontSize: 13,
        flex: 1,
        opacity: 0.8,
    },
    restaurantDetails: { 
        flexDirection: 'row', 
        alignItems: 'center', 
        gap: 20,
        marginTop: 4,
    },
    detailRow: { 
        flexDirection: 'row', 
        alignItems: 'center', 
        gap: 6,
    },
    detailText: { 
        fontSize: 15,
        fontWeight: '600',
    },
    reviewCount: {
        fontSize: 14,
        marginLeft: 2,
        opacity: 0.7,
    },
    emptyContainer: { 
        flex: 1, 
        justifyContent: 'center', 
        alignItems: 'center', 
        paddingHorizontal: 40, 
        paddingTop: 80,
    },
    emptyIconContainer: {
        width: 100,
        height: 100,
        borderRadius: 50,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 3,
    },
    emptyTitle: { 
        fontSize: 26, 
        fontWeight: '800', 
        marginTop: 20, 
        marginBottom: 8,
        textAlign: 'center',
    },
    emptyDescription: { 
        fontSize: 16, 
        textAlign: 'center', 
        marginBottom: 32,
        lineHeight: 24,
        opacity: 0.7,
    },
    preferencesButton: { 
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 40, 
        paddingVertical: 16, 
        borderRadius: 30,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    preferencesButtonText: { 
        // color set dynamically via style prop for dark mode support
        fontSize: 17, 
        fontWeight: '700',
        letterSpacing: 0.5,
    },
});

export default RecommendedScreen;