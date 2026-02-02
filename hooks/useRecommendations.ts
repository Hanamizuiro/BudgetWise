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
import { useCallback, useEffect, useState } from "react";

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

  // Load recommendations
  const loadRecommendations = useCallback(async () => {
    if (!enabled || allSpots.length === 0) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      logger.log("[useRecommendations] Loading recommendations...", {
        spotsCount: allSpots.length,
        historyCount: searchHistory.length,
        hasLocation: !!userLocation,
      });

      const recommendationSections = await getAllRecommendationSections(
        allSpots,
        searchHistory,
        userLocation,
      );

      setSections(recommendationSections);
      logger.log(
        "[useRecommendations] Loaded",
        recommendationSections.length,
        "sections",
      );
    } catch (err) {
      logger.error("[useRecommendations] Error:", err);
      setError(
        err instanceof Error
          ? err
          : new Error("Failed to load recommendations"),
      );
    } finally {
      setIsLoading(false);
    }
  }, [enabled, allSpots, searchHistory, userLocation]);

  // Initial load
  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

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
