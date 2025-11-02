import { Stack } from 'expo-router';
import React from 'react';

/**
 * Onboarding Flow Layout
 * First-time user experience screens
 * Prevents gestures and back navigation to ensure completion
 */
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: false,
        animation: 'fade',
      }}
    />
  );
}
