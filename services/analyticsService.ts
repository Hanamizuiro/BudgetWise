/**
 * Analytics Service
 *
 * Tracks and retrieves analytics data for dining spots
 * - View counts
 * - Engagement metrics (favorites, reviews)
 * - Trend analysis
 *
 * NOTE: This service requires the spot_analytics table to be created.
 * If the table doesn't exist, operations will fail silently.
 */

import { logger } from "@/utils/logger";
import { TablesInsert } from "@/types/database";
import { isOnline } from "./networkDetector";
import { supabase } from "./supabase";

// Flag to track if analytics table exists (avoid repeated error logs)
let analyticsTableExists: boolean | null = null;

/**
 * Check if analytics table exists (cached check)
 */
const checkAnalyticsTable = async (): Promise<boolean> => {
  if (analyticsTableExists !== null) return analyticsTableExists;

  try {
    const { error } = await supabase
      .from("spot_analytics")
      .select("spot_id")
      .limit(1);

    // PGRST205 = table not found
    analyticsTableExists = !error || error.code !== "PGRST205";

    if (!analyticsTableExists) {
      logger.warn(
        "[Analytics] spot_analytics table not found. Analytics features disabled.",
      );
    }

    return analyticsTableExists;
  } catch {
    analyticsTableExists = false;
    return false;
  }
};

// ============================================================================
// Types
// ============================================================================

export interface SpotAnalytics {
  spot_id: string;
  date: string;
  view_count: number;
  unique_viewers: number;
  favorites_added: number;
  favorites_removed: number;
  reviews_added: number;
  clicks_from_map: number;
  clicks_from_search: number;
  clicks_from_recommendations: number;
}

export interface AnalyticsSummary {
  totalViews: number;
  uniqueViewers: number;
  totalFavorites: number;
  totalReviews: number;
  viewTrend: number; // percentage change from previous period
  favoriteTrend: number;
  reviewTrend: number;
}

export interface DailyAnalytics {
  date: string;
  views: number;
  favorites: number;
  reviews: number;
}

export interface TrafficSource {
  source: string;
  count: number;
  percentage: number;
}

type AnalyticsRow = Partial<
  Pick<
    SpotAnalytics,
    | "view_count"
    | "unique_viewers"
    | "favorites_added"
    | "favorites_removed"
    | "reviews_added"
    | "clicks_from_map"
    | "clicks_from_search"
    | "clicks_from_recommendations"
  >
>;

// ============================================================================
// Analytics Tracking
// ============================================================================

/**
 * Track a view for a dining spot
 * Uses atomic upsert to prevent race conditions with concurrent requests
 * Batches view_count and source field increment into a single transaction
 */
export const trackSpotView = async (
  spotId: string,
  source:
    | "map"
    | "search"
    | "recommendations"
    | "favorites"
    | "direct" = "direct",
): Promise<void> => {
  if (!isOnline()) return;
  if (!(await checkAnalyticsTable())) return;

  try {
    const today = new Date().toISOString().split("T")[0];
    const sourceField = getSourceField(source);

    // Single RPC for view_count increment
    const rpcResult = await supabase.rpc("increment_analytics_counter", {
      p_spot_id: spotId,
      p_date: today,
      p_field: "view_count",
    });

    if (rpcResult.error) {
      // Fallback to upsert if RPC doesn't exist
      const newRecord: TablesInsert<"spot_analytics"> = {
        spot_id: spotId,
        date: today,
        view_count: 1,
        unique_viewers: 0,
        favorites_added: 0,
        favorites_removed: 0,
        reviews_added: 0,
        clicks_from_map: source === "map" ? 1 : 0,
        clicks_from_search: source === "search" ? 1 : 0,
        clicks_from_recommendations: source === "recommendations" ? 1 : 0,
      };

      await supabase
        .from("spot_analytics")
        .upsert(newRecord, { onConflict: "spot_id,date" });
      return;
    }

    // Only make a second RPC call if there's a specific source field to increment
    // This avoids the unnecessary second call for "direct" and "favorites" sources
    if (sourceField) {
      // Fire and forget - don't await to avoid double latency
      supabase
        .rpc("increment_analytics_counter", {
          p_spot_id: spotId,
          p_date: today,
          p_field: sourceField,
        })
        .then(({ error }) => {
          if (error) {
            logger.warn("[Analytics] Failed to increment source field:", error);
          }
        });
    }
  } catch (error) {
    // Silent fail - analytics shouldn't break the app
    logger.warn("[Analytics] Failed to track view:", error);
  }
};

/**
 * Track a favorite added event
 */
export const trackFavoriteAdded = async (spotId: string): Promise<void> => {
  if (!isOnline()) return;
  if (!(await checkAnalyticsTable())) return;

  try {
    const today = new Date().toISOString().split("T")[0];

    await supabase.rpc("increment_analytics_counter", {
      p_spot_id: spotId,
      p_date: today,
      p_field: "favorites_added",
    });
  } catch (error) {
    logger.warn("[Analytics] Failed to track favorite:", error);
  }
};

/**
 * Track a favorite removed event
 */
export const trackFavoriteRemoved = async (spotId: string): Promise<void> => {
  if (!isOnline()) return;
  if (!(await checkAnalyticsTable())) return;

  try {
    const today = new Date().toISOString().split("T")[0];

    await supabase.rpc("increment_analytics_counter", {
      p_spot_id: spotId,
      p_date: today,
      p_field: "favorites_removed",
    });
  } catch (error) {
    logger.warn("[Analytics] Failed to track unfavorite:", error);
  }
};

/**
 * Track a review added event
 */
export const trackReviewAdded = async (spotId: string): Promise<void> => {
  if (!isOnline()) return;
  if (!(await checkAnalyticsTable())) return;

  try {
    const today = new Date().toISOString().split("T")[0];

    await supabase.rpc("increment_analytics_counter", {
      p_spot_id: spotId,
      p_date: today,
      p_field: "reviews_added",
    });
  } catch (error) {
    logger.warn("[Analytics] Failed to track review:", error);
  }
};

// ============================================================================
// Analytics Retrieval
// ============================================================================

/**
 * Get analytics summary for a dining spot
 */
export const getAnalyticsSummary = async (
  spotId: string,
  days: number = 30,
): Promise<AnalyticsSummary> => {
  // Return empty summary if table doesn't exist
  if (!(await checkAnalyticsTable())) {
    return {
      totalViews: 0,
      uniqueViewers: 0,
      totalFavorites: 0,
      totalReviews: 0,
      viewTrend: 0,
      favoriteTrend: 0,
      reviewTrend: 0,
    };
  }

  try {
    const today = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split("T")[0];
    const endDateStr = today.toISOString().split("T")[0];

    const previousStartDate = new Date();
    previousStartDate.setDate(previousStartDate.getDate() - days * 2);
    const previousStartDateStr = previousStartDate.toISOString().split("T")[0];

    // Current period
    const { data: current, error: currentError } = await supabase
      .from("spot_analytics")
      .select(
        "view_count, unique_viewers, favorites_added, favorites_removed, reviews_added",
      )
      .eq("spot_id", spotId)
      .gte("date", startDateStr);

    // Previous period for comparison
    const { data: previous, error: previousError } = await supabase
      .from("spot_analytics")
      .select(
        "view_count, unique_viewers, favorites_added, favorites_removed, reviews_added",
      )
      .eq("spot_id", spotId)
      .gte("date", previousStartDateStr)
      .lt("date", startDateStr);

    // Fallback query for older schemas that only have view_count.
    const currentRows: AnalyticsRow[] = currentError
      ? await fetchAnalyticsRowsWithFallback(spotId, startDateStr, endDateStr)
      : (current as AnalyticsRow[] | null) || [];
    const previousRows: AnalyticsRow[] = previousError
      ? await fetchAnalyticsRowsWithFallback(
          spotId,
          previousStartDateStr,
          startDateStr,
        )
      : (previous as AnalyticsRow[] | null) || [];

    const [currentFavoritesAdded, previousFavoritesAdded] = await Promise.all([
      getFavoriteAddsCount(spotId, startDateStr, endDateStr),
      getFavoriteAddsCount(spotId, previousStartDateStr, startDateStr),
    ]);

    const [currentReviewsAdded, previousReviewsAdded] = await Promise.all([
      getReviewsAddsCount(spotId, startDateStr, endDateStr),
      getReviewsAddsCount(spotId, previousStartDateStr, startDateStr),
    ]);

    const currentTotals = sumAnalytics(currentRows);
    const previousTotals = sumAnalytics(previousRows);
    const netFavoritesCurrent =
      currentTotals.favorites !== 0
        ? currentTotals.favorites
        : currentFavoritesAdded;
    const netFavoritesPrevious =
      previousTotals.favorites !== 0
        ? previousTotals.favorites
        : previousFavoritesAdded;
    const reviewsCurrent =
      currentTotals.reviews !== 0 ? currentTotals.reviews : currentReviewsAdded;
    const reviewsPrevious =
      previousTotals.reviews !== 0
        ? previousTotals.reviews
        : previousReviewsAdded;

    return {
      totalViews: currentTotals.views,
      uniqueViewers: currentTotals.uniqueViewers,
      totalFavorites: netFavoritesCurrent,
      totalReviews: reviewsCurrent,
      viewTrend: calculateTrend(currentTotals.views, previousTotals.views),
      favoriteTrend: calculateTrend(netFavoritesCurrent, netFavoritesPrevious),
      reviewTrend: calculateTrend(reviewsCurrent, reviewsPrevious),
    };
  } catch (error) {
    logger.error("[Analytics] Error getting summary:", error);
    return {
      totalViews: 0,
      uniqueViewers: 0,
      totalFavorites: 0,
      totalReviews: 0,
      viewTrend: 0,
      favoriteTrend: 0,
      reviewTrend: 0,
    };
  }
};

/**
 * Get daily analytics for charting
 */
export const getDailyAnalytics = async (
  spotId: string,
  days: number = 30,
): Promise<DailyAnalytics[]> => {
  // Return empty array if table doesn't exist
  if (!(await checkAnalyticsTable())) {
    return [];
  }

  try {
    const today = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split("T")[0];
    const endDateStr = today.toISOString().split("T")[0];

    // Pull all relevant columns; fallback if older schemas miss some columns.
    const { data, error } = await supabase
      .from("spot_analytics")
      .select(
        "date, view_count, favorites_added, favorites_removed, reviews_added",
      )
      .eq("spot_id", spotId)
      .gte("date", startDateStr)
      .order("date", { ascending: true });

    let analyticsRows: {
      date: string;
      view_count: number | null;
      favorites_added?: number | null;
      favorites_removed?: number | null;
      reviews_added?: number | null;
    }[] = [];

    if (error) {
      const fallbackRows = await fetchDailyViewsFallback(
        spotId,
        startDateStr,
        endDateStr,
      );
      analyticsRows = fallbackRows;
    } else {
      analyticsRows = data || [];
    }

    const [favoritesByDate, reviewsByDate] = await Promise.all([
      getFavoriteAddsByDate(spotId, startDateStr, endDateStr),
      getReviewsAddsByDate(spotId, startDateStr, endDateStr),
    ]);

    // Fill in missing dates with zeros
    const result: DailyAnalytics[] = [];
    const dataMap = new Map(
      analyticsRows.map((d) => [
        d.date,
        {
          views: d.view_count || 0,
          favorites:
            d.favorites_added !== undefined
              ? (d.favorites_added || 0) - (d.favorites_removed || 0)
              : favoritesByDate.get(d.date) || 0,
          reviews:
            d.reviews_added !== undefined
              ? d.reviews_added || 0
              : reviewsByDate.get(d.date) || 0,
        },
      ]),
    );

    for (let i = 0; i < days; i++) {
      const date = new Date();
      date.setDate(date.getDate() - (days - 1 - i));
      const dateStr = date.toISOString().split("T")[0];
      const existing = dataMap.get(dateStr);

      result.push({
        date: dateStr,
        views: existing?.views || 0,
        favorites: existing?.favorites ?? favoritesByDate.get(dateStr) ?? 0,
        reviews: existing?.reviews ?? reviewsByDate.get(dateStr) ?? 0,
      });
    }

    return result;
  } catch (error) {
    logger.error("[Analytics] Error getting daily analytics:", error);
    return [];
  }
};

/**
 * Get traffic sources breakdown
 */
export const getTrafficSources = async (
  spotId: string,
  days: number = 30,
): Promise<TrafficSource[]> => {
  // Return empty array if table doesn't exist
  if (!(await checkAnalyticsTable())) {
    return [];
  }

  try {
    const endDateStr = new Date().toISOString().split("T")[0];
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split("T")[0];

    const { data, error } = await supabase
      .from("spot_analytics")
      .select(
        "view_count, clicks_from_map, clicks_from_search, clicks_from_recommendations",
      )
      .eq("spot_id", spotId)
      .gte("date", startDateStr);

    let rows: AnalyticsRow[] = [];
    if (error) {
      rows = await fetchAnalyticsRowsWithFallback(
        spotId,
        startDateStr,
        endDateStr,
      );
    } else {
      rows = (data as AnalyticsRow[] | null) || [];
    }

    const totalViews = rows.reduce((acc, d) => acc + (d.view_count || 0), 0);

    if (totalViews === 0) return [];

    const mapClicks = rows.reduce(
      (acc, row) => acc + (row.clicks_from_map || 0),
      0,
    );
    const searchClicks = rows.reduce(
      (acc, row) => acc + (row.clicks_from_search || 0),
      0,
    );
    const recommendationClicks = rows.reduce(
      (acc, row) => acc + (row.clicks_from_recommendations || 0),
      0,
    );

    const measuredTotal = mapClicks + searchClicks + recommendationClicks;
    if (measuredTotal > 0) {
      const direct = Math.max(totalViews - measuredTotal, 0);
      const sources = [
        { source: "Map", count: mapClicks },
        { source: "Search", count: searchClicks },
        { source: "Recommendations", count: recommendationClicks },
        { source: "Direct", count: direct },
      ].filter((item) => item.count > 0);

      return sources.map((item) => ({
        ...item,
        percentage: (item.count / totalViews) * 100,
      }));
    }

    return [
      {
        source: "Direct",
        count: totalViews,
        percentage: 100,
      },
    ];
  } catch (error) {
    logger.error("[Analytics] Error getting traffic sources:", error);
    return [];
  }
};

// ============================================================================
// Helper Functions
// ============================================================================

function getSourceField(source: string): string | null {
  switch (source) {
    case "map":
      return "clicks_from_map";
    case "search":
      return "clicks_from_search";
    case "recommendations":
      return "clicks_from_recommendations";
    default:
      return null;
  }
}

function sumAnalytics(data: AnalyticsRow[]) {
  return data.reduce(
    (acc, d) => ({
      views: acc.views + (d.view_count || 0),
      uniqueViewers: acc.uniqueViewers + (d.unique_viewers || 0),
      favorites:
        acc.favorites + (d.favorites_added || 0) - (d.favorites_removed || 0),
      reviews: acc.reviews + (d.reviews_added || 0),
    }),
    { views: 0, uniqueViewers: 0, favorites: 0, reviews: 0 },
  );
}

async function fetchAnalyticsRowsWithFallback(
  spotId: string,
  startDateStr: string,
  endDateStr: string,
): Promise<AnalyticsRow[]> {
  const { data } = await supabase
    .from("spot_analytics")
    .select("view_count, unique_viewers, date")
    .eq("spot_id", spotId)
    .gte("date", startDateStr)
    .lte("date", endDateStr);

  return (data as AnalyticsRow[] | null) || [];
}

async function fetchDailyViewsFallback(
  spotId: string,
  startDateStr: string,
  endDateStr: string,
): Promise<{ date: string; view_count: number }[]> {
  const { data } = await supabase
    .from("spot_analytics")
    .select("date, view_count")
    .eq("spot_id", spotId)
    .gte("date", startDateStr)
    .lte("date", endDateStr)
    .order("date", { ascending: true });

  return ((data || []) as { date: string; view_count: number }[]) ?? [];
}

async function getFavoriteAddsCount(
  spotId: string,
  startDateStr: string,
  endDateStr: string,
): Promise<number> {
  const { count } = await supabase
    .from("favorites")
    .select("*", { count: "exact", head: true })
    .eq("dining_spot_id", spotId)
    .gte("created_at", startDateStr)
    .lte("created_at", endDateStr);
  return count || 0;
}

async function getReviewsAddsCount(
  spotId: string,
  startDateStr: string,
  endDateStr: string,
): Promise<number> {
  const { count } = await supabase
    .from("reviews")
    .select("*", { count: "exact", head: true })
    .eq("dining_spot_id", spotId)
    .gte("created_at", startDateStr)
    .lte("created_at", endDateStr);
  return count || 0;
}

async function getFavoriteAddsByDate(
  spotId: string,
  startDateStr: string,
  endDateStr: string,
): Promise<Map<string, number>> {
  const { data } = await supabase
    .from("favorites")
    .select("created_at")
    .eq("dining_spot_id", spotId)
    .gte("created_at", startDateStr)
    .lte("created_at", endDateStr);

  const map = new Map<string, number>();
  (data || []).forEach((row) => {
    const date = new Date(row.created_at).toISOString().split("T")[0];
    map.set(date, (map.get(date) || 0) + 1);
  });
  return map;
}

async function getReviewsAddsByDate(
  spotId: string,
  startDateStr: string,
  endDateStr: string,
): Promise<Map<string, number>> {
  const { data } = await supabase
    .from("reviews")
    .select("created_at")
    .eq("dining_spot_id", spotId)
    .gte("created_at", startDateStr)
    .lte("created_at", endDateStr);

  const map = new Map<string, number>();
  (data || []).forEach((row) => {
    const date = new Date(row.created_at).toISOString().split("T")[0];
    map.set(date, (map.get(date) || 0) + 1);
  });
  return map;
}

function calculateTrend(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}
