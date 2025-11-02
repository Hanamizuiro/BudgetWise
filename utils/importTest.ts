/**
 * Import Test - Verify all critical imports work
 * Run this on app startup to catch import errors early
 */

import { logger } from './logger';

export function testCriticalImports(): { success: boolean; errors: string[] } {
  const errors: string[] = [];

  try {
    logger.log('[ImportTest] Testing critical imports...');

    // Test 1: Config imports
    try {
      const { TIMING } = require('../constants/config');
      if (!TIMING || !TIMING.DEBOUNCE_DELAY) {
        errors.push('TIMING constant not properly exported from config.ts');
      } else {
        logger.log('[ImportTest] ✅ TIMING imported successfully');
      }
    } catch (e: any) {
      errors.push(`Failed to import TIMING: ${e.message}`);
      logger.error('[ImportTest] ❌ TIMING import failed:', e);
    }

    // Test 2: Supabase client
    try {
      const { supabase } = require('../services/supabase');
      if (!supabase) {
        errors.push('Supabase client not properly initialized');
      } else {
        logger.log('[ImportTest] ✅ Supabase client initialized');
      }
    } catch (e: any) {
      errors.push(`Failed to initialize Supabase: ${e.message}`);
      logger.error('[ImportTest] ❌ Supabase init failed:', e);
    }

    // Test 3: Auth service
    try {
      const authService = require('../services/authService');
      if (!authService.signIn) {
        errors.push('Auth service not properly exported');
      } else {
        logger.log('[ImportTest] ✅ Auth service imported successfully');
      }
    } catch (e: any) {
      errors.push(`Failed to import auth service: ${e.message}`);
      logger.error('[ImportTest] ❌ Auth service import failed:', e);
    }

    // Test 4: Restaurant service
    try {
      const restaurantService = require('../services/restaurantService');
      if (!restaurantService.getDiningSpotsOffline) {
        errors.push('Restaurant service not properly exported');
      } else {
        logger.log('[ImportTest] ✅ Restaurant service imported successfully');
      }
    } catch (e: any) {
      errors.push(`Failed to import restaurant service: ${e.message}`);
      logger.error('[ImportTest] ❌ Restaurant service import failed:', e);
    }

    const success = errors.length === 0;
    
    if (success) {
      logger.log('[ImportTest] ✅ All critical imports successful');
    } else {
      logger.error('[ImportTest] ❌ Import test failed with', errors.length, 'error(s)');
      errors.forEach(err => logger.error('[ImportTest]   -', err));
    }

    return { success, errors };
  } catch (e: any) {
    logger.error('[ImportTest] ❌ Unexpected error during import test:', e);
    return {
      success: false,
      errors: [`Unexpected error: ${e.message}`],
    };
  }
}
