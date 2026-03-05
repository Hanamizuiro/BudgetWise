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

// ============================================================================
// Retry & timeout constants
// ============================================================================
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 800;
const REQUEST_TIMEOUT_MS = 12_000; // 12 seconds per attempt

/** Race a promise against a timeout */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Request timed out after ${ms}ms`)),
      ms,
    );
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/** Shape of errors thrown by the Mapbox SDK or network layer */
interface MapboxError {
  message?: string;
  code?: number | string;
  statusCode?: number;
  body?: { code?: string };
  name?: string;
}

/** Classify whether an error is worth retrying */
function isRetryableError(error: MapboxError): boolean {
  if (!error) return true;
  // Don't retry auth or input errors
  const status = error?.statusCode ?? error?.code;
  if (status === 401 || status === 403 || status === 422) return false;
  if (error?.body?.code === "InvalidInput") return false;
  // Everything else (timeouts, 429, 5xx, network) is retryable
  return true;
}

/**
 * Single attempt to fetch directions from Mapbox for a given profile.
 * Throws on failure so the retry loop can catch & decide.
 */
async function fetchDirectionsOnce(
  client: ReturnType<typeof MapboxDirections>,
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  profile: "walking" | "driving" = "walking",
): Promise<DirectionsResult> {
  const response = await withTimeout(
    client
      .getDirections({
        profile,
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
        continue_straight: true,
        walking_speed: 1.4,
      } as unknown as Parameters<typeof client.getDirections>[0])
      .send(),
    REQUEST_TIMEOUT_MS,
  );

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

  logger.log(`[Directions] Route found (${profile})`, {
    distance: `${(routeInfo.distance / 1000).toFixed(2)} km`,
    duration: `${Math.round(routeInfo.duration / 60)} min`,
    steps: steps.length,
  });

  return { success: true, route: routeInfo };
}

/**
 * Get directions between two points.
 *
 * Tries walking first. If walking returns no route (e.g. distance too far),
 * automatically retries with the driving profile so the user can still navigate.
 *
 * Retries up to MAX_RETRIES times per profile with exponential back-off
 * and a per-request timeout.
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

  logger.log("[Directions] Requesting route", {
    origin: `${origin.latitude}, ${origin.longitude}`,
    destination: `${destination.latitude}, ${destination.longitude}`,
  });

  // Try walking first, then fall back to driving if walking yields no route.
  const profilesToTry: ("walking" | "driving")[] = ["walking", "driving"];

  for (const profile of profilesToTry) {
    const result = await fetchWithRetries(client, origin, destination, profile);

    if (result.success) {
      return result;
    }

    // If the error is "no route" style, try the next profile.
    const noRoute =
      result.error?.includes("No route") ||
      result.error?.includes("NoRoute") ||
      result.error?.includes("NoSegment") ||
      result.error?.includes("Route error");

    if (noRoute && profile !== profilesToTry[profilesToTry.length - 1]) {
      logger.log(
        `[Directions] ${profile} returned no route, falling back to next profile`,
      );
      continue;
    }

    // Non-route error or last profile — return as-is.
    return result;
  }

  return {
    success: false,
    route: null,
    error: "Failed to get directions",
  };
}

/** Internal: retry loop for a single profile */
async function fetchWithRetries(
  client: ReturnType<typeof MapboxDirections>,
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  profile: "walking" | "driving",
): Promise<DirectionsResult> {
  let lastError: MapboxError | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await fetchDirectionsOnce(
        client,
        origin,
        destination,
        profile,
      );

      // If the API returned a structured non-success (e.g. "NoRoute"), don't retry
      if (!result.success) {
        return result;
      }

      return result;
    } catch (error: unknown) {
      lastError = error as MapboxError;

      const willRetry = attempt < MAX_RETRIES && isRetryableError(lastError!);
      logger.warn(`[Directions] ${profile} attempt failed`, {
        attempt,
        maxRetries: MAX_RETRIES,
        error: lastError?.message || "Unknown",
        willRetry,
      });

      if (!willRetry) break;

      // Exponential back-off: 800ms, 1600ms
      const delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  // All retries exhausted — build a user-friendly message
  const error = lastError;
  const errorDetails = {
    message: error?.message || "Unknown error",
    code: error?.code,
    statusCode: error?.statusCode,
    body: error?.body,
    name: error?.name,
  };
  logger.error(
    "[Directions] All retries exhausted, returning failure:",
    errorDetails,
  );

  let userMessage = "Failed to get directions";
  if (error?.statusCode === 401 || error?.code === 401) {
    userMessage = "Invalid Mapbox access token";
  } else if (error?.statusCode === 429) {
    userMessage = "Too many requests. Please try again later.";
  } else if (
    error?.statusCode === 422 ||
    error?.body?.code === "InvalidInput"
  ) {
    if (error?.message?.includes("maximum distance")) {
      userMessage =
        "Destination is too far for walking directions (max ~10km). Try a closer location.";
    } else {
      userMessage = "Invalid route request. Please try a different location.";
    }
  } else if (
    error?.message?.includes("network") ||
    error?.message?.includes("Network") ||
    error?.message?.includes("timed out")
  ) {
    userMessage = "Network error. Check your connection and try again.";
  } else if (error?.message) {
    userMessage = error.message;
  }

  return {
    success: false,
    route: null,
    error: userMessage,
  };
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
