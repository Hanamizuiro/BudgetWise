/**
 * Secure Storage Service
 * 
 * Uses expo-secure-store for sensitive data (Keychain on iOS, Keystore on Android)
 * Falls back to AsyncStorage for non-sensitive data or web platform
 * 
 * Industry Standard: This is how banking apps, Instagram, and other
 * security-conscious apps store authentication tokens
 */

import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// SecureStore has a 2048 character limit per item
const SECURE_STORE_LIMIT = 2048;

/**
 * Check if SecureStore is available on this platform
 * Web doesn't support SecureStore, so we fall back to AsyncStorage
 */
const isSecureStoreAvailable = async (): Promise<boolean> => {
  if (Platform.OS === 'web') {
    return false;
  }
  
  try {
    // Test if SecureStore is functional
    await SecureStore.getItemAsync('__test__');
    return true;
  } catch {
    logger.warn('[SecureStorage] SecureStore not available, using AsyncStorage fallback');
    return false;
  }
};

/**
 * Secure Storage adapter for Supabase Auth
 * Implements the same interface as AsyncStorage but uses SecureStore when available
 * 
 * NOTE: Supabase JWT tokens can exceed SecureStore's 2048 char limit,
 * so we always check both stores when retrieving values
 */

export const SecureStorageAdapter = {
  /**
   * Get an item from secure storage
   * SECURITY: Always try SecureStore first (most secure), then fallback to AsyncStorage
   */
  getItem: async (key: string): Promise<string | null> => {
    try {
      // SECURITY: Try SecureStore first - it's more secure
      if (await isSecureStoreAvailable()) {
        const secureValue = await SecureStore.getItemAsync(key);
        if (secureValue !== null) {
          return secureValue;
        }
      }
      
      // Fallback to AsyncStorage (for large values or web platform)
      const asyncValue = await AsyncStorage.getItem(key);
      return asyncValue;
    } catch (error) {
      logger.error('[SecureStorage] Error getting item:', key, error);
      // Last resort fallback
      try {
        return await AsyncStorage.getItem(key);
      } catch {
        return null;
      }
    }
  },

  /**
   * Set an item in secure storage
   * Uses AsyncStorage for large values that exceed SecureStore limits
   * 
   * SECURITY NOTE: JWT tokens from Supabase can exceed 2048 chars and will fall back
   * to AsyncStorage which is less secure (file-based, not in Keychain/Keystore).
   * This is an accepted trade-off since:
   * 1. Tokens have short expiration (JWT auto-refresh)
   * 2. AsyncStorage is sandboxed per-app
   * 3. Alternative would be chunking tokens which adds complexity
   * 
   * For production apps with high security requirements, consider:
   * - Token chunking to fit SecureStore limits
   * - Server-side token storage with device binding
   */
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      // Supabase tokens are often > 2048 chars, so default to AsyncStorage
      // This ensures consistent read/write behavior
      if (value.length > SECURE_STORE_LIMIT) {
        await AsyncStorage.setItem(key, value);
        // Clean up any existing SecureStore entry for this key
        if (await isSecureStoreAvailable()) {
          try {
            await SecureStore.deleteItemAsync(key);
          } catch { /* ignore */ }
        }
        return;
      }
      
      // For smaller values, prefer SecureStore if available
      if (await isSecureStoreAvailable()) {
        await SecureStore.setItemAsync(key, value);
        // Clean up AsyncStorage entry
        try {
          await AsyncStorage.removeItem(key);
        } catch { /* ignore */ }
        return;
      }
      
      await AsyncStorage.setItem(key, value);
    } catch (error) {
      logger.error('[SecureStorage] Error setting item:', key, error);
      // Fallback to AsyncStorage on error
      await AsyncStorage.setItem(key, value);
    }
  },

  /**
   * Remove an item from secure storage
   */
  removeItem: async (key: string): Promise<void> => {
    try {
      if (await isSecureStoreAvailable()) {
        await SecureStore.deleteItemAsync(key);
      }
      // Also try to remove from AsyncStorage in case it was stored there
      await AsyncStorage.removeItem(key);
    } catch (error) {
      logger.error('[SecureStorage] Error removing item:', key, error);
    }
  },
};

/**
 * Store a value securely (for manual use outside of Supabase)
 */
export const secureSet = async (key: string, value: string): Promise<boolean> => {
  try {
    await SecureStorageAdapter.setItem(key, value);
    return true;
  } catch (error) {
    logger.error('[SecureStorage] secureSet failed:', error);
    return false;
  }
};

/**
 * Get a value from secure storage (for manual use outside of Supabase)
 */
export const secureGet = async (key: string): Promise<string | null> => {
  try {
    return await SecureStorageAdapter.getItem(key);
  } catch (error) {
    logger.error('[SecureStorage] secureGet failed:', error);
    return null;
  }
};

/**
 * Remove a value from secure storage (for manual use outside of Supabase)
 */
export const secureRemove = async (key: string): Promise<boolean> => {
  try {
    await SecureStorageAdapter.removeItem(key);
    return true;
  } catch (error) {
    logger.error('[SecureStorage] secureRemove failed:', error);
    return false;
  }
};

/**
 * Migrate existing auth data from AsyncStorage to SecureStore
 * Call this once when updating the app to use secure storage
 */
export const migrateToSecureStorage = async (): Promise<void> => {
  if (!(await isSecureStoreAvailable())) {
    logger.log('[SecureStorage] SecureStore not available, skipping migration');
    return;
  }

  try {
    // Common Supabase auth keys to migrate
    const authKeys = [
      'supabase.auth.token',
      'supabase-auth-token',
      'sb-agadhjybuvyshbcdlskc-auth-token', // Project-specific key
    ];

    for (const key of authKeys) {
      const value = await AsyncStorage.getItem(key);
      if (value && value.length <= SECURE_STORE_LIMIT) {
        // Move to SecureStore
        await SecureStore.setItemAsync(key, value);
        // Remove from AsyncStorage
        await AsyncStorage.removeItem(key);
        logger.log('[SecureStorage] Migrated key to SecureStore:', key);
      }
    }
    
    logger.log('[SecureStorage] Migration complete');
  } catch (error) {
    logger.error('[SecureStorage] Migration failed:', error);
  }
};

export default SecureStorageAdapter;
