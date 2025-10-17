import { getCurrentSession, getCurrentUser, getUserProfile, handleOAuthCallback, UserProfile } from '@/services/authService';
import { supabase } from '@/services/supabase';
import { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Function to refresh user profile
  const refreshProfile = async () => {
    if (user) {
      const userProfile = await getUserProfile(user.id);
      setProfile(userProfile);
    }
  };

  // Function to sign out
  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      setSession(null);
      setUser(null);
      setProfile(null);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  // Initialize session and set up auth listener
  useEffect(() => {
    // Get initial session
    const initializeAuth = async () => {
      try {
        const currentSession = await getCurrentSession();
        setSession(currentSession);

        if (currentSession?.user) {
          const currentUser = await getCurrentUser();
          setUser(currentUser);

          if (currentUser) {
            const userProfile = await getUserProfile(currentUser.id);
            setProfile(userProfile);
          }
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();

    // Deep link listener for OAuth callbacks
    const handleUrl = async ({ url }: { url: string }) => {
      try {
        if (url && url.includes('budgetwisev10://')) {
          // Let the auth service process the callback and upsert profile
          await handleOAuthCallback();

          // Refresh session and profile
          const currentSession = await getCurrentSession();
          setSession(currentSession);
          if (currentSession?.user) {
            const currentUser = await getCurrentUser();
            setUser(currentUser);
            if (currentUser) {
              const userProfile = await getUserProfile(currentUser.id);
              setProfile(userProfile);
            }
          }
        }
      } catch (err) {
        console.error('Error handling deep link:', err);
      }
    };

    const subscription = Linking.addEventListener('url', handleUrl);

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        console.log('Auth state changed:', event);
        setSession(newSession);

        if (newSession?.user) {
          setUser(newSession.user);
          const userProfile = await getUserProfile(newSession.user.id);
          setProfile(userProfile);
        } else {
          setUser(null);
          setProfile(null);
        }

        setIsLoading(false);
      }
    );

    // Cleanup subscriptions
    return () => {
      authListener.subscription.unsubscribe();
      if (subscription && typeof (subscription as any).remove === 'function') {
        (subscription as any).remove();
      }
    };
  }, []);

  const value: AuthContextType = {
    session,
    user,
    profile,
    isLoading,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Custom hook to use auth context
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
