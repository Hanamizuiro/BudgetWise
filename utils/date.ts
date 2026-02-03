/**
 * Date Utility Functions
 *
 * Centralized date handling using date-fns for consistency.
 * Replaces scattered new Date() calls across the codebase.
 *
 * Benefits:
 * - Consistent date formatting
 * - Timezone-safe operations
 * - Immutable operations
 * - Tree-shakeable (only imports what's used)
 */

import {
  format,
  formatDistanceToNow,
  formatRelative,
  isAfter,
  isBefore,
  isValid,
  parseISO,
  differenceInMinutes,
  differenceInHours,
  differenceInDays,
  differenceInMilliseconds,
  addMinutes,
  addHours,
  addDays,
  subMinutes,
  subHours,
  subDays,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
} from 'date-fns';

// ============================================================================
// Type Definitions
// ============================================================================

export type DateInput = Date | string | number;

// ============================================================================
// Parsing & Validation
// ============================================================================

/**
 * Parse a date input into a Date object safely
 * Handles ISO strings, timestamps, and Date objects
 */
export function parseDate(input: DateInput): Date {
  if (input instanceof Date) {
    return input;
  }
  if (typeof input === 'number') {
    // Handle Unix seconds vs milliseconds
    return new Date(input < 1e12 ? input * 1000 : input);
  }
  return parseISO(input);
}

/**
 * Check if a date input is valid
 */
export function isValidDate(input: DateInput): boolean {
  try {
    const date = parseDate(input);
    return isValid(date);
  } catch {
    return false;
  }
}

// ============================================================================
// Formatting
// ============================================================================

/**
 * Format date to ISO string (for API calls and storage)
 */
export function toISOString(input?: DateInput): string {
  if (!input) {
    return new Date().toISOString();
  }
  return parseDate(input).toISOString();
}

/**
 * Format date for display (e.g., "Jan 15, 2026")
 */
export function formatDisplay(input: DateInput): string {
  return format(parseDate(input), 'MMM d, yyyy');
}

/**
 * Format date with time (e.g., "Jan 15, 2026 at 3:30 PM")
 */
export function formatDisplayWithTime(input: DateInput): string {
  return format(parseDate(input), "MMM d, yyyy 'at' h:mm a");
}

/**
 * Format time only (e.g., "3:30 PM")
 */
export function formatTime(input: DateInput): string {
  return format(parseDate(input), 'h:mm a');
}

/**
 * Format date for forms (e.g., "2026-01-15")
 */
export function formatForInput(input: DateInput): string {
  return format(parseDate(input), 'yyyy-MM-dd');
}

/**
 * Format relative time (e.g., "2 hours ago", "in 3 days")
 */
export function formatRelativeTime(input: DateInput, addSuffix = true): string {
  return formatDistanceToNow(parseDate(input), { addSuffix });
}

/**
 * Format relative to another date (e.g., "yesterday at 3:30 PM")
 */
export function formatRelativeToDate(input: DateInput, baseDate: DateInput = new Date()): string {
  return formatRelative(parseDate(input), parseDate(baseDate));
}

/**
 * Smart format - shows time for today, date for older
 */
export function formatSmart(input: DateInput): string {
  const date = parseDate(input);
  const now = new Date();
  const daysDiff = differenceInDays(now, date);

  if (daysDiff === 0) {
    return formatTime(date);
  }
  if (daysDiff === 1) {
    return 'Yesterday';
  }
  if (daysDiff < 7) {
    return format(date, 'EEEE'); // Day name
  }
  return formatDisplay(date);
}

// ============================================================================
// Comparisons
// ============================================================================

/**
 * Check if a date is in the past
 */
export function isPast(input: DateInput): boolean {
  return isBefore(parseDate(input), new Date());
}

/**
 * Check if a date is in the future
 */
export function isFuture(input: DateInput): boolean {
  return isAfter(parseDate(input), new Date());
}

/**
 * Check if a session/token is expired
 * @param expiresAt - Expiration timestamp (Unix seconds or ISO string)
 */
export function isExpired(expiresAt: DateInput): boolean {
  return isPast(expiresAt);
}

/**
 * Check if a session/token is still valid
 */
export function isSessionValid(expiresAt?: DateInput | null): boolean {
  if (!expiresAt) return false;
  try {
    return !isExpired(expiresAt);
  } catch {
    return false;
  }
}

// ============================================================================
// Differences
// ============================================================================

/**
 * Get difference in milliseconds
 */
export function diffInMs(dateLeft: DateInput, dateRight: DateInput = new Date()): number {
  return differenceInMilliseconds(parseDate(dateLeft), parseDate(dateRight));
}

/**
 * Get difference in minutes
 */
export function diffInMinutes(dateLeft: DateInput, dateRight: DateInput = new Date()): number {
  return differenceInMinutes(parseDate(dateLeft), parseDate(dateRight));
}

/**
 * Get difference in hours
 */
export function diffInHours(dateLeft: DateInput, dateRight: DateInput = new Date()): number {
  return differenceInHours(parseDate(dateLeft), parseDate(dateRight));
}

/**
 * Get difference in days
 */
export function diffInDays(dateLeft: DateInput, dateRight: DateInput = new Date()): number {
  return differenceInDays(parseDate(dateLeft), parseDate(dateRight));
}

// ============================================================================
// Arithmetic
// ============================================================================

/**
 * Add time to a date
 */
export function add(
  input: DateInput,
  amount: number,
  unit: 'minutes' | 'hours' | 'days'
): Date {
  const date = parseDate(input);
  switch (unit) {
    case 'minutes':
      return addMinutes(date, amount);
    case 'hours':
      return addHours(date, amount);
    case 'days':
      return addDays(date, amount);
  }
}

/**
 * Subtract time from a date
 */
export function subtract(
  input: DateInput,
  amount: number,
  unit: 'minutes' | 'hours' | 'days'
): Date {
  const date = parseDate(input);
  switch (unit) {
    case 'minutes':
      return subMinutes(date, amount);
    case 'hours':
      return subHours(date, amount);
    case 'days':
      return subDays(date, amount);
  }
}

// ============================================================================
// Range Helpers
// ============================================================================

/**
 * Get start of day
 */
export function getStartOfDay(input: DateInput = new Date()): Date {
  return startOfDay(parseDate(input));
}

/**
 * Get end of day
 */
export function getEndOfDay(input: DateInput = new Date()): Date {
  return endOfDay(parseDate(input));
}

/**
 * Get start of week (Sunday)
 */
export function getStartOfWeek(input: DateInput = new Date()): Date {
  return startOfWeek(parseDate(input));
}

/**
 * Get end of week (Saturday)
 */
export function getEndOfWeek(input: DateInput = new Date()): Date {
  return endOfWeek(parseDate(input));
}

/**
 * Get start of month
 */
export function getStartOfMonth(input: DateInput = new Date()): Date {
  return startOfMonth(parseDate(input));
}

/**
 * Get end of month
 */
export function getEndOfMonth(input: DateInput = new Date()): Date {
  return endOfMonth(parseDate(input));
}

// ============================================================================
// Timestamp Helpers
// ============================================================================

/**
 * Get current timestamp in milliseconds
 */
export function now(): number {
  return Date.now();
}

/**
 * Get current timestamp in Unix seconds
 */
export function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

/**
 * Convert to Unix timestamp (seconds)
 */
export function toUnix(input: DateInput): number {
  return Math.floor(parseDate(input).getTime() / 1000);
}

/**
 * Convert from Unix timestamp (seconds) to Date
 */
export function fromUnix(unix: number): Date {
  return new Date(unix * 1000);
}

// ============================================================================
// Cache Helpers
// ============================================================================

/**
 * Check if cached data is stale based on timestamp
 * @param timestamp - When data was cached (milliseconds)
 * @param maxAge - Maximum age in milliseconds
 */
export function isCacheStale(timestamp: number, maxAge: number): boolean {
  return now() - timestamp > maxAge;
}

/**
 * Check if cached data is fresh
 */
export function isCacheFresh(timestamp: number, maxAge: number): boolean {
  return !isCacheStale(timestamp, maxAge);
}
