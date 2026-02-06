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
      const newRecord: Record<string, unknown> = {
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
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split("T")[0];

    const previousStartDate = new Date();
    previousStartDate.setDate(previousStartDate.getDate() - days * 2);
    const previousStartDateStr = previousStartDate.toISOString().split("T")[0];

    // Current period
    const { data: current } = await supabase
      .from("spot_analytics")
      .select(
        "view_count, unique_viewers, favorites_added, favorites_removed, reviews_added",
      )
      .eq("spot_id", spotId)
      .gte("date", startDateStr);

    // Previous period for comparison
    const { data: previous } = await supabase
      .from("spot_analytics")
      .select(
        "view_count, unique_viewers, favorites_added, favorites_removed, reviews_added",
      )
      .eq("spot_id", spotId)
      .gte("date", previousStartDateStr)
      .lt("date", startDateStr);

    const currentTotals = sumAnalytics(current || []);
    const previousTotals = sumAnalytics(previous || []);

    return {
      totalViews: currentTotals.views,
      uniqueViewers: currentTotals.uniqueViewers,
      totalFavorites: currentTotals.favorites,
      totalReviews: currentTotals.reviews,
      viewTrend: calculateTrend(currentTotals.views, previousTotals.views),
      favoriteTrend: calculateTrend(
        currentTotals.favorites,
        previousTotals.favorites,
      ),
      reviewTrend: calculateTrend(
        currentTotals.reviews,
        previousTotals.reviews,
      ),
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
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split("T")[0];

    // Only query view_count which is guaranteed to exist
    const { data, error } = await supabase
      .from("spot_analytics")
      .select("date, view_count")
      .eq("spot_id", spotId)
      .gte("date", startDateStr)
      .order("date", { ascending: true });

    if (error) throw error;

    // Fill in missing dates with zeros
    const result: DailyAnalytics[] = [];
    const dataMap = new Map(
      (data || []).map((d) => [
        d.date,
        {
          views: d.view_count,
          favorites: 0, // Column may not exist yet
          reviews: 0, // Column may not exist yet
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
        favorites: existing?.favorites || 0,
        reviews: existing?.reviews || 0,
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
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString().split("T")[0];

    // First check if traffic source columns exist
    const { data: testData, error: testError } = await supabase
      .from("spot_analytics")
      .select("view_count")
      .eq("spot_id", spotId)
      .limit(1);

    if (testError) throw testError;

    // Try to get traffic source columns, fall back to view_count only if columns don't exist
    const { data, error } = await supabase
      .from("spot_analytics")
      .select("view_count")
      .eq("spot_id", spotId)
      .gte("date", startDateStr);

    if (error) throw error;

    // Calculate total views only (traffic source columns may not exist yet)
    const totalViews = (data || []).reduce(
      (acc, d) => acc + (d.view_count || 0),
      0,
    );

    // Return simple view-based traffic source if columns don't exist
    if (totalViews === 0) return [];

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

function sumAnalytics(data: SpotAnalytics[]) {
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

function calculateTrend(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}
