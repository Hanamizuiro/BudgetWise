import 'react-native-gesture-handler'; // MUST be at the top
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';

// Import your navigator
import MainTabs from '@/app/(tabs)/_layout'; // Adjust path if needed

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <StatusBar style="auto" />
        <MainTabs />
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}