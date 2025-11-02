import { useAuth } from '@/contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

/**
 * Tabs Index Route
 * Redirects based on preferences status:
 * - If preferences not complete: redirect to for-you (shows modal)
 * - If preferences complete: redirect to map (Discover)
 * 
 * Note: This file is hidden from tab bar via _layout.tsx configuration
 */
export default function TabsIndex() {
  const { user } = useAuth();
  const [shouldShowForYou, setShouldShowForYou] = useState<boolean | null>(null);

  useEffect(() => {
    const checkPreferences = async () => {
      if (!user?.id) {
        setShouldShowForYou(false);
        return;
      }

      try {
        const storageKey = `preferencesCompleted:${user.id}`;
        const completed = await AsyncStorage.getItem(storageKey);
        // If not completed, redirect to for-you to show modal
        setShouldShowForYou(completed !== 'true');
      } catch {
        setShouldShowForYou(false);
      }
    };

    checkPreferences();
  }, [user?.id]);

  // Wait for preferences check
  if (shouldShowForYou === null) {
    return null;
  }

  // Redirect to for-you if preferences not complete (will show modal)
  // Otherwise redirect to map
  return <Redirect href={shouldShowForYou ? "/(tabs)/for-you" : "/(tabs)/map"} />;
}
