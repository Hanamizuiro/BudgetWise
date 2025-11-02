import { Stack } from 'expo-router';
import React from 'react';

/**
 * Admin Area Layout
 * Protected screens for administrative functions
 * Access control handled by individual screens
 */
export default function AdminLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        gestureEnabled: true, // Allow back gesture in admin area
      }}
    />
  );
}
