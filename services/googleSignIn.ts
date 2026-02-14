import { logger } from '@/utils/logger';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import { supabase } from './supabase';

// Configure Google Sign-In - Get credentials from app.config.js extra
// iOS Client ID is configured for native iOS Google Sign-In
GoogleSignin.configure({
  webClientId: Constants.expoConfig?.extra?.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  iosClientId: Constants.expoConfig?.extra?.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '', // For native iOS sign-in
  offlineAccess: true,
  scopes: ['profile', 'email'],
});

export interface GoogleSignInResult {
  user: any | null;
  session: any | null;
  error: Error | null;
  isCancelled?: boolean;
}

/**
 * Sign in with Google using native Android Credential Manager
 * This provides a much better UX than browser-based OAuth
 */
export async function signInWithGoogleNative(): Promise<GoogleSignInResult> {
  try {
    logger.log('[GoogleSignIn] Checking Play Services...');
    
    // Check if Play Services are available
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    
    // Always revoke access/sign out first to ensure account picker is shown
    // This prevents auto-login with cached account
    logger.log('[GoogleSignIn] Clearing cached Google session...');
    try {
      await GoogleSignin.revokeAccess();
      await GoogleSignin.signOut();
    } catch {
      // Ignore errors (user might not be signed in)
      logger.log('[GoogleSignIn] No cached session to clear');
    }
    
    logger.log('[GoogleSignIn] Prompting user to select account...');
    
    // Show native Google account picker
    const userInfo = await GoogleSignin.signIn();
    
    logger.log('[GoogleSignIn] User selected:', userInfo.data?.user?.email);
    
    // Get ID token from Google
    const idToken = userInfo.data?.idToken;
    
    if (!idToken) {
      // Missing ID token typically means the user backed out after selecting an account
      // or cancelled during the consent/permissions step - treat as cancellation
      logger.log('[GoogleSignIn] No ID token received - treating as cancellation');
      return {
        user: null,
        session: null,
        error: null,
        isCancelled: true,
      };
    }
    
    logger.log('[GoogleSignIn] Got ID token, signing in to Supabase...');
    
    // Sign in to Supabase with Google ID token
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    
    if (error) {
      logger.error('[GoogleSignIn] Supabase sign-in error:', error);
      return {
        user: null,
        session: null,
        error,
      };
    }
    
    logger.log('[GoogleSignIn] Successfully signed in!');
    
    // Create/update user profile
    if (data.user) {
      await createOAuthProfile(data.user);
    }
    
    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (error: unknown) {
    interface GoogleSignInError extends Error {
      code?: string;
    }
    const signInError = error as GoogleSignInError;

    // Handle specific error codes
    if (signInError.code === statusCodes.SIGN_IN_CANCELLED) {
      logger.log('[GoogleSignIn] User cancelled the sign-in flow');
      return {
        user: null,
        session: null,
        error: null,
        isCancelled: true,
      };
    } else if (signInError.code === statusCodes.IN_PROGRESS) {
      logger.warn('[GoogleSignIn] Sign-in already in progress');
      return {
        user: null,
        session: null,
        error: new Error('Sign in is already in progress'),
      };
    } else if (signInError.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      logger.error('[GoogleSignIn] Play Services not available');
      return {
        user: null,
        session: null,
        error: new Error('Google Play Services is not available or outdated'),
      };
    } else {
      logger.error('[GoogleSignIn] Unexpected error:', error);
      return {
        user: null,
        session: null,
        error: signInError,
      };
    }
  }
}

/**
 * Sign out from Google
 */
export async function signOutFromGoogle(): Promise<void> {
  try {
    await GoogleSignin.revokeAccess();
    await GoogleSignin.signOut();
    logger.log('[GoogleSignIn] Signed out successfully');
  } catch (error) {
    logger.error('[GoogleSignIn] Sign out error:', error);
  }
}

/**
 * Check if user is signed in to Google
 */
export async function isSignedInToGoogle(): Promise<boolean> {
  try {
    const currentUser = await GoogleSignin.getCurrentUser();
    return currentUser !== null;
  } catch (error) {
    logger.error('[GoogleSignIn] Error checking sign-in status:', error);
    return false;
  }
}

/**
 * Get current Google user info
 */
export async function getCurrentGoogleUser() {
  try {
    const userInfo = await GoogleSignin.getCurrentUser();
    return userInfo;
  } catch (error) {
    logger.error('[GoogleSignIn] Error getting current user:', error);
    return null;
  }
}

interface SupabaseOAuthUser {
  id: string;
  email?: string;
  user_metadata?: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

/**
 * Create or update user profile for OAuth users
 */
async function createOAuthProfile(user: SupabaseOAuthUser): Promise<void> {
  try {
    logger.log('[GoogleSignIn] Creating/updating user profile...');
    
    const { error } = await supabase
      .from('users_profiles')
      .upsert({
        id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || user.user_metadata?.name || '',
        avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'id',
        ignoreDuplicates: false,
      });

    if (error) {
      logger.error('[GoogleSignIn] Profile creation error:', error);
    } else {
      logger.log('[GoogleSignIn] Profile created/updated successfully');
    }
  } catch (err) {
    logger.error('[GoogleSignIn] Profile creation exception:', err);
  }
}
