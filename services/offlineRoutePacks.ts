import { Favorite, getFavorites } from "@/services/favoritesService";
import { getRestaurantMenu } from "@/services/menuService";
import {
  createBoundsFromCenter,
  deletePack,
  downloadOfflinePack,
  estimateDownloadSize,
  getOfflinePacks,
  MAP_STYLES,
  OfflinePackBounds,
  OfflinePackProgress,
} from "@/services/offlineMaps";
import {
  cacheDiningSpots,
  cacheFavorites,
  getCachedDiningSpotsOffline,
  getCachedFavorites,
  updateLastSyncTime,
} from "@/services/offlineCache";
import { DiningSpot, getDiningSpots } from "@/services/restaurantService";
import { LOCATION } from "@/constants/config";
import { logger } from "@/utils/logger";

export interface OfflineRouteZone {
  id: string;
  name: string;
  radiusMeters: number;
  packName: string;
  bounds: OfflinePackBounds;
}

export interface DownloadRoutePackResult {
  success: boolean;
  error?: string;
}

export const OFFLINE_ROUTE_ZONES: OfflineRouteZone[] = [
  {
    id: "core",
    name: "Core Campus",
    radiusMeters: 550,
    packName: "route-pack-core-campus",
    bounds: createBoundsFromCenter(LOCATION.BSU_COORDINATES, 550),
  },
  {
    id: "north",
    name: "North Loop",
    radiusMeters: 700,
    packName: "route-pack-north-loop",
    bounds: createBoundsFromCenter(
      {
        latitude: LOCATION.BSU_COORDINATES.latitude + 0.0035,
        longitude: LOCATION.BSU_COORDINATES.longitude - 0.0012,
      },
      700,
    ),
  },
  {
    id: "south",
    name: "South Loop",
    radiusMeters: 700,
    packName: "route-pack-south-loop",
    bounds: createBoundsFromCenter(
      {
        latitude: LOCATION.BSU_COORDINATES.latitude - 0.0036,
        longitude: LOCATION.BSU_COORDINATES.longitude + 0.001,
      },
      700,
    ),
  },
];

const DEFAULT_MIN_ZOOM = 14;
const DEFAULT_MAX_ZOOM = 18;
const MENU_PREFETCH_CONCURRENCY = 4;

function isSpotInBounds(spot: DiningSpot, bounds: OfflinePackBounds): boolean {
  const [neLon, neLat] = bounds.ne;
  const [swLon, swLat] = bounds.sw;
  return (
    spot.latitude >= swLat &&
    spot.latitude <= neLat &&
    spot.longitude >= swLon &&
    spot.longitude <= neLon
  );
}

function mergeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  items.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

async function prefetchMenusForSpots(spots: DiningSpot[]): Promise<void> {
  for (let i = 0; i < spots.length; i += MENU_PREFETCH_CONCURRENCY) {
    const chunk = spots.slice(i, i + MENU_PREFETCH_CONCURRENCY);
    await Promise.all(
      chunk.map(async (spot) => {
        try {
          await getRestaurantMenu(spot.id);
        } catch (error) {
          logger.warn("[OfflineRoutePacks] Menu prefetch failed:", {
            spotId: spot.id,
            error,
          });
        }
      }),
    );
  }
}

async function prefetchZoneData(
  userId: string | null,
  zone: OfflineRouteZone,
): Promise<void> {
  try {
    const freshSpots = await getDiningSpots(undefined, "none");
    const zoneSpots = freshSpots.filter((spot) => isSpotInBounds(spot, zone.bounds));

    const existingSpots = (await getCachedDiningSpotsOffline()) || [];
    await cacheDiningSpots(mergeById([...existingSpots, ...zoneSpots]));

    if (userId) {
      const favoritesResult = await getFavorites(userId, { page: 1, pageSize: 300 });
      if (!favoritesResult.error && favoritesResult.data.length > 0) {
        const zoneSpotIds = new Set(zoneSpots.map((spot) => spot.id));
        const zoneFavorites = favoritesResult.data.filter(
          (favorite) =>
            !!favorite.dining_spot_id && zoneSpotIds.has(favorite.dining_spot_id),
        );
        const existingFavorites = (await getCachedFavorites(userId)) || [];
        await cacheFavorites(
          userId,
          mergeById<Favorite>([...existingFavorites, ...zoneFavorites]),
        );
      }
    }

    await prefetchMenusForSpots(zoneSpots);
    await updateLastSyncTime();
  } catch (error) {
    logger.warn("[OfflineRoutePacks] Data prefetch failed (non-blocking):", error);
  }
}

export function getOfflineRouteZones(): OfflineRouteZone[] {
  return OFFLINE_ROUTE_ZONES;
}

export function getRouteZoneById(zoneId: string): OfflineRouteZone | null {
  return OFFLINE_ROUTE_ZONES.find((zone) => zone.id === zoneId) ?? null;
}

export function getRoutePackEstimate(zoneId: string): { tiles: number; sizeMB: number } {
  const zone = getRouteZoneById(zoneId);
  if (!zone) {
    return { tiles: 0, sizeMB: 0 };
  }
  return estimateDownloadSize(zone.bounds, DEFAULT_MIN_ZOOM, DEFAULT_MAX_ZOOM);
}

export async function isRoutePackDownloaded(zoneId: string): Promise<boolean> {
  const zone = getRouteZoneById(zoneId);
  if (!zone) return false;
  const packs = await getOfflinePacks();
  return packs.some((pack) => pack.name === zone.packName && pack.status.state === "complete");
}

export async function getRoutePackProgress(zoneId: string): Promise<OfflinePackProgress | null> {
  const zone = getRouteZoneById(zoneId);
  if (!zone) return null;
  const packs = await getOfflinePacks();
  const pack = packs.find((candidate) => candidate.name === zone.packName);
  return pack?.status ?? null;
}

export async function downloadOfflineRoutePack(
  zoneId: string,
  userId: string | null,
  onProgress?: (progress: OfflinePackProgress) => void,
  styleURL: string = MAP_STYLES.streets,
): Promise<DownloadRoutePackResult> {
  const zone = getRouteZoneById(zoneId);
  if (!zone) {
    return { success: false, error: "Unknown route pack zone" };
  }

  const result = await downloadOfflinePack({
    name: zone.packName,
    styleURL,
    bounds: zone.bounds,
    minZoom: DEFAULT_MIN_ZOOM,
    maxZoom: DEFAULT_MAX_ZOOM,
    onProgress,
  });

  if (!result.success) {
    return { success: false, error: result.error };
  }

  void prefetchZoneData(userId, zone);

  return { success: true };
}

export async function deleteOfflineRoutePack(
  zoneId: string,
): Promise<DownloadRoutePackResult> {
  const zone = getRouteZoneById(zoneId);
  if (!zone) {
    return { success: false, error: "Unknown route pack zone" };
  }

  const result = await deletePack(zone.packName);
  return result.success
    ? { success: true }
    : { success: false, error: result.error };
}
