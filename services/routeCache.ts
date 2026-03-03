/**
 * Route Cache Service
 *
 * Caches Mapbox Directions API responses so they can be reused offline.
 * Routes are keyed by a quantized (origin, destination) pair so that
 * nearby starts still hit the cache.
 *
 * Cache entries persist via MMKV and have a generous TTL (7 days)
 * because campus road networks rarely change.
 */

import { getItem, removeItem, setItem } from "@/services/mmkvStorage";
import { logger } from "@/utils/logger";

// ============================================================================
// Types
// ============================================================================

export interface CachedRoute {
  /** GeoJSON LineString coordinates [lng, lat][] */
  coordinates: [number, number][];
  /** Total route distance in meters */
  distance: number;
  /** Total route duration in seconds */
  duration: number;
  /** Serialised route steps */
  steps: CachedRouteStep[];
  /** ISO timestamp when cached */
  cachedAt: string;
  /** Destination ID for validation */
  destinationId: string;
}

export interface CachedRouteStep {
  distance: number;
  duration: number;
  maneuver: {
    type: string;
    modifier?: string;
    instruction: string;
    bearing_before: number;
    bearing_after: number;
    location: [number, number];
  };
  name?: string;
}

// ============================================================================
// Constants
// ============================================================================

const CACHE_PREFIX = "route_cache_v2:";
const CACHE_INDEX_KEY = "route_cache_index_v2";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_CACHE_ENTRIES = 100;
/**
 * Origins are quantised to a ~25 m grid so that small GPS drift
 * still produces a cache hit.  At latitude ≈ 14.86°:
 *   0.00025° lat ≈ 27.8 m
 *   0.00025° lng ≈ 26.8 m
 */
const ORIGIN_QUANTIZE_STEP = 0.00025;

// ============================================================================
// Key helpers
// ============================================================================

function quantize(value: number): number {
  return Math.round(value / ORIGIN_QUANTIZE_STEP) * ORIGIN_QUANTIZE_STEP;
}

function buildKey(
  origin: { latitude: number; longitude: number },
  destinationId: string,
): string {
  const qLat = quantize(origin.latitude).toFixed(5);
  const qLng = quantize(origin.longitude).toFixed(5);
  return `${CACHE_PREFIX}${qLat},${qLng}:${destinationId}`;
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Save a Mapbox Directions API result to cache.
 */
export function cacheRoute(
  origin: { latitude: number; longitude: number },
  destinationId: string,
  coordinates: [number, number][],
  distance: number,
  duration: number,
  steps: CachedRouteStep[],
): void {
  try {
    const key = buildKey(origin, destinationId);

    const entry: CachedRoute = {
      coordinates,
      distance,
      duration,
      steps,
      cachedAt: new Date().toISOString(),
      destinationId,
    };

    setItem(key, entry);

    // Update index
    const index = getItem<string[]>(CACHE_INDEX_KEY) ?? [];
    if (!index.includes(key)) {
      index.push(key);
      // Evict oldest entries if over limit
      while (index.length > MAX_CACHE_ENTRIES) {
        const evicted = index.shift()!;
        removeItem(evicted);
      }
      setItem(CACHE_INDEX_KEY, index);
    }

    logger.log("[RouteCache] Cached route", {
      key: key.replace(CACHE_PREFIX, ""),
      distance: `${(distance / 1000).toFixed(2)} km`,
    });
  } catch (error) {
    logger.warn("[RouteCache] Failed to cache route:", error);
  }
}

/**
 * Retrieve a cached route, or null if not available / expired.
 */
export function getCachedRoute(
  origin: { latitude: number; longitude: number },
  destinationId: string,
): CachedRoute | null {
  try {
    const key = buildKey(origin, destinationId);
    const entry = getItem<CachedRoute>(key);

    if (!entry) return null;

    // Check TTL
    const age = Date.now() - new Date(entry.cachedAt).getTime();
    if (age > CACHE_TTL_MS) {
      removeItem(key);
      return null;
    }

    logger.log("[RouteCache] Cache hit", {
      key: key.replace(CACHE_PREFIX, ""),
      age: `${Math.round(age / 60000)} min`,
    });
    return entry;
  } catch (error) {
    logger.warn("[RouteCache] Failed to read cache:", error);
    return null;
  }
}

/**
 * Clear all cached routes.
 */
export function clearRouteCache(): void {
  try {
    const index = getItem<string[]>(CACHE_INDEX_KEY) ?? [];
    for (const key of index) {
      removeItem(key);
    }
    removeItem(CACHE_INDEX_KEY);
    logger.log("[RouteCache] Cache cleared");
  } catch (error) {
    logger.warn("[RouteCache] Failed to clear cache:", error);
  }
}
