import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { useMemo } from 'react';

/**
 * Tab Navigator Layout
 * Manages bottom tab bar navigation with 4 visible tabs and several hidden screens
 */
export default function TabLayout() {
    const { theme } = useTheme();
    
    // Memoize screen options to prevent unnecessary re-renders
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
            {/* Hidden routes - not shown in tab bar */}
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