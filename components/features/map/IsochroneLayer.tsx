/**
 * Isochrone Layer Component
 *
 * Displays a walk-time radius polygon on the map showing
 * reachable areas within specified time limits.
 *
 * Features:
 * - Multiple time contours (e.g., 5, 10, 15 min)
 * - Theme-aware coloring
 * - Smooth fill with border
 * - Toggle visibility
 */

import {
  getMultipleIsochrones,
  ISOCHRONE_COLORS,
  IsochroneProfile,
  IsochroneResponse,
} from "@/services/mapboxIsochrone";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import React, { useCallback, useEffect, useMemo, useState } from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MapboxComponent = React.ComponentType<any>;

interface IsochroneLayerProps {
  /** User's current location */
  userLocation: { latitude: number; longitude: number } | null;
  /** Whether to show the isochrone layer */
  visible?: boolean;
  /** Time contours in minutes (default: [5, 10, 15]) */
  minutes?: number[];
  /** Travel mode (default: walking) */
  profile?: IsochroneProfile;
  /** Fill opacity (0-1) */
  fillOpacity?: number;
  /** Line opacity (0-1) */
  lineOpacity?: number;
  /** ShapeSource component from @rnmapbox/maps */
  ShapeSource: MapboxComponent;
  /** FillLayer component from @rnmapbox/maps */
  FillLayer: MapboxComponent;
  /** LineLayer component from @rnmapbox/maps */
  LineLayer: MapboxComponent;
  /** Callback when isochrone is loaded */
  onLoad?: (response: IsochroneResponse) => void;
  /** Callback when loading fails */
  onError?: (error: string) => void;
}

/**
 * Default isochrone configuration for campus navigation
 */
export const DEFAULT_ISOCHRONE_CONFIG = {
  minutes: [5, 10, 15] as number[],
  profile: "walking" as IsochroneProfile,
  fillOpacity: 0.15,
  lineOpacity: 0.6,
};

/**
 * Get color for a specific time contour
 */
export function getIsochroneColor(minutes: number): string {
  return ISOCHRONE_COLORS[minutes] || "#3b82f6";
}

/**
 * Isochrone Layer Component
 *
 * @example
 * ```tsx
 * <IsochroneLayer
 *   userLocation={userLocation}
 *   visible={showWalkRadius}
 *   minutes={[5, 10]}
 *   ShapeSource={ShapeSource}
 *   FillLayer={FillLayer}
 *   LineLayer={LineLayer}
 * />
 * ```
 */
const IsochroneLayer: React.FC<IsochroneLayerProps> = ({
  userLocation,
  visible = true,
  minutes = DEFAULT_ISOCHRONE_CONFIG.minutes,
  profile = DEFAULT_ISOCHRONE_CONFIG.profile,
  fillOpacity = DEFAULT_ISOCHRONE_CONFIG.fillOpacity,
  lineOpacity = DEFAULT_ISOCHRONE_CONFIG.lineOpacity,
  ShapeSource,
  FillLayer,
  LineLayer,
  onLoad,
  onError,
}) => {
  const { isDark: _isDark } = useTheme();
  const [isochroneData, setIsochroneData] = useState<IsochroneResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [lastFetchedLocation, setLastFetchedLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  // Calculate if we need to refetch (user moved significantly)
  const shouldRefetch = useMemo(() => {
    if (!userLocation || !lastFetchedLocation) return true;

    // Refetch if user moved more than 50 meters
    const latDiff = Math.abs(
      userLocation.latitude - lastFetchedLocation.latitude,
    );
    const lonDiff = Math.abs(
      userLocation.longitude - lastFetchedLocation.longitude,
    );
    const distance = Math.sqrt(latDiff * latDiff + lonDiff * lonDiff) * 111320; // ~meters

    return distance > 50;
  }, [userLocation, lastFetchedLocation]);

  // Fetch isochrone data when location changes significantly
  const fetchIsochrone = useCallback(async () => {
    if (!userLocation || !visible || isLoading) return;
    if (!shouldRefetch && isochroneData) return;

    setIsLoading(true);
    logger.log("[IsochroneLayer] Fetching isochrone for", userLocation);

    try {
      const result = await getMultipleIsochrones(
        userLocation,
        minutes,
        profile,
      );

      if (result.success && result.data) {
        setIsochroneData(result.data);
        setLastFetchedLocation(userLocation);
        onLoad?.(result.data);
        logger.log(
          "[IsochroneLayer] Loaded",
          result.data.features.length,
          "contours",
        );
      } else {
        logger.error("[IsochroneLayer] Failed:", result.error);
        onError?.(result.error || "Failed to load isochrone");
      }
    } catch (error) {
      logger.error("[IsochroneLayer] Error:", error);
      onError?.(error instanceof Error ? error.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }, [
    userLocation,
    visible,
    minutes,
    profile,
    shouldRefetch,
    isochroneData,
    isLoading,
    onLoad,
    onError,
  ]);

  // Fetch on mount and when location changes
  useEffect(() => {
    if (visible && userLocation) {
      fetchIsochrone();
    }
  }, [visible, userLocation, fetchIsochrone]);

  // Clear data when hidden
  useEffect(() => {
    if (!visible) {
      setIsochroneData(null);
      setLastFetchedLocation(null);
    }
  }, [visible]);

  // Don't render if no data or not visible
  if (!visible || !isochroneData || !ShapeSource || !FillLayer) {
    return null;
  }

  return (
    <ShapeSource id="isochrone-source" shape={isochroneData}>
      {/* Fill layer for isochrone polygons */}
      <FillLayer
        id="isochrone-fill"
        style={{
          fillColor: ["get", "fill"],
          fillOpacity: fillOpacity,
          fillAntialias: true,
        }}
      />
      {/* Line layer for isochrone borders */}
      {LineLayer && (
        <LineLayer
          id="isochrone-line"
          style={{
            lineColor: ["get", "color"],
            lineWidth: 2,
            lineOpacity: lineOpacity,
            lineCap: "round",
            lineJoin: "round",
          }}
        />
      )}
    </ShapeSource>
  );
};

export default IsochroneLayer;

/**
 * Hook for managing isochrone state
 * Use this for more control over isochrone display
 */
export function useIsochrone(
  userLocation: { latitude: number; longitude: number } | null,
  options: {
    enabled?: boolean;
    minutes?: number[];
    profile?: IsochroneProfile;
    refetchThreshold?: number; // meters
  } = {},
) {
  const {
    enabled = true,
    minutes = [5, 10],
    profile = "walking",
    refetchThreshold = 50,
  } = options;

  const [data, setData] = useState<IsochroneResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLocation, setLastLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const fetch = useCallback(async () => {
    if (!userLocation || !enabled) return;

    // Check if we need to refetch
    if (lastLocation && data) {
      const latDiff = Math.abs(userLocation.latitude - lastLocation.latitude);
      const lonDiff = Math.abs(userLocation.longitude - lastLocation.longitude);
      const distance =
        Math.sqrt(latDiff * latDiff + lonDiff * lonDiff) * 111320;
      if (distance < refetchThreshold) return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await getMultipleIsochrones(
        userLocation,
        minutes,
        profile,
      );
      if (result.success && result.data) {
        setData(result.data);
        setLastLocation(userLocation);
      } else {
        setError(result.error || "Failed to load isochrone");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }, [
    userLocation,
    enabled,
    minutes,
    profile,
    refetchThreshold,
    lastLocation,
    data,
  ]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const clear = useCallback(() => {
    setData(null);
    setLastLocation(null);
    setError(null);
  }, []);

  return {
    data,
    isLoading,
    error,
    refetch: fetch,
    clear,
  };
}
