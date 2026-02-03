/**
 * Secure Storage Service
 * 
 * Uses expo-secure-store for sensitive data (Keychain on iOS, Keystore on Android)
 * Falls back to AsyncStorage for non-sensitive data or web platform
 * 
 * Industry Standard: This is how banking apps, Instagram, and other
 * security-conscious apps store authentication tokens
 * 
 * ENHANCED: Now supports token chunking for large JWTs to avoid AsyncStorage fallback
 */

import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// SecureStore has a 2048 character limit per item
const SECURE_STORE_LIMIT = 2048;

// Chunk metadata prefix and reserved space for chunk info
const CHUNK_PREFIX = '__chunk_';
const CHUNK_METADATA_KEY = '__chunks_meta_';
const CHUNK_HEADER_SIZE = 50; // Reserve space for overhead
const EFFECTIVE_CHUNK_SIZE = SECURE_STORE_LIMIT - CHUNK_HEADER_SIZE;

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

// ============================================================================
// Token Chunking for Large Values
// ============================================================================

/**
 * Chunk metadata stored in SecureStore
 */
interface ChunkMetadata {
  key: string;
  totalChunks: number;
  totalLength: number;
  createdAt: string;
}

/**
 * Split a large value into chunks that fit SecureStore limits
 */
const splitIntoChunks = (value: string): string[] => {
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += EFFECTIVE_CHUNK_SIZE) {
    chunks.push(value.slice(i, i + EFFECTIVE_CHUNK_SIZE));
  }
  return chunks;
};

/**
 * Store a value in chunks using SecureStore
 * Each chunk is stored with key: {originalKey}_chunk_{index}
 * Metadata is stored with key: {originalKey}_meta
 */
const setChunkedValue = async (key: string, value: string): Promise<boolean> => {
  try {
    const chunks = splitIntoChunks(value);
    const metadata: ChunkMetadata = {
      key,
      totalChunks: chunks.length,
      totalLength: value.length,
      createdAt: new Date().toISOString(),
    };

    // Store metadata first
    const metaKey = `${CHUNK_METADATA_KEY}${key}`;
    await SecureStore.setItemAsync(metaKey, JSON.stringify(metadata));

    // Store each chunk
    for (let i = 0; i < chunks.length; i++) {
      const chunkKey = `${CHUNK_PREFIX}${key}_${i}`;
      await SecureStore.setItemAsync(chunkKey, chunks[i]);
    }

    logger.info(`[SecureStorage] Stored ${chunks.length} chunks for key: ${key}`);
    return true;
  } catch (error) {
    logger.error('[SecureStorage] Failed to store chunked value:', error);
    return false;
  }
};

/**
 * Retrieve a chunked value from SecureStore
 * Reads metadata first, then assembles all chunks
 */
const getChunkedValue = async (key: string): Promise<string | null> => {
  try {
    const metaKey = `${CHUNK_METADATA_KEY}${key}`;
    const metaValue = await SecureStore.getItemAsync(metaKey);
    
    if (!metaValue) {
      return null;
    }

    const metadata: ChunkMetadata = JSON.parse(metaValue);
    const chunks: string[] = [];

    // Read all chunks
    for (let i = 0; i < metadata.totalChunks; i++) {
      const chunkKey = `${CHUNK_PREFIX}${key}_${i}`;
      const chunk = await SecureStore.getItemAsync(chunkKey);
      
      if (chunk === null) {
        logger.error(`[SecureStorage] Missing chunk ${i} for key: ${key}`);
        return null;
      }
      
      chunks.push(chunk);
    }

    const assembled = chunks.join('');
    
    // Validate assembled length matches metadata
    if (assembled.length !== metadata.totalLength) {
      logger.error(`[SecureStorage] Chunk length mismatch: expected ${metadata.totalLength}, got ${assembled.length}`);
      return null;
    }

    return assembled;
  } catch (error) {
    logger.error('[SecureStorage] Failed to get chunked value:', error);
    return null;
  }
};

/**
 * Check if a key has chunked storage
 */
const hasChunkedValue = async (key: string): Promise<boolean> => {
  const metaKey = `${CHUNK_METADATA_KEY}${key}`;
  const metaValue = await SecureStore.getItemAsync(metaKey);
  return metaValue !== null;
};

/**
 * Delete all chunks for a key
 */
const deleteChunkedValue = async (key: string): Promise<void> => {
  try {
    const metaKey = `${CHUNK_METADATA_KEY}${key}`;
    const metaValue = await SecureStore.getItemAsync(metaKey);
    
    if (!metaValue) {
      return;
    }

    const metadata: ChunkMetadata = JSON.parse(metaValue);

    // Delete all chunks
    for (let i = 0; i < metadata.totalChunks; i++) {
      const chunkKey = `${CHUNK_PREFIX}${key}_${i}`;
      await SecureStore.deleteItemAsync(chunkKey);
    }

    // Delete metadata
    await SecureStore.deleteItemAsync(metaKey);
    
    logger.info(`[SecureStorage] Deleted ${metadata.totalChunks} chunks for key: ${key}`);
  } catch (error) {
    logger.error('[SecureStorage] Failed to delete chunked value:', error);
  }
};

/**
 * Secure Storage adapter for Supabase Auth
 * Implements the same interface as AsyncStorage but uses SecureStore when available
 * 
 * ENHANCED: Now uses token chunking for large values to keep everything in SecureStore
 * This provides better security than AsyncStorage fallback for JWTs
 */

export const SecureStorageAdapter = {
  /**
   * Get an item from secure storage
   * SECURITY: Checks SecureStore (including chunked storage) first, then AsyncStorage fallback
   */
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (await isSecureStoreAvailable()) {
        // Check for chunked storage first
        if (await hasChunkedValue(key)) {
          const chunkedValue = await getChunkedValue(key);
          if (chunkedValue !== null) {
            return chunkedValue;
          }
        }
        
        // Try regular SecureStore
        const secureValue = await SecureStore.getItemAsync(key);
        if (secureValue !== null) {
          return secureValue;
        }
      }
      
      // Fallback to AsyncStorage (for legacy data or web platform)
      const asyncValue = await AsyncStorage.getItem(key);
      
      // MIGRATION: If found in AsyncStorage and SecureStore is available, migrate it
      if (asyncValue !== null && await isSecureStoreAvailable()) {
        logger.info(`[SecureStorage] Migrating legacy AsyncStorage key: ${key}`);
        await SecureStorageAdapter.setItem(key, asyncValue);
        await AsyncStorage.removeItem(key);
      }
      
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
   * Uses chunking for large values to keep everything secure in Keychain/Keystore
   * 
   * SECURITY IMPROVEMENT: Now all tokens go to SecureStore via chunking
   * - Values <= 2048 chars: Direct SecureStore
   * - Values > 2048 chars: Chunked SecureStore (each chunk in Keychain/Keystore)
   * - Web platform: AsyncStorage fallback (no secure alternative available)
   */
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (await isSecureStoreAvailable()) {
        // Clean up any existing chunked or regular storage
        await deleteChunkedValue(key);
        try {
          await SecureStore.deleteItemAsync(key);
        } catch { /* ignore */ }
        
        if (value.length > SECURE_STORE_LIMIT) {
          // Use chunked storage for large values
          const success = await setChunkedValue(key, value);
          if (success) {
            // Clean up AsyncStorage if it exists
            try {
              await AsyncStorage.removeItem(key);
            } catch { /* ignore */ }
            return;
          }
          // Fall through to AsyncStorage if chunking failed
        } else {
          // Direct SecureStore for smaller values
          await SecureStore.setItemAsync(key, value);
          // Clean up AsyncStorage entry
          try {
            await AsyncStorage.removeItem(key);
          } catch { /* ignore */ }
          return;
        }
      }
      
      // AsyncStorage fallback (web or if SecureStore unavailable)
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
        // Remove chunked storage
        await deleteChunkedValue(key);
        // Remove regular SecureStore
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
 * 
 * ENHANCED: Now supports chunked migration for large tokens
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
      if (value) {
        // Use SecureStorageAdapter which handles chunking automatically
        await SecureStorageAdapter.setItem(key, value);
        // Remove from AsyncStorage
        await AsyncStorage.removeItem(key);
        logger.log('[SecureStorage] Migrated key to SecureStore:', key, 
          value.length > SECURE_STORE_LIMIT ? '(chunked)' : '(direct)');
      }
    }
    
    logger.log('[SecureStorage] Migration complete');
  } catch (error) {
    logger.error('[SecureStorage] Migration failed:', error);
  }
};

/**
 * Get storage statistics for diagnostics
 */
export const getStorageStats = async (key: string): Promise<{
  exists: boolean;
  location: 'secure' | 'secure-chunked' | 'async' | 'none';
  size: number;
  chunks?: number;
}> => {
  try {
    if (await isSecureStoreAvailable()) {
      // Check chunked storage
      const metaKey = `${CHUNK_METADATA_KEY}${key}`;
      const metaValue = await SecureStore.getItemAsync(metaKey);
      if (metaValue) {
        const metadata: ChunkMetadata = JSON.parse(metaValue);
        return {
          exists: true,
          location: 'secure-chunked',
          size: metadata.totalLength,
          chunks: metadata.totalChunks,
        };
      }
      
      // Check direct SecureStore
      const secureValue = await SecureStore.getItemAsync(key);
      if (secureValue) {
        return {
          exists: true,
          location: 'secure',
          size: secureValue.length,
        };
      }
    }
    
    // Check AsyncStorage
    const asyncValue = await AsyncStorage.getItem(key);
    if (asyncValue) {
      return {
        exists: true,
        location: 'async',
        size: asyncValue.length,
      };
    }
    
    return { exists: false, location: 'none', size: 0 };
  } catch (error) {
    logger.error('[SecureStorage] Error getting storage stats:', error);
    return { exists: false, location: 'none', size: 0 };
  }
};

export default SecureStorageAdapter;
