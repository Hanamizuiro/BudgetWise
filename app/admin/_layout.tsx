import { useRealtimeStore } from '@/stores/realtimeStore';
import { Stack } from 'expo-router';
import React, { useEffect } from 'react';

/**
 * Admin Area Layout
 * Protected screens for administrative functions
 * Access control handled by individual screens
 */
export default function AdminLayout() {
  const setupAdminSubscriptions = useRealtimeStore(s => s.setupAdminSubscriptions);

  useEffect(() => {
    setupAdminSubscriptions();
  }, [setupAdminSubscriptions]);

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
