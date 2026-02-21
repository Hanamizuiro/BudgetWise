/**
 * Mapbox Isochrone Service
 *
 * Provides isochrone (travel-time polygon) functionality to show
 * "reachable areas within X minutes" from a given location.
 *
 * Perfect for BudgetWise's "dining spots within 5-min walk" feature.
 *
 * @see https://docs.mapbox.com/api/navigation/isochrone/
 */

import { logger } from "@/utils/logger";
import Constants from "expo-constants";

// ============================================================================
// Timeout Helper
// ============================================================================

const FETCH_TIMEOUT_MS = 15000; // 15 seconds (isochrone computation can be slower)

/**
 * Fetch with timeout to prevent hanging requests
 */
async function fetchWithTimeout(
  url: string,
  options?: RequestInit,
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================================
// Types
// ============================================================================

export type IsochroneProfile = "walking" | "cycling" | "driving";

export interface IsochroneOptions {
  /** Travel mode */
  profile?: IsochroneProfile;
  /** Time in minutes (max 60) */
  minutes: number;
  /** Whether to return polygon (true) or linestring (false) */
  polygons?: boolean;
  /** Denoise factor 0-1 (higher = smoother) */
  denoise?: number;
  /** Generalize tolerance in meters */
  generalize?: number;
}

export interface IsochroneFeature {
  type: "Feature";
  properties: {
    /** Contour value in minutes */
    contour: number;
    /** Color for this contour (hex) */
    color: string;
    /** Opacity 0-1 */
    opacity: number;
    /** Fill color for polygon */
    fill: string;
    /** Fill opacity */
    "fill-opacity": number;
    /** Metric value */
    metric: "time";
  };
  geometry: {
    type: "Polygon" | "LineString";
    coordinates: number[][][] | number[][];
  };
}

export interface IsochroneResponse {
  type: "FeatureCollection";
  features: IsochroneFeature[];
}

export interface IsochroneResult {
  success: boolean;
  data: IsochroneResponse | null;
  error?: string;
}

// ============================================================================
// Constants
// ============================================================================

const ISOCHRONE_BASE_URL = "https://api.mapbox.com/isochrone/v1/mapbox";

// Default colors for different time ranges (5, 10, 15, 20 min)
export const ISOCHRONE_COLORS: Record<number, string> = {
  5: "#22c55e", // green - very close
  10: "#84cc16", // lime - close
  15: "#eab308", // yellow - moderate
  20: "#f97316", // orange - far
  30: "#ef4444", // red - very far
};

// ============================================================================
// Helper Functions
// ============================================================================

const getAccessToken = (): string => {
  return (
    Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    "pk.PLACEHOLDER"
  );
};

const getMapboxProfile = (profile: IsochroneProfile): string => {
  switch (profile) {
    case "driving":
      return "driving";
    case "cycling":
      return "cycling";
    case "walking":
    default:
      return "walking";
  }
};

// ============================================================================
// Main Functions
// ============================================================================

/**
 * Get isochrone (travel-time polygon) for a location
 *
 * @example
 * ```ts
 * const result = await getIsochrone(
 *   { latitude: 14.8580, longitude: 120.8150 },
 *   { minutes: 5, profile: "walking" }
 * );
 * if (result.success) {
 *   // Use result.data as GeoJSON source for FillLayer
 * }
 * ```
 */
export async function getIsochrone(
  location: { latitude: number; longitude: number },
  options: IsochroneOptions,
): Promise<IsochroneResult> {
  const {
    profile = "walking",
    minutes,
    polygons = true,
    denoise = 1,
    generalize = 0,
  } = options;

  const token = getAccessToken();
  if (!token || token === "pk.PLACEHOLDER") {
    return {
      success: false,
      data: null,
      error: "Mapbox access token is missing",
    };
  }

  // Validate minutes (Mapbox allows up to 60 minutes)
  const validMinutes = Math.min(Math.max(1, minutes), 60);

  const mapboxProfile = getMapboxProfile(profile);
  const coords = `${location.longitude},${location.latitude}`;

  const url = new URL(`${ISOCHRONE_BASE_URL}/${mapboxProfile}/${coords}`);
  url.searchParams.set("contours_minutes", validMinutes.toString());
  url.searchParams.set("polygons", polygons.toString());
  url.searchParams.set("denoise", denoise.toString());
  if (generalize > 0) {
    url.searchParams.set("generalize", generalize.toString());
  }
  url.searchParams.set("access_token", token);

  /* logger.log("[Isochrone] Fetching isochrone:", {
    profile: mapboxProfile,
    minutes: validMinutes,
    location: coords,
  }); */

  try {
    const response = await fetchWithTimeout(url.toString());

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("[Isochrone] API error:", response.status, errorText);
      return {
        success: false,
        data: null,
        error: `Isochrone API error: ${response.status}`,
      };
    }

    const data: IsochroneResponse = await response.json();

    // Add colors to features based on contour time
    data.features = data.features.map((feature) => ({
      ...feature,
      properties: {
        ...feature.properties,
        color: ISOCHRONE_COLORS[feature.properties.contour] || "#3b82f6",
        fill: ISOCHRONE_COLORS[feature.properties.contour] || "#3b82f6",
        "fill-opacity": 0.2,
        opacity: 0.8,
      },
    }));

    /* logger.log("[Isochrone] Success:", {
      features: data.features.length,
      minutes: validMinutes,
    }); */

    return {
      success: true,
      data,
    };
  } catch (error) {
    const message = error instanceof Error
      ? error.name === "AbortError" ? "Request timed out" : error.message
      : "Network error";
    logger.error("[Isochrone] Network error:", message);
    return {
      success: false,
      data: null,
      error: message,
    };
  }
}

/**
 * Get multiple isochrones for different time ranges
 * Useful for showing concentric rings (e.g., 5, 10, 15 min walk)
 */
export async function getMultipleIsochrones(
  location: { latitude: number; longitude: number },
  minutesArray: number[],
  profileOrOptions:
    | IsochroneProfile
    | { profile?: IsochroneProfile }
    | undefined = "walking",
): Promise<IsochroneResult> {
  const profile =
    typeof profileOrOptions === "string"
      ? profileOrOptions
      : profileOrOptions?.profile || "walking";
  const token = getAccessToken();
  if (!token || token === "pk.PLACEHOLDER") {
    return {
      success: false,
      data: null,
      error: "Mapbox access token is missing",
    };
  }

  // Sort and validate minutes (max 4 contours per request)
  const sortedMinutes = [...new Set(minutesArray)]
    .sort((a, b) => a - b)
    .slice(0, 4)
    .map((m) => Math.min(Math.max(1, m), 60));

  const mapboxProfile = getMapboxProfile(profile);
  const coords = `${location.longitude},${location.latitude}`;

  const url = new URL(`${ISOCHRONE_BASE_URL}/${mapboxProfile}/${coords}`);
  url.searchParams.set("contours_minutes", sortedMinutes.join(","));
  url.searchParams.set("polygons", "true");
  url.searchParams.set("denoise", "1");
  url.searchParams.set("access_token", token);

  /* logger.log("[Isochrone] Fetching multiple isochrones:", {
    profile: mapboxProfile,
    minutes: sortedMinutes,
  }); */

  try {
    const response = await fetchWithTimeout(url.toString());

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("[Isochrone] API error:", response.status, errorText);
      return {
        success: false,
        data: null,
        error: `Isochrone API error: ${response.status}`,
      };
    }

    const data: IsochroneResponse = await response.json();

    // Add colors to features based on contour time
    data.features = data.features.map((feature) => ({
      ...feature,
      properties: {
        ...feature.properties,
        color: ISOCHRONE_COLORS[feature.properties.contour] || "#3b82f6",
        fill: ISOCHRONE_COLORS[feature.properties.contour] || "#3b82f6",
        "fill-opacity": 0.15,
        opacity: 0.6,
      },
    }));

    /* logger.log("[Isochrone] Success:", {
      features: data.features.length,
      contours: data.features.map((f) => f.properties.contour),
    }); */

    return {
      success: true,
      data,
    };
  } catch (error) {
    const message = error instanceof Error
      ? error.name === "AbortError" ? "Request timed out" : error.message
      : "Network error";
    logger.error("[Isochrone] Network error:", message);
    return {
      success: false,
      data: null,
      error: message,
    };
  }
}

/**
 * Filter dining spots that fall within an isochrone polygon
 * Uses ray casting algorithm for point-in-polygon test
 */
export function filterSpotsWithinIsochrone<
  T extends { latitude: number; longitude: number },
>(spots: T[], isochrone: IsochroneResponse): T[] {
  if (!isochrone.features.length) return [];

  // Use the first (and typically only) polygon
  const polygon = isochrone.features[0];
  if (polygon.geometry.type !== "Polygon") return spots;

  const coordinates = polygon.geometry.coordinates[0] as number[][];

  return spots.filter((spot) => {
    return isPointInPolygon([spot.longitude, spot.latitude], coordinates);
  });
}

/**
 * Ray casting algorithm to check if point is inside polygon
 */
function isPointInPolygon(
  point: [number, number],
  polygon: number[][],
): boolean {
  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersect) {
      inside = !inside;
    }
  }

  return inside;
}
