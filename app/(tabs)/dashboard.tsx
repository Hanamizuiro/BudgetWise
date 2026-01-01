/**
 * Dashboard Tab Screen
 * Shows owner dashboard if user owns restaurants, otherwise shows prompt to submit
 */

import { ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getOwnedRestaurants } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import OwnerDashboardScreen from '../(owner)/dashboard';

export default function DashboardTabScreen() {
    const { user } = useAuth();
    const { theme } = useTheme();
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(true);
    const [hasOwnedSpots, setHasOwnedSpots] = useState(false);

    const checkOwnership = useCallback(async () => {
        if (!user) {
            setIsLoading(false);
            return;
        }
        try {
            const ownedRestaurants = await getOwnedRestaurants(true);
            setHasOwnedSpots(ownedRestaurants && ownedRestaurants.length > 0);
        } catch {
            setHasOwnedSpots(false);
        }
        setIsLoading(false);
    }, [user]);

    useEffect(() => {
        checkOwnership();
    }, [checkOwnership]);

    if (isLoading) {
        return (
            <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
        );
    }

    // If user owns restaurants, render the owner dashboard inline
    if (hasOwnedSpots) {
        return <OwnerDashboardScreen />;
    }

    // Otherwise show prompt to submit a spot
    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
                <View style={[styles.iconCircle, { backgroundColor: theme.colors.primary + '15' }]}>
                    <Ionicons name="storefront-outline" size={48} color={theme.colors.primary} />
                </View>
                <ThemedText variant="h3" weight="bold" style={styles.title}>
                    No Stores Yet
                </ThemedText>
                <ThemedText variant="body" color="secondary" style={styles.description}>
                    You don&apos;t have any assigned stores. Submit your eatery to get started!
                </ThemedText>
                <TouchableOpacity
                    style={[styles.button, { backgroundColor: theme.colors.primary }]}
                    onPress={() => router.push('/submit-spot')}
                >
                    <Ionicons name="add-circle-outline" size={20} color="#fff" />
                    <ThemedText variant="body" weight="semiBold" style={styles.buttonText}>
                        Submit Your Eatery
                    </ThemedText>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    card: {
        padding: 32,
        borderRadius: 16,
        alignItems: 'center',
        maxWidth: 320,
        width: '100%',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
    },
    iconCircle: {
        width: 96,
        height: 96,
        borderRadius: 48,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 24,
    },
    title: {
        textAlign: 'center',
        marginBottom: 12,
    },
    description: {
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 22,
    },
    button: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 12,
        gap: 8,
    },
    buttonText: {
        color: '#fff',
    },
});
