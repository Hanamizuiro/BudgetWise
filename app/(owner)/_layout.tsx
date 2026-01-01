import { Stack } from 'expo-router';
import React from 'react';

/**
 * Owner Area Layout
 * Screens for restaurant owners to manage their businesses
 */
export default function OwnerLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        gestureEnabled: true,
      }}
    />
  );
}
