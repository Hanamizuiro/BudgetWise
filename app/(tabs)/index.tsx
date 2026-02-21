import { useAuth } from '@/contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useNetworkCompat as useNetwork } from '@/stores/networkStore';
import NetInfo from '@react-native-community/netinfo';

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
  const { isOnline } = useNetwork();
  const [shouldShowForYou, setShouldShowForYou] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;

    const resolveInitialRoute = async () => {
      try {
        const netState = await NetInfo.fetch();
        const isOffline =
          netState.isConnected === false || netState.isInternetReachable === false;

        if (isOffline) {
          if (isMounted) setShouldShowForYou(true);
          return;
        }
      } catch {
        if (isMounted) setShouldShowForYou(true);
        return;
      }

      if (!isOnline) {
        if (isMounted) setShouldShowForYou(true);
        return;
      }

      if (!user?.id) {
        if (isMounted) setShouldShowForYou(false);
        return;
      }

      try {
        const storageKey = `preferencesCompleted:${user.id}`;
        const completed = await AsyncStorage.getItem(storageKey);
        if (isMounted) {
          // If not completed, redirect to for-you to show modal
          setShouldShowForYou(completed !== 'true');
        }
      } catch {
        if (isMounted) setShouldShowForYou(false);
      }
    };

    void resolveInitialRoute();

    return () => {
      isMounted = false;
    };
  }, [isOnline, user?.id]);

  // Wait for preferences check
  if (shouldShowForYou === null) {
    return null;
  }

  // Always route offline users to for-you.
  // Online behavior keeps the preference-based redirect.
  return <Redirect href={shouldShowForYou ? "/(tabs)/for-you" : "/(tabs)/map"} />;
}
