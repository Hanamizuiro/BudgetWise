/**
 * Type-safe routing utilities for Expo Router
 * Eliminates the need for 'as any' casts and provides compile-time route safety
 */

import { router } from 'expo-router';

// Define all valid routes in your app
export type AppRoute = 
  // Root
  | '/'
  
  // Onboarding
  | '/(onboarding)'
  | '/(onboarding)/index'
  
  // Auth
  | '/(auth)'
  | '/(auth)/login'
  | '/(auth)/register'
  | '/(auth)/forgot-password'
  | '/(auth)/reset-password'
  | '/(auth)/callback'
  
  // Tabs
  | '/(tabs)'
  | '/(tabs)/index'
  | '/(tabs)/map'
  | '/(tabs)/for-you'
  | '/(tabs)/favorites'
  | '/(tabs)/profile'
  | '/(tabs)/preferences'
  | '/(tabs)/DiscussionScreen'
  
  // Owner
  | '/(owner)/dashboard'
  
  // Settings & User Actions
  | '/settings'
  | '/change-password'
  | '/submit-spot'
  
  // Admin
  | '/admin'
  | '/admin/index'
  | '/admin/dining-spots'
  | '/admin/menu-management'
  | '/admin/pending-submissions'
  | '/admin/pending-owners'
  | '/admin/all-owners'
  | '/admin/audit-logs';

// Define valid tab routes (for direct tab navigation)
export type TabRoute = 
  | '/(tabs)/index'
  | '/(tabs)/map'
  | '/(tabs)/for-you'
  | '/(tabs)/favorites'
  | '/(tabs)/profile'
  | '/(tabs)/preferences';

/**
 * Define routes with query parameters
 */
export type RouteWithParams = 
  | { pathname: '/(tabs)/preferences'; params: { firstTime: 'true' | 'false' } }
  | { pathname: AppRoute; params?: Record<string, string | number | boolean> };

/**
 * Type-safe push navigation
 * @param route The route to navigate to (can include query params)
 */
export const safePush = (route: AppRoute | RouteWithParams) => {
  if (typeof route === 'string') {
    router.push(route as any);
  } else {
    router.push(route as any);
  }
};

/**
 * Type-safe replace navigation
 * @param route The route to replace with (can include query params)
 */
export const safeReplace = (route: AppRoute | RouteWithParams) => {
  if (typeof route === 'string') {
    router.replace(route as any);
  } else {
    router.replace(route as any);
  }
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

/**
 * Navigate to preferences screen
 * @param isFirstTime Whether this is the first-time setup
 */
export const navigateToPreferences = (isFirstTime: boolean = false) => {
  if (isFirstTime) {
    router.push({
      pathname: '/(tabs)/preferences',
      params: { firstTime: 'true' }
    } as any);
  } else {
    router.push('/(tabs)/preferences' as any);
  }
};

/**
 * Navigate to For You screen (recommendations)
 */
export const navigateToForYou = () => {
  router.replace('/(tabs)/for-you' as any);
};

export default {
  push: safePush,
  replace: safeReplace,
  back: safeBack,
  dismiss: safeDismiss,
  canGoBack,
  navigateToTab,
  navigateToPreferences,
  navigateToForYou,
};
