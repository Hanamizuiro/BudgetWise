import { useTheme } from '@/contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

// Import your screens
// import DiscussionScreen from '@/app/(tabs)/DiscussionScreen';
import FavoritesScreen from '@/app/(tabs)/FavoriteScreen';
import MapScreen from '@/app/(tabs)/Map';
import ProfileScreen from '@/app/(tabs)/ProfileScreen';
import RecommendedScreen from '@/app/(tabs)/RecommendedScreen';

const Tab = createBottomTabNavigator();

export default function MainTabs() {
    const { theme } = useTheme();
    
    return (
        <Tab.Navigator
            screenOptions={{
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
                    fontWeight: '600',
                },
            }}
        >
            <Tab.Screen 
                name="Map" 
                component={MapScreen} 
                options={{ 
                    tabBarLabel: 'Discover',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="map-outline" size={size} color={color} />
                    ),
                }}
            />
            <Tab.Screen 
                name="ForYou" 
                component={RecommendedScreen} 
                options={{ 
                    tabBarLabel: 'For You',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="heart-outline" size={size} color={color} />
                    ),
                }}
            />
            <Tab.Screen 
                name="Favorites" 
                component={FavoritesScreen} 
                options={{ 
                    tabBarLabel: 'Favorites',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="star-outline" size={size} color={color} />
                    ),
                }}
            />
            {/* Community tab commented out - no functionality yet */}
            {/* <Tab.Screen 
                name="Discussion" 
                component={DiscussionScreen} 
                options={{ 
                    tabBarLabel: 'Community',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="chatbubbles-outline" size={size} color={color} />
                    ),
                }}
            /> */}
            <Tab.Screen 
                name="Profile" 
                component={ProfileScreen} 
                options={{ 
                    tabBarLabel: 'Profile',
                    tabBarIcon: ({ color, size }) => (
                        <Ionicons name="person-outline" size={size} color={color} />
                    ),
                }}
            />
        </Tab.Navigator>
    );
}