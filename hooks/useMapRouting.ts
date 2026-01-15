/**
 * useMapRouting Hook
 *
 * Handles Mapbox Directions API calls, route calculation,
 * and route state management for the map screen.
 */

import type { DiningSpot, LineStringGeometry, RouteFeature, RouteStep } from "@/types";
import { logger } from "@/utils/logger";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { useCallback, useState } from "react";

interface RouteInfo {
  distance: number;
  duration: number;
  steps: RouteStep[];
  geometry: LineStringGeometry;
}

interface UseMapRoutingOptions {
  mapboxToken?: string;
  onRouteCalculated?: (routeInfo: RouteInfo, destination: DiningSpot) => void;
  onRouteError?: (error: string) => void;
}

interface UseMapRoutingReturn {
  routeGeoJSON: RouteFeature | null;
  isLoadingRoute: boolean;
  hasRoute: boolean;
  getDirections: (destination: DiningSpot, currentLocation?: { latitude: number; longitude: number }) => Promise<void>;
  clearRoute: () => void;
  setRouteGeoJSON: React.Dispatch<React.SetStateAction<RouteFeature | null>>;
}

/**
 * Hook for handling map routing and directions
 */
export function useMapRouting(options: UseMapRoutingOptions = {}): UseMapRoutingReturn {
  const {
    mapboxToken: providedToken,
    onRouteCalculated,
    onRouteError,
  } = options;

  const [routeGeoJSON, setRouteGeoJSON] = useState<RouteFeature | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);

  const mapboxToken = providedToken || 
    Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;

  /**
   * Get walking directions from user's location to destination
   */
  const getDirections = useCallback(
    async (
      destination: DiningSpot,
      providedLocation?: { latitude: number; longitude: number }
    ) => {
      if (!destination.latitude || !destination.longitude) {
        logger.error("[Routing] Missing coordinates in destination:", destination);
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
            onRouteError?.("Please enable location services to get directions.");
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

      logger.log("[Routing] Starting directions request", {
        destination: destination.name,
        userLocation: `${currentLocation.latitude}, ${currentLocation.longitude}`,
        destinationLocation: `${destination.latitude}, ${destination.longitude}`,
      });

      setIsLoadingRoute(true);
      setRouteGeoJSON(null);

      try {
        const origin = `${currentLocation.longitude},${currentLocation.latitude}`;
        const destinationCoords = `${destination.longitude},${destination.latitude}`;

        const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${origin};${destinationCoords}?geometries=geojson&overview=full&steps=true&banner_instructions=true&voice_instructions=true&annotations=distance,duration,speed&alternatives=false&access_token=${mapboxToken}`;

        logger.log("[Routing] API URL:", url.replace(mapboxToken || "", "pk.***"));

        const response = await fetch(url);
        logger.log("[Routing] Response status:", response.status, response.statusText);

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
          });

          const routeFeature: RouteFeature = {
            type: "Feature" as const,
            properties: {},
            geometry: route.geometry,
          };

          setRouteGeoJSON(routeFeature);

          // Notify parent of successful route calculation
          onRouteCalculated?.(
            {
              distance: route.distance,
              duration: route.duration,
              steps: route.legs[0]?.steps || [],
              geometry: route.geometry,
            },
            destination
          );
        } else {
          logger.error("[Routing] No routes returned by API", {
            fullResponse: JSON.stringify(data, null, 2),
          });
          onRouteError?.(
            data.message ||
              data.error ||
              "Could not find a walking route to this location."
          );
        }
      } catch (error) {
        logger.error("[Routing] Error fetching directions:", error);
        onRouteError?.(
          `Failed to fetch directions: ${error instanceof Error ? error.message : "Unknown error"}`
        );
      } finally {
        setIsLoadingRoute(false);
      }
    },
    [mapboxToken, onRouteCalculated, onRouteError]
  );

  /**
   * Clear the current route
   */
  const clearRoute = useCallback(() => {
    setRouteGeoJSON(null);
  }, []);

  return {
    routeGeoJSON,
    isLoadingRoute,
    hasRoute: !!routeGeoJSON,
    getDirections,
    clearRoute,
    setRouteGeoJSON,
  };
}

export default useMapRouting;
