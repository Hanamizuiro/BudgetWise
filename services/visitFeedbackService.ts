import { SpotType } from "@/types";
import { logger } from "@/utils/logger";
import { supabase } from "./supabase";

export type VisitFeedbackRecord = {
  id: string;
  user_id: string;
  dining_spot_id: string;
  spot_type: SpotType;
  enjoyed: boolean;
  visit_date: string;
  overall_rating: number;
  value_rating: number;
  service_rating: number;
  would_recommend: boolean;
  best_part: string | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

export type SubmitVisitFeedbackInput = {
  userId: string;
  diningSpotId: string;
  spotType: SpotType;
  enjoyed: boolean;
  visitDate: string;
  overallRating: number;
  valueRating: number;
  serviceRating: number;
  wouldRecommend: boolean;
  bestPart?: string | null;
  comment?: string | null;
};

export type VisitFeedbackSummary = {
  totalResponses: number;
  enjoyedYes: number;
  recommendYes: number;
  avgOverall: number;
  avgValue: number;
  avgService: number;
  dateBreakdown: Record<string, number>;
  ratingBreakdown: {
    overall: Record<string, number>;
    value: Record<string, number>;
    service: Record<string, number>;
  };
};

export async function submitVisitFeedback(
  input: SubmitVisitFeedbackInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const payload = {
      user_id: input.userId,
      dining_spot_id: input.diningSpotId,
      spot_type: input.spotType,
      enjoyed: input.enjoyed,
      visit_date: input.visitDate,
      overall_rating: input.overallRating,
      value_rating: input.valueRating,
      service_rating: input.serviceRating,
      would_recommend: input.wouldRecommend,
      best_part: input.bestPart?.trim() || null,
      comment: input.comment?.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("visit_feedback").upsert(payload, {
      onConflict: "user_id,dining_spot_id,visit_date",
    });

    if (error) {
      logger.error("[VisitFeedback] Failed to submit:", error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error: any) {
    logger.error("[VisitFeedback] Unexpected submit error:", error);
    return { success: false, error: error?.message || "Failed to submit feedback" };
  }
}

export async function getMyLatestVisitFeedback(
  userId: string,
  diningSpotId: string,
): Promise<VisitFeedbackRecord | null> {
  try {
    const { data, error } = await supabase
      .from("visit_feedback")
      .select("*")
      .eq("user_id", userId)
      .eq("dining_spot_id", diningSpotId)
      .order("visit_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      logger.error("[VisitFeedback] Failed to fetch my feedback:", error);
      return null;
    }

    return data as VisitFeedbackRecord | null;
  } catch (error) {
    logger.error("[VisitFeedback] Unexpected my feedback error:", error);
    return null;
  }
}

export async function getVisitFeedbackForSpot(
  diningSpotId: string,
  limit: number = 40,
): Promise<VisitFeedbackRecord[]> {
  try {
    const { data, error } = await supabase
      .from("visit_feedback")
      .select("*")
      .eq("dining_spot_id", diningSpotId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      logger.error("[VisitFeedback] Failed to fetch spot feedback:", error);
      return [];
    }

    return (data || []) as VisitFeedbackRecord[];
  } catch (error) {
    logger.error("[VisitFeedback] Unexpected spot feedback error:", error);
    return [];
  }
}

export function buildVisitFeedbackSummary(
  rows: VisitFeedbackRecord[],
): VisitFeedbackSummary {
  const total = rows.length;
  const safeDiv = (n: number, d: number) => (d > 0 ? n / d : 0);

  const ratingBucket = (): Record<string, number> => ({
    "1": 0,
    "2": 0,
    "3": 0,
    "4": 0,
    "5": 0,
  });

  const summary: VisitFeedbackSummary = {
    totalResponses: total,
    enjoyedYes: 0,
    recommendYes: 0,
    avgOverall: 0,
    avgValue: 0,
    avgService: 0,
    dateBreakdown: {},
    ratingBreakdown: {
      overall: ratingBucket(),
      value: ratingBucket(),
      service: ratingBucket(),
    },
  };

  if (total === 0) return summary;

  let overallSum = 0;
  let valueSum = 0;
  let serviceSum = 0;

  rows.forEach((row) => {
    if (row.enjoyed) summary.enjoyedYes += 1;
    if (row.would_recommend) summary.recommendYes += 1;

    overallSum += row.overall_rating;
    valueSum += row.value_rating;
    serviceSum += row.service_rating;

    const dateKey = row.visit_date;
    summary.dateBreakdown[dateKey] = (summary.dateBreakdown[dateKey] || 0) + 1;

    summary.ratingBreakdown.overall[String(row.overall_rating)] += 1;
    summary.ratingBreakdown.value[String(row.value_rating)] += 1;
    summary.ratingBreakdown.service[String(row.service_rating)] += 1;
  });

  summary.avgOverall = safeDiv(overallSum, total);
  summary.avgValue = safeDiv(valueSum, total);
  summary.avgService = safeDiv(serviceSum, total);

  return summary;
}
