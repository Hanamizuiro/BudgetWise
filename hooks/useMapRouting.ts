/**
 * useMapRouting Hook
 *
 * Handles Mapbox Directions API calls, route calculation,
 * and route state management for the map screen.
 *
 * Supports multiple travel modes: walking, driving, cycling
 */

import type {
  DiningSpot,
  LineStringGeometry,
  RouteFeature,
  RouteStep,
} from "@/types";
import { logger } from "@/utils/logger";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { useCallback, useState } from "react";

// Travel mode types
export type TravelMode = "walking" | "driving" | "cycling";

interface RouteInfo {
  distance: number;
  duration: number;
  steps: RouteStep[];
  geometry: LineStringGeometry;
  travelMode: TravelMode;
}

interface UseMapRoutingOptions {
  mapboxToken?: string;
  defaultTravelMode?: TravelMode;
  onRouteCalculated?: (routeInfo: RouteInfo, destination: DiningSpot) => void;
  onRouteError?: (error: string) => void;
}

interface UseMapRoutingReturn {
  routeGeoJSON: RouteFeature | null;
  isLoadingRoute: boolean;
  hasRoute: boolean;
  routeInfo: RouteInfo | null;
  travelMode: TravelMode;
  setTravelMode: (mode: TravelMode) => void;
  getDirections: (
    destination: DiningSpot,
    currentLocation?: { latitude: number; longitude: number },
    mode?: TravelMode,
  ) => Promise<void>;
  clearRoute: () => void;
  setRouteGeoJSON: React.Dispatch<React.SetStateAction<RouteFeature | null>>;
  formattedDuration: string;
  formattedDistance: string;
}

/**
 * Format duration to human-readable string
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
  const remainingMinutes = minutes % 60;

  if (remainingMinutes === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${remainingMinutes} min`;
}

/**
 * Format distance to human-readable string
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }

  const km = meters / 1000;
  return `${km.toFixed(1)} km`;
}

/**
 * Get Mapbox profile for travel mode
 */
function getMapboxProfile(mode: TravelMode): string {
  switch (mode) {
    case "driving":
      return "driving";
    case "cycling":
      return "cycling";
    case "walking":
    default:
      return "walking";
  }
}

/**
 * Hook for handling map routing and directions
 */
export function useMapRouting(
  options: UseMapRoutingOptions = {},
): UseMapRoutingReturn {
  const {
    mapboxToken: providedToken,
    defaultTravelMode = "walking",
    onRouteCalculated,
    onRouteError,
  } = options;

  const [routeGeoJSON, setRouteGeoJSON] = useState<RouteFeature | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [travelMode, setTravelMode] = useState<TravelMode>(defaultTravelMode);
  const [lastDestination, setLastDestination] = useState<DiningSpot | null>(
    null,
  );
  const [lastLocation, setLastLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const mapboxToken =
    providedToken ||
    Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;

  /**
   * Get directions from user's location to destination
   */
  const getDirections = useCallback(
    async (
      destination: DiningSpot,
      providedLocation?: { latitude: number; longitude: number },
      mode?: TravelMode,
    ) => {
      const activeMode = mode || travelMode;

      if (!destination.latitude || !destination.longitude) {
        logger.error(
          "[Routing] Missing coordinates in destination:",
          destination,
        );
        onRouteError?.("This restaurant does not have valid coordinates.");
        return;
      }

      // Get current location
      let currentLocation = providedLocation;

      if (!currentLocation) {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== "granted") {
            logger.log("[Routing] Location permission not granted");
            onRouteError?.(
              "Please enable location services to get directions.",
            );
            return;
          }

          const freshLocation = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });

          if (freshLocation?.coords) {
            currentLocation = {
              latitude: freshLocation.coords.latitude,
              longitude: freshLocation.coords.longitude,
            };
            logger.log("[Routing] Got fresh device location:", currentLocation);
          }
        } catch (locationError) {
          logger.warn("[Routing] Could not get fresh location:", locationError);
        }
      }

      if (!currentLocation) {
        logger.log("[Routing] No user location available");
        onRouteError?.("Please enable location services to get directions.");
        return;
      }

      // Store for recalculation when mode changes
      setLastDestination(destination);
      setLastLocation(currentLocation);

      logger.log("[Routing] Starting directions request", {
        destination: destination.name,
        userLocation: `${currentLocation.latitude}, ${currentLocation.longitude}`,
        destinationLocation: `${destination.latitude}, ${destination.longitude}`,
        travelMode: activeMode,
      });

      setIsLoadingRoute(true);
      setRouteGeoJSON(null);
      setRouteInfo(null);

      try {
        const origin = `${currentLocation.longitude},${currentLocation.latitude}`;
        const destinationCoords = `${destination.longitude},${destination.latitude}`;
        const profile = getMapboxProfile(activeMode);

        const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${origin};${destinationCoords}?geometries=geojson&overview=full&steps=true&banner_instructions=true&voice_instructions=true&annotations=distance,duration,speed&alternatives=false&access_token=${mapboxToken}`;

        logger.log(
          "[Routing] API URL:",
          url.replace(mapboxToken || "", "pk.***"),
        );

        const response = await fetch(url);
        logger.log(
          "[Routing] Response status:",
          response.status,
          response.statusText,
        );

        const data = await response.json();
        logger.log("[Routing] API Response:", {
          hasRoutes: !!data.routes,
          routesCount: data.routes?.length || 0,
          code: data.code,
          message: data.message,
        });

        if (data.routes && data.routes.length > 0) {
          const route = data.routes[0];
          logger.log("[Routing] Route found:", {
            distance: route.distance,
            duration: route.duration,
            steps: route.legs[0]?.steps?.length || 0,
            travelMode: activeMode,
          });

          const routeFeature: RouteFeature = {
            type: "Feature" as const,
            properties: {},
            geometry: route.geometry,
          };

          const info: RouteInfo = {
            distance: route.distance,
            duration: route.duration,
            steps: route.legs[0]?.steps || [],
            geometry: route.geometry,
            travelMode: activeMode,
          };

          setRouteGeoJSON(routeFeature);
          setRouteInfo(info);

          // Notify parent of successful route calculation
          onRouteCalculated?.(info, destination);
        } else {
          logger.error("[Routing] No routes returned by API", {
            fullResponse: JSON.stringify(data, null, 2),
          });
          onRouteError?.(
            data.message ||
              data.error ||
              `Could not find a ${activeMode} route to this location.`,
          );
        }
      } catch (error) {
        logger.error("[Routing] Error fetching directions:", error);
        onRouteError?.(
          `Failed to fetch directions: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      } finally {
        setIsLoadingRoute(false);
      }
    },
    [mapboxToken, travelMode, onRouteCalculated, onRouteError],
  );

  /**
   * Change travel mode and recalculate route if active
   */
  const changeTravelMode = useCallback(
    (mode: TravelMode) => {
      setTravelMode(mode);

      // Recalculate route if we have an active route
      if (lastDestination && lastLocation) {
        getDirections(lastDestination, lastLocation, mode);
      }
    },
    [lastDestination, lastLocation, getDirections],
  );

  /**
   * Clear the current route
   */
  const clearRoute = useCallback(() => {
    setRouteGeoJSON(null);
    setRouteInfo(null);
    setLastDestination(null);
    setLastLocation(null);
  }, []);

  // Calculate formatted strings
  const formattedDuration = routeInfo ? formatDuration(routeInfo.duration) : "";
  const formattedDistance = routeInfo ? formatDistance(routeInfo.distance) : "";

  return {
    routeGeoJSON,
    isLoadingRoute,
    hasRoute: !!routeGeoJSON,
    routeInfo,
    travelMode,
    setTravelMode: changeTravelMode,
    getDirections,
    clearRoute,
    setRouteGeoJSON,
    formattedDuration,
    formattedDistance,
  };
}

export default useMapRouting;
