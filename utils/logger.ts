/**
 * Development-only logger utility
 * Logs are stripped from production builds automatically
 */

const isDevelopment = __DEV__;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LoggerArgs = any[];

export const logger = {
  log: (...args: LoggerArgs) => {
    if (isDevelopment) {
      console.log(...args);
    }
  },

  info: (...args: LoggerArgs) => {
    if (isDevelopment) {
      console.info(...args);
    }
  },

  warn: (...args: LoggerArgs) => {
    if (isDevelopment) {
      console.warn(...args);
    }
  },

  error: (...args: LoggerArgs) => {
    // Always log errors, even in production, for debugging critical issues
    console.error(...args);
  },

  debug: (...args: LoggerArgs) => {
    if (isDevelopment) {
      console.debug(...args);
    }
  },

  group: (label: string) => {
    if (isDevelopment) {
      console.group(label);
    }
  },

  groupEnd: () => {
    if (isDevelopment) {
      console.groupEnd();
    }
  },
};

export default logger;
