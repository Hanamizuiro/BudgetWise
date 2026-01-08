import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import {
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
} from "@react-navigation/native";
import * as Linking from "expo-linking";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";

import ErrorBoundary from "@/components/common/ErrorBoundary";
import LoadingScreen from "@/components/common/LoadingScreen";
import OfflineBanner from "@/components/common/OfflineBanner";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { FavoritesProvider } from "@/contexts/FavoritesContext";
import { MapFocusProvider } from "@/contexts/MapFocusContext";
import { SearchProvider } from "@/contexts/SearchContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { useColorScheme } from "@/hooks/use-color-scheme";
import {
  initializeNetworkMonitoring,
  subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { supabase } from "@/services/supabase";
import {
  checkEnvironmentVariables,
  getEnvErrorMessage,
} from "@/utils/envCheck";
import { logger } from "@/utils/logger";

// Check environment variables on app startup
logger.log("=".repeat(80));
logger.log("🚀 APP STARTING - Environment Check");
logger.log("=".repeat(80));

const envCheck = checkEnvironmentVariables();
if (!envCheck.allPresent) {
  logger.error("❌ CRITICAL: Missing environment variables!");
  logger.error("Missing:", envCheck.missing);
  logger.error("Message:", getEnvErrorMessage(envCheck));

  // Show alert to user in production
  if (!__DEV__) {
    setTimeout(() => {
      alert(`Configuration Error: ${getEnvErrorMessage(envCheck)}`);
    }, 1000);
  }
} else {
  logger.log("✅ All environment variables present");
}

logger.log("=".repeat(80));

// Suppress known harmless warnings
LogBox.ignoreLogs([
  "Non-serializable values were found in the navigation state",
  "Possible unhandled promise rejection",
  "Unable to activate keep awake",
  "Error: Unable to activate keep awake",
]);

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();

  // State management
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(
    null
  );
  const [isInitializing, setIsInitializing] = useState(true);

  // Prevent navigation loops
  const isNavigatingRef = useRef(false);
  const previousSegmentRef = useRef<string | undefined>(undefined);
  const justCompletedOnboardingRef = useRef(false);

  // Check onboarding status once on mount and when segments change from onboarding
  useEffect(() => {
    const checkOnboarding = async () => {
      try {
        const completed = await AsyncStorage.getItem("hasCompletedOnboarding");
        const isComplete = completed === "true";
        logger.log("[Layout] checkOnboarding:", { completed, isComplete });
        setOnboardingComplete(isComplete);
      } catch (error) {
        logger.error("[Onboarding] Check error:", error);
        setOnboardingComplete(false);
      } finally {
        setIsInitializing(false);
      }
    };

    logger.log("[Layout] Onboarding useEffect triggered:", {
      segments: segments[0],
      previousSegment: previousSegmentRef.current,
      onboardingComplete,
    });

    // Initial check on mount
    if (onboardingComplete === null && !previousSegmentRef.current) {
      logger.log("[Layout] Initial onboarding check");
      checkOnboarding();
      previousSegmentRef.current = segments[0];
      return;
    }

    // Re-check when leaving onboarding screen - SYNCHRONOUSLY update state
    const inOnboarding = segments[0] === "(onboarding)";
    const wasInOnboarding = previousSegmentRef.current === "(onboarding)";

    logger.log("[Layout] Checking transition:", {
      inOnboarding,
      wasInOnboarding,
    });

    // If we just left onboarding (previous was onboarding, current is not), re-check
    if (wasInOnboarding && !inOnboarding) {
      logger.log(
        "[Layout] LEFT ONBOARDING - Setting state to true immediately and setting flag"
      );
      // Immediately set to true to prevent race condition
      setOnboardingComplete(true);
      // Set REF flag to let navigation guard know we just completed (refs update immediately)
      justCompletedOnboardingRef.current = true;
      logger.log(
        "[Layout] justCompletedOnboardingRef set to:",
        justCompletedOnboardingRef.current
      );
      // Verify with AsyncStorage in background
      checkOnboarding();
    }

    previousSegmentRef.current = segments[0];
  }, [segments, onboardingComplete]); // Check when segments change

  // Initialize network monitoring and offline support
  useEffect(() => {
    logger.log("[Network] Initializing network monitoring");

    // Initialize network detector
    initializeNetworkMonitoring();

    // Subscribe to network changes
    const unsubscribe = subscribeToNetworkChanges((status) => {
      logger.log("[Network] Status changed:", status);

      // Optional: Could show a subtle notification to user
      // For now, just log the change
      if (status === "offline") {
        logger.log("[Network] App is now in offline mode");
      } else if (status === "online") {
        logger.log("[Network] App is back online, syncing...");
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Check preferences status when user session changes - REMOVED
  // Preferences are now fully handled by the modal in for-you.tsx
  // No need for root-level preferences checking or routing

  // Handle deep links
  useEffect(() => {
    const handleDeepLink = async (event: { url: string }) => {
      logger.log("[Deep Link] Received:", event.url);

      const url = Linking.parse(event.url);

      if (
        url.path === "auth/callback" ||
        url.hostname === "auth" ||
        event.url.includes("#access_token")
      ) {
        try {
          const hashParams = event.url.split("#")[1];
          const queryParams = new URLSearchParams(
            hashParams || (url.queryParams as any)
          );

          const accessToken = queryParams.get("access_token");
          const refreshToken = queryParams.get("refresh_token");
          const type = queryParams.get("type");

          // CSRF validation
          const stateParam = queryParams.get("state");
          const storedState = await AsyncStorage.getItem("oauth_state");

          if (stateParam && storedState && stateParam !== storedState) {
            logger.error("[Deep Link] CSRF validation failed");
            showAlert({
              title: "Security Check Failed",
              message:
                "We detected a potential security issue with this login attempt. Please try signing in again from the app.",
              buttons: [{ text: "OK" }],
            });
            await AsyncStorage.removeItem("oauth_state");
            return;
          }

          if (storedState) {
            await AsyncStorage.removeItem("oauth_state");
          }

          if (accessToken && refreshToken) {
            const { data, error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });

            if (error) {
              logger.error("[Deep Link] Session error:", error);
              showAlert({
                title: "Sign In Failed",
                message:
                  "We couldn't complete your sign in. Please try again or use a different sign-in method.",
                buttons: [{ text: "OK" }],
              });
            } else if (data?.session) {
              logger.log("[Deep Link] Session set successfully");

              if (type === "recovery") {
                router.replace("/(auth)/reset-password");
              } else {
                const completed = await AsyncStorage.getItem(
                  "hasCompletedOnboarding"
                );
                if (completed === "true") {
                  router.replace("/(tabs)");
                }
              }
            }
          }
        } catch (error) {
          logger.error("[Deep Link] Error:", error);
          showAlert({
            title: "Something Went Wrong",
            message:
              "We hit a snag while signing you in. Please try logging in manually from the sign-in screen.",
            buttons: [{ text: "OK" }],
          });
        }
      }
    };

    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    const subscription = Linking.addEventListener("url", handleDeepLink);
    return () => subscription.remove();
  }, [router, showAlert]);

  // Navigation guard - handle routing based on state
  useEffect(() => {
    logger.log("[Navigation Guard] useEffect triggered");

    // Wait for all checks to complete
    if (isLoading || isInitializing || onboardingComplete === null) {
      logger.log("[Navigation] Waiting for initialization:", {
        isLoading,
        isInitializing,
        onboardingComplete,
      });
      return;
    }

    // Prevent concurrent navigation actions
    if (isNavigatingRef.current) {
      logger.log("[Navigation] Navigation already in progress, skipping");
      return;
    }

    const inAuth = segments[0] === "(auth)";
    const inOnboarding = segments[0] === "(onboarding)";
    const inTabs = segments[0] === "(tabs)";
    const inSettings = segments[0] === "settings";
    const inAdmin = segments[0] === "admin";
    const inOwner = segments[0] === "(owner)";
    const inChangePassword = segments[0] === "change-password";
    const inSubmitSpot = segments[0] === "submit-spot";
    // const inPreferences = inTabs && segments[1] === 'SetPreferences'; // No longer used - modal approach

    logger.log("[Navigation] Current state:", {
      onboardingComplete,
      hasSession: !!session,
      currentSegment: segments[0],
      previousSegment: previousSegmentRef.current,
      inAuth,
      inOnboarding,
      inTabs,
    });

    const performNavigation = async (route: any) => {
      logger.log("[Navigation] Navigating to:", route);
      isNavigatingRef.current = true;
      router.replace(route as any);
      // Reset the lock after navigation completes
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 500);
    };

    // Route 1: Onboarding not complete -> go to onboarding
    // EXCEPTION: If we just completed onboarding, allow navigation to auth

    logger.log("[Navigation] Route 1 check:", {
      onboardingComplete,
      inOnboarding,
      justCompletedOnboarding: justCompletedOnboardingRef.current,
      inAuth,
      willRedirect:
        !onboardingComplete &&
        !inOnboarding &&
        !justCompletedOnboardingRef.current,
    });

    if (
      !onboardingComplete &&
      !inOnboarding &&
      !justCompletedOnboardingRef.current
    ) {
      logger.log(
        "[Navigation] Route 1: Onboarding not complete, navigating to onboarding"
      );
      performNavigation("/(onboarding)");
      return;
    }

    // Clear the flag after one navigation cycle
    if (justCompletedOnboardingRef.current && inAuth) {
      logger.log("[Navigation] Clearing justCompletedOnboarding flag");
      justCompletedOnboardingRef.current = false;
    }

    // Route 2: Onboarding complete but no session -> go to auth
    if (onboardingComplete && !session && !inAuth) {
      logger.log(
        "[Navigation] Route 2: Onboarding complete, no session, navigating to login"
      );
      performNavigation("/(auth)/login");
      return;
    }

    // Route 3: User logged in, onboarding complete -> go to tabs
    // Preferences are handled by modal in for-you tab, not routing
    // Exclude settings, admin, owner, change-password, and submit-spot screens
    if (
      session &&
      onboardingComplete &&
      !inTabs &&
      !inSettings &&
      !inAdmin &&
      !inOwner &&
      !inChangePassword &&
      !inSubmitSpot
    ) {
      logger.log("[Navigation] Route 3: User logged in, navigating to tabs");
      performNavigation("/(tabs)");
      return;
    }

    logger.log("[Navigation] No navigation needed, staying on current screen");
  }, [
    isLoading,
    isInitializing,
    onboardingComplete,
    session,
    segments,
    router,
  ]);

  // Show loading screen while initializing
  if (isLoading || isInitializing || onboardingComplete === null) {
    return <LoadingScreen />;
  }

  return (
    <NavigationThemeProvider
      value={colorScheme === "dark" ? DarkTheme : DefaultTheme}
    >
      {AlertComponent}
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "none", // Changed from 'fade' to prevent flash
        }}
      >
        <Stack.Screen
          name="(onboarding)"
          options={{
            gestureEnabled: false,
            animation: "none",
          }}
        />
        <Stack.Screen
          name="(auth)"
          options={{
            headerBackVisible: false,
            gestureEnabled: false,
            animation: "none",
          }}
        />
        <Stack.Screen
          name="(tabs)"
          options={{
            animation: "none",
          }}
        />
        <Stack.Screen
          name="admin"
          options={{
            animation: "none",
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="change-password"
          options={{
            presentation: "card",
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="submit-spot"
          options={{
            presentation: "card",
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="(owner)"
          options={{
            presentation: "card",
            animation: "slide_from_right",
          }}
        />
      </Stack>
      <StatusBar style="auto" />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Global error handler
  useEffect(() => {
    const errorHandler = (error: Error) => {
      logger.error("[Global] Unhandled error:", error);
    };

    const previousErrorHandler = (
      global as any
    ).ErrorUtils?.getGlobalHandler?.();

    if ((global as any).ErrorUtils) {
      (global as any).ErrorUtils.setGlobalHandler?.(errorHandler);
    }

    return () => {
      if (previousErrorHandler && (global as any).ErrorUtils) {
        (global as any).ErrorUtils.setGlobalHandler?.(previousErrorHandler);
      }
    };
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <ThemeProvider>
          <AuthProvider>
            <SearchProvider>
              <FavoritesProvider>
                <MapFocusProvider>
                  <ToastProvider>
                    <RootLayoutNav />
                  </ToastProvider>
                </MapFocusProvider>
              </FavoritesProvider>
            </SearchProvider>
          </AuthProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
