import { getCurrentSession, getCurrentUser, getUserProfile, UserProfile } from '@/services/authService';
import { supabase } from '@/services/supabase';
import { withTimeout } from '@/utils/async';
import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Session, User } from '@supabase/supabase-js';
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
  
  // Prevent concurrent sign out operations
  const isSigningOut = React.useRef(false);

  // Function to refresh user profile
  const refreshProfile = async () => {
    if (user) {
      const userProfile = await getUserProfile(user.id);
      setProfile(userProfile);
    }
  };

  // Function to sign out
  const signOut = async () => {
    // Prevent race condition with concurrent signOut calls
    if (isSigningOut.current) {
      logger.warn('[Auth] SignOut already in progress, skipping');
      return;
    }
    
    isSigningOut.current = true;
    
    try {
      await supabase.auth.signOut();
      
      // Clear user state
      setSession(null);
      setUser(null);
      setProfile(null);
      
      // Clear cached preferences to ensure fresh state on next login
      const keys = await AsyncStorage.getAllKeys();
      const preferencesKeys = keys.filter((key: string) => key.startsWith('preferencesCompleted:'));
      if (preferencesKeys.length > 0) {
        await AsyncStorage.multiRemove(preferencesKeys);
      }
      
      // The navigation will be handled by _layout.tsx based on session state
    } catch (error) {
      logger.error('[Auth] Error signing out:', error);
      throw error;
    } finally {
      isSigningOut.current = false;
    }
  };

  // Initialize session and set up auth listener
  useEffect(() => {
    // Get initial session
    const initializeAuth = async () => {
      try {
        // Wrap entire initialization with timeout to prevent indefinite hang
        await withTimeout(
          (async () => {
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
          })(),
          15000, // 15 second timeout for entire initialization
          'Auth initialization timed out'
        );
      } catch (error) {
        logger.error('[Auth] Error initializing auth:', error);
        // On timeout or error, clear state and allow user to login
        setSession(null);
        setUser(null);
        setProfile(null);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        logger.log('[Auth] Auth state changed:', event);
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

    // Cleanup subscription
    return () => {
      authListener.subscription.unsubscribe();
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
