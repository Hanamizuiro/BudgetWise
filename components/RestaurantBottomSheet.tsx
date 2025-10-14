import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { BottomSheetView } from '@gorhom/bottom-sheet';

interface Spot {
    name: string;
    primary_photo_url?: string;
    average_price: number;
    description: string;
}

interface RestaurantBottomSheetProps {
    spot: Spot | null;
}

export default function RestaurantBottomSheet({ spot }: RestaurantBottomSheetProps) {
    if (!spot) {
        return null;
    }

    return (
        <BottomSheetView style={styles.contentContainer}>
            <Image
                source={{ uri: spot.primary_photo_url || 'https://via.placeholder.com/400x200' }}
                style={styles.image}
            />
            <Text style={styles.name}>{spot.name}</Text>
            <Text style={styles.price}>Average Price: ₱{spot.average_price.toFixed(2)}</Text>
            <Text style={styles.description}>{spot.description}</Text>
        </BottomSheetView>
    );
}

const styles = StyleSheet.create({
    contentContainer: {
        flex: 1,
        paddingHorizontal: 20,
    },
    image: {
        width: '100%',
        height: 180,
        borderRadius: 12,
        marginBottom: 15,
    },
    name: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 8,
        color: '#212121',
    },
    price: {
        fontSize: 18,
        fontWeight: '600',
        color: '#4CAF50', // Primary Green from your style guide
        marginBottom: 12,
    },
    description: {
        fontSize: 16,
        lineHeight: 24,
        color: '#757575', // Secondary text color
    },
});