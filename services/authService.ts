import type { Session, User } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';

// Initialize WebBrowser for OAuth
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
 * Sign up a new user with email and password
 * Also creates a profile entry in the users_profiles table
 */
export async function signUp(
  email: string,
  password: string,
  fullName?: string
): Promise<AuthResponse> {
  try {
    // Sign up the user
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });

    if (error) {
      return { user: null, session: null, error };
    }

    // Create profile in users_profiles table
    // Note: RLS policy should allow users to insert their own profile
    // If this fails, it might be due to RLS settings or a database trigger should handle it
    if (data.user && data.session) {
      try {
        const { error: profileError } = await supabase
          .from('users_profiles')
          .insert({
            id: data.user.id,
            email: data.user.email,
            full_name: fullName || '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (profileError) {
          console.error('Error creating user profile:', profileError);
          // Don't fail the signup if profile creation fails
          // Profile can be created later or via database trigger
        }
      } catch (profileErr) {
        console.error('Exception creating user profile:', profileErr);
        // Continue with signup even if profile creation fails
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
 * Sign in an existing user with email and password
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
      // Only show "verify email" message if the error specifically mentions email confirmation
      // Don't show it for invalid credentials
      if (error.message.toLowerCase().includes('email not confirmed') || 
          error.message.toLowerCase().includes('confirm your email')) {
        return { 
          user: null, 
          session: null, 
          error: new Error('Please verify your email before logging in. Check your inbox for the verification link.')
        };
      }
      // For all other errors (invalid credentials, user not found, etc.), return the original error
      return { user: null, session: null, error };
    }

    // Additional check: verify user email is confirmed
    if (data.user && !data.user.email_confirmed_at) {
      // Sign out the user if they somehow got through without email confirmation
      await supabase.auth.signOut();
      return { 
        user: null, 
        session: null, 
        error: new Error('Please verify your email before logging in. Check your inbox for the verification link.')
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
 * Sign in with Google OAuth
 * Note: Requires proper configuration in Supabase dashboard
 * Also requires Google OAuth credentials and redirect URLs configured
 * Returns the OAuth URL - the app should open this URL in a browser
 */
export async function signInWithGoogle(): Promise<AuthResponse & { url?: string }> {
  try {
    // For mobile apps, use expo-web-browser for OAuth
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        // This URL must match what you have in Supabase dashboard
        redirectTo: 'https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback',
        skipBrowserRedirect: true, // We'll handle the browser opening
      },
    });

    if (error) {
      console.error('Google sign-in error:', error);
      return { user: null, session: null, error };
    }

    if (!data.url) {
      return { 
        user: null, 
        session: null, 
        error: new Error('No OAuth URL returned') 
      };
    }

    // Open OAuth URL in in-app browser
    const result = await WebBrowser.openAuthSessionAsync(
      data.url,
      'https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback'
    );

    if (result.type === 'success') {
      // Extract the token from URL and set session
      const url = result.url;
      const params = new URLSearchParams(url.split('#')[1] || url.split('?')[1]);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');

      if (accessToken && refreshToken) {
        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (sessionError) {
          return { user: null, session: null, error: sessionError };
        }

        // Create profile for OAuth user
        if (sessionData.user) {
          await handleOAuthCallback();
        }

        return {
          user: sessionData.user,
          session: sessionData.session,
          error: null,
        };
      }
    }

    return { 
      user: null, 
      session: null, 
      error: new Error('OAuth authentication cancelled or failed') 
    };
  } catch (err) {
    console.error('Google sign-in exception:', err);
    return {
      user: null,
      session: null,
      error: err as Error,
    };
  }
}

/**
 * Handle OAuth callback and create user profile
 * Call this when the app is reopened via deep link after OAuth
 */
export async function handleOAuthCallback(): Promise<void> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (session?.user) {
      const user = session.user;
      // Create profile if it doesn't exist (for OAuth users)
      try {
        const { error: profileError } = await supabase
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

        if (profileError) {
          console.error('Error creating OAuth user profile:', profileError);
        }
      } catch (profileErr) {
        console.error('Exception creating OAuth user profile:', profileErr);
      }
    }
  } catch (err) {
    console.error('Error handling OAuth callback:', err);
  }
}

/**
 * Sign out the current user
 */
export async function signOut(): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.auth.signOut();
    return { error };
  } catch (err) {
    return { error: err as Error };
  }
}

/**
 * Get the current user session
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
 * Get the current user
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
 * Get user profile from users_profiles table
 */
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  try {
    // Use maybeSingle to avoid throwing when no rows are returned
    const { data, error } = await supabase
      .from('users_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error getting user profile:', error);
      return null;
    }

    // data will be null if no profile exists yet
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
 * Reset password
 */
export async function resetPassword(email: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'budgetwisev10://reset-password',
    });
    return { error };
  } catch (err) {
    return { error: err as Error };
  }
}
