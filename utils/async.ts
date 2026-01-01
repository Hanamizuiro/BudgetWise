import { TIMING } from '@/constants/config';
import { logger } from './logger';

/**
 * Wraps a promise with a timeout
 * Useful for preventing indefinite hangs on network requests or async operations
 * 
 * @param promise - The promise to wrap
 * @param timeoutMs - Timeout in milliseconds (defaults to API_TIMEOUT from config)
 * @param errorMessage - Custom error message for timeout
 * @returns Promise that rejects on timeout or resolves/rejects with original promise
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = TIMING.API_TIMEOUT,
  errorMessage: string = 'Operation timed out'
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;

  const timeoutPromise = new Promise<T>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(errorMessage));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([promise, timeoutPromise]);
    clearTimeout(timeoutId!);
    return result;
  } catch (error) {
    clearTimeout(timeoutId!);
    throw error;
  }
}

/**
 * Validates if a timestamp is still valid (not expired)
 * 
 * @param expiresAt - Expiration timestamp (Unix seconds or ISO string)
 * @returns true if still valid, false if expired or invalid
 */
export function isSessionValid(expiresAt?: number | string | null): boolean {
  if (!expiresAt) return false;

  try {
    const expiryTime = typeof expiresAt === 'number' 
      ? expiresAt * 1000 // Convert Unix seconds to milliseconds
      : new Date(expiresAt).getTime();

    const now = Date.now();
    const isValid = expiryTime > now;

    if (!isValid) {
      logger.log('[Session] Session expired:', {
        expiryTime: new Date(expiryTime).toISOString(),
        now: new Date(now).toISOString(),
      });
    }

    return isValid;
  } catch (error) {
    logger.error('[Session] Error validating session expiry:', error);
    return false;
  }
}
