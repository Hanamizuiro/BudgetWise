/**
 * useRestaurant Hook
 *
 * Centralized hook for restaurant data fetching and management.
 * Handles loading states, error handling, caching, and real-time updates.
 *
 * Usage:
 * ```typescript
 * const { restaurant, isLoading, error, refresh } = useRestaurant(restaurantId);
 * ```
 */

import { DiningSpot } from "@/services/restaurantService";
import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";
import { measurePerformance } from "@/utils/performance";
import { useCallback, useEffect, useRef, useState } from "react";

export interface UseRestaurantResult {
  restaurant: DiningSpot | null;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

const restaurantCache = new Map<
  string,
  { data: DiningSpot; timestamp: number }
>();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
const MAX_CACHE_SIZE = 50; // Limit cache size to prevent memory issues

/**
 * Set cache entry with LRU eviction
 * Removes oldest entry when cache exceeds max size
 */
function setCacheWithLimit(key: string, data: DiningSpot): void {
  // Remove oldest entry if at capacity
  if (restaurantCache.size >= MAX_CACHE_SIZE && !restaurantCache.has(key)) {
    const oldestKey = restaurantCache.keys().next().value;
    if (oldestKey) {
      restaurantCache.delete(oldestKey);
      logger.log(`[useRestaurant] Cache evicted: ${oldestKey}`);
    }
  }
  restaurantCache.set(key, { data, timestamp: Date.now() });
}

export function useRestaurant(
  restaurantId: string | null = null,
): UseRestaurantResult {
  const [restaurant, setRestaurant] = useState<DiningSpot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const isMountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchRestaurant = useCallback(async () => {
    if (!restaurantId) {
      if (isMountedRef.current) {
        setRestaurant(null);
        setIsLoading(false);
      }
      return;
    }

    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }

      // Check cache first
      const cached = restaurantCache.get(restaurantId);
      if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        logger.log(`[useRestaurant] Using cached data for ${restaurantId}`);
        if (isMountedRef.current) {
          setRestaurant(cached.data);
          setIsLoading(false);
        }
        return;
      }

      // Fetch from database with performance tracking
      const data = await measurePerformance(
        "fetchRestaurant",
        async () => {
          const { data, error: fetchError } = await supabase
            .from("dining_spots")
            .select("*")
            .eq("id", restaurantId)
            .maybeSingle();

          if (fetchError) throw fetchError;
          if (!data) throw new Error("Restaurant not found");
          return data as DiningSpot;
        },
        { restaurantId },
      );

      // Update cache with LRU eviction
      setCacheWithLimit(restaurantId, data);

      if (isMountedRef.current) {
        setRestaurant(data);
      }
      logger.log(`[useRestaurant] Fetched restaurant: ${data.name}`);
    } catch (err) {
      const error =
        err instanceof Error ? err : new Error("Failed to fetch restaurant");
      logger.error("[useRestaurant] Error:", error);
      if (isMountedRef.current) {
        setError(error);
        setRestaurant(null);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [restaurantId]);

  const refresh = useCallback(async () => {
    if (restaurantId) {
      restaurantCache.delete(restaurantId); // Clear cache
      await fetchRestaurant();
    }
  }, [restaurantId, fetchRestaurant]);

  useEffect(() => {
    fetchRestaurant();
  }, [fetchRestaurant]);

  return { restaurant, isLoading, error, refresh };
}

/**
 * Clear restaurant cache (useful for logout or app reset)
 */
export function clearRestaurantCache(): void {
  restaurantCache.clear();
  logger.log("[useRestaurant] Cache cleared");
}
