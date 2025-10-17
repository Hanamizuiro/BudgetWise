import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

interface OverviewTabProps {
    spot: DiningSpot;
}

export default function OverviewTab({ spot }: OverviewTabProps) {
    const { theme } = useTheme();
    
    return (
        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
            <Image
                source={{ uri: spot.primary_photo_url || 'https://via.placeholder.com/400x200' }}
                style={styles.image}
            />

            {/* Price Section */}
            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="cash-outline" size={24} color={theme.colors.primary} />
                    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Average Price</Text>
                </View>
                <Text style={[styles.price, { color: theme.colors.primary }]}>₱{spot.average_price.toFixed(2)}</Text>
            </View>

            {/* Rating Section */}
            {spot.average_rating !== undefined && spot.average_rating > 0 && (
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Ionicons name="star" size={24} color="#FFC107" />
                        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Rating</Text>
                    </View>
                    <View style={styles.ratingContainer}>
                        <Text style={[styles.ratingValue, { color: theme.colors.text }]}>{spot.average_rating.toFixed(1)}</Text>
                        <Text style={[styles.ratingReviews, { color: theme.colors.textSecondary }]}>
                            ({spot.total_reviews || 0} {spot.total_reviews === 1 ? 'review' : 'reviews'})
                        </Text>
                    </View>
                </View>
            )}

            {/* Description Section */}
            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="information-circle-outline" size={24} color="#2196F3" />
                    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>About</Text>
                </View>
                <Text style={[styles.description, { color: theme.colors.textSecondary }]}>{spot.description}</Text>
            </View>

            {/* Location Section */}
            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="location-outline" size={24} color="#FF5722" />
                    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Location</Text>
                </View>
                <Text style={[styles.coordinates, { color: theme.colors.textSecondary }]}>
                    {spot.latitude.toFixed(6)}, {spot.longitude.toFixed(6)}
                </Text>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    image: {
        width: '100%',
        height: 200,
        borderRadius: 12,
        marginBottom: 20,
    },
    section: {
        marginBottom: 24,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        gap: 8,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
    },
    price: {
        fontSize: 24,
        fontWeight: 'bold',
        marginLeft: 32,
    },
    ratingContainer: {
        flexDirection: 'row',
        alignItems: 'baseline',
        marginLeft: 32,
        gap: 8,
    },
    ratingValue: {
        fontSize: 32,
        fontWeight: 'bold',
    },
    ratingReviews: {
        fontSize: 16,
    },
    description: {
        fontSize: 16,
        lineHeight: 24,
        marginLeft: 32,
    },
    coordinates: {
        fontSize: 14,
        marginLeft: 32,
        fontFamily: 'monospace',
    },
});
