/**
 * Custom Hook: usePreferencesCheck
 * Checks if user has completed preferences setup
 * Replaces repeated preferences checking logic across components
 */

import { getPreferencesKey } from '@/constants/config';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export function usePreferencesCheck() {
  const { user } = useAuth();
  const [hasPreferences, setHasPreferences] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    if (!user) {
      setHasPreferences(null);
      setIsChecking(false);
      return;
    }

    const checkPreferences = async () => {
      try {
        const storageKey = getPreferencesKey(user.id);
        const cached = await AsyncStorage.getItem(storageKey);

        if (cached === 'true') {
          setHasPreferences(true);
          setIsChecking(false);
          return;
        }

        // Check database
        const { data, error } = await supabase
          .from('user_preferences')
          .select('user_id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (error) {
          logger.error('[usePreferencesCheck] Error:', error);
          setHasPreferences(false);
        } else {
          const hasPrefs = !!data;
          setHasPreferences(hasPrefs);
          
          // Cache the result
          if (hasPrefs) {
            await AsyncStorage.setItem(storageKey, 'true');
          }
        }
      } catch (error) {
        logger.error('[usePreferencesCheck] Error:', error);
        setHasPreferences(false);
      } finally {
        setIsChecking(false);
      }
    };

    checkPreferences();
  }, [user]);

  return { hasPreferences, isChecking };
}
