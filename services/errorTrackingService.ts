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

import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import React from "react";
import { Platform } from "react-native";

import { ERROR_TRACKING } from "@/constants/config";
import { supabase } from "./supabase";
import storage from "./mmkvStorage";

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
  device_info: DeviceInfo;
  app_version: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  synced_to_sentry: boolean;
}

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

const SENTRY_DSN = Constants.expoConfig?.extra?.SENTRY_DSN || "";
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
  const {
    enableSentry = true,
    enableSupabase = true,
  } = options || {};

  if (isInitialized) {
    console.warn("[ErrorTracking] Already initialized");
    return;
  }

  // Initialize Sentry (free tier: 5,000 errors/month)
  if (enableSentry && SENTRY_DSN && !IS_DEV) {
    try {
      Sentry.init({
        dsn: SENTRY_DSN,
        // Performance monitoring (free tier includes some transactions)
        tracesSampleRate: IS_DEV ? 1.0 : 0.1, // 10% in production
        // Only send errors in production
        enabled: !IS_DEV,
        // Environment
        environment: IS_DEV ? "development" : "production",
        // Release version
        release: `budgetwise@${APP_VERSION}`,
        // Automatically capture breadcrumbs
        enableAutoPerformanceTracing: true,
        // Attach stacktrace to messages
        attachStacktrace: true,
        // Before send hook for data sanitization
        beforeSend: (event) => {
          // Remove sensitive data
          if (event.user) {
            delete event.user.email;
            delete event.user.ip_address;
          }
          return event;
        },
        // Integrations
        integrations: [
          Sentry.reactNativeTracingIntegration(),
        ],
      });

      console.log("[ErrorTracking] Sentry initialized");
    } catch (error) {
      console.error("[ErrorTracking] Sentry initialization failed:", error);
    }
  } else if (IS_DEV) {
    console.log("[ErrorTracking] Sentry disabled in development");
  } else if (!SENTRY_DSN) {
    console.log("[ErrorTracking] No Sentry DSN configured, using Supabase only");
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
export const setUserContext = (userId: string | null, email?: string) => {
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
  context?: ErrorContext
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
  context?: ErrorContext
): Promise<void> => {
  await captureError(error, "fatal", context);
};

/**
 * Capture a warning
 */
export const captureWarning = async (
  message: string,
  context?: ErrorContext
): Promise<void> => {
  await captureError(new Error(message), "warning", context);
};

/**
 * Capture an info message
 */
export const captureMessage = async (
  message: string,
  context?: ErrorContext
): Promise<void> => {
  if (!IS_DEV) {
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

/**
 * Add a breadcrumb for user journey tracking
 * Helps understand what user did before an error occurred
 */
export const addBreadcrumb = (
  category: string,
  message: string,
  data?: Record<string, unknown>,
  level: Sentry.SeverityLevel = "info"
) => {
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
  params?: Record<string, unknown>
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
  data?: Record<string, unknown>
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
  duration?: number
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
    statusCode && statusCode >= 400 ? "error" : "info"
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
  operation: string
): (() => void) => {
  if (IS_DEV) {
    const start = performance.now();
    return () => {
      const duration = performance.now() - start;
      console.log(`[Performance] ${name}: ${duration.toFixed(2)}ms`);
    };
  }

  // For production, use Sentry's span API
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
  fn: () => Promise<T>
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
  syncedToSentry: boolean = false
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
    device_info: getDeviceInfo(),
    app_version: APP_VERSION,
    metadata: context?.metadata,
    synced_to_sentry: syncedToSentry,
  };

  try {
    const { error: dbError } = await supabase
      .from("error_logs")
      .insert(entry);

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

    console.log(`[ErrorTracking] Processing ${queue.length} queued errors`);

    const { error } = await supabase
      .from("error_logs")
      .insert(queue);

    if (!error) {
      // Clear queue on success
      storage.remove(ERROR_QUEUE_KEY);
      console.log("[ErrorTracking] Queue processed successfully");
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
  context?: ErrorContext
): string | null => {
  if (IS_DEV || !SENTRY_DSN) return null;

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
  severity: ErrorSeverity
): Sentry.SeverityLevel => {
  const mapping: Record<ErrorSeverity, Sentry.SeverityLevel> = {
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
  errorInfo: React.ErrorInfo
): void => {
  captureError(error, "fatal", {
    component: "ErrorBoundary",
    metadata: {
      componentStack: errorInfo.componentStack || "unknown",
    },
  });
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
  processQueue: processErrorQueue,
};

export default errorTracking;
