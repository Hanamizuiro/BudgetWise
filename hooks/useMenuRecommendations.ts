/**
 * useMenuRecommendations Hook
 *
 * Fetches and manages personalized MENU ITEM and SPOT recommendations
 * based on user preferences
 */

import {
  ForYouSection,
  getAllForYouSections,
} from "@/services/menuRecommendationsService";
import { logger } from "@/utils/logger";
import { useCallback, useEffect, useState } from "react";

interface UseMenuRecommendationsResult {
  sections: ForYouSection[];
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

export function useMenuRecommendations(
  userId?: string,
  enabled: boolean = true,
): UseMenuRecommendationsResult {
  const [sections, setSections] = useState<ForYouSection[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const loadRecommendations = useCallback(async () => {
    if (!enabled) return;

    setIsLoading(true);
    setError(null);

    try {
      logger.log("[useMenuRecommendations] Loading for you sections...", {
        userId: userId || "anonymous",
      });

      const forYouSections = await getAllForYouSections(userId);

      setSections(forYouSections);
      logger.log(
        "[useMenuRecommendations] Loaded",
        forYouSections.length,
        "sections",
      );
    } catch (err) {
      logger.error("[useMenuRecommendations] Error:", err);
      setError(
        err instanceof Error
          ? err
          : new Error("Failed to load recommendations"),
      );
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId]);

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
