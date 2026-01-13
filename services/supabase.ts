import { createClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto';
import { logger } from '../utils/logger';
import { SecureStorageAdapter } from './secureStorage';

// Get environment variables from app.config.js extra
const supabaseUrl = Constants.expoConfig?.extra?.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = Constants.expoConfig?.extra?.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

// Check for missing configuration
if (!supabaseUrl || !supabaseAnonKey) {
  const errorMsg = 'Missing Supabase configuration. Check environment variables in eas.json: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY';
  logger.error('[Supabase] Configuration Error:', errorMsg);
  
  if (__DEV__) {
    throw new Error(errorMsg);
  } else {
    // In production, log the error but don't throw to avoid crashes
    // This will help identify the issue in production builds
    logger.error('[Supabase] CRITICAL: App will not work without Supabase configuration!');
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Use SecureStorageAdapter instead of AsyncStorage for better security
    // This stores auth tokens in Keychain (iOS) or Keystore (Android)
    storage: SecureStorageAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true, // Changed to true to handle OAuth redirects
  },
});