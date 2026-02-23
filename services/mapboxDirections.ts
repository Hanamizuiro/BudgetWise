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
 * Get walking directions between two points
 * Note: Only walking mode is supported since the app is used on campus
 */
export async function getDirections(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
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
    logger.log("[Directions] Requesting walking route", {
      origin: `${origin.latitude}, ${origin.longitude}`,
      destination: `${destination.latitude}, ${destination.longitude}`,
    });

    const response = await client
      .getDirections({
        profile: "mapbox/walking",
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
  } catch (error: any) {
    // Extract meaningful error information
    const errorDetails = {
      message: error?.message || "Unknown error",
      code: error?.code,
      statusCode: error?.statusCode,
      body: error?.body,
      name: error?.name,
    };
    logger.error("[Directions] Error getting directions:", errorDetails);

    // Provide user-friendly error messages
    let userMessage = "Failed to get directions";
    if (error?.statusCode === 401 || error?.code === 401) {
      userMessage = "Invalid Mapbox access token";
    } else if (error?.statusCode === 429) {
      userMessage = "Too many requests. Please try again later.";
    } else if (
      error?.statusCode === 422 ||
      error?.body?.code === "InvalidInput"
    ) {
      // Handle distance limitation error
      if (error?.message?.includes("maximum distance")) {
        userMessage =
          "Destination is too far for walking directions (max ~10km). Try a closer location.";
      } else {
        userMessage = "Invalid route request. Please try a different location.";
      }
    } else if (
      error?.message?.includes("network") ||
      error?.message?.includes("Network")
    ) {
      userMessage = "Network error. Please check your connection.";
    } else if (error?.message) {
      userMessage = error.message;
    }

    return {
      success: false,
      route: null,
      error: userMessage,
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
  const kilometers = Math.max(meters, 0) / 1000;
  return `${kilometers < 1 ? kilometers.toFixed(2) : kilometers.toFixed(1)} km`;
}

/**
 * Get estimated arrival time
 */
export function getArrivalTime(durationSeconds: number): string {
  const arrival = new Date(Date.now() + durationSeconds * 1000);
  return arrival.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Get travel mode display info (walking only for campus use)
 */
export function getTravelModeInfo(): {
  label: string;
  icon: string;
  color: string;
} {
  return { label: "Walk", icon: "walk", color: "#8b5cf6" };
}
