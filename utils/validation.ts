/**
 * Input Validation Utilities
 * Provides reusable validation functions for forms
 */

/**
 * RFC 5322 compliant email validation regex
 * More comprehensive than basic patterns, handles:
 * - Standard addresses: user@domain.com
 * - Subdomains: user@mail.domain.com
 * - Plus addressing: user+tag@domain.com
 * - Hyphenated domains: user@my-domain.com
 * - Numbers in local part: user123@domain.com
 * - Dots in local part: first.last@domain.com
 */
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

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
  const atIndex = trimmed.indexOf('@');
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
    return 'Password must be at least 8 characters long';
  }
  
  if (!/[A-Z]/.test(trimmed)) {
    return 'Password must contain at least one uppercase letter';
  }
  
  if (!/[a-z]/.test(trimmed)) {
    return 'Password must contain at least one lowercase letter';
  }
  
  if (!/[0-9]/.test(trimmed)) {
    return 'Password must contain at least one number';
  }
  
  return null;
};

/**
 * Sanitizes text input by trimming and removing excess whitespace
 * @param input - Text to sanitize
 * @returns Sanitized text
 */
export const sanitizeInput = (input: string): string => {
  return input.trim().replace(/\s+/g, ' ');
};

/**
 * Validates phone number format (Philippine format)
 * @param phone - Phone number to validate
 * @returns true if valid, false otherwise
 */
export const validatePhoneNumber = (phone: string): boolean => {
  // Philippine phone format: +639XXXXXXXXX or 09XXXXXXXXX
  const phoneRegex = /^(\+639|09)\d{9}$/;
  return phoneRegex.test(phone.replace(/\s/g, ''));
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
  max?: number
): string | null => {
  const num = parseFloat(value);
  
  if (isNaN(num)) {
    return 'Please enter a valid number';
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
export const validateRequired = (value: string, fieldName: string): string | null => {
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
  fieldName: string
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
  fieldName: string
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
