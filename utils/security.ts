/**
 * Security Utility Module
 *
 * Provides security helpers for input sanitization, XSS prevention,
 * and secure data handling throughout the application.
 *
 * Industry Standard: Similar patterns used by OWASP recommendations,
 * major financial apps, and security-conscious applications.
 */

import { logger } from './logger';

// ============================================================================
// Input Sanitization
// ============================================================================

/**
 * HTML entities that need escaping to prevent XSS
 */
const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
  '`': '&#x60;',
  '=': '&#x3D;',
};

/**
 * Escape HTML entities to prevent XSS attacks
 * Use this when displaying user-generated content
 *
 * @param input - Raw string input from user
 * @returns Sanitized string safe for HTML display
 */
export const escapeHtml = (input: string): string => {
  if (!input || typeof input !== 'string') return '';
  return input.replace(/[&<>"'`=/]/g, (char) => HTML_ENTITIES[char] || char);
};

/**
 * Sanitize user input by removing potentially dangerous characters
 * and normalizing whitespace
 *
 * @param input - Raw user input
 * @param options - Sanitization options
 * @returns Sanitized string
 */
export const sanitizeInput = (
  input: string,
  options: {
    maxLength?: number;
    allowNewlines?: boolean;
    stripHtml?: boolean;
    trim?: boolean;
  } = {}
): string => {
  if (!input || typeof input !== 'string') return '';

  const { maxLength = 10000, allowNewlines = false, stripHtml = true, trim = true } = options;

  let sanitized = input;

  // Strip HTML tags if requested
  if (stripHtml) {
    sanitized = sanitized.replace(/<[^>]*>/g, '');
  }

  // Remove null bytes and other control characters (except newlines if allowed)
  if (allowNewlines) {
    sanitized = sanitized.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F]/g, '');
  } else {
    sanitized = sanitized.replace(/[\x00-\x1F\x7F]/g, ' ');
  }

  // Normalize Unicode (NFC form)
  sanitized = sanitized.normalize('NFC');

  // Collapse multiple spaces into single space (preserve newlines if allowed)
  if (allowNewlines) {
    sanitized = sanitized.replace(/[^\S\n]+/g, ' ');
  } else {
    sanitized = sanitized.replace(/\s+/g, ' ');
  }

  // Trim if requested
  if (trim) {
    sanitized = sanitized.trim();
  }

  // Enforce max length
  if (sanitized.length > maxLength) {
    sanitized = sanitized.slice(0, maxLength);
  }

  return sanitized;
};

/**
 * Sanitize object values recursively
 * Useful for sanitizing form data before submission
 *
 * @param obj - Object with potentially unsafe values
 * @returns Object with sanitized string values
 */
export const sanitizeObject = <T extends Record<string, unknown>>(obj: T): T => {
  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeInput(value);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map((item) =>
        typeof item === 'string' ? sanitizeInput(item) : item
      );
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized as T;
};

// ============================================================================
// SQL Injection Prevention
// ============================================================================

/**
 * Dangerous SQL patterns to detect
 * Note: Supabase uses parameterized queries, but this provides defense-in-depth
 */
const SQL_INJECTION_PATTERNS = [
  /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|EXEC|UNION|OR|AND)\b.*\b(FROM|INTO|TABLE|WHERE|SET|VALUES)\b)/i,
  /(--)|(\/\*)|(\*\/)/,
  /(\bOR\b\s+\d+\s*=\s*\d+)/i,
  /('\s*OR\s*'1'\s*=\s*'1)/i,
  /(;\s*(DROP|DELETE|UPDATE|INSERT))/i,
];

/**
 * Check if input contains potential SQL injection patterns
 * This is defense-in-depth - Supabase already uses parameterized queries
 *
 * @param input - Input to check
 * @returns true if suspicious patterns detected
 */
export const hasSqlInjectionPattern = (input: string): boolean => {
  if (!input || typeof input !== 'string') return false;

  return SQL_INJECTION_PATTERNS.some((pattern) => pattern.test(input));
};

/**
 * Sanitize input for use in database queries
 * Removes/escapes potentially dangerous characters
 *
 * @param input - User input
 * @returns Sanitized input safe for database queries
 */
export const sanitizeForDatabase = (input: string): string => {
  if (!input || typeof input !== 'string') return '';

  // First apply general sanitization
  let sanitized = sanitizeInput(input);

  // Escape single quotes (common SQL injection vector)
  sanitized = sanitized.replace(/'/g, "''");

  // Log warning if suspicious patterns detected (don't block, just log)
  if (hasSqlInjectionPattern(input)) {
    logger.warn('[Security] Potential SQL injection pattern detected:', {
      input: input.slice(0, 100),
    });
  }

  return sanitized;
};

// ============================================================================
// Sensitive Data Handling
// ============================================================================

/**
 * Patterns that indicate sensitive data
 */
const SENSITIVE_PATTERNS = {
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  phone: /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,
  creditCard: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g,
  jwt: /eyJ[a-zA-Z0-9_-]*\.eyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*/g,
  accessToken: /[a-zA-Z0-9_-]{20,}/g,
};

/**
 * Mask sensitive data in strings for logging
 *
 * @param input - String potentially containing sensitive data
 * @param options - Masking options
 * @returns String with sensitive data masked
 */
export const maskSensitiveData = (
  input: string,
  options: {
    maskEmail?: boolean;
    maskPhone?: boolean;
    maskCreditCard?: boolean;
    maskTokens?: boolean;
  } = {}
): string => {
  if (!input || typeof input !== 'string') return '';

  const {
    maskEmail = true,
    maskPhone = true,
    maskCreditCard = true,
    maskTokens = true,
  } = options;

  let masked = input;

  // Mask emails (keep first 2 chars and domain)
  if (maskEmail) {
    masked = masked.replace(SENSITIVE_PATTERNS.email, (email) => {
      const [local, domain] = email.split('@');
      if (!domain) return '***@***.***';
      return `${local.slice(0, 2)}***@${domain}`;
    });
  }

  // Mask phone numbers (keep last 4 digits)
  if (maskPhone) {
    masked = masked.replace(SENSITIVE_PATTERNS.phone, (phone) => {
      const digits = phone.replace(/\D/g, '');
      return `***-***-${digits.slice(-4)}`;
    });
  }

  // Mask credit card numbers (keep last 4 digits)
  if (maskCreditCard) {
    masked = masked.replace(SENSITIVE_PATTERNS.creditCard, (card) => {
      const digits = card.replace(/\D/g, '');
      return `****-****-****-${digits.slice(-4)}`;
    });
  }

  // Mask JWT tokens
  if (maskTokens) {
    masked = masked.replace(SENSITIVE_PATTERNS.jwt, '[JWT_TOKEN]');
  }

  return masked;
};

/**
 * Safely log data by masking sensitive information
 *
 * @param data - Data to log
 * @returns Safe-to-log version of the data
 */
export const safeForLogging = (data: unknown): unknown => {
  if (data === null || data === undefined) return data;

  if (typeof data === 'string') {
    return maskSensitiveData(data);
  }

  if (Array.isArray(data)) {
    return data.map(safeForLogging);
  }

  if (typeof data === 'object') {
    const safe: Record<string, unknown> = {};
    const sensitiveKeys = [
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
    ];

    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      if (sensitiveKeys.some((sk) => lowerKey.includes(sk))) {
        safe[key] = '[REDACTED]';
      } else if (typeof value === 'string') {
        safe[key] = maskSensitiveData(value);
      } else if (typeof value === 'object') {
        safe[key] = safeForLogging(value);
      } else {
        safe[key] = value;
      }
    }
    return safe;
  }

  return data;
};

// ============================================================================
// Cryptographic Utilities
// ============================================================================

/**
 * Generate a cryptographically secure random string
 *
 * @param length - Length of the string (default: 32)
 * @returns Random hex string
 */
export const generateSecureRandom = (length: number = 32): string => {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

/**
 * Constant-time string comparison to prevent timing attacks
 * Use this when comparing sensitive values like tokens
 *
 * @param a - First string
 * @param b - Second string
 * @returns true if strings are equal
 */
export const secureCompare = (a: string, b: string): boolean => {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }

  // Ensure same length by using the longer string's length
  const maxLength = Math.max(a.length, b.length);
  let result = a.length === b.length ? 0 : 1;

  for (let i = 0; i < maxLength; i++) {
    const charA = a.charCodeAt(i) || 0;
    const charB = b.charCodeAt(i) || 0;
    result |= charA ^ charB;
  }

  return result === 0;
};

// ============================================================================
// URL Security
// ============================================================================

/**
 * Allowed URL schemes for external links
 */
const SAFE_URL_SCHEMES = ['http:', 'https:', 'tel:', 'mailto:'];

/**
 * Validate and sanitize URLs to prevent javascript: and data: attacks
 *
 * @param url - URL to validate
 * @returns Sanitized URL or null if invalid/dangerous
 */
export const sanitizeUrl = (url: string): string | null => {
  if (!url || typeof url !== 'string') return null;

  try {
    const parsed = new URL(url.trim());

    // Check for safe protocol
    if (!SAFE_URL_SCHEMES.includes(parsed.protocol)) {
      logger.warn('[Security] Blocked unsafe URL protocol:', parsed.protocol);
      return null;
    }

    // Return the parsed URL's href (normalized)
    return parsed.href;
  } catch {
    // If URL parsing fails, check if it's a relative path
    if (url.startsWith('/') && !url.startsWith('//')) {
      return url; // Relative paths are safe
    }
    return null;
  }
};

/**
 * Validate deep link URL for OAuth callbacks
 * Ensures the URL matches expected patterns
 *
 * @param url - Deep link URL
 * @param expectedScheme - Expected URL scheme (e.g., 'budgetwise')
 * @returns true if URL is valid for the expected scheme
 */
export const validateDeepLinkUrl = (url: string, expectedScheme: string): boolean => {
  if (!url || typeof url !== 'string') return false;

  try {
    const schemePattern = new RegExp(`^${expectedScheme}://`, 'i');
    return schemePattern.test(url);
  } catch {
    return false;
  }
};

// ============================================================================
// Password Security
// ============================================================================

/**
 * Common/weak passwords to reject
 */
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty',
  'abc123',
  'letmein',
  'welcome',
  'admin',
  'iloveyou',
  'monkey',
  'dragon',
  'master',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'budgetwise',
  'budget123',
]);

/**
 * Enhanced password strength validation
 *
 * @param password - Password to validate
 * @returns Object with isValid flag and error messages
 */
export const validatePasswordStrength = (
  password: string
): { isValid: boolean; errors: string[]; strength: 'weak' | 'fair' | 'good' | 'strong' } => {
  const errors: string[] = [];

  if (!password || typeof password !== 'string') {
    return { isValid: false, errors: ['Password is required'], strength: 'weak' };
  }

  // Length check
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }

  if (password.length > 128) {
    errors.push('Password must be less than 128 characters');
  }

  // Character class checks
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one number');
  }

  // Special characters are no longer mandatory but contribute to score
  // if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
  //   errors.push('Password must contain at least one special character');
  // }

  // Common password check
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    errors.push('Password is too common. Please choose a more unique password');
  }

  // Sequential characters check (e.g., 'abc', '123')
  if (/(.)\1{2,}/.test(password)) {
    errors.push('Password should not contain repeated characters (e.g., "aaa")');
  }

  // Calculate strength
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) score++;
  if (!COMMON_PASSWORDS.has(password.toLowerCase())) score++;

  let strength: 'weak' | 'fair' | 'good' | 'strong' = 'weak';
  if (score >= 7) strength = 'strong';
  else if (score >= 5) strength = 'good';
  else if (score >= 3) strength = 'fair';

  return {
    isValid: errors.length === 0,
    errors,
    strength,
  };
};

// ============================================================================
// Session Security
// ============================================================================

/**
 * Check if a session timestamp is still valid
 *
 * @param expiresAt - Session expiration timestamp (Unix seconds or ISO string)
 * @param bufferSeconds - Buffer time before expiration (default: 60 seconds)
 * @returns true if session is still valid
 */
export const isSessionValid = (expiresAt: number | string, bufferSeconds: number = 60): boolean => {
  if (!expiresAt) return false;

  let expirationTime: number;

  if (typeof expiresAt === 'string') {
    expirationTime = new Date(expiresAt).getTime() / 1000;
  } else {
    expirationTime = expiresAt;
  }

  const now = Date.now() / 1000;
  return expirationTime - bufferSeconds > now;
};

/**
 * Calculate time until session expires
 *
 * @param expiresAt - Session expiration timestamp
 * @returns Seconds until expiration (negative if already expired)
 */
export const getSessionTimeRemaining = (expiresAt: number | string): number => {
  if (!expiresAt) return -1;

  let expirationTime: number;

  if (typeof expiresAt === 'string') {
    expirationTime = new Date(expiresAt).getTime() / 1000;
  } else {
    expirationTime = expiresAt;
  }

  return Math.floor(expirationTime - Date.now() / 1000);
};

// ============================================================================
// Export Types
// ============================================================================

export type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
  strength: PasswordStrength;
}
