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
import { useEffect, useRef, useState } from 'react';

export function usePreferencesCheck() {
  const { user } = useAuth();
  const [hasPreferences, setHasPreferences] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    
    if (!user) {
      if (isMountedRef.current) {
        setHasPreferences(null);
        setIsChecking(false);
      }
      return () => {
        isMountedRef.current = false;
      };
    }

    const checkPreferences = async () => {
      try {
        const storageKey = getPreferencesKey(user.id);
        const cached = await AsyncStorage.getItem(storageKey);

        if (cached === 'true') {
          if (isMountedRef.current) {
            setHasPreferences(true);
            setIsChecking(false);
          }
          return;
        }

        // Check database
        const { data, error } = await supabase
          .from('user_preferences')
          .select('user_id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!isMountedRef.current) return;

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
        if (isMountedRef.current) {
          setHasPreferences(false);
        }
      } finally {
        if (isMountedRef.current) {
          setIsChecking(false);
        }
      }
    };

    checkPreferences();
    
    return () => {
      isMountedRef.current = false;
    };
  }, [user]);

  return { hasPreferences, isChecking };
}
