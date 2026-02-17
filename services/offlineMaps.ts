/**
 * Offline Maps Service
 *
 * Manages offline map tile packs for the BSU campus area.
 * Allows users to download map tiles for use without internet.
 *
 * Uses @rnmapbox/maps OfflineManager API.
 *
 * @see https://github.com/rnmapbox/maps/blob/main/docs/OfflineManager.md
 */

import { LOCATION } from "@/constants/config";
import { logger } from "@/utils/logger";
import MapboxGL from "@rnmapbox/maps";

// ============================================================================
// Types
// ============================================================================

export interface OfflinePackMetadata {
  name: string;
  createdAt: string;
  version: number;
  bounds: OfflinePackBounds;
  minZoom: number;
  maxZoom: number;
  styleURL: string;
}

export interface OfflinePackBounds {
  ne: [number, number]; // [longitude, latitude]
  sw: [number, number]; // [longitude, latitude]
}

export interface OfflinePackProgress {
  name: string;
  state: "inactive" | "active" | "complete" | "invalid" | "unknown";
  percentage: number;
  completedResourceCount: number;
  completedResourceSize: number;
  completedTileCount: number;
  completedTileSize: number;
  requiredResourceCount: number;
  requiredResourceSize: number;
}

export interface OfflinePack {
  name: string;
  bounds: OfflinePackBounds;
  metadata: OfflinePackMetadata;
  status: OfflinePackProgress;
}

export interface DownloadOptions {
  /** Pack name (unique identifier) */
  name: string;
  /** Map style URL */
  styleURL?: string;
  /** Bounding box for download area */
  bounds?: OfflinePackBounds;
  /** Minimum zoom level */
  minZoom?: number;
  /** Maximum zoom level */
  maxZoom?: number;
  /** Progress callback */
  onProgress?: (progress: OfflinePackProgress) => void;
}

export interface OfflineMapResult {
  success: boolean;
  error?: string;
}

// ============================================================================
// Constants
// ============================================================================

// BSU Campus bounds with padding
export const BSU_OFFLINE_BOUNDS: OfflinePackBounds = {
  // Northeast corner (top-right)
  ne: [120.822, 14.864],
  // Southwest corner (bottom-left)
  sw: [120.808, 14.852],
};

// Default pack name for BSU campus
export const BSU_PACK_NAME = "bsu-campus-offline";

// Style URLs
export const MAP_STYLES = {
  streets: "mapbox://styles/mapbox/streets-v12",
  outdoors: "mapbox://styles/mapbox/outdoors-v12",
  light: "mapbox://styles/mapbox/light-v11",
  dark: "mapbox://styles/mapbox/dark-v11",
  satellite: "mapbox://styles/mapbox/satellite-streets-v12",
} as const;

// Recommended zoom levels for campus-scale offline maps
const DEFAULT_MIN_ZOOM = 14;
const DEFAULT_MAX_ZOOM = 18;

// Estimated size per tile at different zoom levels (in KB)
const TILE_SIZE_ESTIMATES: Record<number, number> = {
  14: 25,
  15: 30,
  16: 35,
  17: 40,
  18: 50,
};

function normalizePackState(
  rawState: unknown,
  percentage?: number,
): OfflinePackProgress["state"] {
  if (typeof rawState === "string") {
    const lowered = rawState.toLowerCase();
    if (
      lowered === "inactive" ||
      lowered === "active" ||
      lowered === "complete" ||
      lowered === "invalid"
    ) {
      return lowered;
    }
  }

  if (typeof rawState === "number") {
    if (rawState === 0) return "inactive";
    if (rawState === 1) return "active";
    if (rawState === 2) return "complete";
    if (rawState === 3) return "invalid";
  }

  if (typeof percentage === "number" && percentage >= 100) {
    return "complete";
  }

  return "unknown";
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Estimate download size for a region
 */
export function estimateDownloadSize(
  bounds: OfflinePackBounds,
  minZoom: number,
  maxZoom: number,
): { tiles: number; sizeMB: number } {
  let totalTiles = 0;

  for (let z = minZoom; z <= maxZoom; z++) {
    // Calculate number of tiles at this zoom level
    const [neLon, neLat] = bounds.ne;
    const [swLon, swLat] = bounds.sw;

    // Convert lat/lon to tile coordinates
    const n = Math.pow(2, z);
    const xMin = Math.floor(((swLon + 180) / 360) * n);
    const xMax = Math.floor(((neLon + 180) / 360) * n);
    const yMin = Math.floor(
      ((1 -
        Math.log(
          Math.tan((neLat * Math.PI) / 180) +
            1 / Math.cos((neLat * Math.PI) / 180),
        ) /
          Math.PI) /
        2) *
        n,
    );
    const yMax = Math.floor(
      ((1 -
        Math.log(
          Math.tan((swLat * Math.PI) / 180) +
            1 / Math.cos((swLat * Math.PI) / 180),
        ) /
          Math.PI) /
        2) *
        n,
    );

    const tilesAtZoom = (xMax - xMin + 1) * (yMax - yMin + 1);
    totalTiles += tilesAtZoom;
  }

  // Estimate size based on average tile size
  const avgTileSize =
    Object.values(TILE_SIZE_ESTIMATES).reduce((a, b) => a + b, 0) /
    Object.keys(TILE_SIZE_ESTIMATES).length;
  const sizeMB = (totalTiles * avgTileSize) / 1024;

  return {
    tiles: totalTiles,
    sizeMB: Math.round(sizeMB * 10) / 10,
  };
}

// ============================================================================
// Pack Management
// ============================================================================

/**
 * Get all downloaded offline packs
 */
export async function getOfflinePacks(): Promise<OfflinePack[]> {
  try {
    const packs = await MapboxGL.offlineManager.getPacks();

    if (!packs || packs.length === 0) {
      return [];
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (packs as any[]).map((pack) => {
      const rawStatus = pack.status || {};
      const statusPercentage =
        typeof rawStatus.percentage === "number" ? rawStatus.percentage : 0;

      return {
      name: pack.name || "unknown",
      bounds: pack.bounds || { ne: [0, 0], sw: [0, 0] },
      metadata:
        typeof pack.metadata === "string"
          ? JSON.parse(pack.metadata)
          : pack.metadata || {},
      status: {
        name: rawStatus.name || pack.name || "unknown",
        state: normalizePackState(rawStatus.state, statusPercentage),
        percentage: statusPercentage,
        completedResourceCount: rawStatus.completedResourceCount || 0,
        completedResourceSize: rawStatus.completedResourceSize || 0,
        completedTileCount: rawStatus.completedTileCount || 0,
        completedTileSize: rawStatus.completedTileSize || 0,
        requiredResourceCount: rawStatus.requiredResourceCount || 0,
        requiredResourceSize: rawStatus.requiredResourceSize || 0,
      },
      };
    });
  } catch (error) {
    logger.error("[OfflineMaps] Error getting packs:", error);
    return [];
  }
}

/**
 * Check if BSU campus pack is downloaded
 */
export async function isBSUPackDownloaded(): Promise<boolean> {
  try {
    const packs = await getOfflinePacks();
    const bsuPack = packs.find((p) => p.name === BSU_PACK_NAME);
    return bsuPack?.status?.state === "complete";
  } catch (error) {
    logger.error("[OfflineMaps] Error checking BSU pack:", error);
    return false;
  }
}

/**
 * Get BSU pack download progress (0-100)
 */
export async function getBSUPackProgress(): Promise<number> {
  try {
    const packs = await getOfflinePacks();
    const bsuPack = packs.find((p) => p.name === BSU_PACK_NAME);
    return bsuPack?.status?.percentage ?? 0;
  } catch (_error) {
    return 0;
  }
}

// ============================================================================
// Download Management
// ============================================================================

/**
 * Download BSU campus offline map pack
 */
export async function downloadBSUCampus(
  onProgress?: (progress: OfflinePackProgress) => void,
  styleURL: string = MAP_STYLES.streets,
): Promise<OfflineMapResult> {
  return downloadOfflinePack({
    name: BSU_PACK_NAME,
    styleURL,
    bounds: BSU_OFFLINE_BOUNDS,
    minZoom: DEFAULT_MIN_ZOOM,
    maxZoom: DEFAULT_MAX_ZOOM,
    onProgress,
  });
}

/**
 * Download a custom offline map pack
 */
export async function downloadOfflinePack(
  options: DownloadOptions,
): Promise<OfflineMapResult> {
  const {
    name,
    styleURL = MAP_STYLES.streets,
    bounds = BSU_OFFLINE_BOUNDS,
    minZoom = DEFAULT_MIN_ZOOM,
    maxZoom = DEFAULT_MAX_ZOOM,
    onProgress,
  } = options;

  logger.log("[OfflineMaps] Starting download:", {
    name,
    bounds,
    minZoom,
    maxZoom,
  });

  const estimate = estimateDownloadSize(bounds, minZoom, maxZoom);
  logger.log("[OfflineMaps] Estimated size:", estimate);

  try {
    // Check if pack already exists and delete it first
    const existingPacks = await getOfflinePacks();
    const existingPack = existingPacks.find((p) => p.name === name);

    if (existingPack) {
      logger.log("[OfflineMaps] Pack already exists, deleting first:", name);
      try {
        await MapboxGL.offlineManager.deletePack(name);
        logger.log("[OfflineMaps] Existing pack deleted:", name);
      } catch (deleteError) {
        logger.warn(
          "[OfflineMaps] Failed to delete existing pack:",
          deleteError,
        );
        // Continue anyway - the pack might be in a bad state
      }
    }

    // Create metadata for the pack
    const metadata: OfflinePackMetadata = {
      name,
      createdAt: new Date().toISOString(),
      version: 1,
      bounds,
      minZoom,
      maxZoom,
      styleURL,
    };

    // Set up progress listener - compatible with @rnmapbox/maps types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const progressListener = (pack: any, status: any) => {
      if (pack?.name === name || status?.name === name) {
        logger.log("[OfflineMaps] Progress:", {
          name,
          percentage: status.percentage,
          state: status.state,
        });
        // Convert to our OfflinePackProgress type
        const normalizedState = normalizePackState(
          status.state,
          status.percentage,
        );

        const progress: OfflinePackProgress = {
          name: status.name || name,
          state: normalizedState,
          percentage: status.percentage || 0,
          completedResourceCount: status.completedResourceCount || 0,
          completedResourceSize: status.completedResourceSize || 0,
          completedTileCount: status.completedTileCount || 0,
          completedTileSize: status.completedTileSize || 0,
          requiredResourceCount: status.requiredResourceCount || 0,
          requiredResourceSize: status.requiredResourceSize || 0,
        };
        onProgress?.(progress);
      }
    };

    // Subscribe to progress events
    await MapboxGL.offlineManager.subscribe(name, progressListener);

    // Create the offline pack
    await MapboxGL.offlineManager.createPack(
      {
        name,
        styleURL,
        bounds: [bounds.ne, bounds.sw],
        minZoom,
        maxZoom,
        metadata: metadata as unknown as Record<string, unknown>,
      },
      progressListener,
    );

    logger.log("[OfflineMaps] Pack created successfully:", name);

    return { success: true };
  } catch (error) {
    logger.error("[OfflineMaps] Download error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Download failed",
    };
  }
}

/**
 * Pause an active download
 */
export async function pauseDownload(name: string): Promise<OfflineMapResult> {
  try {
    const pack = await MapboxGL.offlineManager.getPack(name);
    if (pack) {
      await pack.pause();
      logger.log("[OfflineMaps] Paused:", name);
      return { success: true };
    }
    return { success: false, error: "Pack not found" };
  } catch (error) {
    logger.error("[OfflineMaps] Pause error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Pause failed",
    };
  }
}

/**
 * Resume a paused download
 */
export async function resumeDownload(name: string): Promise<OfflineMapResult> {
  try {
    const pack = await MapboxGL.offlineManager.getPack(name);
    if (pack) {
      await pack.resume();
      logger.log("[OfflineMaps] Resumed:", name);
      return { success: true };
    }
    return { success: false, error: "Pack not found" };
  } catch (error) {
    logger.error("[OfflineMaps] Resume error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Resume failed",
    };
  }
}

/**
 * Delete an offline pack
 */
export async function deletePack(name: string): Promise<OfflineMapResult> {
  try {
    await MapboxGL.offlineManager.deletePack(name);
    logger.log("[OfflineMaps] Deleted:", name);
    return { success: true };
  } catch (error) {
    logger.error("[OfflineMaps] Delete error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Delete failed",
    };
  }
}

/**
 * Delete BSU campus pack
 */
export async function deleteBSUCampus(): Promise<OfflineMapResult> {
  return deletePack(BSU_PACK_NAME);
}

/**
 * Reset the pack database (use with caution!)
 */
export async function resetDatabase(): Promise<OfflineMapResult> {
  try {
    await MapboxGL.offlineManager.resetDatabase();
    logger.log("[OfflineMaps] Database reset");
    return { success: true };
  } catch (error) {
    logger.error("[OfflineMaps] Reset error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Reset failed",
    };
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get estimated download info for BSU campus
 */
export function getBSUDownloadInfo(): {
  tiles: number;
  sizeMB: number;
  bounds: OfflinePackBounds;
} {
  const estimate = estimateDownloadSize(
    BSU_OFFLINE_BOUNDS,
    DEFAULT_MIN_ZOOM,
    DEFAULT_MAX_ZOOM,
  );

  return {
    ...estimate,
    bounds: BSU_OFFLINE_BOUNDS,
  };
}

/**
 * Create bounds from center point and radius in meters
 */
export function createBoundsFromCenter(
  center: { latitude: number; longitude: number },
  radiusMeters: number,
): OfflinePackBounds {
  // Approximate conversion: 1 degree ≈ 111,320 meters
  const latDelta = radiusMeters / 111320;
  const lonDelta =
    radiusMeters / (111320 * Math.cos((center.latitude * Math.PI) / 180));

  return {
    ne: [center.longitude + lonDelta, center.latitude + latDelta],
    sw: [center.longitude - lonDelta, center.latitude - latDelta],
  };
}

/**
 * Create bounds around BSU with custom radius
 */
export function createBSUBounds(radiusMeters: number = 500): OfflinePackBounds {
  return createBoundsFromCenter(
    {
      latitude: LOCATION.BSU_COORDINATES.latitude,
      longitude: LOCATION.BSU_COORDINATES.longitude,
    },
    radiusMeters,
  );
}
