/**
 * Mapbox Directions Service
 *
 * Uses the official @mapbox/mapbox-sdk for cleaner, type-safe routing
 * Replaces manual fetch calls with the SDK's Directions client
 */

import { logger } from "@/utils/logger";
import MapboxDirections from "@mapbox/mapbox-sdk/services/directions";
import Constants from "expo-constants";

// Types for the directions response
export type TravelMode = "walking" | "driving" | "driving-traffic" | "cycling";

export interface RouteStep {
  distance: number;
  duration: number;
  instruction: string;
  maneuver: {
    type: string;
    modifier?: string;
    instruction: string;
    bearing_before: number;
    bearing_after: number;
    location: [number, number];
  };
  name: string;
  geometry?: GeoJSON.LineString;
}

export interface RouteInfo {
  distance: number; // meters
  duration: number; // seconds
  geometry: GeoJSON.LineString;
  steps: RouteStep[];
}

export interface DirectionsResult {
  success: boolean;
  route: RouteInfo | null;
  error?: string;
}

// Get the Mapbox access token
const getAccessToken = (): string => {
  return (
    Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    "pk.PLACEHOLDER"
  );
};

// Create the directions client (singleton)
let directionsClient: ReturnType<typeof MapboxDirections> | null = null;

const getDirectionsClient = () => {
  if (!directionsClient) {
    const token = getAccessToken();
    if (!token || token === "pk.PLACEHOLDER") {
      logger.error("[Directions] Mapbox access token is missing");
      return null;
    }
    directionsClient = MapboxDirections({ accessToken: token });
  }
  return directionsClient;
};

/**
 * Map travel mode to Mapbox profile
 */
const getMapboxProfile = (
  mode: TravelMode,
):
  | "mapbox/walking"
  | "mapbox/driving"
  | "mapbox/driving-traffic"
  | "mapbox/cycling" => {
  switch (mode) {
    case "driving-traffic":
      return "mapbox/driving-traffic";
    case "driving":
      return "mapbox/driving";
    case "cycling":
      return "mapbox/cycling";
    case "walking":
    default:
      return "mapbox/walking";
  }
};

/**
 * Get directions between two points
 */
export async function getDirections(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  mode: TravelMode = "walking",
): Promise<DirectionsResult> {
  const client = getDirectionsClient();

  if (!client) {
    return {
      success: false,
      route: null,
      error: "Mapbox client not initialized. Check your access token.",
    };
  }

  try {
    logger.log("[Directions] Requesting route", {
      origin: `${origin.latitude}, ${origin.longitude}`,
      destination: `${destination.latitude}, ${destination.longitude}`,
      mode,
    });

    const response = await client
      .getDirections({
        profile: getMapboxProfile(mode),
        waypoints: [
          { coordinates: [origin.longitude, origin.latitude] },
          { coordinates: [destination.longitude, destination.latitude] },
        ],
        geometries: "geojson",
        overview: "full",
        steps: true,
        bannerInstructions: true,
        voiceInstructions: true,
        annotations: ["distance", "duration", "speed"],
        alternatives: false,
      })
      .send();

    if (response.body.code !== "Ok") {
      logger.error("[Directions] API returned error:", response.body.code);
      return {
        success: false,
        route: null,
        error: `Route error: ${response.body.code}`,
      };
    }

    const routes = response.body.routes;
    if (!routes || routes.length === 0) {
      logger.warn("[Directions] No routes found");
      return {
        success: false,
        route: null,
        error: "No route found between these locations",
      };
    }

    const route = routes[0];
    const leg = route.legs[0];

    interface MapboxStep {
      distance: number;
      duration: number;
      name?: string;
      geometry?: GeoJSON.LineString;
      maneuver?: {
        type?: string;
        modifier?: string;
        instruction?: string;
        bearing_before?: number;
        bearing_after?: number;
        location?: [number, number];
      };
    }

    // Transform steps to our format
    const steps: RouteStep[] = (leg.steps as MapboxStep[]).map((step) => ({
      distance: step.distance,
      duration: step.duration,
      instruction: step.maneuver?.instruction || "",
      maneuver: {
        type: step.maneuver?.type || "continue",
        modifier: step.maneuver?.modifier,
        instruction: step.maneuver?.instruction || "",
        bearing_before: step.maneuver?.bearing_before || 0,
        bearing_after: step.maneuver?.bearing_after || 0,
        location: step.maneuver?.location || [0, 0],
      },
      name: step.name || "",
      geometry: step.geometry,
    }));

    const routeInfo: RouteInfo = {
      distance: route.distance,
      duration: route.duration,
      geometry: route.geometry as GeoJSON.LineString,
      steps,
    };

    logger.log("[Directions] Route found", {
      distance: `${(routeInfo.distance / 1000).toFixed(2)} km`,
      duration: `${Math.round(routeInfo.duration / 60)} min`,
      steps: steps.length,
    });

    return {
      success: true,
      route: routeInfo,
    };
  } catch (error) {
    logger.error("[Directions] Error getting directions:", error);
    return {
      success: false,
      route: null,
      error:
        error instanceof Error ? error.message : "Failed to get directions",
    };
  }
}

/**
 * Format duration in human-readable format
 */
export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return "< 1 min";
  }

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMins = minutes % 60;

  if (remainingMins === 0) {
    return `${hours} hr`;
  }
  return `${hours} hr ${remainingMins} min`;
}

/**
 * Format distance in human-readable format
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Get estimated arrival time
 */
export function getArrivalTime(durationSeconds: number): string {
  const arrival = new Date(Date.now() + durationSeconds * 1000);
  return arrival.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Get directions with traffic awareness
 * Uses driving-traffic profile for real-time traffic data
 */
export async function getDirectionsWithTraffic(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
): Promise<DirectionsResult> {
  return getDirections(origin, destination, "driving-traffic");
}

/**
 * Compare travel times across different modes
 * Useful for showing "5 min walk, 2 min drive" comparisons
 */
export async function compareRoutes(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  modes: TravelMode[] = ["walking", "driving"],
): Promise<{
  success: boolean;
  routes: Record<TravelMode, RouteInfo | null>;
  error?: string;
}> {
  const results: Record<TravelMode, RouteInfo | null> = {
    walking: null,
    driving: null,
    "driving-traffic": null,
    cycling: null,
  };

  try {
    // Fetch routes in parallel
    const promises = modes.map(async (mode) => {
      const result = await getDirections(origin, destination, mode);
      return { mode, route: result.success ? result.route : null };
    });

    const responses = await Promise.all(promises);

    for (const { mode, route } of responses) {
      results[mode] = route;
    }

    const anySuccess = responses.some((r) => r.route !== null);

    return {
      success: anySuccess,
      routes: results,
      error: anySuccess ? undefined : "No routes found for any travel mode",
    };
  } catch (error) {
    logger.error("[Directions] Error comparing routes:", error);
    return {
      success: false,
      routes: results,
      error:
        error instanceof Error ? error.message : "Failed to compare routes",
    };
  }
}

/**
 * Get the fastest travel mode between two points
 */
export async function getFastestMode(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  modes: TravelMode[] = ["walking", "driving", "cycling"],
): Promise<{
  success: boolean;
  fastestMode: TravelMode | null;
  duration: number | null;
  route: RouteInfo | null;
  error?: string;
}> {
  const comparison = await compareRoutes(origin, destination, modes);

  if (!comparison.success) {
    return {
      success: false,
      fastestMode: null,
      duration: null,
      route: null,
      error: comparison.error,
    };
  }

  let fastestMode: TravelMode | null = null;
  let minDuration = Infinity;
  let fastestRoute: RouteInfo | null = null;

  for (const mode of modes) {
    const route = comparison.routes[mode];
    if (route && route.duration < minDuration) {
      minDuration = route.duration;
      fastestMode = mode;
      fastestRoute = route;
    }
  }

  return {
    success: true,
    fastestMode,
    duration: minDuration === Infinity ? null : minDuration,
    route: fastestRoute,
  };
}

/**
 * Get travel mode display info
 */
export function getTravelModeInfo(mode: TravelMode): {
  label: string;
  icon: string;
  color: string;
} {
  switch (mode) {
    case "driving":
      return { label: "Drive", icon: "car", color: "#3b82f6" };
    case "driving-traffic":
      return { label: "Drive (traffic)", icon: "car", color: "#f97316" };
    case "cycling":
      return { label: "Bike", icon: "bicycle", color: "#22c55e" };
    case "walking":
    default:
      return { label: "Walk", icon: "walk", color: "#8b5cf6" };
  }
}
