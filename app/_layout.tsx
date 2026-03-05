import { getNavigationTheme } from "@/constants/theme.config";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ThemeProvider as NavigationThemeProvider } from "@react-navigation/native";
import { QueryClientProvider } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { InteractionManager, LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";

import ErrorBoundary from "@/components/common/ErrorBoundary";
import LoadingScreen from "@/components/common/LoadingScreen";
import OfflineBanner from "@/components/common/OfflineBanner";
import { LiveOrderBannerProvider } from "@/components/features/owner/LiveOrderBanner";
import OwnerOrderAlertGlobal from "@/components/features/owner/OwnerOrderAlertGlobal";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ToastProvider } from "@/components/ui/Toast";
import { TIMING } from "@/constants/config";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { FavoritesProvider } from "@/contexts/FavoritesContext";
import { MapFocusProvider } from "@/contexts/MapFocusContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { SearchProvider } from "@/contexts/SearchContext";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { queryClient } from "@/lib/queryClient";
import {
  cleanupQueryCachePersistence,
  initializeQueryCachePersistence,
} from "@/lib/queryPersistence";
import {
  captureError,
  initializeErrorTracking,
  wrapWithSentry,
} from "@/services/errorTrackingService";
import { precacheCriticalScreens } from "@/services/launchPrecache";
import {
  cleanupSyncManager,
  initializeSyncManager,
} from "@/services/networkSyncManager";
import { secureGet, secureRemove } from "@/services/secureStorage";
import { supabase } from "@/services/supabase";
import { initializeNetworkStore } from "@/stores/networkStore";
import { useRealtimeStore } from "@/stores/realtimeStore";
import { initializeThemeStore, useThemeStore } from "@/stores/themeStore";
import {
  checkEnvironmentVariables,
  getEnvErrorMessage,
} from "@/utils/envCheck";
import { logger } from "@/utils/logger";
import { secureCompare } from "@/utils/security";

// Suppress known harmless warnings
LogBox.ignoreLogs([
  "Non-serializable values were found in the navigation state",
  "Possible unhandled promise rejection",
  "Unable to activate keep awake",
  "Error: Unable to activate keep awake",
]);

// Keep the native splash screen visible until we explicitly hide it
// after fonts + initial state are loaded — prevents white flash.
SplashScreen.preventAutoHideAsync().catch(() => {
  // Best-effort — some environments (web) don't support this
});

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { session, isLoading } = useAuth();
  const setupGlobalSubscriptions = useRealtimeStore(
    (s) => s.setupGlobalSubscriptions,
  );
  const cleanupRealtime = useRealtimeStore((s) => s.cleanupAll);
  const segments = useSegments();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();

  // State management
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(
    null,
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
        "[Layout] LEFT ONBOARDING - Setting state to true immediately and setting flag",
      );
      // Immediately set to true to prevent race condition
      setOnboardingComplete(true);
      // Set REF flag to let navigation guard know we just completed (refs update immediately)
      justCompletedOnboardingRef.current = true;
      logger.log(
        "[Layout] justCompletedOnboardingRef set to:",
        justCompletedOnboardingRef.current,
      );
      // Verify with AsyncStorage in background
      checkOnboarding();
    }

    previousSegmentRef.current = segments[0];
  }, [segments, onboardingComplete]); // Check when segments change

  // Network monitoring is now handled by NetworkProvider in the root layout

  // Bootstrap global realtime subscriptions once user is authenticated.
  useEffect(() => {
    const userId = session?.user?.id;
    if (userId) {
      setupGlobalSubscriptions(userId);
      return;
    }

    cleanupRealtime();
  }, [session?.user?.id, setupGlobalSubscriptions, cleanupRealtime]);

  // Warm critical user-facing screens in the background at launch.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    const task = InteractionManager.runAfterInteractions(() => {
      void precacheCriticalScreens(userId);
    });

    return () => {
      task.cancel();
    };
  }, [session?.user?.id]);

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
            hashParams || (url.queryParams as Record<string, string>),
          );

          const accessToken = queryParams.get("access_token");
          const refreshToken = queryParams.get("refresh_token");
          const type = queryParams.get("type");

          // SECURITY: CSRF validation using SecureStorage
          const stateParam = queryParams.get("state");
          const storedState = await secureGet("oauth_state");

          // SECURITY: Use secure comparison to prevent timing attacks
          if (
            stateParam &&
            storedState &&
            !secureCompare(stateParam, storedState)
          ) {
            logger.error("[Deep Link] CSRF validation failed");
            showAlert({
              title: "Security Check Failed",
              message:
                "We detected a potential security issue with this login attempt. Please try signing in again from the app.",
              buttons: [{ text: "OK" }],
            });
            await secureRemove("oauth_state");
            return;
          }

          if (storedState) {
            await secureRemove("oauth_state");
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
                  "hasCompletedOnboarding",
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
    const inNotifications = segments[0] === "notifications";
    const inPickupOrders = segments[0] === "pickup-orders";
    const inPickupKiosk = segments[0] === "pickup-kiosk";
    const inPrivacyTerms = segments[0] === "privacy-terms";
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const performNavigation = async (route: any) => {
      logger.log("[Navigation] Navigating to:", route);
      isNavigatingRef.current = true;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      router.replace(route as any);
      // Reset the lock after navigation completes
      // Using TIMING.SESSION_REFRESH_DELAY for navigation state propagation
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, TIMING.SESSION_REFRESH_DELAY);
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
        "[Navigation] Route 1: Onboarding not complete, navigating to onboarding",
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
    if (onboardingComplete && !session && !inAuth && !inPrivacyTerms) {
      logger.log(
        "[Navigation] Route 2: Onboarding complete, no session, navigating to login",
      );
      performNavigation("/(auth)/login");
      return;
    }

    // Route 3: User logged in, onboarding complete -> go to tabs
    // Preferences are handled by modal in for-you tab, not routing
    // Exclude settings, admin, owner, change-password, submit-spot,
    // notifications, and privacy-terms screens
    // Also skip if user is on reset-password screen (password recovery deep link)
    const inResetPassword = inAuth && segments[1] === "reset-password";
    if (
      session &&
      onboardingComplete &&
      !inTabs &&
      !inSettings &&
      !inAdmin &&
      !inOwner &&
      !inChangePassword &&
      !inSubmitSpot &&
      !inNotifications &&
      !inPickupOrders &&
      !inPickupKiosk &&
      !inPrivacyTerms &&
      !inResetPassword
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
    <NavigationThemeProvider value={getNavigationTheme(colorScheme === "dark")}>
      {AlertComponent}
      <OfflineBanner />
      <OwnerOrderAlertGlobal />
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
          name="settings/notification-settings"
          options={{
            presentation: "card",
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="notifications"
          options={{
            presentation: "card",
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="pickup-orders"
          options={{
            presentation: "card",
            animation: "slide_from_right",
          }}
        />
        <Stack.Screen
          name="pickup-kiosk"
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

function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  // Get theme from Zustand store
  const _isDark = useThemeStore((state) => state.isDark);

  // Initialize stores on mount
  useEffect(() => {
    const cleanupTheme = initializeThemeStore();
    const cleanupNetwork = initializeNetworkStore();

    let isCancelled = false;
    let frameId: number | null = null;
    let interactionTask: ReturnType<
      typeof InteractionManager.runAfterInteractions
    > | null = null;

    frameId = requestAnimationFrame(() => {
      interactionTask = InteractionManager.runAfterInteractions(() => {
        void (async () => {
          if (isCancelled) return;

          if (__DEV__) {
            logger.log("=".repeat(80));
            logger.log("APP STARTUP DEFERRED INIT");
            logger.log("=".repeat(80));
          }

          const envCheck = checkEnvironmentVariables();
          if (!envCheck.allPresent) {
            logger.error("CRITICAL: Missing environment variables!");
            logger.error("Missing:", envCheck.missing);
            logger.error("Message:", getEnvErrorMessage(envCheck));

            if (!__DEV__) {
              setTimeout(() => {
                alert(`Configuration Error: ${getEnvErrorMessage(envCheck)}`);
              }, 1000);
            }
          } else if (__DEV__) {
            logger.log("All environment variables present");
          }

          initializeErrorTracking({
            enableSentry: true,
            enableSupabase: true,
          });
          logger.log("✅ Error tracking initialized");

          await initializeQueryCachePersistence();

          if (!isCancelled) {
            initializeSyncManager();
          }

          if (__DEV__) {
            logger.log("=".repeat(80));
          }
        })();
      });
    });

    return () => {
      isCancelled = true;
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
      interactionTask?.cancel();
      cleanupTheme();
      cleanupNetwork();
      cleanupSyncManager();
      cleanupQueryCachePersistence();
    };
  }, []);

  // Global error handler - reports to error tracking service
  useEffect(() => {
    const errorHandler = (error: Error) => {
      logger.error("[Global] Unhandled error:", error);
      // Report to Sentry + Supabase
      captureError(error, "error", {
        component: "GlobalErrorHandler",
        action: "unhandled_error",
      });
    };

    const globalWithErrorUtils = global as typeof globalThis & {
      ErrorUtils?: {
        getGlobalHandler?: () => ((error: Error) => void) | undefined;
        setGlobalHandler?: (handler: (error: Error) => void) => void;
      };
    };

    const previousErrorHandler =
      globalWithErrorUtils.ErrorUtils?.getGlobalHandler?.();

    if (globalWithErrorUtils.ErrorUtils) {
      globalWithErrorUtils.ErrorUtils.setGlobalHandler?.(errorHandler);
    }

    return () => {
      if (previousErrorHandler && globalWithErrorUtils.ErrorUtils) {
        globalWithErrorUtils.ErrorUtils.setGlobalHandler?.(
          previousErrorHandler,
        );
      }
    };
  }, []);

  // Safety timeout: force-hide splash screen after 10 seconds no matter what.
  // Prevents the app from being stuck on the splash screen forever if fonts
  // fail to load, a provider throws, or any other initialization issue occurs.
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        logger.warn(
          "[Layout] Splash screen safety timeout reached (10s) — force hiding",
        );
        await SplashScreen.hideAsync();
      } catch {
        // Already hidden or not preventable — ignore
      }
    }, 10_000);
    return () => clearTimeout(timer);
  }, []);

  // Hide the native splash screen once fonts finish loading.
  // This prevents the white flash between native splash and RN render.
  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded) {
      // Small delay so the first frame has time to render behind the splash
      await SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    // While fonts load the native splash screen stays visible (preventAutoHideAsync)
    return null;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1 }} onLayout={onLayoutRootView}>
          <BottomSheetModalProvider>
            <AuthProvider>
              <NotificationProvider>
                <SearchProvider>
                  <FavoritesProvider>
                    <MapFocusProvider>
                      <ToastProvider>
                        <LiveOrderBannerProvider>
                          <RootLayoutNav />
                        </LiveOrderBannerProvider>
                      </ToastProvider>
                    </MapFocusProvider>
                  </FavoritesProvider>
                </SearchProvider>
              </NotificationProvider>
            </AuthProvider>
          </BottomSheetModalProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// Wrap with Sentry for automatic error capturing (gracefully falls back if Sentry unavailable)
export default wrapWithSentry(RootLayout);
