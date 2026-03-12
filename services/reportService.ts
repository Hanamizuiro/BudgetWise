/**
 * Report Service
 *
 * Handles user reports for content moderation (reviews, restaurants, users).
 * Industry Standard: Used by Instagram, TikTok, Google Maps for community moderation
 *
 * Features:
 * - Report reviews, restaurants, or users
 * - Multiple report categories
 * - Rate limiting to prevent abuse
 * - Admin review queue
 */

import { logger } from "@/utils/logger";
import { Json } from "@/types/database";
import { checkRateLimit } from "@/utils/rateLimit";
import { supabase } from "./supabase";

/**
 * Report types - what can be reported
 */
export type ReportTargetType = "review" | "restaurant" | "user" | "menu_item";

/**
 * Report categories - why something is being reported
 */
export type ReportCategory =
  | "spam"
  | "inappropriate"
  | "fake_review"
  | "incorrect_info"
  | "closed_permanently"
  | "offensive_content"
  | "harassment"
  | "pickup_no_show"
  | "pickup_abusive_behavior"
  | "pickup_fraudulent_order"
  | "pickup_other_misconduct"
  | "other";

/**
 * Report status for tracking
 */
export type ReportStatus =
  | "pending"
  | "under_review"
  | "resolved"
  | "dismissed";

/**
 * Report data structure
 */
export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  category: ReportCategory;
  description?: string;
  metadata?: Record<string, unknown> | null;
  status: ReportStatus;
  created_at: string;
  updated_at: string;
  resolved_by?: string;
  resolution_notes?: string;
}

/**
 * Report category configuration with labels and descriptions
 */
export const REPORT_CATEGORIES: Record<
  ReportCategory,
  { label: string; description: string }
> = {
  spam: {
    label: "Spam",
    description: "Promotional content, repetitive posts, or irrelevant content",
  },
  inappropriate: {
    label: "Inappropriate Content",
    description: "Content that violates community guidelines",
  },
  fake_review: {
    label: "Fake Review",
    description:
      "Review that appears to be fabricated or not based on a real visit",
  },
  incorrect_info: {
    label: "Incorrect Information",
    description: "Wrong hours, location, prices, or other factual errors",
  },
  closed_permanently: {
    label: "Permanently Closed",
    description: "This business is no longer operating",
  },
  offensive_content: {
    label: "Offensive Content",
    description: "Hateful, discriminatory, or violent content",
  },
  harassment: {
    label: "Harassment",
    description: "Targeting or bullying a specific person or business",
  },
  pickup_no_show: {
    label: "No-show for Pickup",
    description: "Customer placed an order but did not arrive for pickup",
  },
  pickup_abusive_behavior: {
    label: "Abusive Behavior",
    description:
      "Customer was hostile, threatening, or inappropriate during pickup",
  },
  pickup_fraudulent_order: {
    label: "Fraudulent Pickup Order",
    description:
      "Customer appears to be abusing pickup orders or using false identity",
  },
  pickup_other_misconduct: {
    label: "Other Pickup Misconduct",
    description: "Another pickup-related issue that should be reviewed",
  },
  other: {
    label: "Other",
    description: "Something else not listed above",
  },
};

type SubmitReportOptions = {
  metadata?: Record<string, unknown> | null;
};

function normalizeReport(row: {
  id: string;
  reporter_id: string;
  target_type: string;
  target_id: string;
  category: string;
  description: string | null;
  metadata: Json | null;
  status: "pending" | "under_review" | "resolved" | "dismissed";
  resolved_by: string | null;
  resolution_notes: string | null;
  created_at: string;
  updated_at: string;
}): Report {
  return {
    id: row.id,
    reporter_id: row.reporter_id,
    target_type: row.target_type as ReportTargetType,
    target_id: row.target_id,
    category: row.category as ReportCategory,
    description: row.description ?? undefined,
    metadata:
      row.metadata &&
      typeof row.metadata === "object" &&
      !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
    status: row.status,
    resolved_by: row.resolved_by ?? undefined,
    resolution_notes: row.resolution_notes ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function getPickupOrderContextKey(
  metadata?: Record<string, unknown> | null,
): string | null {
  const pickupOrderId = metadata?.pickupOrderId;
  if (typeof pickupOrderId !== "string") {
    return null;
  }
  const normalized = pickupOrderId.trim();
  return normalized.length > 0 ? normalized : null;
}

function isMissingReportMetadataColumnMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("metadata") &&
    normalized.includes("reports") &&
    normalized.includes("does not exist")
  );
}

/**
 * Get report categories for a specific target type
 */
export function getReportCategoriesForType(
  targetType: ReportTargetType,
): ReportCategory[] {
  switch (targetType) {
    case "review":
      return [
        "spam",
        "fake_review",
        "inappropriate",
        "offensive_content",
        "harassment",
        "other",
      ];
    case "restaurant":
      return [
        "incorrect_info",
        "closed_permanently",
        "spam",
        "inappropriate",
        "other",
      ];
    case "user":
      return [
        "spam",
        "inappropriate",
        "harassment",
        "offensive_content",
        "pickup_no_show",
        "pickup_abusive_behavior",
        "pickup_fraudulent_order",
        "pickup_other_misconduct",
        "other",
      ];
    case "menu_item":
      return ["incorrect_info", "inappropriate", "spam", "other"];
    default:
      return ["spam", "inappropriate", "other"];
  }
}

/**
 * Submit a new report
 *
 * @param targetType - Type of content being reported
 * @param targetId - ID of the reported content
 * @param category - Report category
 * @param description - Optional additional details
 * @returns Result with success status and report ID
 *
 * @example
 * ```typescript
 * const result = await submitReport(
 *   'review',
 *   reviewId,
 *   'fake_review',
 *   'This review was posted before the restaurant opened'
 * );
 * ```
 */
export async function submitReport(
  targetType: ReportTargetType,
  targetId: string,
  category: ReportCategory,
  description?: string,
  options?: SubmitReportOptions,
): Promise<{ success: boolean; error?: string; reportId?: string }> {
  try {
    // Get current user
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        error: "You must be logged in to submit a report",
      };
    }

    // Check rate limit (max 10 reports per hour)
    const rateLimitKey = `report_${user.id}`;
    const allowed = await checkRateLimit(rateLimitKey, 10);

    if (!allowed) {
      return {
        success: false,
        error:
          "You have submitted too many reports recently. Please try again later.",
      };
    }

    const pickupOrderContextKey = getPickupOrderContextKey(options?.metadata);

    if (pickupOrderContextKey) {
      const { data: existingReports, error: existingReportsError } =
        await supabase
          .from("reports")
          .select("id,metadata")
          .eq("reporter_id", user.id)
          .eq("target_type", targetType)
          .eq("target_id", targetId)
          .eq("status", "pending");

      if (!existingReportsError) {
        const duplicatePickupReport = (
          (existingReports as
            | { id: string; metadata?: Record<string, unknown> | null }[]
            | null) ?? []
        ).some(
          (report) =>
            getPickupOrderContextKey(report.metadata) === pickupOrderContextKey,
        );

        if (duplicatePickupReport) {
          return {
            success: false,
            error:
              "You have already reported this pickup order. Our team is reviewing it.",
          };
        }
      }
    } else {
      const { data: existingReport } = await supabase
        .from("reports")
        .select("id")
        .eq("reporter_id", user.id)
        .eq("target_type", targetType)
        .eq("target_id", targetId)
        .eq("status", "pending")
        .maybeSingle();

      if (existingReport) {
        return {
          success: false,
          error:
            "You have already reported this item. Our team is reviewing it.",
        };
      }
    }

    // Insert report
    const insertPayload = {
      reporter_id: user.id,
      target_type: targetType,
      target_id: targetId,
      category,
      description: description?.trim() || null,
      metadata: (options?.metadata ?? null) as Json | null,
      status: "pending" as const,
    };

    let { data, error } = await supabase
      .from("reports")
      .insert(insertPayload)
      .select("id")
      .single();

    if (error && isMissingReportMetadataColumnMessage(error.message || "")) {
      const fallbackResult = await supabase
        .from("reports")
        .insert({
          reporter_id: user.id,
          target_type: targetType,
          target_id: targetId,
          category,
          description: description?.trim() || null,
          status: "pending",
        })
        .select("id")
        .single();
      data = fallbackResult.data;
      error = fallbackResult.error;
    }

    if (error) {
      logger.error("[Reports] Error submitting report:", error);

      // Handle table not existing gracefully
      if (error.code === "42P01") {
        return {
          success: false,
          error: "Report system is being set up. Please try again later.",
        };
      }

      return {
        success: false,
        error: "Failed to submit report. Please try again.",
      };
    }

    if (!data?.id) {
      return {
        success: false,
        error: "Failed to submit report. Please try again.",
      };
    }

    logger.info("[Reports] Report submitted:", {
      reportId: data.id,
      targetType,
      targetId,
      category,
    });

    return { success: true, reportId: data.id };
  } catch (error) {
    logger.error("[Reports] Unexpected error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * Get reports for admin review
 */
export async function getPendingReports(
  options: {
    limit?: number;
    offset?: number;
    targetType?: ReportTargetType;
  } = {},
): Promise<{ data: Report[]; total: number; error?: string }> {
  const { limit = 20, offset = 0, targetType } = options;

  try {
    let query = supabase
      .from("reports")
      .select("*", { count: "exact" })
      .in("status", ["pending", "under_review"])
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (targetType) {
      query = query.eq("target_type", targetType);
    }

    const { data, error, count } = await query;

    if (error) {
      logger.error("[Reports] Error fetching reports:", error);
      return { data: [], total: 0, error: "Failed to fetch reports" };
    }

    return {
      data: (data || []).map((report) => normalizeReport(report)),
      total: count || 0,
    };
  } catch (error) {
    logger.error("[Reports] Unexpected error:", error);
    return { data: [], total: 0, error: "An unexpected error occurred" };
  }
}

/**
 * Update report status (admin only)
 */
export async function updateReportStatus(
  reportId: string,
  status: ReportStatus,
  resolutionNotes?: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    const { error } = await supabase
      .from("reports")
      .update({
        status,
        resolved_by:
          status === "resolved" || status === "dismissed" ? user.id : null,
        resolution_notes: resolutionNotes || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    if (error) {
      logger.error("[Reports] Error updating report:", error);
      return { success: false, error: "Failed to update report" };
    }

    logger.info("[Reports] Report status updated:", { reportId, status });
    return { success: true };
  } catch (error) {
    logger.error("[Reports] Unexpected error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * Get report statistics for admin dashboard
 */
export async function getReportStats(): Promise<{
  pending: number;
  underReview: number;
  resolvedThisWeek: number;
  byCategory: Record<string, number>;
}> {
  try {
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const [pendingResult, underReviewResult, resolvedResult] =
      await Promise.all([
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("status", "pending"),
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("status", "under_review"),
        supabase
          .from("reports")
          .select("*", { count: "exact", head: true })
          .eq("status", "resolved")
          .gte("updated_at", oneWeekAgo.toISOString()),
      ]);

    // Get category breakdown
    const { data: categoryData } = await supabase
      .from("reports")
      .select("category")
      .in("status", ["pending", "under_review"]);

    const byCategory: Record<string, number> = {};
    categoryData?.forEach((report) => {
      byCategory[report.category] = (byCategory[report.category] || 0) + 1;
    });

    return {
      pending: pendingResult.count || 0,
      underReview: underReviewResult.count || 0,
      resolvedThisWeek: resolvedResult.count || 0,
      byCategory,
    };
  } catch (error) {
    logger.error("[Reports] Error getting stats:", error);
    return {
      pending: 0,
      underReview: 0,
      resolvedThisWeek: 0,
      byCategory: {},
    };
  }
}

/**
 * Check if current user has reported an item
 */
export async function hasUserReported(
  targetType: ReportTargetType,
  targetId: string,
): Promise<boolean> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return false;

    const { data } = await supabase
      .from("reports")
      .select("id")
      .eq("reporter_id", user.id)
      .eq("target_type", targetType)
      .eq("target_id", targetId)
      .maybeSingle();

    return !!data;
  } catch {
    return false;
  }
}

export default {
  submitReport,
  getPendingReports,
  updateReportStatus,
  getReportStats,
  hasUserReported,
  getReportCategoriesForType,
  REPORT_CATEGORIES,
};
