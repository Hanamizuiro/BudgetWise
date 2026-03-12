import { LIMITS } from "@/constants/config";
import { checkIsAdmin } from "@/services/adminService";
import { trackReviewAdded } from "@/services/analyticsService";
import {
  Review,
  ReviewSortOption,
  ReviewVote,
  ReviewWithProfile,
} from "@/types";
import { logger } from "@/utils/logger";
import { validateNoProfanity } from "@/utils/profanityFilter";
import { sanitizeInput } from "@/utils/security";
import { isOnline } from "./networkDetector";
import {
  cacheReviews,
  getCachedReviewsOffline,
  mutateCachedReviews,
  syncQueue,
} from "./offlineCache";
import { supabase } from "./supabase";

// Re-export types for backward compatibility
export type {
  Review,
  ReviewSortOption,
  ReviewVote,
  ReviewWithProfile,
} from "@/types";

// Network check helper - returns error result if offline
const checkOnline = (
  operation: string,
): { success: false; error: string } | null => {
  if (!isOnline()) {
    return {
      success: false,
      error: `Cannot ${operation} while offline. Please check your connection.`,
    };
  }
  return null;
};

function isLikelyNetworkErrorMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("network request failed") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("timeout") ||
    normalized.includes("timed out") ||
    normalized.includes("connection") ||
    normalized.includes("offline")
  );
}

async function enqueueReviewMutation(
  operation: "CREATE_REVIEW" | "UPDATE_REVIEW" | "DELETE_REVIEW",
  data: Record<string, unknown>,
  dedupeKey: string,
): Promise<void> {
  await syncQueue.enqueue(operation, data, {
    priority: 2,
    maxRetries: 5,
    dedupeKey,
    conflictPolicy: "latest-wins",
  });
}

/**
 * Helper to ensure cached reviews have profile fields
 */
const ensureReviewProfiles = (reviews: Review[]): ReviewWithProfile[] => {
  return reviews.map((review) => {
    const r = review as unknown as ReviewWithProfile;
    const avatar = r.user_avatar || r.user_avatar_url || null;
    return {
      ...review,
      user_name: r.user_name || "Anonymous",
      user_avatar: avatar,
      user_avatar_url: avatar,
    };
  });
};

const REVIEW_REPLY_MAX_LENGTH = LIMITS.MAX_COMMENT_LENGTH;

const normalizeReview = (review: Review): Review => ({
  ...review,
  is_verified: review.is_verified ?? undefined,
});

export type ReviewReplyPermission = {
  allowed: boolean;
  role?: "admin" | "owner" | "collaborator";
  error?: string;
};

type ReviewAuthorProfile = {
  full_name: string | null;
  avatar_url: string | null;
};

const enrichReviewsWithReplyAuthors = async (
  reviews: ReviewWithProfile[],
): Promise<ReviewWithProfile[]> => {
  const replyAuthorIds = Array.from(
    new Set(
      reviews
        .map((review) => review.reply_author_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );

  if (replyAuthorIds.length === 0) {
    return reviews;
  }

  try {
    const { data: profiles, error } = await supabase
      .from("users_profiles")
      .select("id, full_name, avatar_url")
      .in("id", replyAuthorIds);

    if (error) {
      logger.warn("[Reviews] Failed to fetch reply author profiles:", error);
      return reviews;
    }

    const profileMap = new Map<string, ReviewAuthorProfile>(
      (profiles || []).map((profile) => [
        profile.id,
        {
          full_name: profile.full_name ?? null,
          avatar_url: profile.avatar_url ?? null,
        },
      ]),
    );

    return reviews.map((review) => {
      if (!review.reply_author_id) return review;

      const profile = profileMap.get(review.reply_author_id);
      return {
        ...review,
        reply_author_name:
          profile?.full_name || review.reply_author_name || null,
        reply_author_avatar:
          profile?.avatar_url || review.reply_author_avatar || null,
      };
    });
  } catch (error) {
    logger.warn("[Reviews] Unexpected error enriching reply authors:", error);
    return reviews;
  }
};

export const getCurrentUserReviewReplyPermissionForSpot = async (
  spotId: string,
  spotType: "dining" | "campus_service" = "dining",
): Promise<ReviewReplyPermission> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { allowed: false, error: "User not authenticated" };
  }

  const isAdmin = await checkIsAdmin(user.id);
  if (isAdmin) {
    return { allowed: true, role: "admin" };
  }

  if (spotType === "campus_service") {
    const { data: campusService, error } = await supabase
      .from("campus_services")
      .select("owner_id")
      .eq("id", spotId)
      .maybeSingle();

    if (error) {
      logger.error(
        "[Reviews] Failed to check campus service reply permission:",
        error,
      );
      return { allowed: false, error: "Unable to verify permissions" };
    }

    return campusService?.owner_id === user.id
      ? { allowed: true, role: "owner" }
      : { allowed: false };
  }

  const { data: diningSpot, error: spotError } = await supabase
    .from("dining_spots")
    .select("owner_id")
    .eq("id", spotId)
    .maybeSingle();

  if (spotError) {
    logger.error(
      "[Reviews] Failed to check dining spot reply permission:",
      spotError,
    );
    return { allowed: false, error: "Unable to verify permissions" };
  }

  if (diningSpot?.owner_id === user.id) {
    return { allowed: true, role: "owner" };
  }

  const { data: collaborator, error: collaboratorError } = await supabase
    .from("restaurant_collaborators")
    .select("id")
    .eq("dining_spot_id", spotId)
    .eq("user_id", user.id)
    .eq("status", "accepted")
    .maybeSingle();

  if (collaboratorError) {
    logger.error(
      "[Reviews] Failed to check collaborator reply permission:",
      collaboratorError,
    );
    return { allowed: false, error: "Unable to verify permissions" };
  }

  return collaborator
    ? { allowed: true, role: "collaborator" }
    : { allowed: false };
};

const getCurrentUserReviewReplyPermission = async (
  reviewId: string,
): Promise<ReviewReplyPermission> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { allowed: false, error: "User not authenticated" };
  }

  const isAdmin = await checkIsAdmin(user.id);
  if (isAdmin) {
    return { allowed: true, role: "admin" };
  }

  const { data: reviewRow, error } = await supabase
    .from("reviews")
    .select("dining_spot_id, campus_service_id")
    .eq("id", reviewId)
    .maybeSingle();

  if (error || !reviewRow) {
    logger.error("[Reviews] Failed to resolve reply permission review:", error);
    return { allowed: false, error: "Review not found" };
  }

  const targetSpotId = reviewRow.dining_spot_id || reviewRow.campus_service_id;
  const targetSpotType = reviewRow.dining_spot_id ? "dining" : "campus_service";

  if (!targetSpotId) {
    return { allowed: false, error: "Review is not linked to a valid spot" };
  }

  return getCurrentUserReviewReplyPermissionForSpot(
    targetSpotId,
    targetSpotType,
  );
};

const getReviewCacheKeySpotId = (review: {
  dining_spot_id?: string | null;
  campus_service_id?: string | null;
}): string | null => review.dining_spot_id || review.campus_service_id || null;

const patchCachedReviewById = async (
  restaurantId: string | null,
  reviewId: string,
  patch: Partial<Review>,
): Promise<void> => {
  if (!restaurantId) return;

  await mutateCachedReviews(restaurantId, (reviews) =>
    reviews.map((review) =>
      review.id === reviewId
        ? {
            ...review,
            ...patch,
          }
        : review,
    ),
  );
};

const removeCachedReviewById = async (
  restaurantId: string | null,
  reviewId: string,
): Promise<void> => {
  if (!restaurantId) return;

  await mutateCachedReviews(restaurantId, (reviews) =>
    reviews.filter((review) => review.id !== reviewId),
  );
};

/**
 * Get reviews for a restaurant with profile data via Supabase join
 * Uses cache-first pattern for offline support
 * Supports pagination to avoid loading all reviews at once
 */
export const getRestaurantReviews = async (
  restaurantId: string,
  options?: { page?: number; pageSize?: number },
): Promise<{ data: ReviewWithProfile[]; hasMore: boolean; total: number }> => {
  const { page = 1, pageSize = 20 } = options || {};

  // If offline, return cached reviews
  if (!isOnline()) {
    logger.log("[Reviews] Offline - returning cached reviews");
    const cached = await getCachedReviewsOffline(restaurantId);
    const all = cached ? ensureReviewProfiles(cached) : [];
    const start = (page - 1) * pageSize;
    return {
      data: all.slice(start, start + pageSize),
      hasMore: start + pageSize < all.length,
      total: all.length,
    };
  }

  // Use the new database view for joined data — significantly more efficient
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from("reviews_with_profiles")
    .select("*", { count: "exact" })
    .eq("dining_spot_id", restaurantId)
    .eq("is_visible", true)
    .or("is_hidden.is.null,is_hidden.eq.false")
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    logger.error("[Reviews] Error fetching reviews from view:", error);
    // Try to return cached data on error
    const cached = await getCachedReviewsOffline(restaurantId);
    if (cached && cached.length > 0) {
      logger.log("[Reviews] Returning cached reviews after error");
      return {
        data: ensureReviewProfiles(cached),
        hasMore: false,
        total: cached.length,
      };
    }
    return { data: [], hasMore: false, total: 0 };
  }

  const reviews = await enrichReviewsWithReplyAuthors(
    (data || []) as ReviewWithProfile[],
  );

  // Cache the first page for offline use
  if (page === 1 && reviews.length > 0) {
    await cacheReviews(restaurantId, reviews);
  }

  const totalCount = count || 0;
  return {
    data: reviews,
    hasMore: from + pageSize < totalCount,
    total: totalCount,
  };
};

/**
 * Get current user's review for a restaurant
 */
export const getUserReviewForRestaurant = async (
  restaurantId: string,
): Promise<Review | null> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("reviews")
    .select(
      "id, dining_spot_id, campus_service_id, user_id, rating, comment, photo_urls, visit_date, is_visible, is_hidden, helpful_count, unhelpful_count, is_verified, moderation_reason, moderated_at, created_at, updated_at, title",
    )
    .eq("user_id", user.id)
    .eq("dining_spot_id", restaurantId)
    .maybeSingle();

  if (error) {
    logger.error("[Reviews] Error fetching user review:", error);
    return null;
  }

  return data ? normalizeReview(data as Review) : null;
};

/**
 * Create a new review
 * Note: Rating stats are automatically updated by database trigger
 */
export const createReview = async (
  restaurantId: string,
  rating: number,
  title?: string,
  comment?: string,
  _visitDate?: string,
  spotType: "dining" | "campus_service" = "dining",
  options: { fromSync?: boolean } = {},
): Promise<{ success: boolean; error?: string; reviewId?: string }> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  if (rating < 1 || rating > 5) {
    return { success: false, error: "Rating must be between 1 and 5" };
  }

  if (title && title.length > 100) {
    return { success: false, error: "Title must be 100 characters or less" };
  }

  if (comment && comment.length > LIMITS.MAX_REVIEW_LENGTH) {
    return {
      success: false,
      error: `Comment must be ${LIMITS.MAX_REVIEW_LENGTH} characters or less`,
    };
  }

  const titleProfanityError = validateNoProfanity(title || "", "Title");
  if (titleProfanityError) {
    return { success: false, error: titleProfanityError };
  }

  const commentProfanityError = validateNoProfanity(comment || "", "Review");
  if (commentProfanityError) {
    return { success: false, error: commentProfanityError };
  }

  // Sanitize inputs before database insertion
  const _sanitizedTitle = title
    ? sanitizeInput(title, { maxLength: 100 })
    : null;
  const sanitizedComment = comment
    ? sanitizeInput(comment, {
        maxLength: LIMITS.MAX_REVIEW_LENGTH,
        allowNewlines: true,
      })
    : null;

  if (!options.fromSync && !isOnline()) {
    await enqueueReviewMutation(
      "CREATE_REVIEW",
      {
        restaurantId,
        rating,
        title: _sanitizedTitle || undefined,
        comment: sanitizedComment || undefined,
        visitDate: _visitDate,
        spotType,
      },
      `review:create:${user.id}:${restaurantId}`,
    );
    return { success: true };
  }

  // Use the correct foreign key column based on spot type
  const insertData: {
    user_id: string;
    rating: number;
    comment: string | null;
    dining_spot_id?: string;
    campus_service_id?: string;
  } = {
    user_id: user.id,
    rating,
    comment: sanitizedComment,
  };

  if (spotType === "campus_service") {
    insertData.campus_service_id = restaurantId;
  } else {
    insertData.dining_spot_id = restaurantId;
  }

  const { data, error } = await supabase
    .from("reviews")
    .insert(insertData)
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        error: "You have already reviewed this restaurant",
      };
    }
    if (!options.fromSync && isLikelyNetworkErrorMessage(error.message || "")) {
      await enqueueReviewMutation(
        "CREATE_REVIEW",
        {
          restaurantId,
          rating,
          title: _sanitizedTitle || undefined,
          comment: sanitizedComment || undefined,
          visitDate: _visitDate,
          spotType,
        },
        `review:create:${user.id}:${restaurantId}`,
      );
      return { success: true };
    }
    logger.error("[Reviews] Error creating review:", error);
    return { success: false, error: error.message };
  }
  if (spotType === "dining") {
    void trackReviewAdded(restaurantId);
  }

  return { success: true, reviewId: data?.id };
};

/**
 * Update review photo URLs after upload
 */
export const updateReviewPhotoUrls = async (
  reviewId: string,
  photoUrls: string[],
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("update review photos");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const { error } = await supabase
    .from("reviews")
    .update({ photo_urls: photoUrls })
    .eq("id", reviewId)
    .eq("user_id", user.id);

  if (error) {
    logger.error("[Reviews] Error updating photo URLs:", error);
    return { success: false, error: error.message };
  }

  return { success: true };
};

/**
 * Update existing review
 * Note: Rating stats are automatically updated by database trigger
 */
export const updateReview = async (
  reviewId: string,
  updates: {
    rating?: number;
    title?: string;
    comment?: string;
    visit_date?: string;
  },
  options: { fromSync?: boolean } = {},
): Promise<{ success: boolean; error?: string }> => {
  logger.log("[Reviews] updateReview called with:", { reviewId, updates });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    logger.error("[Reviews] updateReview - User not authenticated");
    return { success: false, error: "User not authenticated" };
  }

  logger.log("[Reviews] User authenticated:", user.id);

  if (updates.rating && (updates.rating < 1 || updates.rating > 5)) {
    logger.error("[Reviews] Invalid rating:", updates.rating);
    return { success: false, error: "Rating must be between 1 and 5" };
  }

  if (updates.title) {
    const titleProfanityError = validateNoProfanity(updates.title, "Title");
    if (titleProfanityError) {
      return { success: false, error: titleProfanityError };
    }
  }

  if (updates.comment) {
    const commentProfanityError = validateNoProfanity(
      updates.comment,
      "Review",
    );
    if (commentProfanityError) {
      return { success: false, error: commentProfanityError };
    }
  }

  if (!options.fromSync && !isOnline()) {
    await enqueueReviewMutation(
      "UPDATE_REVIEW",
      {
        reviewId,
        rating: updates.rating,
        title: updates.title,
        comment: updates.comment,
        visitDate: updates.visit_date,
      },
      `review:update:${reviewId}`,
    );
    return { success: true };
  }

  logger.log("[Reviews] Executing update query...");
  const { data, error } = await supabase
    .from("reviews")
    .update(updates)
    .eq("id", reviewId)
    .eq("user_id", user.id)
    .select();

  if (error) {
    if (!options.fromSync && isLikelyNetworkErrorMessage(error.message || "")) {
      await enqueueReviewMutation(
        "UPDATE_REVIEW",
        {
          reviewId,
          rating: updates.rating,
          title: updates.title,
          comment: updates.comment,
          visitDate: updates.visit_date,
        },
        `review:update:${reviewId}`,
      );
      return { success: true };
    }
    logger.error("[Reviews] Error updating review:", error);
    return { success: false, error: error.message };
  }

  logger.log("[Reviews] Successfully updated review:", data);

  const updatedReview = Array.isArray(data) ? data[0] : null;
  if (updatedReview) {
    await patchCachedReviewById(
      getReviewCacheKeySpotId(updatedReview),
      reviewId,
      updatedReview as Partial<Review>,
    );
  }

  return { success: true };
};

/**
 * Delete review
 * Note: Rating stats are automatically updated by database trigger
 */
export const deleteReview = async (
  reviewId: string,
  options: { fromSync?: boolean } = {},
): Promise<{ success: boolean; error?: string }> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  if (!options.fromSync && !isOnline()) {
    await enqueueReviewMutation(
      "DELETE_REVIEW",
      { reviewId },
      `review:delete:${reviewId}`,
    );
    return { success: true };
  }

  const { data: existingReview } = await supabase
    .from("reviews")
    .select("dining_spot_id, campus_service_id")
    .eq("id", reviewId)
    .eq("user_id", user.id)
    .maybeSingle();

  const { error } = await supabase
    .from("reviews")
    .delete()
    .eq("id", reviewId)
    .eq("user_id", user.id);

  if (error) {
    if (!options.fromSync && isLikelyNetworkErrorMessage(error.message || "")) {
      await enqueueReviewMutation(
        "DELETE_REVIEW",
        { reviewId },
        `review:delete:${reviewId}`,
      );
      return { success: true };
    }
    logger.error("[Reviews] Error deleting review:", error);
    return { success: false, error: error.message };
  }

  await removeCachedReviewById(
    getReviewCacheKeySpotId(existingReview || {}),
    reviewId,
  );

  return { success: true };
};

/**
 * Get all reviews by current user
 */
export const getUserReviews = async (): Promise<ReviewWithProfile[]> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("reviews_with_profiles")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("[Reviews] Error fetching user reviews:", error);
    return [];
  }

  return enrichReviewsWithReplyAuthors((data || []) as ReviewWithProfile[]);
};

export const upsertReviewReply = async (
  reviewId: string,
  replyText: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("reply to review");
  if (offlineError) return offlineError;

  const permission = await getCurrentUserReviewReplyPermission(reviewId);
  if (!permission.allowed || !permission.role) {
    return {
      success: false,
      error:
        permission.error ||
        "You do not have permission to reply to this review",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const trimmed = replyText.trim();
  if (!trimmed) {
    return { success: false, error: "Reply cannot be empty" };
  }

  if (trimmed.length > REVIEW_REPLY_MAX_LENGTH) {
    return {
      success: false,
      error: `Reply must be ${REVIEW_REPLY_MAX_LENGTH} characters or less`,
    };
  }

  const profanityError = validateNoProfanity(trimmed, "Reply");
  if (profanityError) {
    return { success: false, error: profanityError };
  }

  const sanitizedReply = sanitizeInput(trimmed, {
    maxLength: REVIEW_REPLY_MAX_LENGTH,
    allowNewlines: true,
  });

  const timestamp = new Date().toISOString();
  const { data: updatedRows, error } = await supabase
    .from("reviews")
    .update({
      reply_text: sanitizedReply,
      reply_author_id: user.id,
      reply_author_role: permission.role,
      reply_created_at: timestamp,
      reply_updated_at: timestamp,
    })
    .eq("id", reviewId)
    .select(
      "id, dining_spot_id, campus_service_id, reply_text, reply_author_id, reply_author_role, reply_created_at, reply_updated_at",
    );

  if (error) {
    logger.error("[Reviews] Error saving review reply:", error);
    return { success: false, error: error.message };
  }

  const updatedReview = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (updatedReview) {
    await patchCachedReviewById(
      getReviewCacheKeySpotId(updatedReview),
      reviewId,
      updatedReview as Partial<Review>,
    );
  }

  try {
    const { data: reviewRow } = await supabase
      .from("reviews")
      .select(
        "id, user_id, dining_spot_id, campus_service_id, reply_text, reply_author_role",
      )
      .eq("id", reviewId)
      .maybeSingle();

    if (reviewRow?.user_id && reviewRow.user_id !== user.id) {
      let restaurantName: string | null = null;
      if (reviewRow.dining_spot_id) {
        const { data: diningSpot } = await supabase
          .from("dining_spots")
          .select("id, name")
          .eq("id", reviewRow.dining_spot_id)
          .maybeSingle();
        restaurantName = diningSpot?.name ?? null;
      } else if (reviewRow.campus_service_id) {
        const { data: campusService } = await supabase
          .from("campus_services")
          .select("id, name")
          .eq("id", reviewRow.campus_service_id)
          .maybeSingle();
        restaurantName = campusService?.name ?? null;
      }

      await supabase.rpc("create_user_notification_event", {
        p_user_id: reviewRow.user_id,
        p_notification_type: "review_reply",
        p_title: "New Review Reply",
        p_body: `There is a new reply to your review at ${restaurantName || "a store"}`,
        p_priority: "normal",
        p_event_key: `review-reply:${reviewId}:${timestamp}`,
        p_collapse_key: `review-reply:${reviewId}`,
        p_metadata: {
          type: "review_reply",
          reviewId,
          restaurantId: reviewRow.dining_spot_id || reviewRow.campus_service_id,
        },
        p_restaurant_id:
          reviewRow.dining_spot_id || reviewRow.campus_service_id,
        p_restaurant_name: restaurantName,
        p_deep_link: reviewRow.dining_spot_id
          ? `/(tabs)/map?spotId=${reviewRow.dining_spot_id}&tab=reviews`
          : reviewRow.campus_service_id
            ? `/(tabs)/map?spotId=${reviewRow.campus_service_id}&tab=reviews`
            : null,
      });
    }
  } catch (notifyError) {
    logger.warn(
      "[Reviews] Saved reply but failed to queue notification:",
      notifyError,
    );
  }

  return { success: true };
};

export const deleteReviewReply = async (
  reviewId: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("delete review reply");
  if (offlineError) return offlineError;

  const permission = await getCurrentUserReviewReplyPermission(reviewId);
  if (!permission.allowed) {
    return {
      success: false,
      error:
        permission.error || "You do not have permission to remove this reply",
    };
  }

  const { data: updatedRows, error } = await supabase
    .from("reviews")
    .update({
      reply_text: null,
      reply_author_id: null,
      reply_author_role: null,
      reply_created_at: null,
      reply_updated_at: new Date().toISOString(),
    })
    .eq("id", reviewId)
    .select(
      "id, dining_spot_id, campus_service_id, reply_text, reply_author_id, reply_author_role, reply_created_at, reply_updated_at",
    );

  if (error) {
    logger.error("[Reviews] Error deleting review reply:", error);
    return { success: false, error: error.message };
  }

  const updatedReview = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (updatedReview) {
    await patchCachedReviewById(
      getReviewCacheKeySpotId(updatedReview),
      reviewId,
      updatedReview as Partial<Review>,
    );
  }

  return { success: true };
};

/**
 * Get review statistics for a restaurant
 */
export const getReviewStats = async (restaurantId: string) => {
  if (!restaurantId) {
    logger.warn("[Reviews] Missing restaurantId in getReviewStats");
    return { average_rating: 0, total_reviews: 0 };
  }

  try {
    const { data, error } = await supabase
      .from("dining_spots")
      .select("average_rating, total_reviews")
      .eq("id", restaurantId)
      .maybeSingle();

    if (error) {
      logger.error("[Reviews] Error fetching review stats:", {
        message: error.message,
        code: error.code,
        details: error.details,
      });
      return { average_rating: 0, total_reviews: 0 };
    }

    // No row is not an exception path; return safe defaults.
    if (!data) {
      logger.log(
        "[Reviews] No review stats row found for restaurant:",
        restaurantId,
      );
      return { average_rating: 0, total_reviews: 0 };
    }

    return {
      average_rating: data.average_rating || 0,
      total_reviews: data.total_reviews || 0,
    };
  } catch (error) {
    logger.error("[Reviews] Unexpected failure in getReviewStats:", error);
    return { average_rating: 0, total_reviews: 0 };
  }
};

// ============================================================================
// Admin Review Moderation Functions
// ============================================================================

/**
 * Hide a review (admin only)
 * This soft-deletes the review by hiding it from public view
 */
export const hideReview = async (
  reviewId: string,
  reason: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("moderate review");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const moderatedAt = new Date().toISOString();
  const { data: updatedRows, error } = await supabase
    .from("reviews")
    .update({
      is_hidden: true,
      is_visible: false,
      moderation_reason: reason,
      moderated_by: user.id,
      moderated_at: moderatedAt,
    })
    .eq("id", reviewId)
    .select(
      "id, dining_spot_id, campus_service_id, is_hidden, is_visible, moderation_reason, moderated_by, moderated_at",
    );

  if (error) {
    logger.error("[Reviews] Error hiding review:", error);
    return { success: false, error: error.message };
  }

  const updatedReview = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (updatedReview) {
    await patchCachedReviewById(
      getReviewCacheKeySpotId(updatedReview),
      reviewId,
      updatedReview as Partial<Review>,
    );
  }

  logger.info("[Reviews] Review hidden by admin:", { reviewId, reason });
  return { success: true };
};

/**
 * Unhide a review (admin only)
 * Restores a previously hidden review
 */
export const unhideReview = async (
  reviewId: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("moderate review");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const moderatedAt = new Date().toISOString();
  const { data: updatedRows, error } = await supabase
    .from("reviews")
    .update({
      is_hidden: false,
      is_visible: true,
      moderation_reason: null,
      moderated_by: user.id,
      moderated_at: moderatedAt,
    })
    .eq("id", reviewId)
    .select(
      "id, dining_spot_id, campus_service_id, is_hidden, is_visible, moderation_reason, moderated_by, moderated_at",
    );

  if (error) {
    logger.error("[Reviews] Error unhiding review:", error);
    return { success: false, error: error.message };
  }

  const updatedReview = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (updatedReview) {
    await patchCachedReviewById(
      getReviewCacheKeySpotId(updatedReview),
      reviewId,
      updatedReview as Partial<Review>,
    );
  }

  logger.info("[Reviews] Review unhidden by admin:", { reviewId });
  return { success: true };
};

/**
 * Delete a review (admin only)
 * Permanently removes a review - use with caution
 */
export const adminDeleteReview = async (
  reviewId: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("delete review");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  // Log before deletion for audit
  logger.info("[Reviews] Admin deleting review:", {
    reviewId,
    adminId: user.id,
  });

  const { error } = await supabase.from("reviews").delete().eq("id", reviewId);

  if (error) {
    logger.error("[Reviews] Error deleting review (admin):", error);
    return { success: false, error: error.message };
  }

  return { success: true };
};

/**
 * Get all reviews for admin moderation (includes hidden)
 * Supports both offset-based and cursor-based pagination for better performance on deep pages
 *
 * @param options.cursor - For cursor-based pagination: { created_at, id } of last item
 * @param options.page - For offset-based pagination (legacy, slower on deep pages)
 */
export const getAllReviewsForAdmin = async (options?: {
  restaurantId?: string;
  includeHidden?: boolean;
  page?: number;
  pageSize?: number;
  cursor?: { created_at: string; id: string }; // Cursor-based pagination (recommended)
}): Promise<{
  data: ReviewWithProfile[];
  total: number;
  nextCursor?: { created_at: string; id: string };
}> => {
  const {
    restaurantId,
    includeHidden = true,
    page = 1,
    pageSize = 20,
    cursor,
  } = options || {};

  // Query reviews table directly to get hidden ones too
  let query = supabase.from("reviews").select(
    `
      *,
      dining_spots!inner(name)
    `,
    { count: "exact" },
  );

  if (restaurantId) {
    query = query.eq("dining_spot_id", restaurantId);
  }

  if (!includeHidden) {
    query = query.or("is_hidden.eq.false,is_hidden.is.null");
  }

  // Use cursor-based pagination if cursor provided (O(1) performance)
  if (cursor) {
    // Filter for items older than cursor (for descending order)
    query = query
      .or(
        `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(pageSize);
  } else {
    // Fallback to offset-based pagination for backward compatibility
    const offset = (page - 1) * pageSize;
    query = query
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
  }

  const { data, error, count } = await query;

  if (error) {
    logger.error("[Reviews] Error fetching admin reviews:", error);
    return { data: [], total: 0 };
  }

  const reviews = (data || []) as unknown as ReviewWithProfile[];

  // Backfill profile fields for admin list where direct review rows do not include joined profile data.
  const userIds = Array.from(
    new Set(
      reviews
        .map((review) => review.user_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );

  let profileMap = new Map<
    string,
    { full_name: string | null; avatar_url: string | null }
  >();
  if (userIds.length > 0) {
    const { data: profiles, error: profileError } = await supabase
      .from("users_profiles")
      .select("id, full_name, avatar_url")
      .in("id", userIds);

    if (profileError) {
      logger.warn(
        "[Reviews] Failed to fetch review author profiles for admin list:",
        profileError,
      );
    } else if (profiles) {
      profileMap = new Map(
        profiles.map((profile) => [
          profile.id,
          {
            full_name: profile.full_name ?? null,
            avatar_url: profile.avatar_url ?? null,
          },
        ]),
      );
    }
  }

  const reviewsWithReplyAuthors = await enrichReviewsWithReplyAuthors(reviews);

  const enrichedReviews = reviewsWithReplyAuthors.map((review) => {
    const profile = profileMap.get(review.user_id);
    const fallbackName = profile?.full_name || review.user_name;
    const avatar =
      profile?.avatar_url ||
      review.user_avatar ||
      review.user_avatar_url ||
      null;
    return {
      ...review,
      user_name: fallbackName || "Anonymous",
      user_avatar: avatar,
      user_avatar_url: avatar,
    };
  });

  // Calculate next cursor for pagination
  const lastItem =
    enrichedReviews.length > 0
      ? enrichedReviews[enrichedReviews.length - 1]
      : null;
  const nextCursor = lastItem
    ? { created_at: lastItem.created_at, id: lastItem.id }
    : undefined;

  return { data: enrichedReviews, total: count || 0, nextCursor };
};

/**
 * Edit review content (admin only)
 * For removing inappropriate parts while keeping the review
 */
export const adminEditReview = async (
  reviewId: string,
  updates: {
    title?: string;
    comment?: string;
    photo_urls?: string[] | null;
  },
  reason: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("edit review");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const { error } = await supabase
    .from("reviews")
    .update({
      ...updates,
      moderation_reason: reason,
      moderated_by: user.id,
      moderated_at: new Date().toISOString(),
    })
    .eq("id", reviewId);

  if (error) {
    logger.error("[Reviews] Error editing review (admin):", error);
    return { success: false, error: error.message };
  }

  logger.info("[Reviews] Review edited by admin:", { reviewId, reason });
  return { success: true };
};

// ============================================================================
// Review Voting Functions (Helpful/Unhelpful)
// ============================================================================

/**
 * Vote on a review (helpful or unhelpful)
 * Handles upsert - if user already voted, updates their vote
 */
export const voteOnReview = async (
  reviewId: string,
  voteType: "helpful" | "unhelpful",
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("vote on review");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  // Upsert the vote (insert or update if exists)
  // Note: Own-review check is done in UI for speed; DB trigger updates counts
  const { error } = await supabase.from("review_votes").upsert(
    {
      review_id: reviewId,
      user_id: user.id,
      vote_type: voteType,
    },
    {
      onConflict: "review_id,user_id",
    },
  );

  if (error) {
    logger.error("[Reviews] Error voting on review:", error);
    // Check for common database schema issues
    if (
      error.message?.includes("column") &&
      error.message?.includes("does not exist")
    ) {
      return {
        success: false,
        error:
          "Voting feature is temporarily unavailable. Please try again later.",
      };
    }
    if (
      error.message?.includes("relation") &&
      error.message?.includes("does not exist")
    ) {
      return {
        success: false,
        error:
          "Voting feature is temporarily unavailable. Please try again later.",
      };
    }
    return { success: false, error: error.message };
  }

  // Update counts as a fallback in case triggers are missing
  await updateReviewVoteCounts(reviewId);

  // Vote counts are automatically updated by database trigger
  return { success: true };
};

/**
 * Remove user's vote from a review
 */
export const removeVote = async (
  reviewId: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("remove vote");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const { error } = await supabase
    .from("review_votes")
    .delete()
    .eq("review_id", reviewId)
    .eq("user_id", user.id);

  if (error) {
    logger.error("[Reviews] Error removing vote:", error);
    return { success: false, error: error.message };
  }

  // Update counts as a fallback in case triggers are missing
  await updateReviewVoteCounts(reviewId);

  // Vote counts are automatically updated by database trigger
  return { success: true };
};

/**
 * Get user's vote on a specific review
 */
export const getUserVote = async (
  reviewId: string,
): Promise<ReviewVote | null> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("review_votes")
    .select("*")
    .eq("review_id", reviewId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    logger.error("[Reviews] Error fetching user vote:", error);
    return null;
  }

  return data;
};

/**
 * Update vote counts for a review (called after voting)
 */
const updateReviewVoteCounts = async (reviewId: string): Promise<void> => {
  try {
    // Count helpful votes
    const { count: helpfulCount } = await supabase
      .from("review_votes")
      .select("*", { count: "exact", head: true })
      .eq("review_id", reviewId)
      .eq("vote_type", "helpful");

    // Count unhelpful votes
    const { count: unhelpfulCount } = await supabase
      .from("review_votes")
      .select("*", { count: "exact", head: true })
      .eq("review_id", reviewId)
      .eq("vote_type", "unhelpful");

    // Update the review
    await supabase
      .from("reviews")
      .update({
        helpful_count: helpfulCount || 0,
        unhelpful_count: unhelpfulCount || 0,
      })
      .eq("id", reviewId);
  } catch (error) {
    logger.error("[Reviews] Error updating vote counts:", error);
  }
};

// ============================================================================
// Review Sorting Functions
// ============================================================================

/**
 * Get reviews with sorting options
 */
export const getRestaurantReviewsSorted = async (
  restaurantId: string,
  sortBy: ReviewSortOption = "newest",
): Promise<ReviewWithProfile[]> => {
  // If offline, return cached reviews (unsorted)
  if (!isOnline()) {
    logger.log("[Reviews] Offline - returning cached reviews");
    const cached = await getCachedReviewsOffline(restaurantId);
    return sortReviewsLocally(
      cached ? ensureReviewProfiles(cached) : [],
      sortBy,
    );
  }

  // Use the database view for joined data — significantly more efficient
  // Support both dining spots and campus services by checking both ID columns
  let query = supabase
    .from("reviews_with_profiles")
    .select("*")
    .or(
      `dining_spot_id.eq.${restaurantId},campus_service_id.eq.${restaurantId}`,
    )
    .eq("is_visible", true)
    .or("is_hidden.is.null,is_hidden.eq.false");

  // Apply sorting
  switch (sortBy) {
    case "newest":
      query = query.order("created_at", { ascending: false });
      break;
    case "oldest":
      query = query.order("created_at", { ascending: true });
      break;
    case "highest_rating":
      query = query.order("rating", { ascending: false });
      break;
    case "lowest_rating":
      query = query.order("rating", { ascending: true });
      break;
    case "most_helpful":
      query = query.order("helpful_count", {
        ascending: false,
        nullsFirst: false,
      });
      break;
  }

  const { data, error } = await query;

  if (error) {
    logger.error("[Reviews] Error fetching sorted reviews from view:", error);
    const cached = await getCachedReviewsOffline(restaurantId);
    return sortReviewsLocally(
      cached ? ensureReviewProfiles(cached) : [],
      sortBy,
    );
  }

  const reviews = await enrichReviewsWithReplyAuthors(
    (data || []) as ReviewWithProfile[],
  );

  // Cache the reviews for offline use
  if (reviews.length > 0) {
    await cacheReviews(restaurantId, reviews);
  }

  // Get current user's votes for these reviews
  const reviewsWithVotes = await addUserVotesToReviews(reviews);

  return reviewsWithVotes;
};

/**
 * Sort reviews locally (for offline/cached data)
 */
const sortReviewsLocally = (
  reviews: ReviewWithProfile[],
  sortBy: ReviewSortOption,
): ReviewWithProfile[] => {
  const sorted = [...reviews];

  switch (sortBy) {
    case "newest":
      sorted.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      break;
    case "oldest":
      sorted.sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      );
      break;
    case "highest_rating":
      sorted.sort((a, b) => b.rating - a.rating);
      break;
    case "lowest_rating":
      sorted.sort((a, b) => a.rating - b.rating);
      break;
    case "most_helpful":
      sorted.sort((a, b) => (b.helpful_count || 0) - (a.helpful_count || 0));
      break;
  }

  return sorted;
};

/**
 * Add current user's votes to a list of reviews
 */
const addUserVotesToReviews = async (
  reviews: ReviewWithProfile[],
): Promise<ReviewWithProfile[]> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || reviews.length === 0) {
    return reviews;
  }

  // Get all user's votes for these reviews
  const reviewIds = reviews.map((r) => r.id);
  const { data: votes } = await supabase
    .from("review_votes")
    .select("review_id, vote_type")
    .eq("user_id", user.id)
    .in("review_id", reviewIds);

  if (!votes) return reviews;

  // Map votes to reviews
  const voteMap = new Map(votes.map((v) => [v.review_id, v.vote_type]));

  return reviews.map((review) => ({
    ...review,
    user_vote: voteMap.get(review.id) || null,
  }));
};

// ============================================================================
// Review Photo Upload Functions
// ============================================================================

/**
 * Upload review photos to Supabase storage
 */
export const uploadReviewPhotos = async (
  reviewId: string,
  photos: { uri: string; type?: string }[],
): Promise<{ success: boolean; urls?: string[]; error?: string }> => {
  const offlineError = checkOnline("upload photos");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  if (photos.length > 5) {
    return { success: false, error: "Maximum 5 photos allowed per review" };
  }

  try {
    const uploadedUrls: string[] = [];

    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      const fileExt = photo.type?.split("/")[1] || "jpg";
      const fileName = `${user.id}/${reviewId}/${Date.now()}_${i}.${fileExt}`;

      // Fetch the image and convert to blob
      const response = await fetch(photo.uri);
      const blob = await response.blob();

      const { error: uploadError } = await supabase.storage
        .from("review-photos")
        .upload(fileName, blob, {
          contentType: photo.type || "image/jpeg",
          upsert: false,
        });

      if (uploadError) {
        logger.error("[Reviews] Error uploading photo:", uploadError);
        continue;
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from("review-photos")
        .getPublicUrl(fileName);

      uploadedUrls.push(urlData.publicUrl);
    }

    if (uploadedUrls.length === 0) {
      return { success: false, error: "Failed to upload any photos" };
    }

    // Update review with photo URLs
    const updateResult = await updateReviewPhotoUrls(reviewId, uploadedUrls);
    if (!updateResult.success) {
      return { success: false, error: updateResult.error };
    }

    return { success: true, urls: uploadedUrls };
  } catch (error) {
    logger.error("[Reviews] Error in photo upload:", error);
    return { success: false, error: "Failed to upload photos" };
  }
};

/**
 * Delete a review photo
 */
export const deleteReviewPhoto = async (
  reviewId: string,
  photoUrl: string,
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("delete photo");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  try {
    // Get current photo URLs
    const { data: review, error: fetchError } = await supabase
      .from("reviews")
      .select("photo_urls")
      .eq("id", reviewId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError || !review) {
      return { success: false, error: "Review not found" };
    }

    // Remove the photo from the array
    const currentUrls = review.photo_urls || [];
    const newUrls = currentUrls.filter((url: string) => url !== photoUrl);

    // Update the review
    const { error: updateError } = await supabase
      .from("reviews")
      .update({ photo_urls: newUrls })
      .eq("id", reviewId)
      .eq("user_id", user.id);

    if (updateError) {
      logger.error("[Reviews] Error updating photo URLs:", updateError);
      return { success: false, error: updateError.message };
    }

    // Try to delete from storage (extract path from URL)
    try {
      const url = new URL(photoUrl);
      const path = url.pathname.split("/").slice(-3).join("/");
      await supabase.storage.from("review-photos").remove([path]);
    } catch {
      // Ignore storage deletion errors
      logger.warn("[Reviews] Could not delete photo from storage");
    }

    return { success: true };
  } catch (error) {
    logger.error("[Reviews] Error deleting photo:", error);
    return { success: false, error: "Failed to delete photo" };
  }
};
