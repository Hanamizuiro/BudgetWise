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
    handleAuthCallback, handleDeepLink, parseDeepLink, setupDeepLinkListeners, validateCsrfState, type DeepLinkHandlerOptions, type DeepLinkResult
} from './deepLinkHandler';

// Navigation Guard
export {
    checkOnboardingStatus,
    completeOnboarding, detectSegmentTransition, determineNavigation,
    executeNavigation, getRouteChecks, handleSegmentChange, isInRouteGroup, resetOnboarding, type NavigationAction, type NavigationGuardRefs, type NavigationState
} from './navigationGuard';

