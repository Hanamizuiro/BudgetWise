import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { supabase } from './supabase';

// Configure Google Sign-In
// iOS Client ID is configured for native iOS Google Sign-In
GoogleSignin.configure({
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '', // For native iOS sign-in
  offlineAccess: true,
  scopes: ['profile', 'email'],
});

export interface GoogleSignInResult {
  user: any | null;
  session: any | null;
  error: Error | null;
}

/**
 * Sign in with Google using native Android Credential Manager
 * This provides a much better UX than browser-based OAuth
 */
export async function signInWithGoogleNative(): Promise<GoogleSignInResult> {
  try {
    console.log('[Google Native] Checking Play Services...');
    
    // Check if Play Services are available
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    
    // Always revoke access/sign out first to ensure account picker is shown
    // This prevents auto-login with cached account
    console.log('[Google Native] Clearing cached Google session...');
    try {
      await GoogleSignin.revokeAccess();
      await GoogleSignin.signOut();
    } catch {
      // Ignore errors (user might not be signed in)
      console.log('[Google Native] No cached session to clear');
    }
    
    console.log('[Google Native] Prompting user to select account...');
    
    // Show native Google account picker
    const userInfo = await GoogleSignin.signIn();
    
    console.log('[Google Native] User selected:', userInfo.data?.user?.email);
    
    // Get ID token from Google
    const idToken = userInfo.data?.idToken;
    
    if (!idToken) {
      throw new Error('No ID token received from Google');
    }
    
    console.log('[Google Native] Got ID token, signing in to Supabase...');
    
    // Sign in to Supabase with Google ID token
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    
    if (error) {
      console.error('[Google Native] Supabase sign-in error:', error);
      return {
        user: null,
        session: null,
        error,
      };
    }
    
    console.log('[Google Native] Successfully signed in!');
    
    // Create/update user profile
    if (data.user) {
      await createOAuthProfile(data.user);
    }
    
    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (error: any) {
    console.error('[Google Native] Error:', error);
    
    // Handle specific error codes
    if (error.code === statusCodes.SIGN_IN_CANCELLED) {
      return {
        user: null,
        session: null,
        error: new Error('Sign in was cancelled'),
      };
    } else if (error.code === statusCodes.IN_PROGRESS) {
      return {
        user: null,
        session: null,
        error: new Error('Sign in is already in progress'),
      };
    } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return {
        user: null,
        session: null,
        error: new Error('Google Play Services is not available or outdated'),
      };
    } else {
      return {
        user: null,
        session: null,
        error: error as Error,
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
    console.log('[Google Native] Signed out successfully');
  } catch (error) {
    console.error('[Google Native] Sign out error:', error);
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
    console.error('[Google Native] Error checking sign-in status:', error);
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
    console.error('[Google Native] Error getting current user:', error);
    return null;
  }
}

/**
 * Create or update user profile for OAuth users
 */
async function createOAuthProfile(user: any): Promise<void> {
  try {
    console.log('[Google Native] Creating/updating user profile...');
    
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
      console.error('[Google Native] Profile creation error:', error);
    } else {
      console.log('[Google Native] Profile created/updated successfully');
    }
  } catch (err) {
    console.error('[Google Native] Profile creation exception:', err);
  }
}
