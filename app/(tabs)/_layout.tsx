import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getOwnedRestaurants } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { Tabs, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';

export default function TabLayout() {
    const { theme } = useTheme();
    const { user } = useAuth();
    const [hasOwnedStores, setHasOwnedStores] = useState(false);

    const checkOwnership = useCallback(async () => {
        if (!user) {
            setHasOwnedStores(false);
            return;
        }
        try {
            const ownedRestaurants = await getOwnedRestaurants(true);
            setHasOwnedStores(ownedRestaurants && ownedRestaurants.length > 0);
        } catch {
            setHasOwnedStores(false);
        }
    }, [user]);

    // Re-check ownership every time the tab layout gains focus
    useFocusEffect(
        useCallback(() => {
            checkOwnership();
        }, [checkOwnership])
    );
    
    const screenOptions = useMemo(() => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.border,
            paddingBottom: 8,
            paddingTop: 8,
            height: 60,
        },
        tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '600' as const,
        },
    }), [theme]);
    
    return (
        <Tabs
            initialRouteName="map"
            screenOptions={screenOptions}
        >
           
            <Tabs.Screen 
                name="index"
                options={{ href: null }}
            />
            <Tabs.Screen 
                name="preferences"
                options={{ href: null }}
            />
            <Tabs.Screen 
                name="DiscussionScreen"
                options={{ href: null }}
            />
            
            {/* Visible tabs */}
            <Tabs.Screen 
                name="map" 
                options={{ 
                    title: 'Discover',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="map-outline" size={size} color={color} />
                    ),
                }}
            />
            <Tabs.Screen 
                name="for-you" 
                options={{ 
                    title: 'For You',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="heart-outline" size={size} color={color} />
                    ),
                }}
            />
            <Tabs.Screen 
                name="favorites" 
                options={{ 
                    title: 'Favorites',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="star-outline" size={size} color={color} />
                    ),
                }}
            />
            {/* Dashboard tab - only visible if user has owned stores */}
            <Tabs.Screen 
                name="dashboard" 
                options={{ 
                    title: 'Dashboard',
                    // Only show tab for users who have stores assigned
                    href: hasOwnedStores ? '/(tabs)/dashboard' : null,
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="storefront-outline" size={size} color={color} />
                    ),
                }}
            />
            <Tabs.Screen 
                name="profile" 
                options={{ 
                    title: 'Profile',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="person-outline" size={size} color={color} />
                    ),
                }}
            />
        </Tabs>
    );
}