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
 * Serialize context object for logging
 */
const serializeContext = (context: LogContext): string => {
  try {
    return JSON.stringify(context, null, 2);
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
   */
  debug: (...args: LoggerArgs) => {
    if (shouldLog("debug") && isDevelopment) {
      console.debug(formatPrefix("debug"), ...args);
    }
  },

  /**
   * Standard log level
   */
  log: (...args: LoggerArgs) => {
    if (shouldLog("log") && isDevelopment) {
      console.log(formatPrefix("log"), ...args);
    }
  },

  /**
   * Info level - important information
   */
  info: (...args: LoggerArgs) => {
    if (shouldLog("info") && isDevelopment) {
      console.info(formatPrefix("info"), ...args);
    }
  },

  /**
   * Warning level - potential issues
   */
  warn: (...args: LoggerArgs) => {
    if (shouldLog("warn") && isDevelopment) {
      console.warn(formatPrefix("warn"), ...args);
    }
  },

  /**
   * Error level - always logged, even in production
   */
  error: (...args: LoggerArgs) => {
    if (shouldLog("error")) {
      console.error(formatPrefix("error"), ...args);
    }
  },

  /**
   * Log with structured context
   * Usage: logger.withContext('[Auth]', { userId, action: 'login' }, 'User logged in')
   */
  withContext: (tag: string, context: LogContext, message: string) => {
    if (!isDevelopment) return;

    console.log(formatPrefix("info"), tag, message);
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
