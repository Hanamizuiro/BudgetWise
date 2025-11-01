import type { Session, User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { signInWithGoogleNative, signOutFromGoogle } from './googleSignIn';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export interface AuthResponse {
  user: User | null;
  session: Session | null;
  error: Error | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  default_budget?: number;
  preferences?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

/**
 * Sign up with email and password
 */
export async function signUp(
  email: string,
  password: string,
  fullName?: string
): Promise<AuthResponse> {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          needs_preferences: true,
        },
        emailRedirectTo: 'budgetwise://auth/callback',
      },
    });

    if (error) {
      return { user: null, session: null, error };
    }

    if (data.user && data.session) {
      try {
        await supabase
          .from('users_profiles')
          .insert({
            id: data.user.id,
            email: data.user.email,
            full_name: fullName || '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
      } catch (profileErr) {
        console.error('Profile creation error:', profileErr);
      }
    }

    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (err) {
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Sign in with email and password
 */
export async function signIn(
  email: string,
  password: string
): Promise<AuthResponse> {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed') || 
          error.message.toLowerCase().includes('confirm your email')) {
        return { 
          user: null, 
          session: null, 
          error: new Error('Please verify your email before logging in.')
        };
      }
      return { user: null, session: null, error };
    }

    if (data.user && !data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      return { 
        user: null, 
        session: null, 
        error: new Error('Please verify your email before logging in.')
      };
    }

    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (err) {
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Sign in with Google
 * On Android & iOS: Uses native Credential Manager (best UX)
 * On Web: Uses browser OAuth (fallback)
 */
export async function signInWithGoogle(): Promise<AuthResponse> {
  // Use native Google Sign-In on Android and iOS for better UX
  if (Platform.OS === 'android' || Platform.OS === 'ios') {
    console.log(`[Auth] Using native Google Sign-In for ${Platform.OS}...`);
    const result = await signInWithGoogleNative();
    return {
      user: result.user,
      session: result.session,
      error: result.error,
    };
  }

  // Fallback to browser OAuth for Web
  try {
    console.log('[OAuth Browser] Starting Google sign-in...');
    
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        // No redirectTo specified - Supabase will use default callback
        skipBrowserRedirect: false,
      },
    });

    if (error || !data.url) {
      console.error('[OAuth Browser] Error getting OAuth URL:', error);
      return { 
        user: null, 
        session: null, 
        error: error || new Error('No OAuth URL') 
      };
    }

    console.log('[OAuth Browser] OAuth URL:', data.url);
    
    // Open browser and let it handle redirect
    const result = await WebBrowser.openAuthSessionAsync(
      data.url,
      undefined // No redirect URL - use browser's default behavior
    );

    console.log('[OAuth Browser] Browser result:', result.type);
    
    if ('url' in result) {
      console.log('[OAuth Browser] Callback URL:', result.url);
    }

    if (result.type === 'cancel') {
      return { 
        user: null, 
        session: null, 
        error: new Error('Sign in cancelled') 
      };
    }

    if (result.type === 'dismiss') {
      return { 
        user: null, 
        session: null, 
        error: new Error('Sign in dismissed') 
      };
    }

    // Extract tokens from callback URL
    if (result.type === 'success' && 'url' in result) {
      console.log('[OAuth] Success! Extracting tokens...');
      
      const url = result.url;
      let params = new URLSearchParams();
      
      // Try hash fragment first
      if (url.includes('#')) {
        const hash = url.split('#')[1];
        params = new URLSearchParams(hash);
      } 
      // Try query string
      else if (url.includes('?')) {
        const query = url.split('?')[1];
        params = new URLSearchParams(query);
      }

      const access_token = params.get('access_token');
      const refresh_token = params.get('refresh_token');

      console.log('[OAuth] Tokens found:', { 
        hasAccessToken: !!access_token, 
        hasRefreshToken: !!refresh_token 
      });

      if (access_token && refresh_token) {
        const { data: sessionData, error: sessionError } = 
          await supabase.auth.setSession({
            access_token,
            refresh_token,
          });

        if (sessionError) {
          console.error('[OAuth] Session error:', sessionError);
          return {
            user: null,
            session: null,
            error: sessionError,
          };
        }

        if (sessionData.session) {
          console.log('[OAuth] Session created! Creating profile...');
          await createOAuthProfile(sessionData.session.user);
          
          return {
            user: sessionData.session.user,
            session: sessionData.session,
            error: null,
          };
        }
      }
    }

    // Fallback: wait and check session
    console.log('[OAuth] Waiting for session...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    const { data: sessionData } = await supabase.auth.getSession();

    if (sessionData.session) {
      console.log('[OAuth] Session detected! Creating profile...');
      await createOAuthProfile(sessionData.session.user);
      
      return {
        user: sessionData.session.user,
        session: sessionData.session,
        error: null,
      };
    }

    console.error('[OAuth] No session created');
    return {
      user: null,
      session: null,
      error: new Error('Could not create session. Please try again.'),
    };
  } catch (err) {
    console.error('[OAuth] Exception:', err);
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Create or update user profile for OAuth users
 */
async function createOAuthProfile(user: User): Promise<void> {
  try {
    await supabase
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
  } catch (err) {
    console.error('Profile creation error:', err);
  }
}

/**
 * Sign out
 */
export async function signOut(): Promise<{ error: Error | null }> {
  try {
    console.log('[Auth] Signing out...');
    
    // Sign out from Google if on Android (to clear cached account)
    if (Platform.OS === 'android') {
      console.log('[Auth] Signing out from Google...');
      await signOutFromGoogle();
    }
    
    // Sign out from Supabase
    const { error } = await supabase.auth.signOut();
    
    console.log('[Auth] Sign out complete');
    return { error };
  } catch (err) {
    console.error('[Auth] Sign out error:', err);
    return { error: err as Error };
  }
}

/**
 * Get current session
 */
export async function getCurrentSession(): Promise<Session | null> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.error('Error getting session:', error);
      return null;
    }
    return data.session;
  } catch (err) {
    console.error('Error getting session:', err);
    return null;
  }
}

/**
 * Get current user
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      console.error('Error getting user:', error);
      return null;
    }
    return data.user;
  } catch (err) {
    console.error('Error getting user:', err);
    return null;
  }
}

/**
 * Get user profile
 */
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  try {
    const { data, error } = await supabase
      .from('users_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error getting user profile:', error);
      return null;
    }

    return data;
  } catch (err) {
    console.error('Error getting user profile:', err);
    return null;
  }
}

/**
 * Update user profile
 */
export async function updateUserProfile(
  userId: string,
  updates: Partial<UserProfile>
): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase
      .from('users_profiles')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    return { error };
  } catch (err) {
    return { error: err as Error };
  }
}

/**
 * Reset password (send reset email)
 */
export async function resetPassword(email: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'budgetwise://auth/callback',
    });
    return { error };
  } catch (err) {
    return { error: err as Error };
  }
}

/**
 * Update password (after reset link is clicked)
 */
export async function updatePassword(newPassword: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    
    if (error) {
      console.error('Password update error:', error);
      return { error };
    }
    
    return { error: null };
  } catch (err) {
    console.error('Unexpected error in updatePassword:', err);
    return { error: err as Error };
  }
}

/**
 * Reauthenticate user with password (required before sensitive operations)
 */
export async function reauthenticateWithPassword(
  email: string,
  password: string
): Promise<{ success: boolean; error: Error | null }> {
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { success: false, error };
    }

    return { success: true, error: null };
  } catch (err) {
    return { success: false, error: err as Error };
  }
}

/**
 * Delete user account (permanently)
 */
export async function deleteUserAccount(userId: string): Promise<{ error: Error | null }> {
  try {
    // Delete user profile
    const { error: profileError } = await supabase
      .from('users_profiles')
      .delete()
      .eq('id', userId);

    if (profileError) {
      console.error('Error deleting user profile:', profileError);
      return { error: profileError };
    }

    // Delete auth user (this will cascade delete related data due to RLS policies)
    const { error: authError } = await supabase.rpc('delete_user');

    if (authError) {
      console.error('Error deleting auth user:', authError);
      return { error: authError };
    }

    // Sign out after deletion
    await signOut();

    return { error: null };
  } catch (err) {
    console.error('Unexpected error in deleteUserAccount:', err);
    return { error: err as Error };
  }
}
