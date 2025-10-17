import { useFavorites } from '@/contexts/FavoritesContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Favorite } from '@/services/favoritesService';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const FavoritesScreen: React.FC = () => {
    const { favorites, isLoading, isRefreshing, refreshFavorites, removeFavorite } = useFavorites();
    const { theme } = useTheme();

    const handleRemoveFavorite = async (diningSpotId: string) => {
        await removeFavorite(diningSpotId);
    };

    const renderFavoriteCard = ({ item }: { item: Favorite }) => {
        const restaurant = item.restaurant_data;

        return (
            <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <Image
                    source={{ uri: restaurant.primary_photo_url || 'https://via.placeholder.com/400x200' }}
                    style={styles.cardImage}
                />
                <View style={styles.cardContent}>
                    <View style={styles.cardHeader}>
                        <Text style={[styles.cardTitle, { color: theme.colors.text }]} numberOfLines={2}>{restaurant.name}</Text>
                        <TouchableOpacity
                            style={styles.removeButton}
                            onPress={() => handleRemoveFavorite(restaurant.dining_spot_id)}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="heart" size={24} color="#FF4444" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.priceRow}>
                        <Ionicons name="cash-outline" size={16} color={theme.colors.primary} />
                        <Text style={[styles.priceText, { color: theme.colors.text }]}>₱{restaurant.average_price.toFixed(2)} average</Text>
                    </View>
                    <Text style={[styles.descriptionText, { color: theme.colors.textSecondary }]} numberOfLines={2}>{restaurant.description}</Text>
                </View>
            </View>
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
                <Text style={[styles.headerTitle, { color: theme.colors.text }]}>My Favorites</Text>
                <View style={[styles.countBadge, { backgroundColor: theme.colors.primary }]}>
                    <Ionicons name="heart" size={16} color="#FFFFFF" />
                    <Text style={styles.countText}>{favorites.length}</Text>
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
                showsVerticalScrollIndicator={false}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
    headerTitle: { fontSize: 28, fontWeight: 'bold', color: '#212121' },
    countBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#4CAF50', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
    countText: { fontSize: 14, fontWeight: 'bold', color: '#FFFFFF', marginLeft: 6 },
    listContent: { paddingHorizontal: 16, paddingTop: 16 },
    emptyListContent: { flexGrow: 1 },
    card: { backgroundColor: '#FFFFFF', borderRadius: 16, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4, overflow: 'hidden' },
    cardImage: { width: '100%', height: 180 },
    cardContent: { padding: 16 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
    cardTitle: { flex: 1, fontSize: 20, fontWeight: 'bold', color: '#212121', marginRight: 12 },
    removeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F5F5F5', alignItems: 'center', justifyContent: 'center' },
    priceRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    priceText: { fontSize: 16, fontWeight: '600', color: '#4CAF50', marginLeft: 6 },
    descriptionText: { fontSize: 14, lineHeight: 20, color: '#757575' },
    emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
    emptyIconContainer: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#F5F5F5', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
    emptyTitle: { fontSize: 24, fontWeight: 'bold', color: '#212121', marginBottom: 12, textAlign: 'center' },
    emptySubtitle: { fontSize: 16, lineHeight: 24, color: '#757575', textAlign: 'center' },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
    loadingText: { fontSize: 16, color: '#757575', marginTop: 16 },
});

export default FavoritesScreen;
