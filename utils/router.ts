/**
 * Type-safe routing utilities for Expo Router
 * Eliminates the need for 'as any' casts and provides compile-time route safety
 *
 * @module utils/router
 */

import { router, type Href } from "expo-router";

// ============================================================================
// Route Type Definitions
// ============================================================================

/**
 * All valid static routes in the app.
 * Add new routes here when creating new screens.
 */
export type AppRoute =
  // Root
  | "/"

  // Onboarding
  | "/(onboarding)"
  | "/(onboarding)/index"

  // Auth
  | "/(auth)"
  | "/(auth)/login"
  | "/(auth)/register"
  | "/(auth)/forgot-password"
  | "/(auth)/reset-password"
  | "/(auth)/callback"

  // Tabs
  | "/(tabs)"
  | "/(tabs)/index"
  | "/(tabs)/map"
  | "/(tabs)/for-you"
  | "/(tabs)/favorites"
  | "/(tabs)/profile"
  | "/(tabs)/preferences"
  | "/(tabs)/DiscussionScreen"

  // Owner
  | "/(owner)"
  | "/(owner)/dashboard"
  | "/(owner)/edit-restaurant"
  | "/(owner)/pickup-orders"
  | "/(owner)/sales-logger"
  | "/(owner)/sales-history"
  | "/(owner)/visit-feedback"
  | "/(owner)/join-team"
  | "/(owner)/manage-collaborators"
  | "/(owner)/menu-management"

  // Settings & User Actions
  | "/settings"
  | "/settings/notification-settings"
  | "/change-password"
  | "/submit-spot"

  // Admin
  | "/admin"
  | "/admin/index"
  | "/admin/dining-spots"
  | "/admin/menu-management"
  | "/admin/pending-submissions"
  | "/admin/pending-owners"
  | "/admin/all-owners"
  | "/admin/audit-logs"
  | "/admin/manage-admins"
  | "/admin/platform-analytics"
  | "/admin/campus-services"
  | "/admin/reports"
  | "/admin/review-moderation"
  | "/admin/support-messages"
  | "/admin/offline-queue";

// Define valid tab routes (for direct tab navigation)
export type TabRoute =
  | "/(tabs)/index"
  | "/(tabs)/map"
  | "/(tabs)/for-you"
  | "/(tabs)/favorites"
  | "/(tabs)/profile"
  | "/(tabs)/preferences";

/**
 * Routes that accept query parameters
 */
export type RoutesWithParams = {
  "/(tabs)/preferences": { firstTime?: "true" | "false" };
  "/admin/menu-management": { ownerOnly?: "true" };
  "/(owner)/edit-restaurant": { restaurantId?: string };
  "/(owner)/pickup-orders": { restaurantId?: string; adminMode?: "true" };
  "/(owner)/sales-logger": { restaurantId?: string; adminMode?: "true" };
  "/(owner)/sales-history": { restaurantId?: string; adminMode?: "true" };
  "/(owner)/visit-feedback": { restaurantId?: string; adminMode?: "true" };
  "/(owner)/dashboard": { adminMode?: "true" };
};

/**
 * Define routes with query parameters
 */
export type RouteWithParams<
  T extends keyof RoutesWithParams = keyof RoutesWithParams,
> =
  | { pathname: T; params: RoutesWithParams[T] }
  | {
      pathname: Exclude<AppRoute, keyof RoutesWithParams>;
      params?: Record<string, string>;
    };

/**
 * Helper type to convert our route types to expo-router's Href
 */
type TypedHref = AppRoute | RouteWithParams;

/**
 * Safely cast route to Href while maintaining type safety
 * This is necessary because expo-router's types are more permissive
 */
const toHref = (route: TypedHref): Href => {
  // Type assertion is safe here because our AppRoute type is a subset of valid expo-router routes
  return route as unknown as Href;
};

// ============================================================================
// Navigation Functions
// ============================================================================

/**
 * Type-safe push navigation
 * @param route The route to navigate to (can include query params)
 */
export const safePush = (route: TypedHref): void => {
  router.push(toHref(route));
};

/**
 * Type-safe replace navigation
 * @param route The route to replace with (can include query params)
 */
export const safeReplace = (route: TypedHref): void => {
  router.replace(toHref(route));
};

/**
 * Navigate back with optional fallback
 * @param fallback Fallback route if back navigation is not possible
 */
export const safeBack = (fallback?: AppRoute): void => {
  if (router.canGoBack()) {
    router.back();
  } else if (fallback) {
    router.replace(toHref(fallback));
  }
};

/**
 * Type-safe dismiss (for modals)
 * @param count Number of screens to dismiss
 */
export const safeDismiss = (count?: number): void => {
  router.dismiss(count);
};

/**
 * Check if a route can be navigated back from
 */
export const canGoBack = (): boolean => {
  return router.canGoBack();
};

/**
 * Navigate to a tab route with type safety
 * @param route The tab route to navigate to
 */
export const navigateToTab = (route: TabRoute): void => {
  router.push(toHref(route));
};

/**
 * Navigate to preferences screen
 * @param isFirstTime Whether this is the first-time setup
 */
export const navigateToPreferences = (isFirstTime: boolean = false): void => {
  if (isFirstTime) {
    router.push(
      toHref({
        pathname: "/(tabs)/preferences",
        params: { firstTime: "true" },
      }),
    );
  } else {
    router.push(toHref("/(tabs)/preferences"));
  }
};

/**
 * Navigate to For You screen (recommendations)
 */
export const navigateToForYou = (): void => {
  router.replace(toHref("/(tabs)/for-you"));
};

/**
 * Navigate to owner dashboard
 */
export const navigateToOwnerDashboard = (): void => {
  router.replace(toHref("/(owner)/dashboard"));
};

/**
 * Navigate to edit restaurant with restaurantId
 * @param restaurantId The restaurant ID to edit
 */
export const navigateToEditRestaurant = (restaurantId: string): void => {
  router.push(
    toHref({
      pathname: "/(owner)/edit-restaurant",
      params: { restaurantId },
    }),
  );
};

// ============================================================================
// Default Export
// ============================================================================

export default {
  push: safePush,
  replace: safeReplace,
  back: safeBack,
  dismiss: safeDismiss,
  canGoBack,
  navigateToTab,
  navigateToPreferences,
  navigateToForYou,
  navigateToOwnerDashboard,
  navigateToEditRestaurant,
} as const;
