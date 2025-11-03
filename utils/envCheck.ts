/**
 * Environment Variables Diagnostic Utility
 * 
 * Helps debug EAS production builds by checking which environment variables
 * are properly loaded from app.config.js extra.
 * 
 * Usage: Call checkEnvironmentVariables() on app startup to verify config.
 */

import Constants from 'expo-constants';
import { logger } from './logger';

interface EnvCheckResult {
  allPresent: boolean;
  missing: string[];
  present: string[];
  details: Record<string, { present: boolean; length: number }>;
}

/**
 * Check if all required environment variables are present
 * @returns Object with details about which variables are missing
 */
export function checkEnvironmentVariables(): EnvCheckResult {
  const requiredVars = [
    'EXPO_PUBLIC_SUPABASE_URL',
    'EXPO_PUBLIC_SUPABASE_ANON_KEY',
    'EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN',
    'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
    'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
    'EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID',
  ];

  const missing: string[] = [];
  const present: string[] = [];
  const details: Record<string, { present: boolean; length: number }> = {};

  // Get environment variables from Constants.expoConfig.extra (where app.config.js puts them)
  const extra = Constants.expoConfig?.extra || {};

  for (const varName of requiredVars) {
    const value = extra[varName] as string | undefined;
    const isPresent = !!value && value.length > 0;

    details[varName] = {
      present: isPresent,
      length: value?.length || 0,
    };

    if (isPresent) {
      present.push(varName);
    } else {
      missing.push(varName);
    }
  }

  const allPresent = missing.length === 0;

  // Log results
  logger.log('[EnvCheck] Environment Variables Check:');
  logger.log('[EnvCheck] ✅ Present:', present.length);
  logger.log('[EnvCheck] ❌ Missing:', missing.length);

  if (missing.length > 0) {
    logger.error('[EnvCheck] Missing variables:', missing);
    logger.error('[EnvCheck] These variables need to be set in EAS Secrets dashboard');
  }

  // Log details in development
  if (__DEV__) {
    logger.log('[EnvCheck] Details:', details);
  } else {
    // In production, only log names (not values for security)
    Object.entries(details).forEach(([name, info]) => {
      const status = info.present ? '✅' : '❌';
      logger.log(`[EnvCheck] ${status} ${name}: ${info.present ? `${info.length} chars` : 'MISSING'}`);
    });
  }

  return {
    allPresent,
    missing,
    present,
    details,
  };
}

/**
 * Get a user-friendly error message if environment variables are missing
 */
export function getEnvErrorMessage(check: EnvCheckResult): string | null {
  if (check.allPresent) {
    return null;
  }

  const missingList = check.missing.join(', ');

  return `Configuration Error: Missing ${check.missing.length} environment variable(s): ${missingList}. Please contact support or check your build configuration.`;
}

/**
 * Assert that all environment variables are present (throws in development)
 */
export function assertEnvironmentVariables(): void {
  const check = checkEnvironmentVariables();

  if (!check.allPresent) {
    const errorMsg = getEnvErrorMessage(check);

    if (__DEV__) {
      throw new Error(errorMsg || 'Missing environment variables');
    } else {
      logger.error('[EnvCheck] CRITICAL:', errorMsg);
    }
  }
}
