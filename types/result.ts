/**
 * Standardized Result Type
 * 
 * A discriminated union type for consistent error handling across all services.
 * Inspired by Rust's Result<T, E> and functional programming patterns.
 * 
 * @example
 * ```typescript
 * // Usage in service
 * async function fetchUser(id: string): Promise<Result<User>> {
 *   try {
 *     const user = await api.getUser(id);
 *     return success(user);
 *   } catch (error) {
 *     return failure('Failed to fetch user', error);
 *   }
 * }
 * 
 * // Usage in component
 * const result = await fetchUser('123');
 * if (result.success) {
 *   console.log(result.data);
 * } else {
 *   console.error(result.error);
 * }
 * ```
 */

/**
 * Success result type
 */
export interface SuccessResult<T> {
  success: true;
  data: T;
  error?: never;
  code?: never;
}

/**
 * Failure result type
 */
export interface FailureResult {
  success: false;
  error: string;
  code?: string;
  data?: never;
}

/**
 * Union type for all results
 */
export type Result<T> = SuccessResult<T> | FailureResult;

/**
 * Result with optional data (for operations that may or may not return data)
 */
export type ResultWithOptionalData<T> = 
  | { success: true; data?: T; error?: never }
  | { success: false; error: string; data?: never };

/**
 * Simple success/failure result without data
 */
export type SimpleResult = 
  | { success: true; error?: never }
  | { success: false; error: string };

/**
 * Create a success result
 */
export function success<T>(data: T): SuccessResult<T> {
  return { success: true, data };
}

/**
 * Create a failure result
 */
export function failure(error: string, code?: string): FailureResult {
  return { success: false, error, ...(code && { code }) };
}

/**
 * Create a simple success result (no data)
 */
export function ok(): SimpleResult {
  return { success: true };
}

/**
 * Create a simple failure result
 */
export function fail(error: string): SimpleResult {
  return { success: false, error };
}

/**
 * Type guard to check if result is successful
 */
export function isSuccess<T>(result: Result<T>): result is SuccessResult<T> {
  return result.success === true;
}

/**
 * Type guard to check if result is a failure
 */
export function isFailure<T>(result: Result<T>): result is FailureResult {
  return result.success === false;
}

/**
 * Unwrap a result - throws if failure
 * Use sparingly, prefer pattern matching
 */
export function unwrap<T>(result: Result<T>): T {
  if (isSuccess(result)) {
    return result.data;
  }
  throw new Error(result.error);
}

/**
 * Unwrap a result with default value
 */
export function unwrapOr<T>(result: Result<T>, defaultValue: T): T {
  if (isSuccess(result)) {
    return result.data;
  }
  return defaultValue;
}

/**
 * Map over a successful result
 */
export function map<T, U>(result: Result<T>, fn: (data: T) => U): Result<U> {
  if (isSuccess(result)) {
    return success(fn(result.data));
  }
  return result;
}

/**
 * FlatMap over a result (for chaining operations)
 */
export async function flatMap<T, U>(
  result: Result<T>,
  fn: (data: T) => Promise<Result<U>>
): Promise<Result<U>> {
  if (isSuccess(result)) {
    return fn(result.data);
  }
  return result;
}

/**
 * Error codes for common scenarios
 */
export const ErrorCodes = {
  // Network errors
  NETWORK_OFFLINE: 'NETWORK_OFFLINE',
  NETWORK_TIMEOUT: 'NETWORK_TIMEOUT',
  
  // Auth errors
  AUTH_INVALID_CREDENTIALS: 'AUTH_INVALID_CREDENTIALS',
  AUTH_SESSION_EXPIRED: 'AUTH_SESSION_EXPIRED',
  AUTH_UNAUTHORIZED: 'AUTH_UNAUTHORIZED',
  
  // Validation errors
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  VALIDATION_REQUIRED: 'VALIDATION_REQUIRED',
  
  // Database errors
  DB_NOT_FOUND: 'DB_NOT_FOUND',
  DB_CONSTRAINT_VIOLATION: 'DB_CONSTRAINT_VIOLATION',
  DB_QUERY_FAILED: 'DB_QUERY_FAILED',
  
  // Generic errors
  UNKNOWN: 'UNKNOWN',
  INTERNAL: 'INTERNAL',
} as const;

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];
