/**
 * Rate Limiting Utility
 * Prevents brute force attacks on auth endpoints
 * Industry Standard: Instagram, Twitter pattern (exponential backoff)
 */

import { LIMITS } from '@/constants/config';
import { logger } from '@/utils/logger';
import { useCallback, useState } from 'react';

interface RateLimitState {
  attempts: number;
  lastAttempt: number;
  cooldownUntil: number;
}

const rateLimitStates = new Map<string, RateLimitState>();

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
 * @returns Object with isAllowed flag and cooldown duration
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number = LIMITS.MAX_RETRY_ATTEMPTS
): { isAllowed: boolean; cooldownMs: number; attemptsLeft: number } {
  // Lazy initialization - only start cleanup when actually needed
  ensureInitialized();
  
  const now = Date.now();
  const state = rateLimitStates.get(key);

  // First attempt or rate limit expired
  if (!state || now >= state.cooldownUntil) {
    rateLimitStates.set(key, {
      attempts: 1,
      lastAttempt: now,
      cooldownUntil: 0,
    });
    return {
      isAllowed: true,
      cooldownMs: 0,
      attemptsLeft: maxAttempts - 1,
    };
  }

  // Still in cooldown
  if (state.cooldownUntil > now) {
    logger.warn(`[RateLimit] Action blocked for key: ${key}`);
    return {
      isAllowed: false,
      cooldownMs: state.cooldownUntil - now,
      attemptsLeft: 0,
    };
  }

  // Increment attempts
  const newAttempts = state.attempts + 1;
  state.attempts = newAttempts;
  state.lastAttempt = now;

  // Max attempts reached, apply cooldown
  if (newAttempts >= maxAttempts) {
    // Exponential backoff: 30s, 1m, 2m, 5m, 15m
    const cooldownDurations = [30000, 60000, 120000, 300000, 900000];
    const cooldownIndex = Math.min(newAttempts - maxAttempts, cooldownDurations.length - 1);
    const cooldownMs = cooldownDurations[cooldownIndex];
    
    state.cooldownUntil = now + cooldownMs;
    
    logger.warn(`[RateLimit] Rate limit exceeded for key: ${key}. Cooldown: ${cooldownMs}ms`);
    
    return {
      isAllowed: false,
      cooldownMs,
      attemptsLeft: 0,
    };
  }

  rateLimitStates.set(key, state);
  
  return {
    isAllowed: true,
    cooldownMs: 0,
    attemptsLeft: maxAttempts - newAttempts,
  };
}

/**
 * Reset rate limit for a key (call after successful auth)
 * @param key - The key to reset
 */
export function resetRateLimit(key: string): void {
  rateLimitStates.delete(key);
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
 */
export function useRateLimit(key: string, maxAttempts?: number) {
  const [isLimited, setIsLimited] = useState(false);
  const [cooldownMs, setCooldownMs] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(maxAttempts || LIMITS.MAX_RETRY_ATTEMPTS);

  const check = useCallback(() => {
    const result = checkRateLimit(key, maxAttempts);
    setIsLimited(!result.isAllowed);
    setCooldownMs(result.cooldownMs);
    setAttemptsLeft(result.attemptsLeft);
    return result;
  }, [key, maxAttempts]);

  const reset = useCallback(() => {
    resetRateLimit(key);
    setIsLimited(false);
    setCooldownMs(0);
    setAttemptsLeft(maxAttempts || LIMITS.MAX_RETRY_ATTEMPTS);
  }, [key, maxAttempts]);

  return {
    isLimited,
    cooldownMs,
    attemptsLeft,
    check,
    reset,
    formatCooldown: () => formatCooldown(cooldownMs),
  };
}
