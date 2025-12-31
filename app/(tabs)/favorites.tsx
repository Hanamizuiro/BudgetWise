import RestaurantDetailScreen from '@/components/features/restaurant/RestaurantDetailScreen';
import { useFavorites } from '@/contexts/FavoritesContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { Favorite } from '@/services/favoritesService';
import { DiningSpot, formatPriceRange } from '@/services/restaurantService';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { navigateToTab } from '@/utils/router';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const FavoritesScreen: React.FC = () => {
    const { favorites, isLoading, isRefreshing, isLoadingMore, hasMore, totalCount, refreshFavorites, removeFavorite, loadMoreFavorites } = useFavorites();
    const { theme } = useTheme();
    const router = useRouter();
    const [selectedRestaurant, setSelectedRestaurant] = useState<DiningSpot | null>(null);
    const [detailModalVisible, setDetailModalVisible] = useState(false);

    const handleRemoveFavorite = async (diningSpotId: string) => {
        await removeFavorite(diningSpotId);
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
        
        // Refresh favorites list to update the display
        refreshFavorites();
    };

    const renderFavoriteCard = ({ item }: { item: Favorite }) => {
        const rawRestaurant = item.dining_spots as DiningSpot | DiningSpot[] | null;
        const restaurant = Array.isArray(rawRestaurant) ? rawRestaurant[0] : rawRestaurant;
        
        // Safety check: if restaurant data is missing, skip rendering
        if (!restaurant) {
            return null;
        }

        return (
            <TouchableOpacity 
                style={[styles.card, { 
                    backgroundColor: theme.colors.surface, 
                    borderColor: theme.colors.border,
                    ...theme.shadows.md 
                }]}
                onPress={() => handleCardPress(restaurant)}
                activeOpacity={0.8}
            >
                {/* Image with gradient overlay */}
                <View style={styles.imageContainer}>
                    <Image
                        source={{ uri: restaurant.image_url || 'https://via.placeholder.com/400x200' }}
                        style={styles.cardImage}
                    />
                    <View style={[styles.favoriteBadge, theme.shadows.sm]}>
                        <Ionicons name="heart" size={14} color="#fff" />
                        <Text style={styles.favoriteBadgeText}>Saved</Text>
                    </View>
                    {/* Favorite button overlay */}
                    <TouchableOpacity
                        style={[styles.favoriteOverlay, theme.shadows.sm]}
                        onPress={(e) => {
                            e.stopPropagation();
                            handleRemoveFavorite(restaurant.id);
                        }}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="heart" size={20} color="#FF4444" />
                    </TouchableOpacity>
                </View>

                {/* Content Section */}
                <View style={styles.cardContent}>
                    <Text style={[styles.cardTitle, { color: theme.colors.text }]} numberOfLines={1}>
                        {restaurant.name}
                    </Text>
                    
                    {/* Info Row */}
                    <View style={styles.infoRow}>
                        {/* Price Badge */}
                        <View style={[styles.priceBadge, { backgroundColor: theme.colors.primary }]}>
                            <Ionicons name="cash-outline" size={14} color="#FFFFFF" />
                            <Text style={styles.priceBadgeText}>
                                {formatPriceRange(restaurant)}
                            </Text>
                        </View>
                        
                        {/* Rating */}
                        {restaurant.average_rating > 0 && (
                            <View style={styles.ratingBadge}>
                                <Ionicons name="star" size={14} color="#FFC107" />
                                <Text style={[styles.ratingBadgeText, { color: theme.colors.text }]}>
                                    {restaurant.average_rating.toFixed(1)}
                                </Text>
                                <Text style={[styles.reviewCount, { color: theme.colors.textSecondary }]}>
                                    ({restaurant.total_reviews})
                                </Text>
                            </View>
                        )}
                    </View>

                    {/* Description */}
                    {restaurant.description && (
                        <Text style={[styles.descriptionText, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                            {restaurant.description}
                        </Text>
                    )}

                    {/* Food Category */}
                    {restaurant.food_category && (
                        <View style={styles.cuisineRow}>
                            <Ionicons name="restaurant-outline" size={14} color={theme.colors.textSecondary} />
                            <Text style={[styles.cuisineText, { color: theme.colors.textSecondary }]}>
                                {restaurant.food_category}
                            </Text>
                        </View>
                    )}
                </View>
            </TouchableOpacity>
        );
    };

    const renderEmptyState = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconContainer}>
                <Ionicons name="heart-outline" size={80} color={theme.colors.border} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No Favorites Yet</Text>
            <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>Start exploring and tap the heart icon to save your favorite dining spots</Text>
        </View>
    );

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: theme.colors.background }]}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={[styles.loadingText, { color: theme.colors.text }]}>Loading favorites...</Text>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            <View style={[styles.header, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                <View>
                    <Text style={[styles.headerTitle, { color: theme.colors.text }]}>My Favorites</Text>
                    <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
                        {totalCount > 0 ? `${totalCount} saved dining spots` : 'Saved dining spots'}
                    </Text>
                </View>
                <View style={[styles.countBadge, { backgroundColor: theme.colors.primary }]}>
                    <Ionicons name="heart" size={16} color={theme.colors.textInverse} />
                    <Text style={styles.countText}>{totalCount}</Text>
                </View>
            </View>
            <FlatList
                data={favorites}
                renderItem={renderFavoriteCard}
                keyExtractor={(item) => item.id}
                contentContainerStyle={[styles.listContent, favorites.length === 0 && styles.emptyListContent]}
                ListEmptyComponent={renderEmptyState}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={refreshFavorites}
                        colors={[theme.colors.primary]}
                        tintColor={theme.colors.primary}
                    />
                }
                onEndReached={() => {
                    if (hasMore && !isLoadingMore) {
                        loadMoreFavorites();
                    }
                }}
                onEndReachedThreshold={0.5}
                ListFooterComponent={() => {
                    if (isLoadingMore) {
                        return (
                            <View style={styles.loadingFooter}>
                                <ActivityIndicator size="small" color={theme.colors.primary} />
                                <Text style={[styles.loadingText, { color: theme.colors.textSecondary }]}>
                                    Loading more...
                                </Text>
                            </View>
                        );
                    }
                    return null;
                }}
                showsVerticalScrollIndicator={false}
                {...FLATLIST_CONFIG}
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
                        onLocateOnMap={() => navigateToTab('map')}
                    />
                )}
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
    countBadge: { 
        flexDirection: 'row', 
        alignItems: 'center',
        paddingHorizontal: 12, 
        paddingVertical: 6, 
        borderRadius: 20,
    },
    countText: { 
        fontSize: 14, 
        fontWeight: 'bold', 
        color: '#FFFFFF', 
        marginLeft: 6,
    },
    listContent: { 
        paddingHorizontal: 16, 
        paddingTop: 16,
        paddingBottom: 20,
    },
    emptyListContent: { 
        flexGrow: 1,
    },
    
    // Card styles - redesigned
    card: { 
        borderRadius: 20, 
        marginBottom: 20,
        overflow: 'hidden',
        borderWidth: 1,
    },
    imageContainer: {
        position: 'relative',
        width: '100%',
        height: 200,
    },
    favoriteBadge: {
        position: 'absolute',
        top: 12,
        left: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 68, 68, 0.9)',
        gap: 4,
    },
    favoriteBadgeText: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    cardImage: { 
        width: '100%', 
        height: 200,
        resizeMode: 'cover',
    },
    favoriteOverlay: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        alignItems: 'center',
        justifyContent: 'center',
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
    
    // Info row with badges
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
    
    // Pagination footer
    loadingFooter: {
        paddingVertical: 20,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 10,
    },
});

export default FavoritesScreen;
