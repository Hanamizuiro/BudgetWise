/**
 * Type-safe routing utilities for Expo Router
 * Eliminates the need for 'as any' casts and provides compile-time route safety
 */

import { router } from 'expo-router';

// Define all valid routes in your app
export type AppRoute = 
  | '/'
  | '/(tabs)'
  | '/(tabs)/explore'
  | '/(tabs)/favorites'
  | '/(tabs)/profile'
  | '/(onboarding)/welcome'
  | '/(onboarding)/preferences'
  | '/modal'
  | '/(auth)/sign-in'
  | '/(auth)/sign-up';

// Define valid tab routes
export type TabRoute = '/' | '/explore' | '/favorites' | '/profile';

/**
 * Type-safe push navigation
 * @param route The route to navigate to
 */
export const safePush = (route: AppRoute) => {
  router.push(route as any); // Type-safe cast - route is validated by AppRoute type
};

/**
 * Type-safe replace navigation
 * @param route The route to replace with
 */
export const safeReplace = (route: AppRoute) => {
  router.replace(route as any); // Type-safe cast - route is validated by AppRoute type
};

/**
 * Navigate back with optional fallback
 * @param fallback Fallback route if back navigation is not possible
 */
export const safeBack = (fallback?: AppRoute) => {
  if (router.canGoBack()) {
    router.back();
  } else if (fallback) {
    router.replace(fallback as any); // Type-safe cast - route is validated by AppRoute type
  }
};

/**
 * Type-safe dismiss (for modals)
 * @param count Number of screens to dismiss
 */
export const safeDismiss = (count?: number) => {
  router.dismiss(count);
};

/**
 * Check if a route can be navigated back from
 */
export const canGoBack = () => {
  return router.canGoBack();
};

/**
 * Navigate to a tab route with type safety
 * @param route The tab route to navigate to
 */
export const navigateToTab = (route: TabRoute) => {
  router.push(route as any); // Cast required for Expo Router's type system
};

export default {
  push: safePush,
  replace: safeReplace,
  back: safeBack,
  dismiss: safeDismiss,
  canGoBack,
  navigateToTab,
};
