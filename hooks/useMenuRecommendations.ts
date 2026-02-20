/**
 * useMenuRecommendations Hook
 *
 * Fetches and manages personalized MENU ITEM and SPOT recommendations
 * based on user preferences
 */

import {
  ForYouSection,
  getCachedForYouSections,
  getAllForYouSections,
} from "@/services/menuRecommendationsService";
import { logger } from "@/utils/logger";
import { useCallback, useEffect, useState } from "react";

const RECOMMENDATIONS_CACHE_TTL_MS = 60 * 1000;
const recommendationsCache = new Map<
  string,
  { data: ForYouSection[]; timestamp: number }
>();
const inflightRequests = new Map<string, Promise<ForYouSection[]>>();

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

  const cacheKey = userId ?? "anonymous";

  const loadRecommendations = useCallback(async (force = false) => {
    if (!enabled) return;

    const cached = recommendationsCache.get(cacheKey);
    const isFresh =
      !!cached &&
      Date.now() - cached.timestamp < RECOMMENDATIONS_CACHE_TTL_MS &&
      cached.data.length > 0;

    if (!force && isFresh && cached) {
      setSections(cached.data);
      setIsLoading(false);
      setError(null);
      return;
    }

    let hasHydratedPersistedCache = false;
    if (!force && !cached?.data?.length) {
      const persisted = await getCachedForYouSections(userId);
      if (persisted.length > 0) {
        hasHydratedPersistedCache = true;
        setSections(persisted);
      }
    }

    setIsLoading(!hasHydratedPersistedCache && !cached?.data?.length);
    setError(null);

    try {
      logger.log("[useMenuRecommendations] Loading for you sections...", {
        userId: userId || "anonymous",
      });

      let request = inflightRequests.get(cacheKey);
      if (!request) {
        request = getAllForYouSections(userId);
        inflightRequests.set(cacheKey, request);
      }

      const forYouSections = await request;
      inflightRequests.delete(cacheKey);

      setSections(forYouSections);
      recommendationsCache.set(cacheKey, {
        data: forYouSections,
        timestamp: Date.now(),
      });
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
      inflightRequests.delete(cacheKey);
    } finally {
      setIsLoading(false);
    }
  }, [cacheKey, enabled, userId]);

  // Initial load
  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  // Refresh function
  const refresh = useCallback(async () => {
    await loadRecommendations(true);
  }, [loadRecommendations]);

  return {
    sections,
    isLoading,
    error,
    refresh,
  };
}
