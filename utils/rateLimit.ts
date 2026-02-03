/**
 * Rate Limiting Utility
 * Prevents brute force attacks on auth endpoints
 * Industry Standard: Instagram, Twitter pattern (exponential backoff)
 * 
 * SECURITY FEATURES:
 * - Exponential backoff on failed attempts
 * - Account lockout after excessive failures
 * - IP/device-based rate limiting support
 * - Automatic cleanup of expired entries
 */

import { LIMITS } from '@/constants/config';
import { logger } from '@/utils/logger';
import { useCallback, useState } from 'react';

interface RateLimitState {
  attempts: number;
  lastAttempt: number;
  cooldownUntil: number;
  consecutiveFailures: number;
  isLocked: boolean;
  lockUntil: number;
}

const rateLimitStates = new Map<string, RateLimitState>();

// Security configuration
const SECURITY_CONFIG = {
  // Account lockout after this many consecutive failures
  LOCKOUT_THRESHOLD: 10,
  // Lockout duration (15 minutes)
  LOCKOUT_DURATION: 15 * 60 * 1000,
  // Extended lockout after multiple lockouts (1 hour)
  EXTENDED_LOCKOUT_DURATION: 60 * 60 * 1000,
  // Cooldown progression (exponential backoff)
  COOLDOWN_DURATIONS: [30000, 60000, 120000, 300000, 900000], // 30s, 1m, 2m, 5m, 15m
};

// Cleanup interval - runs every 5 minutes to remove expired entries
let cleanupIntervalId: ReturnType<typeof setInterval> | null = null;
let isInitialized = false;

/**
 * Start the cleanup interval for rate limit states
 * Removes entries that have expired (cooldownUntil in the past)
 * NOTE: Call this from app startup, not on module load
 */
export function startRateLimitCleanup(): void {
  if (cleanupIntervalId) return; // Already running
  
  isInitialized = true;
  cleanupIntervalId = setInterval(() => {
    const now = Date.now();
    let cleaned = 0;
    
    for (const [key, state] of rateLimitStates.entries()) {
      // Remove if cooldown expired and no recent activity (5+ min old)
      if (state.cooldownUntil < now && now - state.lastAttempt > 5 * 60 * 1000) {
        rateLimitStates.delete(key);
        cleaned++;
      }
    }
    
    if (cleaned > 0) {
      logger.log(`[RateLimit] Cleaned ${cleaned} expired entries`);
    }
  }, 5 * 60 * 1000); // Run every 5 minutes
}

/**
 * Stop the cleanup interval
 */
export function stopRateLimitCleanup(): void {
  if (cleanupIntervalId) {
    clearInterval(cleanupIntervalId);
    cleanupIntervalId = null;
  }
  isInitialized = false;
}

/**
 * Ensure rate limit cleanup is initialized (lazy init)
 * This is called automatically by checkRateLimit if needed
 */
function ensureInitialized(): void {
  if (!isInitialized) {
    startRateLimitCleanup();
  }
}

/**
 * Check if an action is rate limited
 * @param key - Unique identifier for the action (e.g., 'login:email@example.com')
 * @param maxAttempts - Maximum attempts allowed before cooldown (default: 5)
 * @returns Object with isAllowed flag, cooldown duration, and lockout status
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number = LIMITS.MAX_RETRY_ATTEMPTS
): { 
  isAllowed: boolean; 
  cooldownMs: number; 
  attemptsLeft: number;
  isLocked: boolean;
  lockTimeRemaining: number;
} {
  // Lazy initialization - only start cleanup when actually needed
  ensureInitialized();
  
  const now = Date.now();
  const state = rateLimitStates.get(key);

  // First attempt or rate limit expired
  if (!state || (now >= state.cooldownUntil && now >= state.lockUntil)) {
    rateLimitStates.set(key, {
      attempts: 1,
      lastAttempt: now,
      cooldownUntil: 0,
      consecutiveFailures: state?.consecutiveFailures || 0,
      isLocked: false,
      lockUntil: 0,
    });
    return {
      isAllowed: true,
      cooldownMs: 0,
      attemptsLeft: maxAttempts - 1,
      isLocked: false,
      lockTimeRemaining: 0,
    };
  }

  // Check if account is locked
  if (state.isLocked && state.lockUntil > now) {
    logger.warn(`[RateLimit] Account locked for key: ${key}`);
    return {
      isAllowed: false,
      cooldownMs: 0,
      attemptsLeft: 0,
      isLocked: true,
      lockTimeRemaining: state.lockUntil - now,
    };
  }

  // Still in cooldown
  if (state.cooldownUntil > now) {
    logger.warn(`[RateLimit] Action blocked for key: ${key}`);
    return {
      isAllowed: false,
      cooldownMs: state.cooldownUntil - now,
      attemptsLeft: 0,
      isLocked: false,
      lockTimeRemaining: 0,
    };
  }

  // Increment attempts
  const newAttempts = state.attempts + 1;
  state.attempts = newAttempts;
  state.lastAttempt = now;

  // Max attempts reached, apply cooldown
  if (newAttempts >= maxAttempts) {
    // Exponential backoff
    const cooldownIndex = Math.min(
      newAttempts - maxAttempts, 
      SECURITY_CONFIG.COOLDOWN_DURATIONS.length - 1
    );
    const cooldownMs = SECURITY_CONFIG.COOLDOWN_DURATIONS[cooldownIndex];
    
    state.cooldownUntil = now + cooldownMs;
    
    logger.warn(`[RateLimit] Rate limit exceeded for key: ${key}. Cooldown: ${cooldownMs}ms`);
    
    return {
      isAllowed: false,
      cooldownMs,
      attemptsLeft: 0,
      isLocked: false,
      lockTimeRemaining: 0,
    };
  }

  rateLimitStates.set(key, state);
  
  return {
    isAllowed: true,
    cooldownMs: 0,
    attemptsLeft: maxAttempts - newAttempts,
    isLocked: false,
    lockTimeRemaining: 0,
  };
}

/**
 * Record a failed authentication attempt
 * Triggers account lockout after too many failures
 * @param key - Unique identifier for the account
 */
export function recordFailedAttempt(key: string): {
  isLocked: boolean;
  lockDuration: number;
  failuresUntilLock: number;
} {
  ensureInitialized();
  
  const now = Date.now();
  let state = rateLimitStates.get(key);
  
  if (!state) {
    state = {
      attempts: 0,
      lastAttempt: now,
      cooldownUntil: 0,
      consecutiveFailures: 1,
      isLocked: false,
      lockUntil: 0,
    };
  } else {
    state.consecutiveFailures++;
    state.lastAttempt = now;
  }
  
  // Check for lockout threshold
  if (state.consecutiveFailures >= SECURITY_CONFIG.LOCKOUT_THRESHOLD) {
    // Use extended lockout for repeat offenders
    const lockDuration = state.isLocked 
      ? SECURITY_CONFIG.EXTENDED_LOCKOUT_DURATION 
      : SECURITY_CONFIG.LOCKOUT_DURATION;
      
    state.isLocked = true;
    state.lockUntil = now + lockDuration;
    
    logger.warn(`[RateLimit] ACCOUNT LOCKED for key: ${key}. Duration: ${lockDuration}ms`);
    
    rateLimitStates.set(key, state);
    
    return {
      isLocked: true,
      lockDuration,
      failuresUntilLock: 0,
    };
  }
  
  rateLimitStates.set(key, state);
  
  return {
    isLocked: false,
    lockDuration: 0,
    failuresUntilLock: SECURITY_CONFIG.LOCKOUT_THRESHOLD - state.consecutiveFailures,
  };
}

/**
 * Reset rate limit for a key (call after successful auth)
 * @param key - The key to reset
 */
export function resetRateLimit(key: string): void {
  const state = rateLimitStates.get(key);
  if (state) {
    // Reset attempts and failures but keep record
    state.attempts = 0;
    state.cooldownUntil = 0;
    state.consecutiveFailures = 0;
    state.isLocked = false;
    state.lockUntil = 0;
    rateLimitStates.set(key, state);
  }
  logger.log(`[RateLimit] Reset for key: ${key}`);
}

/**
 * Clear all rate limits (useful for testing or admin actions)
 */
export function clearAllRateLimits(): void {
  rateLimitStates.clear();
  logger.log('[RateLimit] Cleared all rate limits');
}

/**
 * Format cooldown duration for user display
 * @param ms - Cooldown milliseconds
 * @returns Formatted string (e.g., "30 seconds", "2 minutes")
 */
export function formatCooldown(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  
  if (seconds < 60) {
    return `${seconds} second${seconds !== 1 ? 's' : ''}`;
  }
  
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
}

/**
 * Custom hook for rate limiting in React components
 * Enhanced with lockout support
 */
export function useRateLimit(key: string, maxAttempts?: number) {
  const [isLimited, setIsLimited] = useState(false);
  const [cooldownMs, setCooldownMs] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(maxAttempts || LIMITS.MAX_RETRY_ATTEMPTS);
  const [isLocked, setIsLocked] = useState(false);
  const [lockTimeRemaining, setLockTimeRemaining] = useState(0);

  const check = useCallback(() => {
    const result = checkRateLimit(key, maxAttempts);
    setIsLimited(!result.isAllowed);
    setCooldownMs(result.cooldownMs);
    setAttemptsLeft(result.attemptsLeft);
    setIsLocked(result.isLocked);
    setLockTimeRemaining(result.lockTimeRemaining);
    return result;
  }, [key, maxAttempts]);

  const recordFailure = useCallback(() => {
    const result = recordFailedAttempt(key);
    setIsLocked(result.isLocked);
    if (result.isLocked) {
      setLockTimeRemaining(result.lockDuration);
    }
    return result;
  }, [key]);

  const reset = useCallback(() => {
    resetRateLimit(key);
    setIsLimited(false);
    setCooldownMs(0);
    setAttemptsLeft(maxAttempts || LIMITS.MAX_RETRY_ATTEMPTS);
    setIsLocked(false);
    setLockTimeRemaining(0);
  }, [key, maxAttempts]);

  return {
    isLimited,
    cooldownMs,
    attemptsLeft,
    isLocked,
    lockTimeRemaining,
    check,
    recordFailure,
    reset,
    formatCooldown: () => formatCooldown(cooldownMs),
    formatLockTime: () => formatCooldown(lockTimeRemaining),
  };
}

/**
 * Get security configuration (for testing/admin)
 */
export function getSecurityConfig() {
  return { ...SECURITY_CONFIG };
}
