/**
 * Navigation Guard
 *
 * Extracts navigation guard logic from _layout.tsx for better maintainability.
 * Handles authentication state-based routing and onboarding flow.
 *
 * Features:
 * - Onboarding flow management
 * - Authentication-based routing
 * - Navigation loop prevention
 * - Segment-based route detection
 */

import { Router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Session } from '@supabase/supabase-js';
import { logger } from '@/utils/logger';
import { TIMING } from '@/constants/config';

// ============================================================================
// Types
// ============================================================================

export interface NavigationState {
  isLoading: boolean;
  isInitializing: boolean;
  onboardingComplete: boolean | null;
  session: Session | null;
  segments: string[];
}

export interface NavigationGuardRefs {
  isNavigating: React.MutableRefObject<boolean>;
  previousSegment: React.MutableRefObject<string | undefined>;
  justCompletedOnboarding: React.MutableRefObject<boolean>;
}

export type NavigationAction = 
  | { type: 'navigate'; route: string }
  | { type: 'none' };

// ============================================================================
// Route Detection Helpers
// ============================================================================

/**
 * Check if current segment matches a specific route group
 */
export function isInRouteGroup(segments: string[], group: string): boolean {
  return segments[0] === group;
}

/**
 * Get all route checks for current segments
 */
export function getRouteChecks(segments: string[]) {
  return {
    inAuth: isInRouteGroup(segments, '(auth)'),
    inOnboarding: isInRouteGroup(segments, '(onboarding)'),
    inTabs: isInRouteGroup(segments, '(tabs)'),
    inSettings: isInRouteGroup(segments, 'settings'),
    inAdmin: isInRouteGroup(segments, 'admin'),
    inOwner: isInRouteGroup(segments, '(owner)'),
    inChangePassword: isInRouteGroup(segments, 'change-password'),
    inSubmitSpot: isInRouteGroup(segments, 'submit-spot'),
  };
}

// ============================================================================
// Onboarding Management
// ============================================================================

const ONBOARDING_KEY = 'hasCompletedOnboarding';

/**
 * Check if user has completed onboarding
 */
export async function checkOnboardingStatus(): Promise<boolean> {
  try {
    const completed = await AsyncStorage.getItem(ONBOARDING_KEY);
    return completed === 'true';
  } catch (error) {
    logger.error('[Navigation] Onboarding check error:', error);
    return false;
  }
}

/**
 * Mark onboarding as complete
 */
export async function completeOnboarding(): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    logger.log('[Navigation] Onboarding marked as complete');
  } catch (error) {
    logger.error('[Navigation] Failed to save onboarding status:', error);
  }
}

/**
 * Reset onboarding status (for testing/admin)
 */
export async function resetOnboarding(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ONBOARDING_KEY);
    logger.log('[Navigation] Onboarding reset');
  } catch (error) {
    logger.error('[Navigation] Failed to reset onboarding:', error);
  }
}

// ============================================================================
// Navigation Guard Logic
// ============================================================================

/**
 * Determine what navigation action to take based on current state
 */
export function determineNavigation(
  state: NavigationState,
  refs: NavigationGuardRefs
): NavigationAction {
  const {
    isLoading,
    isInitializing,
    onboardingComplete,
    session,
    segments,
  } = state;

  // Wait for all checks to complete
  if (isLoading || isInitializing || onboardingComplete === null) {
    logger.log('[Navigation] Waiting for initialization:', {
      isLoading,
      isInitializing,
      onboardingComplete,
    });
    return { type: 'none' };
  }

  // Prevent concurrent navigation actions
  if (refs.isNavigating.current) {
    logger.log('[Navigation] Navigation already in progress, skipping');
    return { type: 'none' };
  }

  const routes = getRouteChecks(segments);

  logger.log('[Navigation] Current state:', {
    onboardingComplete,
    hasSession: !!session,
    currentSegment: segments[0],
    previousSegment: refs.previousSegment.current,
    ...routes,
  });

  // Route 1: Onboarding not complete -> go to onboarding
  // EXCEPTION: If we just completed onboarding, allow navigation to auth
  if (
    !onboardingComplete &&
    !routes.inOnboarding &&
    !refs.justCompletedOnboarding.current
  ) {
    logger.log('[Navigation] Route 1: Navigating to onboarding');
    return { type: 'navigate', route: '/(onboarding)' };
  }

  // Clear the flag after one navigation cycle
  if (refs.justCompletedOnboarding.current && routes.inAuth) {
    logger.log('[Navigation] Clearing justCompletedOnboarding flag');
    refs.justCompletedOnboarding.current = false;
  }

  // Route 2: Onboarding complete but no session -> go to auth
  if (onboardingComplete && !session && !routes.inAuth) {
    logger.log('[Navigation] Route 2: Navigating to login');
    return { type: 'navigate', route: '/(auth)/login' };
  }

  // Route 3: User logged in, onboarding complete -> go to tabs
  // Exclude settings, admin, owner, change-password, and submit-spot screens
  if (
    session &&
    onboardingComplete &&
    !routes.inTabs &&
    !routes.inSettings &&
    !routes.inAdmin &&
    !routes.inOwner &&
    !routes.inChangePassword &&
    !routes.inSubmitSpot
  ) {
    logger.log('[Navigation] Route 3: Navigating to tabs');
    return { type: 'navigate', route: '/(tabs)' };
  }

  logger.log('[Navigation] No navigation needed');
  return { type: 'none' };
}

/**
 * Execute a navigation action
 */
export function executeNavigation(
  action: NavigationAction,
  router: Router,
  refs: NavigationGuardRefs
): void {
  if (action.type !== 'navigate') {
    return;
  }

  logger.log('[Navigation] Navigating to:', action.route);
  refs.isNavigating.current = true;
  router.replace(action.route as any);

  // Reset the lock after navigation completes
  setTimeout(() => {
    refs.isNavigating.current = false;
  }, TIMING.SESSION_REFRESH_DELAY);
}

// ============================================================================
// Segment Transition Detection
// ============================================================================

/**
 * Detect transition from one route group to another
 */
export function detectSegmentTransition(
  currentSegments: string[],
  previousSegment: string | undefined
): {
  leftOnboarding: boolean;
  enteredAuth: boolean;
  enteredTabs: boolean;
} {
  const current = currentSegments[0];

  return {
    leftOnboarding: previousSegment === '(onboarding)' && current !== '(onboarding)',
    enteredAuth: previousSegment !== '(auth)' && current === '(auth)',
    enteredTabs: previousSegment !== '(tabs)' && current === '(tabs)',
  };
}

/**
 * Handle segment change effects
 * Called when navigation segments change
 */
export function handleSegmentChange(
  currentSegments: string[],
  refs: NavigationGuardRefs,
  setOnboardingComplete: (value: boolean) => void,
  recheckOnboarding: () => Promise<void>
): void {
  const current = currentSegments[0];
  const transition = detectSegmentTransition(currentSegments, refs.previousSegment.current);

  logger.log('[Navigation] Segment change:', {
    from: refs.previousSegment.current,
    to: current,
    transition,
  });

  // If we just left onboarding, update state immediately
  if (transition.leftOnboarding) {
    logger.log('[Navigation] LEFT ONBOARDING - Updating state');
    setOnboardingComplete(true);
    refs.justCompletedOnboarding.current = true;
    // Verify with AsyncStorage in background
    recheckOnboarding();
  }

  // Update previous segment ref
  refs.previousSegment.current = current;
}
