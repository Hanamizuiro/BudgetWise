import RestaurantDetailScreen from '@/components/features/restaurant/RestaurantDetailScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot, formatPriceRange, getPersonalizedRecommendations, getTopReviewedRestaurants } from '@/services/restaurantService';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import EditPreferencesScreen from './EditPreferences';

const RecommendedScreen: React.FC = () => {
    const { theme } = useTheme();
    const { user } = useAuth();
    const router = useRouter();
    const [recommendations, setRecommendations] = useState<DiningSpot[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [selectedRestaurant, setSelectedRestaurant] = useState<DiningSpot | null>(null);
    const [detailModalVisible, setDetailModalVisible] = useState(false);
    const [preferencesModalVisible, setPreferencesModalVisible] = useState(false);

    const loadRecommendations = useCallback(async (showLoader = true) => {
        if (showLoader) setIsLoading(true);
        try {
            let spots: DiningSpot[] = [];
            if (user) {
                // Get personalized recommendations, limited to top 10
                spots = await getPersonalizedRecommendations(user.id, 10);
            } else {
                // Get top 10 most reviewed restaurants
                spots = await getTopReviewedRestaurants(10);
            }
            setRecommendations(spots);
        } catch (error) {
            logger.error('Error loading recommendations:', error);
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        loadRecommendations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    useFocusEffect(
        useCallback(() => {
            loadRecommendations(false);
        }, [loadRecommendations])
    );

    const handleRefresh = () => {
        setIsRefreshing(true);
        loadRecommendations(false);
    };

    const handleCardPress = (restaurant: DiningSpot) => {
        setSelectedRestaurant(restaurant);
        setDetailModalVisible(true);
    };

    const handleCloseDetail = () => {
        setDetailModalVisible(false);
        setSelectedRestaurant(null);
    };

    // Handle spot updates from detail screen
    const handleSpotUpdate = (updatedSpot: DiningSpot) => {
        // Update the selected restaurant with new data
        setSelectedRestaurant(updatedSpot);
        
        // Update the recommendation in the list
        setRecommendations(prevRecs => 
            prevRecs.map(rec => 
                rec.id === updatedSpot.id ? updatedSpot : rec
            )
        );
    };

    const handleUpdatePreferences = () => {
        logger.log('[RecommendedScreen] Opening preferences screen');
        setPreferencesModalVisible(true);
    };

    const renderRecommendationCard = ({ item, index }: { item: DiningSpot; index: number }) => (
        <TouchableOpacity 
            style={[styles.card, { 
                backgroundColor: theme.colors.surface, 
                borderColor: theme.colors.border,
                ...theme.shadows.md 
            }]}
            onPress={() => handleCardPress(item)}
            activeOpacity={0.8}
        >
            {/* Ranking Badge */}
            <View style={[styles.rankBadge, { backgroundColor: theme.colors.primary }]}>
                <Text style={styles.rankText}>#{index + 1}</Text>
            </View>

            {/* Image */}
            <View style={styles.imageContainer}>
                <Image
                    source={{ uri: item.image_url || 'https://via.placeholder.com/400x200' }}
                    style={styles.cardImage}
                />
                {user && index < 3 && (
                    <View style={[styles.topPickBadge, { backgroundColor: 'rgba(255, 215, 0, 0.95)' }]}>
                        <Ionicons name="star" size={14} color="#000" />
                        <Text style={styles.topPickText}>Top Pick</Text>
                    </View>
                )}
            </View>

            {/* Content */}
            <View style={styles.cardContent}>
                <Text style={[styles.cardTitle, { color: theme.colors.text }]} numberOfLines={1}>
                    {item.name}
                </Text>
                
                {/* Info Row */}
                <View style={styles.infoRow}>
                    <View style={[styles.priceBadge, { backgroundColor: theme.colors.primary }]}>
                        <Ionicons name="cash-outline" size={14} color="#FFFFFF" />
                        <Text style={styles.priceBadgeText}>
                            {formatPriceRange(item)}
                        </Text>
                    </View>
                    
                    {item.average_rating > 0 && (
                        <View style={styles.ratingBadge}>
                            <Ionicons name="star" size={14} color="#FFC107" />
                            <Text style={[styles.ratingBadgeText, { color: theme.colors.text }]}>
                                {item.average_rating.toFixed(1)}
                            </Text>
                            <Text style={[styles.reviewCount, { color: theme.colors.textSecondary }]}>
                                ({item.total_reviews})
                            </Text>
                        </View>
                    )}
                </View>

                {/* Description */}
                {item.description && (
                    <Text style={[styles.descriptionText, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                        {item.description}
                    </Text>
                )}

                {/* Food Category */}
                {item.food_category && (
                    <View style={styles.cuisineRow}>
                        <Ionicons name="restaurant-outline" size={14} color={theme.colors.textSecondary} />
                        <Text style={[styles.cuisineText, { color: theme.colors.textSecondary }]}>
                            {item.food_category}
                        </Text>
                    </View>
                )}
            </View>
        </TouchableOpacity>
    );

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconContainer}>
                <Ionicons name="heart-outline" size={80} color={theme.colors.border} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
                {user ? 'Personalized for You' : 'Top Rated Restaurants'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
                {user 
                    ? 'Set your preferences to get personalized recommendations'
                    : 'Sign in to get personalized recommendations'
                }
            </Text>
            {user && (
                <TouchableOpacity 
                    style={[styles.preferencesButton, { backgroundColor: theme.colors.primary }]}
                    onPress={handleUpdatePreferences}
                >
                    <Ionicons name="settings-outline" size={20} color="#FFF" />
                    <Text style={styles.preferencesButtonText}>Set Preferences</Text>
                </TouchableOpacity>
            )}
        </View>
    );

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: theme.colors.background }]}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={[styles.loadingText, { color: theme.colors.text }]}>
                    Loading recommendations...
                </Text>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            <View style={[styles.header, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                <View>
                    <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
                        {user ? 'For You' : 'Top Picks'}
                    </Text>
                    <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
                        {user ? 'Personalized recommendations' : 'Highest rated restaurants'}
                    </Text>
                </View>
                {user && (
                    <TouchableOpacity 
                        style={[styles.settingsButton, { backgroundColor: theme.colors.background }]}
                        onPress={handleUpdatePreferences}
                    >
                        <Ionicons name="settings-outline" size={20} color={theme.colors.primary} />
                    </TouchableOpacity>
                )}
            </View>

            <FlatList
                data={recommendations}
                renderItem={renderRecommendationCard}
                keyExtractor={(item) => item.id}
                contentContainerStyle={[styles.listContent, recommendations.length === 0 && styles.emptyListContent]}
                ListEmptyComponent={renderEmptyState}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={handleRefresh}
                        colors={[theme.colors.primary]}
                        tintColor={theme.colors.primary}
                    />
                }
                showsVerticalScrollIndicator={false}
            />

            {/* Restaurant Detail Modal */}
            <Modal
                visible={detailModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={handleCloseDetail}
            >
                {selectedRestaurant && (
                    <RestaurantDetailScreen
                        spot={selectedRestaurant}
                        onClose={handleCloseDetail}
                        onSpotUpdate={handleSpotUpdate}
                        onLocateOnMap={() => router.push('/(tabs)/Map' as any)}
                    />
                )}
            </Modal>

            {/* Preferences Modal */}
            <Modal
                visible={preferencesModalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => {
                    setPreferencesModalVisible(false);
                    // Refresh recommendations after preferences are updated
                    loadRecommendations(false);
                }}
            >
                <EditPreferencesScreen 
                    onClose={() => {
                        setPreferencesModalVisible(false);
                        // Refresh recommendations after preferences are updated
                        loadRecommendations(false);
                    }}
                />
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { 
        flex: 1,
    },
    header: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 20, 
        paddingTop: 60, 
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    headerTitle: { 
        fontSize: 28, 
        fontWeight: 'bold',
    },
    headerSubtitle: {
        fontSize: 14,
        marginTop: 4,
    },
    settingsButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    listContent: { 
        paddingHorizontal: 16, 
        paddingTop: 16,
        paddingBottom: 20,
    },
    emptyListContent: { 
        flexGrow: 1,
    },
    
    // Card styles
    card: { 
        borderRadius: 20, 
        marginBottom: 20,
        overflow: 'hidden',
        borderWidth: 1,
        position: 'relative',
    },
    rankBadge: {
        position: 'absolute',
        top: 12,
        left: 12,
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    rankText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#FFF',
    },
    imageContainer: {
        position: 'relative',
        width: '100%',
        height: 200,
    },
    cardImage: { 
        width: '100%', 
        height: 200,
        resizeMode: 'cover',
    },
    topPickBadge: {
        position: 'absolute',
        top: 12,
        right: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 4,
    },
    topPickText: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#000',
    },
    cardContent: { 
        padding: 16,
    },
    cardTitle: { 
        fontSize: 18, 
        fontWeight: 'bold',
        marginBottom: 12,
        lineHeight: 24,
    },
    
    // Info row
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        gap: 8,
    },
    priceBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 4,
    },
    priceBadgeText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    ratingBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    ratingBadgeText: {
        fontSize: 13,
        fontWeight: '600',
    },
    reviewCount: {
        fontSize: 12,
    },
    
    // Description
    descriptionText: { 
        fontSize: 14, 
        lineHeight: 20,
        marginBottom: 8,
    },
    
    // Cuisine row
    cuisineRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    cuisineText: {
        fontSize: 13,
        fontStyle: 'italic',
    },
    
    // Empty state
    emptyContainer: { 
        flex: 1, 
        justifyContent: 'center', 
        alignItems: 'center', 
        paddingHorizontal: 40,
    },
    emptyIconContainer: { 
        width: 120, 
        height: 120, 
        borderRadius: 60,
        backgroundColor: '#F5F5F5', 
        alignItems: 'center', 
        justifyContent: 'center', 
        marginBottom: 24,
    },
    emptyTitle: { 
        fontSize: 24, 
        fontWeight: 'bold',
        marginBottom: 12, 
        textAlign: 'center',
    },
    emptySubtitle: { 
        fontSize: 16, 
        lineHeight: 24,
        textAlign: 'center',
        marginBottom: 24,
    },
    preferencesButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 24,
        gap: 8,
    },
    preferencesButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFF',
    },
    
    // Loading state
    loadingContainer: { 
        flex: 1, 
        justifyContent: 'center', 
        alignItems: 'center',
    },
    loadingText: { 
        fontSize: 16,
        marginTop: 16,
    },
});

export default RecommendedScreen;
