import { LIMITS } from "@/constants/config";
import { Review, ReviewWithProfile } from "@/types";
import { logger } from "@/utils/logger";
import { validateNoProfanity } from "@/utils/profanityFilter";
import { isOnline } from "./networkDetector";
import { cacheReviews, getCachedReviewsOffline } from "./offlineCache";
import { supabase } from "./supabase";

// Re-export types for backward compatibility
export type { Review, ReviewWithProfile } from "@/types";

// Network check helper - returns error result if offline
const checkOnline = (
  operation: string
): { success: false; error: string } | null => {
  if (!isOnline()) {
    return {
      success: false,
      error: `Cannot ${operation} while offline. Please check your connection.`,
    };
  }
  return null;
};

/**
 * Get all reviews for a restaurant using the view with user info
 * Uses cache-first pattern for offline support
 */
export const getRestaurantReviews = async (
  restaurantId: string
): Promise<ReviewWithProfile[]> => {
  // If offline, return cached reviews
  if (!isOnline()) {
    logger.log("[Reviews] Offline - returning cached reviews");
    const cached = await getCachedReviewsOffline(restaurantId);
    return cached || [];
  }

  const { data, error } = await supabase
    .from("reviews_with_profiles")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("[Reviews] Error fetching reviews:", error);
    // Try to return cached data on error
    const cached = await getCachedReviewsOffline(restaurantId);
    if (cached && cached.length > 0) {
      logger.log("[Reviews] Returning cached reviews after error");
      return cached;
    }
    return [];
  }

  // Cache the reviews for offline use
  if (data && data.length > 0) {
    await cacheReviews(restaurantId, data);
  }

  return data || [];
};

/**
 * Get current user's review for a restaurant
 */
export const getUserReviewForRestaurant = async (
  restaurantId: string
): Promise<Review | null> => {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("reviews")
    .select("*")
    .eq("user_id", user.id)
    .eq("restaurant_id", restaurantId)
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      // No review found - this is not an error
      return null;
    }
    logger.error("[Reviews] Error fetching user review:", error);
    return null;
  }

  return data;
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
  visitDate?: string
): Promise<{ success: boolean; error?: string; reviewId?: string }> => {
  const offlineError = checkOnline("submit review");
  if (offlineError) return offlineError;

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

  const { data, error } = await supabase
    .from("reviews")
    .insert({
      user_id: user.id,
      restaurant_id: restaurantId,
      rating,
      title: title || null,
      comment: comment || null,
      visit_date: visitDate || null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        error: "You have already reviewed this restaurant",
      };
    }
    logger.error("[Reviews] Error creating review:", error);
    return { success: false, error: error.message };
  }

  return { success: true, reviewId: data?.id };
};

/**
 * Update review photo URLs after upload
 */
export const updateReviewPhotoUrls = async (
  reviewId: string,
  photoUrls: string[]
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
  }
): Promise<{ success: boolean; error?: string }> => {
  logger.log("[Reviews] updateReview called with:", { reviewId, updates });

  // Check network connectivity first
  const offlineError = checkOnline("update review");
  if (offlineError) return offlineError;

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
      "Review"
    );
    if (commentProfanityError) {
      return { success: false, error: commentProfanityError };
    }
  }

  logger.log("[Reviews] Executing update query...");
  const { data, error } = await supabase
    .from("reviews")
    .update(updates)
    .eq("id", reviewId)
    .eq("user_id", user.id)
    .select();

  if (error) {
    logger.error("[Reviews] Error updating review:", error);
    return { success: false, error: error.message };
  }

  logger.log("[Reviews] Successfully updated review:", data);
  return { success: true };
};

/**
 * Delete review
 * Note: Rating stats are automatically updated by database trigger
 */
export const deleteReview = async (
  reviewId: string
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("delete review");
  if (offlineError) return offlineError;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "User not authenticated" };
  }

  const { error } = await supabase
    .from("reviews")
    .delete()
    .eq("id", reviewId)
    .eq("user_id", user.id);

  if (error) {
    logger.error("[Reviews] Error deleting review:", error);
    return { success: false, error: error.message };
  }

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

  return data || [];
};

/**
 * Get review statistics for a restaurant
 */
export const getReviewStats = async (restaurantId: string) => {
  const { data, error } = await supabase
    .from("dining_spots")
    .select("average_rating, total_reviews")
    .eq("id", restaurantId)
    .single();

  if (error) {
    logger.error("[Reviews] Error fetching review stats:", error);
    return { average_rating: 0, total_reviews: 0 };
  }

  return {
    average_rating: data.average_rating || 0,
    total_reviews: data.total_reviews || 0,
  };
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
  reason: string
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("moderate review");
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
      is_hidden: true,
      moderation_reason: reason,
      moderated_by: user.id,
      moderated_at: new Date().toISOString(),
    })
    .eq("id", reviewId);

  if (error) {
    logger.error("[Reviews] Error hiding review:", error);
    return { success: false, error: error.message };
  }

  logger.info("[Reviews] Review hidden by admin:", { reviewId, reason });
  return { success: true };
};

/**
 * Unhide a review (admin only)
 * Restores a previously hidden review
 */
export const unhideReview = async (
  reviewId: string
): Promise<{ success: boolean; error?: string }> => {
  const offlineError = checkOnline("moderate review");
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
      is_hidden: false,
      moderation_reason: null,
      moderated_by: user.id,
      moderated_at: new Date().toISOString(),
    })
    .eq("id", reviewId);

  if (error) {
    logger.error("[Reviews] Error unhiding review:", error);
    return { success: false, error: error.message };
  }

  logger.info("[Reviews] Review unhidden by admin:", { reviewId });
  return { success: true };
};

/**
 * Delete a review (admin only)
 * Permanently removes a review - use with caution
 */
export const adminDeleteReview = async (
  reviewId: string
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
 */
export const getAllReviewsForAdmin = async (options?: {
  restaurantId?: string;
  includeHidden?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<{ data: ReviewWithProfile[]; total: number }> => {
  const {
    restaurantId,
    includeHidden = true,
    page = 1,
    pageSize = 20,
  } = options || {};

  // Query reviews table directly to get hidden ones too
  let query = supabase.from("reviews").select(
    `
      *,
      dining_spots!inner(name)
    `,
    { count: "exact" }
  );

  if (restaurantId) {
    query = query.eq("restaurant_id", restaurantId);
  }

  if (!includeHidden) {
    query = query.or("is_hidden.eq.false,is_hidden.is.null");
  }

  const offset = (page - 1) * pageSize;
  query = query
    .order("created_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  const { data, error, count } = await query;

  if (error) {
    logger.error("[Reviews] Error fetching admin reviews:", error);
    return { data: [], total: 0 };
  }

  return { data: data || [], total: count || 0 };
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
  reason: string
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
