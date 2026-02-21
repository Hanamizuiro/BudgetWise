/**
 * Reviews Context with Optimistic Updates
 *
 * Provides review management with optimistic updates for instant UI feedback.
 * Industry Standard: Instagram, TikTok, Twitter pattern for immediate feedback
 *
 * Features:
 * - Optimistic create/update/delete
 * - Rollback on failure
 * - Offline queue support
 * - Real-time sync
 */

import { isOnline } from "@/services/networkDetector";
import { syncQueue } from "@/services/offlineCache";
import {
  createReview as createReviewService,
  deleteReview as deleteReviewService,
  getRestaurantReviews,
  getUserReviewForRestaurant,
  updateReview as updateReviewService,
} from "@/services/reviewsService";
import { Review, ReviewWithProfile } from "@/types";
import { logger } from "@/utils/logger";
import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";

/**
 * Optimistic review type (includes temp ID marker)
 */
interface OptimisticReview extends ReviewWithProfile {
  isOptimistic?: boolean;
  tempId?: string;
}

/**
 * Reviews context type
 */
interface ReviewsContextType {
  /** Reviews for current restaurant */
  reviews: OptimisticReview[];
  /** Current user's review for the restaurant */
  userReview: Review | null;
  /** Loading state */
  isLoading: boolean;
  /** Whether an action is in progress */
  isSubmitting: boolean;
  /** Error message if any */
  error: string | null;
  /** Pending offline reviews count */
  pendingCount: number;
  /** Load reviews for a restaurant */
  loadReviews: (restaurantId: string) => Promise<void>;
  /** Create a new review with optimistic update */
  createReview: (
    restaurantId: string,
    rating: number,
    title?: string,
    comment?: string,
    visitDate?: string
  ) => Promise<{ success: boolean; error?: string }>;
  /** Update existing review with optimistic update */
  updateReview: (
    reviewId: string,
    updates: {
      rating?: number;
      title?: string;
      comment?: string;
      visitDate?: string;
    }
  ) => Promise<{ success: boolean; error?: string }>;
  /** Delete review with optimistic update */
  deleteReview: (
    reviewId: string
  ) => Promise<{ success: boolean; error?: string }>;
  /** Refresh reviews */
  refreshReviews: () => Promise<void>;
  /** Clear reviews (when leaving restaurant detail) */
  clearReviews: () => void;
}

const ReviewsContext = createContext<ReviewsContextType | undefined>(undefined);

interface ReviewsProviderProps {
  children: React.ReactNode;
}

export const ReviewsProvider: React.FC<ReviewsProviderProps> = ({
  children,
}) => {
  const { user, profile } = useAuth();
  const [reviews, setReviews] = useState<OptimisticReview[]>([]);
  const [userReview, setUserReview] = useState<Review | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const currentRestaurantId = useRef<string | null>(null);
  
  // Track mounted state to prevent state updates after unmount
  const isMountedRef = useRef(true);
  
  // Cleanup on unmount
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  /**
   * Safe state setter that checks if component is still mounted
   */
  const safeSetState = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (setter: React.Dispatch<React.SetStateAction<any>>, value: any) => {
      if (isMountedRef.current) {
        setter(value);
      }
    },
    []
  );

  /**
   * Load reviews for a restaurant
   */
  const loadReviews = useCallback(
    async (restaurantId: string) => {
      if (!restaurantId) return;

      currentRestaurantId.current = restaurantId;
      safeSetState(setIsLoading, true);
      safeSetState(setError, null);

      try {
        // Load reviews
        const reviewsResult = await getRestaurantReviews(restaurantId);
        
        // Check if we're still looking at the same restaurant
        if (currentRestaurantId.current !== restaurantId || !isMountedRef.current) {
          return;
        }
        
        safeSetState(setReviews, reviewsResult.data);

        // Load user's own review if authenticated
        if (user) {
          const userReviewData = await getUserReviewForRestaurant(restaurantId);
          if (currentRestaurantId.current === restaurantId && isMountedRef.current) {
            safeSetState(setUserReview, userReviewData);
          }
        }

        // Check pending count
        const pending = await syncQueue.getPendingCount();
        if (isMountedRef.current) {
          safeSetState(setPendingCount, pending);
        }
      } catch (err) {
        logger.error("[ReviewsContext] Error loading reviews:", err);
        if (isMountedRef.current) {
          safeSetState(setError, "Failed to load reviews");
        }
      } finally {
        if (isMountedRef.current) {
          safeSetState(setIsLoading, false);
        }
      }
    },
    [user, safeSetState]
  );

  /**
   * Refresh reviews for current restaurant
   */
  const refreshReviews = useCallback(async () => {
    if (currentRestaurantId.current) {
      await loadReviews(currentRestaurantId.current);
    }
  }, [loadReviews]);

  /**
   * Clear reviews (when leaving restaurant)
   */
  const clearReviews = useCallback(() => {
    setReviews([]);
    setUserReview(null);
    currentRestaurantId.current = null;
    setError(null);
  }, []);

  /**
   * Create review with optimistic update
   */
  const createReview = useCallback(
    async (
      restaurantId: string,
      rating: number,
      title?: string,
      comment?: string,
      visitDate?: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user || !profile) {
        return {
          success: false,
          error: "You must be logged in to write a review",
        };
      }

      setIsSubmitting(true);
      setError(null);

      // Create temp ID for optimistic update
      const tempId = `temp-${Date.now()}`;
      const optimisticReview: OptimisticReview = {
        id: tempId,
        user_id: user.id,
        dining_spot_id: restaurantId,
        campus_service_id: null,
        restaurant_id: restaurantId,
        rating,
        title: title || null,
        comment: comment || null,
        visit_date: visitDate || null,
        is_visible: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        user_name: profile.full_name || "Anonymous",
        user_avatar: profile.avatar_url || null,
        user_avatar_url: profile.avatar_url || null,
        photo_urls: null,
        isOptimistic: true,
        tempId,
      };

      // Optimistic update - add to list immediately
      setReviews((prev) => [optimisticReview, ...prev]);
      setUserReview({
        id: tempId,
        user_id: user.id,
        dining_spot_id: restaurantId,
        campus_service_id: null,
        restaurant_id: restaurantId,
        rating,
        title: title || null,
        comment: comment || null,
        visit_date: visitDate || null,
        photo_urls: null,
        is_visible: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      logger.log("[ReviewsContext] Optimistic review added:", tempId);

      try {
        // If offline, queue for later
        if (!isOnline()) {
          await syncQueue.enqueue(
            "CREATE_REVIEW",
            {
              restaurantId,
              rating,
              title,
              comment,
              visitDate,
            },
            { priority: 2 }
          );

          setPendingCount((prev) => prev + 1);
          setIsSubmitting(false);
          return { success: true };
        }

        // Online - submit immediately
        const result = await createReviewService(
          restaurantId,
          rating,
          title,
          comment,
          visitDate
        );

        if (!result.success) {
          // Rollback optimistic update
          setReviews((prev) => prev.filter((r) => r.tempId !== tempId));
          setUserReview(null);
          setError(result.error || "Failed to create review");
          setIsSubmitting(false);
          return { success: false, error: result.error };
        }

        // Update with real ID
        setReviews((prev) =>
          prev.map((r) =>
            r.tempId === tempId
              ? {
                  ...r,
                  id: result.reviewId!,
                  isOptimistic: false,
                  tempId: undefined,
                }
              : r
          )
        );
        setUserReview((prev) =>
          prev ? { ...prev, id: result.reviewId! } : null
        );

        logger.log(
          "[ReviewsContext] Review created successfully:",
          result.reviewId
        );
        setIsSubmitting(false);
        return { success: true };
      } catch (err) {
        // Rollback on error
        setReviews((prev) => prev.filter((r) => r.tempId !== tempId));
        setUserReview(null);
        const errorMsg =
          err instanceof Error ? err.message : "Failed to create review";
        setError(errorMsg);
        setIsSubmitting(false);
        return { success: false, error: errorMsg };
      }
    },
    [user, profile]
  );

  /**
   * Update review with optimistic update
   */
  const updateReview = useCallback(
    async (
      reviewId: string,
      updates: {
        rating?: number;
        title?: string;
        comment?: string;
        visitDate?: string;
      }
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user) {
        return {
          success: false,
          error: "You must be logged in to update a review",
        };
      }

      setIsSubmitting(true);
      setError(null);

      // Store original for rollback
      const originalReviews = [...reviews];
      const originalUserReview = userReview;

      // Optimistic update
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                rating: updates.rating ?? r.rating,
                title: updates.title ?? r.title,
                comment: updates.comment ?? r.comment,
                visit_date: updates.visitDate ?? r.visit_date,
                updated_at: new Date().toISOString(),
                isOptimistic: true,
              }
            : r
        )
      );

      if (userReview?.id === reviewId) {
        setUserReview((prev) =>
          prev
            ? {
                ...prev,
                rating: updates.rating ?? prev.rating,
                title: updates.title ?? prev.title,
                comment: updates.comment ?? prev.comment,
                visit_date: updates.visitDate ?? prev.visit_date,
                updated_at: new Date().toISOString(),
              }
            : null
        );
      }

      try {
        // If offline, queue for later
        if (!isOnline()) {
          await syncQueue.enqueue(
            "UPDATE_REVIEW",
            {
              reviewId,
              ...updates,
            },
            { priority: 2 }
          );

          setPendingCount((prev) => prev + 1);
          setIsSubmitting(false);
          return { success: true };
        }

        const result = await updateReviewService(reviewId, {
          rating: updates.rating,
          title: updates.title,
          comment: updates.comment,
          visit_date: updates.visitDate,
        });

        if (!result.success) {
          // Rollback
          setReviews(originalReviews);
          setUserReview(originalUserReview);
          setError(result.error || "Failed to update review");
          setIsSubmitting(false);
          return { success: false, error: result.error };
        }

        // Mark as synced
        setReviews((prev) =>
          prev.map((r) =>
            r.id === reviewId ? { ...r, isOptimistic: false } : r
          )
        );

        logger.log("[ReviewsContext] Review updated successfully");
        setIsSubmitting(false);
        return { success: true };
      } catch (err) {
        // Rollback
        setReviews(originalReviews);
        setUserReview(originalUserReview);
        const errorMsg =
          err instanceof Error ? err.message : "Failed to update review";
        setError(errorMsg);
        setIsSubmitting(false);
        return { success: false, error: errorMsg };
      }
    },
    [user, reviews, userReview]
  );

  /**
   * Delete review with optimistic update
   */
  const deleteReview = useCallback(
    async (reviewId: string): Promise<{ success: boolean; error?: string }> => {
      if (!user) {
        return {
          success: false,
          error: "You must be logged in to delete a review",
        };
      }

      setIsSubmitting(true);
      setError(null);

      // Store original for rollback
      const originalReviews = [...reviews];
      const originalUserReview = userReview;
      const deletedReview = reviews.find((r) => r.id === reviewId);

      // Optimistic delete
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      if (userReview?.id === reviewId) {
        setUserReview(null);
      }

      logger.log("[ReviewsContext] Optimistic delete:", reviewId);

      try {
        // If offline, queue for later
        if (!isOnline()) {
          await syncQueue.enqueue(
            "DELETE_REVIEW",
            { reviewId },
            { priority: 2 }
          );
          setPendingCount((prev) => prev + 1);
          setIsSubmitting(false);
          return { success: true };
        }

        const result = await deleteReviewService(reviewId);

        if (!result.success) {
          // Rollback
          setReviews(originalReviews);
          setUserReview(originalUserReview);
          setError(result.error || "Failed to delete review");
          setIsSubmitting(false);
          return { success: false, error: result.error };
        }

        logger.log("[ReviewsContext] Review deleted successfully");
        setIsSubmitting(false);
        return { success: true };
      } catch (err) {
        // Rollback
        setReviews(originalReviews);
        setUserReview(originalUserReview);
        const errorMsg =
          err instanceof Error ? err.message : "Failed to delete review";
        setError(errorMsg);
        setIsSubmitting(false);
        return { success: false, error: errorMsg };
      }
    },
    [user, reviews, userReview]
  );

  const value: ReviewsContextType = {
    reviews,
    userReview,
    isLoading,
    isSubmitting,
    error,
    pendingCount,
    loadReviews,
    createReview,
    updateReview,
    deleteReview,
    refreshReviews,
    clearReviews,
  };

  return (
    <ReviewsContext.Provider value={value}>{children}</ReviewsContext.Provider>
  );
};

/**
 * Hook to use reviews context
 */
export const useReviews = (): ReviewsContextType => {
  const context = useContext(ReviewsContext);
  if (!context) {
    throw new Error("useReviews must be used within a ReviewsProvider");
  }
  return context;
};

export default ReviewsContext;
