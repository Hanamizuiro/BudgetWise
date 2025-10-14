import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

// Import your screens
import  MapScreen from '@/app/(tabs)/Map';
import FavoritesScreen from '@/app/(tabs)/FavoriteScreen';
import ProfileScreen from '@/app/(tabs)/ProfileScreen';

const Tab = createBottomTabNavigator();

export default function MainTabs() {
    return (
        <Tab.Navigator
            screenOptions={{
                headerShown: false, // Hides the header for all screens in the tab navigator
                tabBarActiveTintColor: '#4CAF50', // Your primary green
                tabBarInactiveTintColor: '#757575',
                tabBarStyle: {
                    backgroundColor: '#ffffff',
                },
            }}
        >
            <Tab.Screen name="Map" component={MapScreen} options={{ tabBarLabel: 'Discover' }}/>
            <Tab.Screen name="Favorites" component={FavoritesScreen} />
            <Tab.Screen name="Profile" component={ProfileScreen} />
        </Tab.Navigator>
    );
}