/**
 * Deep Link Handler
 *
 * Extracts deep link handling logic from _layout.tsx for better maintainability.
 * Handles OAuth callbacks, password recovery, and custom app schemes.
 *
 * Security Features:
 * - CSRF validation via state parameter
 * - Scheme validation to prevent malicious redirects
 * - Secure token handling
 */

import * as Linking from 'expo-linking';
import { Router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/services/supabase';
import { secureGet, secureRemove } from '@/services/secureStorage';
import { secureCompare, validateDeepLinkUrl } from '@/utils/security';
import { logger } from '@/utils/logger';

// ============================================================================
// Types
// ============================================================================

export interface DeepLinkResult {
  success: boolean;
  action?: 'session_set' | 'recovery' | 'none';
  error?: string;
}

export interface DeepLinkHandlerOptions {
  router: Router;
  showAlert: (options: {
    title: string;
    message: string;
    buttons: { text: string; onPress?: () => void }[];
  }) => void;
  expectedScheme?: string;
}

// ============================================================================
// Deep Link Parser
// ============================================================================

interface ParsedDeepLink {
  isAuthCallback: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  stateParam: string | null;
}

/**
 * Parse a deep link URL and extract auth-related parameters
 */
export function parseDeepLink(url: string): ParsedDeepLink {
  const parsed = Linking.parse(url);
  
  // Check if this is an auth callback
  const isAuthCallback =
    parsed.path === 'auth/callback' ||
    parsed.hostname === 'auth' ||
    url.includes('#access_token');

  if (!isAuthCallback) {
    return {
      isAuthCallback: false,
      accessToken: null,
      refreshToken: null,
      type: null,
      stateParam: null,
    };
  }

  // Extract parameters from hash fragment or query params
  const hashParams = url.split('#')[1];
  const queryParams = new URLSearchParams(hashParams || (parsed.queryParams as any));

  return {
    isAuthCallback: true,
    accessToken: queryParams.get('access_token'),
    refreshToken: queryParams.get('refresh_token'),
    type: queryParams.get('type'),
    stateParam: queryParams.get('state'),
  };
}

// ============================================================================
// CSRF Validation
// ============================================================================

/**
 * Validate the state parameter against stored OAuth state
 * Protects against CSRF attacks on OAuth callbacks
 */
export async function validateCsrfState(stateParam: string | null): Promise<{
  valid: boolean;
  error?: string;
}> {
  const storedState = await secureGet('oauth_state');

  // If no state was stored, skip validation (backwards compatibility)
  if (!storedState) {
    return { valid: true };
  }

  // If state parameter is missing from callback, reject
  if (!stateParam) {
    logger.warn('[DeepLink] Missing state parameter in OAuth callback');
    return { valid: false, error: 'Missing security parameter' };
  }

  // Use constant-time comparison to prevent timing attacks
  if (!secureCompare(stateParam, storedState)) {
    logger.error('[DeepLink] CSRF validation failed - state mismatch');
    return { valid: false, error: 'Security validation failed' };
  }

  // Clear the used state
  await secureRemove('oauth_state');
  return { valid: true };
}

// ============================================================================
// Auth Callback Handler
// ============================================================================

/**
 * Handle OAuth authentication callback
 */
export async function handleAuthCallback(
  accessToken: string,
  refreshToken: string,
  type: string | null,
  options: DeepLinkHandlerOptions
): Promise<DeepLinkResult> {
  const { router, showAlert } = options;

  try {
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });

    if (error) {
      logger.error('[DeepLink] Session error:', error);
      showAlert({
        title: 'Sign In Failed',
        message:
          'We couldn\'t complete your sign in. Please try again or use a different sign-in method.',
        buttons: [{ text: 'OK' }],
      });
      return { success: false, error: error.message };
    }

    if (data?.session) {
      logger.log('[DeepLink] Session set successfully');

      // Handle password recovery flow
      if (type === 'recovery') {
        router.replace('/(auth)/reset-password');
        return { success: true, action: 'recovery' };
      }

      // Regular auth - check onboarding and navigate
      const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
      if (completed === 'true') {
        router.replace('/(tabs)');
      }

      return { success: true, action: 'session_set' };
    }

    return { success: false, error: 'No session data returned' };
  } catch (error) {
    logger.error('[DeepLink] Error:', error);
    showAlert({
      title: 'Something Went Wrong',
      message:
        'We hit a snag while signing you in. Please try logging in manually from the sign-in screen.',
      buttons: [{ text: 'OK' }],
    });
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ============================================================================
// Main Deep Link Handler
// ============================================================================

/**
 * Process a deep link URL
 * Main entry point for deep link handling
 */
export async function handleDeepLink(
  url: string,
  options: DeepLinkHandlerOptions
): Promise<DeepLinkResult> {
  logger.log('[DeepLink] Received:', url);

  // Optional scheme validation
  if (options.expectedScheme) {
    if (!validateDeepLinkUrl(url, options.expectedScheme)) {
      logger.warn('[DeepLink] Invalid scheme in URL');
      return { success: false, error: 'Invalid URL scheme' };
    }
  }

  // Parse the deep link
  const parsed = parseDeepLink(url);

  if (!parsed.isAuthCallback) {
    logger.log('[DeepLink] Not an auth callback, ignoring');
    return { success: true, action: 'none' };
  }

  // Validate CSRF state
  const csrfResult = await validateCsrfState(parsed.stateParam);
  if (!csrfResult.valid) {
    options.showAlert({
      title: 'Security Check Failed',
      message:
        'We detected a potential security issue with this login attempt. Please try signing in again from the app.',
      buttons: [{ text: 'OK' }],
    });
    return { success: false, error: csrfResult.error };
  }

  // Handle auth callback
  if (parsed.accessToken && parsed.refreshToken) {
    return handleAuthCallback(
      parsed.accessToken,
      parsed.refreshToken,
      parsed.type,
      options
    );
  }

  logger.warn('[DeepLink] Auth callback missing tokens');
  return { success: false, error: 'Missing authentication tokens' };
}

// ============================================================================
// Deep Link Listener Setup
// ============================================================================

/**
 * Set up deep link listeners
 * Returns cleanup function
 */
export function setupDeepLinkListeners(
  options: DeepLinkHandlerOptions
): () => void {
  // Handle any initial URL that opened the app
  Linking.getInitialURL().then((url) => {
    if (url) {
      handleDeepLink(url, options);
    }
  });

  // Subscribe to new URLs while app is running
  const subscription = Linking.addEventListener('url', (event) => {
    handleDeepLink(event.url, options);
  });

  // Return cleanup function
  return () => {
    subscription.remove();
  };
}
