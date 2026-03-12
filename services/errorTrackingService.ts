/**
 * Error Tracking Service
 *
 * Hybrid error tracking solution using:
 * 1. Sentry (free tier: 5,000 errors/month) - for crash reporting & performance
 * 2. Supabase (free unlimited) - for custom error logging & analytics
 *
 * Benefits:
 * - Free crash reporting with Sentry's free tier
 * - Unlimited custom error storage in your own Supabase database
 * - Full control over error data retention and analysis
 * - Works offline with queue-based sync
 *
 * Industry Standard: Similar to enterprise error tracking patterns
 */

import Constants from "expo-constants";
import * as Device from "expo-device";
import React from "react";
import { Platform } from "react-native";
import { Json } from "@/types/database";

import { storage } from "./mmkvStorage";
import { supabase } from "./supabase";

// Sentry interface type for when module is available
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SentryModule = any;

// Conditionally import Sentry - it may not be available in Expo Go
let Sentry: SentryModule = null;
let isSentryAvailable = false;
let sentryLoadAttempted = false;

// Use a function to defer the require until it's actually called
const loadSentry = (): boolean => {
  // Already loaded successfully
  if (isSentryAvailable && Sentry !== null) return true;

  // Already tried and failed
  if (sentryLoadAttempted) return false;

  // First attempt to load
  sentryLoadAttempted = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Sentry = require("@sentry/react-native");
    isSentryAvailable = true;
    return true;
  } catch (_error) {
    console.warn(
      "[ErrorTracking] Sentry native module not available. Error tracking will use Supabase only.",
    );
    isSentryAvailable = false;
    return false;
  }
};

// ============================================================================
// Types
// ============================================================================

/**
 * Error severity levels following Sentry conventions
 */
export type ErrorSeverity = "fatal" | "error" | "warning" | "info" | "debug";

/**
 * Error context for additional debugging information
 */
export interface ErrorContext {
  /** Component or module where error occurred */
  component?: string;
  /** User action that triggered the error */
  action?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** User ID if available */
  userId?: string;
  /** Screen/route where error occurred */
  screen?: string;
  /** Custom tags for filtering */
  tags?: Record<string, string>;
}

/**
 * Error log entry for Supabase storage
 */
interface ErrorLogEntry {
  id?: string;
  error_message: string;
  error_stack?: string;
  error_name: string;
  severity: ErrorSeverity;
  component?: string;
  action?: string;
  screen?: string;
  user_id?: string;
  device_info: Json;
  app_version: string;
  metadata?: Json;
  created_at?: string;
  synced_to_sentry: boolean;
}

const toJson = (value: unknown): Json => value as Json;

/**
 * Device information for error context
 */
interface DeviceInfo {
  platform: string;
  osVersion: string | null;
  deviceName: string | null;
  deviceModel: string | null;
  isDevice: boolean;
  brand: string | null;
}

// ============================================================================
// Configuration
// ============================================================================

const SENTRY_DSN =
  Constants.expoConfig?.extra?.EXPO_PUBLIC_SENTRY_DSN ||
  Constants.expoConfig?.extra?.SENTRY_DSN ||
  "";
const APP_VERSION = Constants.expoConfig?.version || "1.0.0";
const IS_DEV = __DEV__;

// MMKV keys for offline queue
const ERROR_QUEUE_KEY = "error_tracking_queue";
const MAX_QUEUE_SIZE = 100;

// ============================================================================
// Device Info Helper
// ============================================================================

/**
 * Get device information for error context
 */
const getDeviceInfo = (): DeviceInfo => ({
  platform: Platform.OS,
  osVersion: Platform.Version?.toString() || null,
  deviceName: Device.deviceName,
  deviceModel: Device.modelName,
  isDevice: Device.isDevice,
  brand: Device.brand,
});

// ============================================================================
// Initialization
// ============================================================================

let isInitialized = false;

/**
 * Initialize error tracking services
 * Call this early in app startup (in _layout.tsx)
 *
 * @param options - Configuration options
 */
export const initializeErrorTracking = (options?: {
  enableSentry?: boolean;
  enableSupabase?: boolean;
  userId?: string;
}) => {
  const { enableSentry = true, enableSupabase = true } = options || {};

  if (isInitialized) {
    console.warn("[ErrorTracking] Already initialized");
    return;
  }

  // Try to load Sentry (may not be available in Expo Go)
  const sentryLoaded = enableSentry && SENTRY_DSN ? loadSentry() : false;

  // Initialize Sentry (free tier: 5,000 errors/month)
  if (sentryLoaded && Sentry) {
    try {
      // Build integrations array safely - some may not be available on all Android versions
      const integrations = [];

      // Add performance tracing integration
      try {
        if (typeof Sentry.reactNativeTracingIntegration === "function") {
          integrations.push(Sentry.reactNativeTracingIntegration());
        }
      } catch (e) {
        console.warn(
          "[ErrorTracking] Failed to add performance tracing integration:",
          e,
        );
      }

      // Add mobile replay integration (session replay)
      try {
        if (typeof Sentry.mobileReplayIntegration === "function") {
          integrations.push(
            Sentry.mobileReplayIntegration({
              // Mask all text and images for privacy
              maskAllText: true,
              maskAllImages: true,
              maskAllVectors: true,
            }),
          );
        }
      } catch (e) {
        console.warn(
          "[ErrorTracking] Failed to add mobile replay integration:",
          e,
        );
      }

      // Add feedback integration
      try {
        if (typeof Sentry.feedbackIntegration === "function") {
          integrations.push(
            Sentry.feedbackIntegration({
              // Allow users to submit feedback after errors
              colorScheme: "system",
            }),
          );
        }
      } catch (e) {
        console.warn("[ErrorTracking] Failed to add feedback integration:", e);
      }

      Sentry.init({
        dsn: SENTRY_DSN,
        // Performance monitoring (free tier includes some transactions)
        tracesSampleRate: IS_DEV ? 1.0 : 0.1, // 10% in production
        // Enable in all environments for better debugging
        enabled: true,
        // Environment - use EAS build profile or fallback to dev/prod
        environment:
          Constants.expoConfig?.extra?.EAS_BUILD_PROFILE ||
          (IS_DEV ? "development" : "production"),
        // Release version
        release: `budgetwise@${APP_VERSION}`,
        // Automatically capture breadcrumbs
        enableAutoPerformanceTracing: true,
        // Attach stacktrace to messages
        attachStacktrace: true,
        // Enable structured logging
        enableLogs: true,
        // Session Replay - capture 10% of sessions, 100% on errors
        replaysSessionSampleRate: IS_DEV ? 0 : 0.1,
        replaysOnErrorSampleRate: 1.0,
        // Privacy: Don't send PII by default
        sendDefaultPii: false,
        // Before send hook for data sanitization
        beforeSend: (event: {
          user?: { email?: string; ip_address?: string };
          breadcrumbs?: { data?: Record<string, unknown> }[];
        }) => {
          // Remove sensitive data
          if (event.user) {
            delete event.user.email;
            delete event.user.ip_address;
          }
          // Redact any potential sensitive strings in breadcrumbs
          if (event.breadcrumbs) {
            event.breadcrumbs = event.breadcrumbs.map(
              (crumb: { data?: Record<string, unknown> }) => {
                if (crumb.data) {
                  // Remove potential tokens/passwords from breadcrumb data
                  const sensitiveKeys = [
                    "password",
                    "token",
                    "secret",
                    "key",
                    "authorization",
                  ];
                  for (const key of sensitiveKeys) {
                    if (crumb.data[key]) {
                      crumb.data[key] = "[REDACTED]";
                    }
                  }
                }
                return crumb;
              },
            );
          }
          return event;
        },
        // Integrations - add only those that are successfully initialized
        integrations: integrations.length > 0 ? integrations : undefined,
      });

      console.info(
        `[ErrorTracking] Sentry initialized with ${integrations.length} integrations`,
      );
    } catch (error) {
      console.error("[ErrorTracking] Sentry initialization failed:", error);
      // Continue with app even if Sentry fails - not critical
      isSentryAvailable = false;
    }
  } else if (!SENTRY_DSN) {
    console.info(
      "[ErrorTracking] No Sentry DSN configured, using Supabase only",
    );
  }

  // Process any queued errors from offline mode
  if (enableSupabase) {
    processErrorQueue();
  }

  isInitialized = true;
};

/**
 * Set user context for error tracking
 */
export const setUserContext = (userId: string | null, _email?: string) => {
  // Ensure Sentry is loaded
  if (!loadSentry()) return;

  if (userId) {
    Sentry.setUser({
      id: userId,
      // Don't send email to Sentry for privacy
    });
  } else {
    Sentry.setUser(null);
  }
};

/**
 * Clear user context on logout
 */
export const clearUserContext = () => {
  if (!loadSentry()) return;
  Sentry.setUser(null);
};

// ============================================================================
// Error Capture
// ============================================================================

/**
 * Capture and report an error
 *
 * @param error - Error object or message
 * @param severity - Error severity level
 * @param context - Additional context
 */
export const captureError = async (
  error: Error | string,
  severity: ErrorSeverity = "error",
  context?: ErrorContext,
): Promise<void> => {
  const errorObj = typeof error === "string" ? new Error(error) : error;

  // Skip in development unless explicitly needed
  if (IS_DEV && severity !== "fatal") {
    console.error(`[DEV Error] ${severity}:`, errorObj.message, context);
    return;
  }

  // Report to Sentry (if configured)
  const sentryEventId = reportToSentry(errorObj, severity, context);

  // Store in Supabase (free unlimited storage)
  await storeErrorInSupabase(errorObj, severity, context, !!sentryEventId);
};

/**
 * Capture a fatal error (crashes)
 */
export const captureFatalError = async (
  error: Error,
  context?: ErrorContext,
): Promise<void> => {
  await captureError(error, "fatal", context);
};

/**
 * Capture a warning
 */
export const captureWarning = async (
  message: string,
  context?: ErrorContext,
): Promise<void> => {
  await captureError(new Error(message), "warning", context);
};

/**
 * Capture an info message
 */
export const captureMessage = async (
  message: string,
  context?: ErrorContext,
): Promise<void> => {
  if (!IS_DEV && loadSentry()) {
    Sentry.captureMessage(message, {
      level: "info",
      tags: context?.tags,
      extra: context?.metadata,
    });
  }
};

// ============================================================================
// Breadcrumbs (User Journey Tracking)
// ============================================================================

// Type alias for Sentry severity level (used even when Sentry is not available)
type SentrySeverityLevel =
  | "fatal"
  | "error"
  | "warning"
  | "info"
  | "debug"
  | "log";

/**
 * Add a breadcrumb for user journey tracking
 * Helps understand what user did before an error occurred
 */
export const addBreadcrumb = (
  category: string,
  message: string,
  data?: Record<string, unknown>,
  level: SentrySeverityLevel = "info",
) => {
  if (!loadSentry()) return;

  Sentry.addBreadcrumb({
    category,
    message,
    data,
    level,
    timestamp: Date.now() / 1000,
  });
};

/**
 * Track navigation breadcrumb
 */
export const trackNavigation = (
  from: string,
  to: string,
  params?: Record<string, unknown>,
) => {
  addBreadcrumb("navigation", `${from} → ${to}`, {
    from,
    to,
    ...params,
  });
};

/**
 * Track user action breadcrumb
 */
export const trackUserAction = (
  action: string,
  target?: string,
  data?: Record<string, unknown>,
) => {
  addBreadcrumb("user", `${action}${target ? `: ${target}` : ""}`, data);
};

/**
 * Track API request breadcrumb
 */
export const trackApiRequest = (
  method: string,
  url: string,
  statusCode?: number,
  duration?: number,
) => {
  addBreadcrumb(
    "http",
    `${method} ${url}`,
    {
      method,
      url: sanitizeUrl(url),
      statusCode,
      duration,
    },
    statusCode && statusCode >= 400 ? "error" : "info",
  );
};

// ============================================================================
// Performance Monitoring
// ============================================================================

/**
 * Start a performance transaction
 * Returns a function to finish the transaction
 */
export const startTransaction = (
  name: string,
  operation: string,
): (() => void) => {
  if (IS_DEV) {
    const start = performance.now();
    return () => {
      const duration = performance.now() - start;
      console.debug(`[Performance] ${name}: ${duration.toFixed(2)}ms`);
    };
  }

  // For production, use Sentry's span API (if available)
  if (!loadSentry()) {
    return () => {};
  }

  const span = Sentry.startInactiveSpan({
    name,
    op: operation,
  });

  return () => {
    span?.end();
  };
};

/**
 * Wrap an async function with performance monitoring
 */
export const withPerformanceTracking = async <T>(
  name: string,
  operation: string,
  fn: () => Promise<T>,
): Promise<T> => {
  const finish = startTransaction(name, operation);
  try {
    return await fn();
  } finally {
    finish();
  }
};

// ============================================================================
// Supabase Error Storage (Free Unlimited)
// ============================================================================

/**
 * Store error in Supabase for custom analytics
 * Uses queue for offline support
 */
const storeErrorInSupabase = async (
  error: Error,
  severity: ErrorSeverity,
  context?: ErrorContext,
  syncedToSentry: boolean = false,
): Promise<void> => {
  const entry: ErrorLogEntry = {
    error_message: error.message,
    error_stack: error.stack,
    error_name: error.name,
    severity,
    component: context?.component,
    action: context?.action,
    screen: context?.screen,
    user_id: context?.userId,
    device_info: toJson(getDeviceInfo()),
    app_version: APP_VERSION,
    metadata: context?.metadata ? toJson(context.metadata) : undefined,
    synced_to_sentry: syncedToSentry,
  };

  try {
    const { error: dbError } = await supabase.from("error_logs").insert(entry);

    if (dbError) {
      // Queue for later if offline
      queueError(entry);
    }
  } catch {
    // Queue for later if network error
    queueError(entry);
  }
};

/**
 * Queue error for offline sync
 */
const queueError = (entry: ErrorLogEntry): void => {
  try {
    const queueJson = storage.getString(ERROR_QUEUE_KEY);
    const queue: ErrorLogEntry[] = queueJson ? JSON.parse(queueJson) : [];

    // Limit queue size to prevent memory issues
    if (queue.length >= MAX_QUEUE_SIZE) {
      queue.shift(); // Remove oldest
    }

    queue.push(entry);
    storage.set(ERROR_QUEUE_KEY, JSON.stringify(queue));
  } catch (e) {
    console.error("[ErrorTracking] Failed to queue error:", e);
  }
};

/**
 * Process queued errors when back online
 */
export const processErrorQueue = async (): Promise<void> => {
  try {
    const queueJson = storage.getString(ERROR_QUEUE_KEY);
    if (!queueJson) return;

    const queue: ErrorLogEntry[] = JSON.parse(queueJson);
    if (queue.length === 0) return;

    console.info(`[ErrorTracking] Processing ${queue.length} queued errors`);

    const { error } = await supabase.from("error_logs").insert(queue);

    if (!error) {
      // Clear queue on success
      storage.remove(ERROR_QUEUE_KEY);
      console.info("[ErrorTracking] Queue processed successfully");
    }
  } catch (e) {
    console.error("[ErrorTracking] Failed to process error queue:", e);
  }
};

// ============================================================================
// Sentry Reporting
// ============================================================================

/**
 * Report error to Sentry
 * Returns event ID if successful
 */
const reportToSentry = (
  error: Error,
  severity: ErrorSeverity,
  context?: ErrorContext,
): string | null => {
  if (IS_DEV || !SENTRY_DSN || !loadSentry()) return null;

  try {
    const eventId = Sentry.captureException(error, {
      level: mapSeverityToSentryLevel(severity),
      tags: {
        component: context?.component,
        action: context?.action,
        screen: context?.screen,
        ...context?.tags,
      },
      extra: {
        ...context?.metadata,
        deviceInfo: getDeviceInfo(),
        appVersion: APP_VERSION,
      },
    });

    return eventId;
  } catch (e) {
    console.error("[ErrorTracking] Sentry report failed:", e);
    return null;
  }
};

/**
 * Map our severity to Sentry's severity level
 */
const mapSeverityToSentryLevel = (
  severity: ErrorSeverity,
): SentrySeverityLevel => {
  const mapping: Record<ErrorSeverity, SentrySeverityLevel> = {
    fatal: "fatal",
    error: "error",
    warning: "warning",
    info: "info",
    debug: "debug",
  };
  return mapping[severity];
};

// ============================================================================
// Helpers
// ============================================================================

/**
 * Sanitize URL to remove sensitive query params
 */
const sanitizeUrl = (url: string): string => {
  try {
    const parsed = new URL(url);
    // Remove sensitive params
    ["token", "key", "secret", "password", "auth"].forEach((param) => {
      if (parsed.searchParams.has(param)) {
        parsed.searchParams.set(param, "[REDACTED]");
      }
    });
    return parsed.toString();
  } catch {
    return url;
  }
};

// ============================================================================
// React Error Boundary Integration
// ============================================================================

/**
 * Error handler for React Error Boundaries
 * Use this in your ErrorBoundary component
 */
export const handleBoundaryError = (
  error: Error,
  errorInfo: React.ErrorInfo,
): void => {
  captureError(error, "fatal", {
    component: "ErrorBoundary",
    metadata: {
      componentStack: errorInfo.componentStack || "unknown",
    },
  });
};

/**
 * Wrap your root component with Sentry for automatic error capturing
 * Usage: export default wrapWithSentry(App);
 */
export const wrapWithSentry = <P extends Record<string, unknown>>(
  component: React.ComponentType<P>,
): React.ComponentType<P> => {
  if (loadSentry()) {
    return Sentry.wrap(component);
  }
  return component;
};

/**
 * Create a Sentry feedback widget button
 * Shows a feedback form when clicked
 */
export const showFeedbackDialog = () => {
  if (!loadSentry()) {
    console.warn(
      "[ErrorTracking] Sentry not available, cannot show feedback dialog",
    );
    return;
  }
  Sentry.showFeedbackWidget();
};

// ============================================================================
// Exports
// ============================================================================

export const errorTracking = {
  initialize: initializeErrorTracking,
  setUser: setUserContext,
  clearUser: clearUserContext,
  captureError,
  captureFatalError,
  captureWarning,
  captureMessage,
  addBreadcrumb,
  trackNavigation,
  trackUserAction,
  trackApiRequest,
  startTransaction,
  withPerformanceTracking,
  handleBoundaryError,
  wrapWithSentry,

  processQueue: processErrorQueue,
};

// Test utility to reset internal state (only use in tests)
export const __resetForTesting = () => {
  isInitialized = false;
  sentryLoadAttempted = false;
  isSentryAvailable = false;
  Sentry = null;
};

export default errorTracking;
