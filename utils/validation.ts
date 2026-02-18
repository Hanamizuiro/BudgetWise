/**
 * Input Validation Utilities
 *
 * Uses libphonenumber-js for phone validation and integrates with
 * Zod schemas from lib/validations.ts for complex form validation.
 *
 * For form validation with react-hook-form, prefer using Zod schemas
 * from lib/validations.ts with @hookform/resolvers/zod.
 */

import {
  AsYouType,
  CountryCode,
  isValidPhoneNumber,
  parsePhoneNumber,
} from "libphonenumber-js";

/**
 * RFC 5322 compliant email validation regex
 */
const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

/**
 * Validates email format using RFC 5322 compliant regex
 * @param email - Email address to validate
 * @returns true if email is valid, false otherwise
 */
export const validateEmail = (email: string): boolean => {
  const trimmed = email.trim();

  // Basic length checks
  if (trimmed.length === 0 || trimmed.length > 254) {
    return false;
  }

  // Check local part length (before @)
  const atIndex = trimmed.indexOf("@");
  if (atIndex === -1 || atIndex > 64) {
    return false;
  }

  return EMAIL_REGEX.test(trimmed);
};

/**
 * Validates password strength
 * @param password - Password to validate
 * @returns Error message if invalid, null if valid
 */
export const validatePassword = (password: string): string | null => {
  const trimmed = password.trim();

  if (trimmed.length < 8) {
    return "Password must be at least 8 characters long";
  }

  if (!/[A-Z]/.test(trimmed)) {
    return "Password must contain at least one uppercase letter";
  }

  if (!/[a-z]/.test(trimmed)) {
    return "Password must contain at least one lowercase letter";
  }

  if (!/[0-9]/.test(trimmed)) {
    return "Password must contain at least one number";
  }

  return null;
};

/**
 * Sanitizes text input by trimming and removing excess whitespace
 * @param input - Text to sanitize
 * @returns Sanitized text
 */
export const sanitizeInput = (input: string): string => {
  return input.trim().replace(/\s+/g, " ");
};

/**
 * Normalize business name for duplicate checks
 */
export const normalizeBusinessName = (name: string): string => {
  return sanitizeInput(name).toLowerCase();
};

// ============================================================================
// Phone Number Validation (using libphonenumber-js)
// ============================================================================

/**
 * Validates phone number using libphonenumber-js
 * Supports international formats and various input styles
 *
 * @param phone - Phone number to validate
 * @param defaultCountry - Default country code (defaults to PH for Philippines)
 * @returns true if valid, false otherwise
 */
export const validatePhoneNumber = (
  phone: string,
  defaultCountry: CountryCode = "PH",
): boolean => {
  if (!phone || typeof phone !== "string") {
    return false;
  }

  const cleaned = phone.replace(/\s/g, "");
  if (cleaned.length < 7) {
    return false;
  }

  try {
    return isValidPhoneNumber(cleaned, defaultCountry);
  } catch {
    return false;
  }
};

/**
 * Validates Philippine phone number specifically
 * Handles formats: +639XXXXXXXXX, 09XXXXXXXXX, 9XXXXXXXXX
 *
 * @param phone - Phone number to validate
 * @returns true if valid Philippine number, false otherwise
 */
export const validatePhilippinePhone = (phone: string): boolean => {
  return validatePhoneNumber(phone, "PH");
};

/**
 * Normalize Philippine phone to E.164 format (+63...) when possible
 */
export const normalizePhilippinePhone = (phone: string): string | null => {
  if (!phone || typeof phone !== "string") {
    return null;
  }

  const parsed = parsePhone(phone, "PH");
  if (!parsed?.isValid || !parsed.e164) {
    return null;
  }

  return parsed.e164;
};

/**
 * Basic business hours validation (supports common free-text patterns)
 */
export const validateBusinessHours = (hours: string): boolean => {
  if (!hours || !hours.trim()) {
    return true;
  }

  const normalized = sanitizeInput(hours);
  if (normalized.length > 200) {
    return false;
  }

  const hasDayToken =
    /\b(mon|tue|wed|thu|fri|sat|sun|daily|weekdays|weekends)\b/i.test(
      normalized,
    );
  const hasSpecialCase = /\b(closed|24\/7|24 hours)\b/i.test(normalized);
  const hasTimeRange =
    /(\d{1,2}(:\d{2})?\s?(am|pm)?)\s?-\s?(\d{1,2}(:\d{2})?\s?(am|pm)?)/i.test(
      normalized,
    );

  return hasSpecialCase || hasDayToken || hasTimeRange;
};

/**
 * Parse and format phone number
 *
 * @param phone - Phone number to parse
 * @param defaultCountry - Default country code
 * @returns Parsed phone number info or null if invalid
 */
export const parsePhone = (
  phone: string,
  defaultCountry: CountryCode = "PH",
): {
  isValid: boolean;
  country?: CountryCode;
  nationalNumber?: string;
  internationalFormat?: string;
  nationalFormat?: string;
  e164?: string;
} | null => {
  if (!phone) return null;

  try {
    const parsed = parsePhoneNumber(phone, defaultCountry);
    if (!parsed) return null;

    return {
      isValid: parsed.isValid(),
      country: parsed.country,
      nationalNumber: parsed.nationalNumber,
      internationalFormat: parsed.formatInternational(),
      nationalFormat: parsed.formatNational(),
      e164: parsed.format("E.164"),
    };
  } catch {
    return null;
  }
};

/**
 * Format phone number as user types
 *
 * @param phone - Partial phone number input
 * @param defaultCountry - Default country code
 * @returns Formatted phone string
 */
export const formatPhoneAsYouType = (
  phone: string,
  defaultCountry: CountryCode = "PH",
): string => {
  try {
    const formatter = new AsYouType(defaultCountry);
    return formatter.input(phone);
  } catch {
    return phone;
  }
};

/**
 * Validates URL format
 * @param url - URL to validate
 * @returns true if valid, false otherwise
 */
export const validateUrl = (url: string): boolean => {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
};

/**
 * Validates numeric input
 * @param value - Value to validate
 * @param min - Minimum value (optional)
 * @param max - Maximum value (optional)
 * @returns Error message if invalid, null if valid
 */
export const validateNumber = (
  value: string,
  min?: number,
  max?: number,
): string | null => {
  const num = parseFloat(value);

  if (isNaN(num)) {
    return "Please enter a valid number";
  }

  if (min !== undefined && num < min) {
    return `Value must be at least ${min}`;
  }

  if (max !== undefined && num > max) {
    return `Value must not exceed ${max}`;
  }

  return null;
};

/**
 * Validates required field
 * @param value - Value to check
 * @param fieldName - Name of the field for error message
 * @returns Error message if empty, null if valid
 */
export const validateRequired = (
  value: string,
  fieldName: string,
): string | null => {
  if (!value || !value.trim()) {
    return `${fieldName} is required`;
  }
  return null;
};

/**
 * Validates minimum length
 * @param value - Value to check
 * @param minLength - Minimum length required
 * @param fieldName - Name of the field for error message
 * @returns Error message if too short, null if valid
 */
export const validateMinLength = (
  value: string,
  minLength: number,
  fieldName: string,
): string | null => {
  if (value.trim().length < minLength) {
    return `${fieldName} must be at least ${minLength} characters`;
  }
  return null;
};

/**
 * Validates maximum length
 * @param value - Value to check
 * @param maxLength - Maximum length allowed
 * @param fieldName - Name of the field for error message
 * @returns Error message if too long, null if valid
 */
export const validateMaxLength = (
  value: string,
  maxLength: number,
  fieldName: string,
): string | null => {
  if (value.trim().length > maxLength) {
    return `${fieldName} must not exceed ${maxLength} characters`;
  }
  return null;
};

/**
 * Combines multiple validation results
 * @param validators - Array of validation functions
 * @returns First error message found, or null if all valid
 */
export const combineValidators = (
  ...validators: (() => string | null)[]
): string | null => {
  for (const validator of validators) {
    const error = validator();
    if (error) return error;
  }
  return null;
};

/**
 * Validates if a string is a valid image URL
 * Handles edge cases like "NULL", "EMPTY", or empty strings stored in DB
 * @param url - URL string to validate
 * @returns true if valid HTTP/HTTPS URL, false otherwise
 */
export const isValidImageUrl = (url: string | null | undefined): boolean => {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (trimmed === "" || trimmed === "null" || trimmed === "empty") return false;
  return trimmed.startsWith("http://") || trimmed.startsWith("https://");
};

/**
 * Gets a valid image URL or returns null
 * @param url - URL string to validate
 * @returns The original URL if valid, null otherwise
 */
export const getValidImageUrl = (
  url: string | null | undefined,
): string | null => {
  return isValidImageUrl(url) ? url! : null;
};
