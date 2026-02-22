/**
 * Enhanced Logger Utility
 *
 * Features:
 * - Log levels with filtering
 * - Structured logging with context
 * - Timestamp and caller info in development
 * - Production-safe (only errors logged)
 * - Performance timing helpers
 *
 * Industry Standard: Similar to winston/pino patterns
 */

const isDevelopment = __DEV__;

// ============================================================================
// Types
// ============================================================================

type LogLevel = "debug" | "log" | "info" | "warn" | "error";
type LoggerArgs = unknown[];

interface LogContext {
  [key: string]: unknown;
}

interface PerformanceMarker {
  name: string;
  startTime: number;
}

// ============================================================================
// Sensitive Data Protection
// ============================================================================

/**
 * Keys that should be redacted in logs
 */
const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'access_token',
  'refresh_token',
  'secret',
  'apiKey',
  'api_key',
  'authorization',
  'auth',
  'credential',
  'private',
  'key',
  'bearer',
  'jwt',
  'session',
]);

/**
 * Patterns for sensitive data that should be masked
 */
const SENSITIVE_PATTERNS = {
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  jwt: /eyJ[a-zA-Z0-9_-]*\.eyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*/g,
  uuid: /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
};

/**
 * Mask sensitive string data
 */
const maskSensitiveString = (str: string): string => {
  let masked = str;
  
  // Mask JWT tokens
  masked = masked.replace(SENSITIVE_PATTERNS.jwt, '[JWT_REDACTED]');
  
  // Mask emails (keep first 2 chars and domain hint)
  masked = masked.replace(SENSITIVE_PATTERNS.email, (email) => {
    const [local, domain] = email.split('@');
    if (!domain) return '***@***.***';
    const domainParts = domain.split('.');
    return `${local.slice(0, 2)}***@***.${domainParts[domainParts.length - 1]}`;
  });
  
  return masked;
};

/**
 * Recursively sanitize objects for logging
 */
const sanitizeForLogging = (value: unknown, depth: number = 0): unknown => {
  // Prevent infinite recursion
  if (depth > 10) return '[MAX_DEPTH]';
  
  if (value === null || value === undefined) return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }
  
  if (typeof value === 'string') {
    return maskSensitiveString(value);
  }
  
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLogging(item, depth + 1));
  }
  
  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    
    for (const [key, val] of Object.entries(value)) {
      const lowerKey = key.toLowerCase();
      
      // Check if key indicates sensitive data
      if (SENSITIVE_KEYS.has(lowerKey) || 
          Array.from(SENSITIVE_KEYS).some(sk => lowerKey.includes(sk))) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeForLogging(val, depth + 1);
      }
    }
    
    return sanitized;
  }
  
  return value;
};

/**
 * Sanitize log arguments to prevent sensitive data exposure
 */
const sanitizeLogArgs = (args: LoggerArgs): LoggerArgs => {
  return args.map((arg) => sanitizeForLogging(arg));
};

// ============================================================================
// Configuration
// ============================================================================

// Minimum log level (can be configured via environment or runtime)
let minLogLevel: LogLevel = isDevelopment ? "debug" : "error";

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  log: 1,
  info: 2,
  warn: 3,
  error: 4,
};

// Active performance markers
const performanceMarkers = new Map<string, PerformanceMarker>();

// ============================================================================
// Helpers
// ============================================================================

/**
 * Check if a log level should be output
 */
const shouldLog = (level: LogLevel): boolean => {
  return LOG_LEVEL_PRIORITY[level] >= LOG_LEVEL_PRIORITY[minLogLevel];
};

/**
 * Format timestamp for log output
 */
const getTimestamp = (): string => {
  const now = new Date();
  return now.toISOString().split("T")[1].slice(0, 12); // HH:mm:ss.SSS
};

/**
 * Format log prefix with timestamp and level
 */
const formatPrefix = (level: LogLevel): string => {
  if (!isDevelopment) return "";

  const levelColors: Record<LogLevel, string> = {
    debug: "🔍",
    log: "📝",
    info: "ℹ️",
    warn: "⚠️",
    error: "🚨",
  };

  return `${levelColors[level]} [${getTimestamp()}]`;
};

/**
 * Serialize context object for logging (with sanitization)
 */
const serializeContext = (context: LogContext): string => {
  try {
    const sanitized = sanitizeForLogging(context);
    return JSON.stringify(sanitized, null, 2);
  } catch {
    return "[Unserializable context]";
  }
};

// ============================================================================
// Logger
// ============================================================================

export const logger = {
  /**
   * Set minimum log level at runtime
   */
  setLevel: (level: LogLevel) => {
    minLogLevel = level;
  },

  /**
   * Get current log level
   */
  getLevel: (): LogLevel => minLogLevel,

  /**
   * Debug level - most verbose, development only
   * SECURITY: Sanitizes sensitive data before logging
   */
  debug: (...args: LoggerArgs) => {
    if (shouldLog("debug") && isDevelopment) {
      console.debug(formatPrefix("debug"), ...sanitizeLogArgs(args));
    }
  },

  /**
   * Standard log level
   * SECURITY: Sanitizes sensitive data before logging
   */
  log: (...args: LoggerArgs) => {
    if (shouldLog("log") && isDevelopment) {
      console.log(formatPrefix("log"), ...sanitizeLogArgs(args));
    }
  },

  /**
   * Info level - important information
   * SECURITY: Sanitizes sensitive data before logging
   */
  info: (...args: LoggerArgs) => {
    if (shouldLog("info") && isDevelopment) {
      console.info(formatPrefix("info"), ...sanitizeLogArgs(args));
    }
  },

  /**
   * Warning level - potential issues
   * SECURITY: Sanitizes sensitive data before logging
   */
  warn: (...args: LoggerArgs) => {
    if (shouldLog("warn") && isDevelopment) {
      console.warn(formatPrefix("warn"), ...sanitizeLogArgs(args));
    }
  },

  /**
   * Error level - always logged, even in production
   * SECURITY: Sanitizes sensitive data before logging
   * NOTE: Critical errors are automatically reported to error tracking
   */
  error: (...args: LoggerArgs) => {
    if (shouldLog("error")) {
      console.error(formatPrefix("error"), ...sanitizeLogArgs(args));
      
      // Report to error tracking in production
      // Lazy import to avoid circular dependency
      if (!isDevelopment) {
        try {
          // Extract error message from args
          const errorMessage = args
            .map((arg) => (arg instanceof Error ? arg.message : String(arg)))
            .join(" ");
          
          // Only report if it looks like an actual error (not just a log)
          if (errorMessage.toLowerCase().includes("error") || 
              errorMessage.toLowerCase().includes("fail") ||
              args.some((arg) => arg instanceof Error)) {
            // Dynamic import to avoid startup overhead
            import("@/services/errorTrackingService").then(({ captureError }) => {
              const error = args.find((arg) => arg instanceof Error) as Error | undefined;
              captureError(
                error || new Error(errorMessage),
                "error",
                { component: "Logger", action: "logger.error" }
              );
            }).catch(() => {
              // Silently fail - don't cause errors in error handling
            });
          }
        } catch {
          // Silently fail - error tracking should never cause app errors
        }
      }
    }
  },

  /**
   * Log with structured context
   * SECURITY: Context is automatically sanitized
   * Usage: logger.withContext('[Auth]', { userId, action: 'login' }, 'User logged in')
   */
  withContext: (tag: string, context: LogContext, message: string) => {
    if (!isDevelopment) return;

    console.log(formatPrefix("info"), tag, maskSensitiveString(message));
    console.log(serializeContext(context));
  },

  /**
   * Console group for related logs
   */
  group: (label: string) => {
    if (isDevelopment) {
      console.group(`${formatPrefix("log")} ${label}`);
    }
  },

  /**
   * End console group
   */
  groupEnd: () => {
    if (isDevelopment) {
      console.groupEnd();
    }
  },

  /**
   * Collapsed group (less intrusive)
   */
  groupCollapsed: (label: string) => {
    if (isDevelopment) {
      console.groupCollapsed(`${formatPrefix("log")} ${label}`);
    }
  },

  // ==========================================================================
  // Performance Timing
  // ==========================================================================

  /**
   * Start a performance timer
   * Usage: logger.time('fetchRestaurants')
   */
  time: (name: string) => {
    if (!isDevelopment) return;

    performanceMarkers.set(name, {
      name,
      startTime: performance.now(),
    });
  },

  /**
   * End a performance timer and log the duration
   * Usage: logger.timeEnd('fetchRestaurants') // logs: "fetchRestaurants: 123.45ms"
   */
  timeEnd: (name: string) => {
    if (!isDevelopment) return;

    const marker = performanceMarkers.get(name);
    if (!marker) {
      console.warn(`Timer '${name}' does not exist`);
      return;
    }

    const duration = performance.now() - marker.startTime;
    performanceMarkers.delete(name);

    console.log(formatPrefix("info"), `⏱️ ${name}: ${duration.toFixed(2)}ms`);
  },

  /**
   * Log a table (useful for arrays/objects)
   */
  table: (data: unknown) => {
    if (isDevelopment) {
      console.table(data);
    }
  },

  /**
   * Assert a condition, log error if false
   */
  assert: (condition: boolean, message: string) => {
    if (!condition) {
      logger.error(`Assertion failed: ${message}`);
    }
  },

  /**
   * Count occurrences of a label
   */
  count: (label: string) => {
    if (isDevelopment) {
      console.count(label);
    }
  },

  /**
   * Reset count for a label
   */
  countReset: (label: string) => {
    if (isDevelopment) {
      console.countReset(label);
    }
  },
};

export default logger;
