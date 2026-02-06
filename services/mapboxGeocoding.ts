/**
 * Mapbox Geocoding Service
 *
 * Provides forward geocoding (address → coordinates) and
 * reverse geocoding (coordinates → address) functionality.
 *
 * Used for:
 * - Address search in SearchBar
 * - Long-press to show address on map
 * - Place name resolution
 *
 * @see https://docs.mapbox.com/api/search/geocoding/
 */

import { logger } from "@/utils/logger";
import Constants from "expo-constants";

// ============================================================================
// Timeout Helper
// ============================================================================

const FETCH_TIMEOUT_MS = 10000; // 10 seconds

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

export interface GeocodingContext {
  id: string;
  text: string;
  short_code?: string;
  wikidata?: string;
}

export interface GeocodingFeature {
  id: string;
  type: "Feature";
  place_type: string[];
  relevance: number;
  properties: {
    accuracy?: string;
    address?: string;
    category?: string;
    maki?: string;
    landmark?: boolean;
    wikidata?: string;
    short_code?: string;
  };
  text: string;
  place_name: string;
  center: [number, number]; // [longitude, latitude]
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  context?: GeocodingContext[];
  bbox?: [number, number, number, number];
  address?: string;
}

export interface GeocodingResponse {
  type: "FeatureCollection";
  query: string[] | [number, number];
  features: GeocodingFeature[];
  attribution: string;
}

export interface GeocodingResult {
  success: boolean;
  data: GeocodingFeature[];
  error?: string;
}

export interface ReverseGeocodingResult {
  success: boolean;
  address: string | null;
  feature: GeocodingFeature | null;
  error?: string;
}

export interface ForwardGeocodingOptions {
  /** Limit results to specific country (ISO 3166-1 alpha-2) */
  country?: string;
  /** Bias results to proximity of this location */
  proximity?: { latitude: number; longitude: number };
  /** Limit results to bounding box [minLon, minLat, maxLon, maxLat] */
  bbox?: [number, number, number, number];
  /** Filter by place types */
  types?: GeocodingPlaceType[];
  /** Maximum number of results (1-10) */
  limit?: number;
  /** Language for results (e.g., "en", "tl") */
  language?: string;
  /** Include fuzzy matching */
  fuzzyMatch?: boolean;
  /** Autocomplete mode for partial queries */
  autocomplete?: boolean;
}

export type GeocodingPlaceType =
  | "country"
  | "region"
  | "postcode"
  | "district"
  | "place"
  | "locality"
  | "neighborhood"
  | "address"
  | "poi"
  | "poi.landmark";

// ============================================================================
// Constants
// ============================================================================

const GEOCODING_BASE_URL = "https://api.mapbox.com/geocoding/v5/mapbox.places";

// BSU campus bounds for proximity bias
export const BSU_BOUNDS: [number, number, number, number] = [
  120.81, // minLon
  14.855, // minLat
  120.82, // maxLon
  14.862, // maxLat
];

export const BSU_CENTER = {
  latitude: 14.858,
  longitude: 120.815,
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

// ============================================================================
// Forward Geocoding (Address → Coordinates)
// ============================================================================

/**
 * Search for places/addresses by text query
 *
 * @example
 * ```ts
 * const result = await forwardGeocode("Valencia Hall BSU", {
 *   proximity: BSU_CENTER,
 *   country: "PH",
 *   limit: 5,
 * });
 * if (result.success) {
 *   result.data.forEach(place => {
 *     console.log(place.place_name, place.center);
 *   });
 * }
 * ```
 */
export async function forwardGeocode(
  query: string,
  options: ForwardGeocodingOptions = {},
): Promise<GeocodingResult> {
  const {
    country = "PH",
    proximity,
    bbox,
    types,
    limit = 5,
    language = "en",
    fuzzyMatch = true,
    autocomplete = true,
  } = options;

  const token = getAccessToken();
  if (!token || token === "pk.PLACEHOLDER") {
    return {
      success: false,
      data: [],
      error: "Mapbox access token is missing",
    };
  }

  if (!query || query.trim().length < 2) {
    return {
      success: false,
      data: [],
      error: "Query must be at least 2 characters",
    };
  }

  const encodedQuery = encodeURIComponent(query.trim());
  const url = new URL(`${GEOCODING_BASE_URL}/${encodedQuery}.json`);

  url.searchParams.set("access_token", token);
  url.searchParams.set("limit", Math.min(10, Math.max(1, limit)).toString());
  url.searchParams.set("language", language);
  url.searchParams.set("fuzzyMatch", fuzzyMatch.toString());
  url.searchParams.set("autocomplete", autocomplete.toString());

  if (country) {
    url.searchParams.set("country", country);
  }

  if (proximity) {
    url.searchParams.set(
      "proximity",
      `${proximity.longitude},${proximity.latitude}`,
    );
  }

  if (bbox) {
    url.searchParams.set("bbox", bbox.join(","));
  }

  if (types && types.length > 0) {
    url.searchParams.set("types", types.join(","));
  }

  logger.log("[Geocoding] Forward geocoding:", { query, options });

  try {
    const response = await fetchWithTimeout(url.toString());

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("[Geocoding] API error:", response.status, errorText);
      return {
        success: false,
        data: [],
        error: `Geocoding API error: ${response.status}`,
      };
    }

    const data: GeocodingResponse = await response.json();

    logger.log("[Geocoding] Success:", {
      query,
      results: data.features.length,
    });

    return {
      success: true,
      data: data.features,
    };
  } catch (error) {
    const message = error instanceof Error
      ? error.name === "AbortError" ? "Request timed out" : error.message
      : "Network error";
    logger.error("[Geocoding] Network error:", message);
    return {
      success: false,
      data: [],
      error: message,
    };
  }
}

// ============================================================================
// Reverse Geocoding (Coordinates → Address)
// ============================================================================

/**
 * Get address/place name from coordinates
 *
 * @example
 * ```ts
 * const result = await reverseGeocode({
 *   latitude: 14.8580,
 *   longitude: 120.8150,
 * });
 * if (result.success) {
 *   console.log(result.address); // "Valencia Hall, BSU, Malolos, Bulacan"
 * }
 * ```
 */
export async function reverseGeocode(
  location: { latitude: number; longitude: number },
  options: {
    types?: GeocodingPlaceType[];
    language?: string;
  } = {},
): Promise<ReverseGeocodingResult> {
  const { types, language = "en" } = options;

  const token = getAccessToken();
  if (!token || token === "pk.PLACEHOLDER") {
    return {
      success: false,
      address: null,
      feature: null,
      error: "Mapbox access token is missing",
    };
  }

  const coords = `${location.longitude},${location.latitude}`;
  const url = new URL(`${GEOCODING_BASE_URL}/${coords}.json`);

  url.searchParams.set("access_token", token);
  url.searchParams.set("language", language);
  url.searchParams.set("limit", "1");

  if (types && types.length > 0) {
    url.searchParams.set("types", types.join(","));
  }

  logger.log("[Geocoding] Reverse geocoding:", location);

  try {
    const response = await fetchWithTimeout(url.toString());

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("[Geocoding] API error:", response.status, errorText);
      return {
        success: false,
        address: null,
        feature: null,
        error: `Geocoding API error: ${response.status}`,
      };
    }

    const data: GeocodingResponse = await response.json();

    if (data.features.length === 0) {
      return {
        success: true,
        address: null,
        feature: null,
      };
    }

    const feature = data.features[0];

    logger.log("[Geocoding] Reverse success:", {
      address: feature.place_name,
    });

    return {
      success: true,
      address: feature.place_name,
      feature,
    };
  } catch (error) {
    const message = error instanceof Error
      ? error.name === "AbortError" ? "Request timed out" : error.message
      : "Network error";
    logger.error("[Geocoding] Network error:", message);
    return {
      success: false,
      address: null,
      feature: null,
      error: message,
    };
  }
}

// ============================================================================
// Autocomplete Search
// ============================================================================

/**
 * Optimized autocomplete search for SearchBar
 * - Uses proximity to BSU campus
 * - Limits results for quick display
 * - Filters to relevant place types
 */
export async function searchPlaces(
  query: string,
  userLocation?: { latitude: number; longitude: number },
): Promise<GeocodingResult> {
  return forwardGeocode(query, {
    proximity: userLocation || BSU_CENTER,
    country: "PH",
    limit: 5,
    autocomplete: true,
    fuzzyMatch: true,
    types: ["poi", "address", "place", "locality", "neighborhood"],
  });
}

/**
 * Get a short, readable address from coordinates
 * Suitable for UI display
 */
export async function getShortAddress(location: {
  latitude: number;
  longitude: number;
}): Promise<string> {
  const result = await reverseGeocode(location, {
    types: ["poi", "address", "place"],
  });

  if (!result.success || !result.feature) {
    return "Unknown location";
  }

  // Extract shortest meaningful name
  const feature = result.feature;

  // Prefer POI name if available
  if (feature.place_type.includes("poi")) {
    return feature.text;
  }

  // For addresses, use text + first context
  if (feature.context && feature.context.length > 0) {
    return `${feature.text}, ${feature.context[0].text}`;
  }

  return feature.text;
}
