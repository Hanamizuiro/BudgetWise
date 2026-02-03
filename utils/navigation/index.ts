/**
 * Navigation Utilities
 *
 * Re-exports navigation modules for convenient importing:
 *
 * @example
 * import { handleDeepLink, setupDeepLinkListeners, determineNavigation } from '@/utils/navigation';
 */

// Deep Link Handling
export {
  handleDeepLink,
  setupDeepLinkListeners,
  parseDeepLink,
  validateCsrfState,
  handleAuthCallback,
  type DeepLinkResult,
  type DeepLinkHandlerOptions,
} from './deepLinkHandler';

// Navigation Guard
export {
  determineNavigation,
  executeNavigation,
  handleSegmentChange,
  detectSegmentTransition,
  checkOnboardingStatus,
  completeOnboarding,
  resetOnboarding,
  getRouteChecks,
  isInRouteGroup,
  type NavigationState,
  type NavigationGuardRefs,
  type NavigationAction,
} from './navigationGuard';
