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
// CRITICAL: App cannot function without Supabase - throw in both dev and production
if (!supabaseUrl || !supabaseAnonKey) {
  const missingVars: string[] = [];
  if (!supabaseUrl) missingVars.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!supabaseAnonKey) missingVars.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  
  const errorMsg = `Missing critical Supabase configuration: ${missingVars.join(', ')}. ` +
    'Please check environment variables in eas.json and EAS Secrets dashboard.';
  
  logger.error('[Supabase] Configuration Error:', errorMsg);
  
  // Always throw - app is non-functional without Supabase
  // Better to fail fast than have cryptic errors throughout the app
  throw new Error(errorMsg);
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