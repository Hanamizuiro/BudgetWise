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
import { useCallback, useEffect, useRef, useState } from "react";

const RECOMMENDATIONS_CACHE_TTL_MS = 60 * 1000;
const recommendationsCache = new Map<
  string,
  { data: ForYouSection[]; timestamp: number }
>();
const inflightRequests = new Map<string, Promise<ForYouSection[]>>();

function buildSectionsSignature(sections: ForYouSection[]): string {
  return sections
    .map((section) => {
      if (section.type === "menu") {
        const ids = section.data.recommendations
          .map((recommendation) => recommendation.item?.id)
          .filter(Boolean)
          .join(",");
        return `menu:${section.data.title}:${ids}`;
      }
      const ids = section.data.recommendations
        .map((recommendation) => recommendation.spot?.id)
        .filter(Boolean)
        .join(",");
      return `spot:${section.data.title}:${ids}`;
    })
    .join("|");
}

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
  const activeCacheKeyRef = useRef(cacheKey);
  const requestIdRef = useRef(0);
  const sectionsSignatureRef = useRef<string>("");

  useEffect(() => {
    activeCacheKeyRef.current = cacheKey;
    requestIdRef.current += 1;
    setSections([]);
    setError(null);
    setIsLoading(false);
    sectionsSignatureRef.current = "";
  }, [cacheKey]);

  const loadRecommendations = useCallback(async (force = false) => {
    if (!enabled) return;
    const requestId = ++requestIdRef.current;
    const isCurrentRequest = () =>
      requestId === requestIdRef.current &&
      activeCacheKeyRef.current === cacheKey;

    const cached = recommendationsCache.get(cacheKey);
    const isFresh =
      !!cached &&
      Date.now() - cached.timestamp < RECOMMENDATIONS_CACHE_TTL_MS &&
      cached.data.length > 0;

    if (!force && isFresh && cached) {
      if (!isCurrentRequest()) return;
      const nextSignature = buildSectionsSignature(cached.data);
      if (nextSignature !== sectionsSignatureRef.current) {
        sectionsSignatureRef.current = nextSignature;
        setSections(cached.data);
      }
      setIsLoading(false);
      setError(null);
      return;
    }

    let hasHydratedPersistedCache = false;
    if (!force && !cached?.data?.length) {
      const persisted = await getCachedForYouSections(userId);
      if (persisted.length > 0) {
        hasHydratedPersistedCache = true;
        if (!isCurrentRequest()) return;
        const nextSignature = buildSectionsSignature(persisted);
        if (nextSignature !== sectionsSignatureRef.current) {
          sectionsSignatureRef.current = nextSignature;
          setSections(persisted);
        }
      }
    }

    if (!isCurrentRequest()) return;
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

      if (!isCurrentRequest()) return;
      const nextSignature = buildSectionsSignature(forYouSections);
      if (nextSignature !== sectionsSignatureRef.current) {
        sectionsSignatureRef.current = nextSignature;
        setSections(forYouSections);
      }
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
      inflightRequests.delete(cacheKey);
      if (!isCurrentRequest()) return;
      logger.error("[useMenuRecommendations] Error:", err);
      setError(
        err instanceof Error
          ? err
          : new Error("Failed to load recommendations"),
      );
    } finally {
      if (!isCurrentRequest()) return;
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
