/**
 * useRecommendations Hook
 *
 * Fetches and manages personalized recommendations
 * based on search history, location, and preferences
 */

import {
    getAllRecommendationSections,
    RecommendationSection,
} from "@/services/recommendationsService";
import { DiningSpot } from "@/services/restaurantService";
import { useSearchStore } from "@/stores";
import { logger } from "@/utils/logger";
import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";

interface UseRecommendationsResult {
  sections: RecommendationSection[];
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

export function useRecommendations(
  allSpots: DiningSpot[],
  enabled: boolean = true,
): UseRecommendationsResult {
  const { searchHistory } = useSearchStore();
  const [sections, setSections] = useState<RecommendationSection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [userLocation, setUserLocation] = useState<
    { latitude: number; longitude: number } | undefined
  >();

  // Use refs for frequently-changing data to prevent excessive re-renders
  const allSpotsRef = useRef<DiningSpot[]>(allSpots);
  const searchHistoryRef = useRef<string[]>(searchHistory);
  const isMountedRef = useRef(true);

  // Update refs when values change
  useEffect(() => {
    allSpotsRef.current = allSpots;
  }, [allSpots]);

  useEffect(() => {
    searchHistoryRef.current = searchHistory;
  }, [searchHistory]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Get user location once
  useEffect(() => {
    const getLocation = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === "granted") {
          const location = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          setUserLocation({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          });
        }
      } catch (err) {
        logger.warn("[useRecommendations] Could not get location:", err);
      }
    };
    getLocation();
  }, []);

  // Load recommendations - uses refs for frequently-changing data
  const loadRecommendations = useCallback(async () => {
    // Use ref values instead of closure values to prevent stale data
    const spots = allSpotsRef.current;
    const history = searchHistoryRef.current;

    if (!enabled || spots.length === 0) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      logger.log("[useRecommendations] Loading recommendations...", {
        spotsCount: spots.length,
        historyCount: history.length,
        hasLocation: !!userLocation,
      });

      const recommendationSections = await getAllRecommendationSections(
        spots,
        history,
        userLocation,
      );

      // Only update state if still mounted
      if (isMountedRef.current) {
        setSections(recommendationSections);
        logger.log(
          "[useRecommendations] Loaded",
          recommendationSections.length,
          "sections",
        );
      }
    } catch (err) {
      if (isMountedRef.current) {
        logger.error("[useRecommendations] Error:", err);
        setError(
          err instanceof Error
            ? err
            : new Error("Failed to load recommendations"),
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [enabled, userLocation]); // Only depend on stable values

  // Load when enabled, location changes, or when spots become available
  useEffect(() => {
    if (enabled && allSpots.length > 0) {
      loadRecommendations();
    }
  }, [enabled, userLocation, loadRecommendations]);

  // Also reload when allSpots changes significantly (not on every minor update)
  const prevSpotsLengthRef = useRef(0);
  useEffect(() => {
    // Only reload if spots count changed significantly (new data loaded)
    if (allSpots.length > 0 && prevSpotsLengthRef.current !== allSpots.length) {
      prevSpotsLengthRef.current = allSpots.length;
      if (enabled) {
        loadRecommendations();
      }
    }
  }, [allSpots.length, enabled, loadRecommendations]);

  // Refresh function
  const refresh = useCallback(async () => {
    await loadRecommendations();
  }, [loadRecommendations]);

  return {
    sections,
    isLoading,
    error,
    refresh,
  };
}
