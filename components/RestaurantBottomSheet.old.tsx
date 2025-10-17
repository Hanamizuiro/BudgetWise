import { useFavorites } from '@/contexts/FavoritesContext';
import { DiningSpot } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheetView } from '@gorhom/bottom-sheet';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface RestaurantBottomSheetProps {
    spot: DiningSpot | null;
}

export default function RestaurantBottomSheet({ spot }: RestaurantBottomSheetProps) {
    const { isFavorite, toggleFavorite } = useFavorites();
    const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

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

    return (
        <BottomSheetView style={styles.contentContainer}>
            <View style={styles.header}>
                <Text style={styles.name} numberOfLines={2}>{spot.name}</Text>
                <TouchableOpacity
                    style={styles.favoriteButton}
                    onPress={handleToggleFavorite}
                    disabled={isTogglingFavorite}
                    activeOpacity={0.7}
                >
                    {isTogglingFavorite ? (
                        <ActivityIndicator size="small" color="#4CAF50" />
                    ) : (
                        <Ionicons
                            name={favorite ? 'heart' : 'heart-outline'}
                            size={28}
                            color={favorite ? '#FF4444' : '#757575'}
                        />
                    )}
                </TouchableOpacity>
            </View>
            <Image
                source={{ uri: spot.primary_photo_url || 'https://via.placeholder.com/400x200' }}
                style={styles.image}
            />
            <View style={styles.priceContainer}>
                <Ionicons name="cash-outline" size={20} color="#4CAF50" />
                <Text style={styles.price}>₱{spot.average_price.toFixed(2)} average</Text>
            </View>
            <Text style={styles.description}>{spot.description}</Text>
        </BottomSheetView>
    );
}

const styles = StyleSheet.create({
    contentContainer: { flex: 1, paddingHorizontal: 20, paddingBottom: 20 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
    name: { flex: 1, fontSize: 24, fontWeight: 'bold', color: '#212121', marginRight: 12 },
    favoriteButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F5F5F5', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
    image: { width: '100%', height: 180, borderRadius: 12, marginBottom: 16 },
    priceContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    price: { fontSize: 18, fontWeight: '600', color: '#4CAF50', marginLeft: 8 },
    description: { fontSize: 16, lineHeight: 24, color: '#757575' },
});
