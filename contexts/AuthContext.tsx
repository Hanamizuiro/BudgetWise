import {
  getCurrentSession,
  getUserProfile,
  UserProfile,
} from "@/services/authService";
import {
  resetBiometricSettings,
  setStoredBiometricEmail,
} from "@/services/biometricAuth";
import {
  getNetworkStatus,
  initializeNetworkMonitoring,
} from "@/services/networkDetector";
import { supabase } from "@/services/supabase";
import { withTimeout } from "@/utils/async";
import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { Session, User } from "@supabase/supabase-js";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, AppStateStatus } from "react-native";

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
  const isMountedRef = useRef(true);

  const isSigningOut = React.useRef(false);

  // Use refs to avoid stale closures in app state change handler
  const sessionRef = useRef<Session | null>(null);
  const userRef = useRef<User | null>(null);

  // Keep refs in sync with state
  useEffect(() => {
    sessionRef.current = session;
    userRef.current = user;
  }, [session, user]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!user?.email) {
      return;
    }

    void setStoredBiometricEmail(user.email);
  }, [user?.email]);

  const refreshProfile = async () => {
    if (user) {
      const userProfile = await getUserProfile(user.id);
      setProfile(userProfile);
    }
  };

  const signOut = async () => {
    if (isSigningOut.current) {
      logger.warn("[Auth] SignOut already in progress, skipping");
      return;
    }

    isSigningOut.current = true;

    try {
      await supabase.auth.signOut();
      await resetBiometricSettings();

      setSession(null);
      setUser(null);
      setProfile(null);

      const keys = await AsyncStorage.getAllKeys();
      const preferencesKeys = keys.filter((key: string) =>
        key.startsWith("preferencesCompleted:"),
      );
      if (preferencesKeys.length > 0) {
        await AsyncStorage.multiRemove(preferencesKeys);
      }
    } catch (error) {
      logger.error("[Auth] Error signing out:", error);
      throw error;
    } finally {
      isSigningOut.current = false;
    }
  };

  // Initialize session and set up auth listener
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        // Initialize network monitoring first
        initializeNetworkMonitoring();

        // Check if we're offline or network status is still unknown.
        // At startup, getNetworkStatus() often returns 'unknown' because the
        // NetInfo listener hasn't fired yet. Treating 'unknown' as "online"
        // causes a 15-second timeout when there is no connectivity. Instead,
        // we try to determine the real status first with a short probe, and
        // fall back to a fast local-only session check when uncertain.
        let networkStatus = getNetworkStatus();
        logger.log("[Auth] Initializing auth, networkStatus:", networkStatus);

        // If status is still 'unknown', give NetInfo a moment to resolve
        if (networkStatus === "unknown") {
          try {
            const state = await withTimeout(
              NetInfo.fetch(),
              3000,
              "NetInfo probe timed out",
            );
            networkStatus =
              state.isConnected === false || state.isInternetReachable === false
                ? "offline"
                : state.isConnected
                  ? "online"
                  : "unknown";
            logger.log("[Auth] Probed network status:", networkStatus);
          } catch {
            logger.log("[Auth] NetInfo probe failed, assuming unknown");
          }
        }

        const online = networkStatus === "online";

        if (!online) {
          // Offline or unknown — try a quick local-only session check
          logger.log("[Auth] Offline/unknown mode - checking cached session");
          try {
            const cachedSession = await withTimeout(
              getCurrentSession(),
              3000, // Shorter timeout - just check local storage
              "Offline session check timed out",
            );

            if (cachedSession?.user) {
              logger.log("[Auth] Found cached session for offline use");
              setSession(cachedSession);
              setUser(cachedSession.user);
              // Don't fetch profile when offline - use cached or null
            } else {
              logger.log(
                "[Auth] No cached session - user needs to login when online",
              );
            }
          } catch (offlineError) {
            logger.log(
              "[Auth] Could not retrieve cached session:",
              offlineError,
            );
          }
          setIsLoading(false);
          return;
        }

        // Online - do full authentication.
        // Each step has its own timeout so a slow profile fetch doesn't
        // nuke a valid session that was already retrieved.
        let currentSession = null;
        try {
          currentSession = await withTimeout(
            getCurrentSession(),
            8000,
            "Get session timed out",
          );
          setSession(currentSession);
        } catch (sessionError) {
          logger.warn("[Auth] Could not get session:", sessionError);
          // No session — user will be sent to login
        }

        if (currentSession?.user) {
          // Use the user from the session directly — getCurrentSession()
          // already returns a validated session with user data attached.
          // Calling getCurrentUser() (supabase.auth.getUser()) is a separate
          // network round-trip that frequently times out and is redundant here.
          const currentUser = currentSession.user;
          setUser(currentUser);

          try {
            const userProfile = await withTimeout(
              getUserProfile(currentUser.id),
              5000,
              "Get profile timed out",
            );
            setProfile(userProfile);
          } catch (profileError) {
            logger.warn(
              "[Auth] Could not load profile (non-critical):",
              profileError,
            );
            // Profile is non-critical — session + user are enough to proceed
          }
        }
      } catch (error) {
        logger.error("[Auth] Error initializing auth:", error);
        // Only clear state if we never got a session at all
        if (!session) {
          setSession(null);
          setUser(null);
          setProfile(null);
        }
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        logger.log("[Auth] Auth state changed:", event);

        try {
          if (!isMountedRef.current) return;

          setSession(newSession);

          if (newSession?.user) {
            setUser(newSession.user);
            setIsLoading(false);

            void (async () => {
              try {
                const userProfile = await getUserProfile(newSession.user.id);
                if (isMountedRef.current) {
                  setProfile(userProfile);
                }
              } catch (profileError) {
                logger.error(
                  "[Auth] Error loading profile after auth change:",
                  profileError,
                );
              }
            })();
          } else {
            setUser(null);
            setProfile(null);
            setIsLoading(false);
          }
        } catch (authStateError) {
          logger.error(
            "[Auth] Auth state change handler failed:",
            authStateError,
          );
          if (isMountedRef.current) {
            setIsLoading(false);
          }
        }
      },
    );

    // Cleanup subscription
    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Handle app state changes - restore session when app comes back from background
  // This prevents the logout bug when users close and reopen the app
  useEffect(() => {
    const handleAppStateChange = async (nextAppState: AppStateStatus) => {
      if (nextAppState === "active") {
        logger.log("[Auth] App became active, refreshing session...");
        try {
          // Always restart auto-refresh when app becomes active
          await supabase.auth.startAutoRefresh();

          // Get fresh session with corruption-safe recovery
          const freshSession = await getCurrentSession();

          if (freshSession) {
            // Use refs to get current values (avoid stale closure)
            const currentUser = userRef.current;

            // Only update state if session changed
            if (freshSession.user?.id !== currentUser?.id) {
              setSession(freshSession);
              setUser(freshSession.user);
              if (freshSession.user) {
                const userProfile = await getUserProfile(freshSession.user.id);
                setProfile(userProfile);
              }
            } else {
              // Same user — just update the session token silently
              setSession(freshSession);
            }
          }
          // IMPORTANT: If freshSession is null, do NOT clear user state.
          // getCurrentSession can return null due to transient network errors.
          // The onAuthStateChange listener will handle real sign-out events.
          // Only clear state if we're confident the session is truly gone.
        } catch (error) {
          // Don't log the user out on errors — this could be a network blip
          logger.error(
            "[Auth] Error handling app state change (keeping session):",
            error,
          );
        }
      } else if (nextAppState === "background") {
        // Stop auto refresh when app goes to background to save battery
        await supabase.auth.stopAutoRefresh();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );

    return () => {
      subscription.remove();
    };
  }, []); // Empty deps - use refs for current values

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
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
