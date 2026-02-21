/**
 * Reviews Store (Zustand)
 *
 * Manages restaurant reviews with optimistic updates, offline queue support,
 * and instant UI feedback.
 *
 * Migration from ReviewsContext to Zustand for:
 * - No provider nesting required
 * - Automatic re-render optimization via selectors
 * - Simpler state access across components
 */

import { isOnline } from '@/services/networkDetector';
import { syncQueue } from '@/services/offlineCache';
import { trackFirstValueEvent } from '@/services/activationService';
import {
  createReview as createReviewService,
  deleteReview as deleteReviewService,
  getRestaurantReviews,
  getUserReviewForRestaurant,
  updateReview as updateReviewService,
} from '@/services/reviewsService';
import { Review, ReviewWithProfile } from '@/types';
import { logger } from '@/utils/logger';
import { toISOString } from '@/utils/date';
import { create } from 'zustand';

// ============================================================================
// Types
// ============================================================================

interface OptimisticReview extends ReviewWithProfile {
  isOptimistic?: boolean;
  tempId?: string;
}

interface ReviewsState {
  // Data
  reviews: OptimisticReview[];
  userReview: Review | null;
  currentRestaurantId: string | null;

  // Loading states
  isLoading: boolean;
  isSubmitting: boolean;

  // Error and pending
  error: string | null;
  pendingCount: number;

  // User reference
  userId: string | null;
  userProfile: { full_name?: string; avatar_url?: string } | null;

  // Actions
  setUser: (
    userId: string | null,
    profile: { full_name?: string; avatar_url?: string } | null
  ) => void;
  loadReviews: (restaurantId: string) => Promise<void>;
  createReview: (
    restaurantId: string,
    rating: number,
    title?: string,
    comment?: string,
    visitDate?: string
  ) => Promise<{ success: boolean; error?: string }>;
  updateReview: (
    reviewId: string,
    updates: {
      rating?: number;
      title?: string;
      comment?: string;
      visitDate?: string;
    }
  ) => Promise<{ success: boolean; error?: string }>;
  deleteReview: (reviewId: string) => Promise<{ success: boolean; error?: string }>;
  refreshReviews: () => Promise<void>;
  clearReviews: () => void;
  clearError: () => void;
}

// ============================================================================
// Reviews Store
// ============================================================================

export const useReviewsStore = create<ReviewsState>()((set, get) => ({
  // Initial state
  reviews: [],
  userReview: null,
  currentRestaurantId: null,
  isLoading: false,
  isSubmitting: false,
  error: null,
  pendingCount: 0,
  userId: null,
  userProfile: null,

  // Set user info (called from auth context)
  setUser: (userId, profile) => {
    set({ userId, userProfile: profile });
  },

  // Load reviews for a restaurant
  loadReviews: async (restaurantId: string) => {
    if (!restaurantId) return;

    set({ currentRestaurantId: restaurantId, isLoading: true, error: null });

    try {
      const reviewsResult = await getRestaurantReviews(restaurantId);

      // Check if we're still looking at the same restaurant
      if (get().currentRestaurantId !== restaurantId) return;

      set({ reviews: reviewsResult.data });

      // Load user's own review if authenticated
      const { userId } = get();
      if (userId) {
        const userReviewData = await getUserReviewForRestaurant(restaurantId);
        if (get().currentRestaurantId === restaurantId) {
          set({ userReview: userReviewData });
        }
      }

      // Check pending count
      const pending = await syncQueue.getPendingCount();
      set({ pendingCount: pending });
    } catch (err) {
      logger.error('[ReviewsStore] Error loading reviews:', err);
      set({ error: 'Failed to load reviews' });
    } finally {
      set({ isLoading: false });
    }
  },

  // Create review with optimistic update
  createReview: async (
    restaurantId: string,
    rating: number,
    title?: string,
    comment?: string,
    visitDate?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const { userId, userProfile } = get();

    if (!userId || !userProfile) {
      return { success: false, error: 'You must be logged in to write a review' };
    }

    set({ isSubmitting: true, error: null });

    const tempId = `temp-${Date.now()}`;
    const now = toISOString();

    const optimisticReview: OptimisticReview = {
      id: tempId,
      user_id: userId,
      dining_spot_id: restaurantId,
      campus_service_id: null,
      restaurant_id: restaurantId,
      rating,
      title: title || null,
      comment: comment || null,
      visit_date: visitDate || null,
      is_visible: true,
      created_at: now,
      updated_at: now,
      user_name: userProfile.full_name || 'Anonymous',
      user_avatar: userProfile.avatar_url || null,
      user_avatar_url: userProfile.avatar_url || null,
      photo_urls: null,
      isOptimistic: true,
      tempId,
    };

    // Optimistic update
    set((s) => ({
      reviews: [optimisticReview, ...s.reviews],
      userReview: {
        id: tempId,
        user_id: userId,
        dining_spot_id: restaurantId,
        campus_service_id: null,
        restaurant_id: restaurantId,
        rating,
        title: title || null,
        comment: comment || null,
        visit_date: visitDate || null,
        photo_urls: null,
        is_visible: true,
        created_at: now,
        updated_at: now,
      },
    }));

    try {
      // If offline, queue for later
      if (!isOnline()) {
        await syncQueue.enqueue(
          'CREATE_REVIEW',
          { restaurantId, rating, title, comment, visitDate },
          { priority: 2 }
        );

        set((s) => ({
          pendingCount: s.pendingCount + 1,
          isSubmitting: false,
        }));
        void trackFirstValueEvent(userId, "first_review", {
          restaurantId,
          mode: "offline_queued",
        });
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
        // Rollback
        set((s) => ({
          reviews: s.reviews.filter((r) => r.tempId !== tempId),
          userReview: null,
          error: result.error || 'Failed to create review',
          isSubmitting: false,
        }));
        return { success: false, error: result.error };
      }

      // Update with real ID
      set((s) => ({
        reviews: s.reviews.map((r) =>
          r.tempId === tempId
            ? { ...r, id: result.reviewId!, isOptimistic: false, tempId: undefined }
            : r
        ),
        userReview: s.userReview ? { ...s.userReview, id: result.reviewId! } : null,
        isSubmitting: false,
      }));

      void trackFirstValueEvent(userId, "first_review", {
        restaurantId,
        mode: "online",
      });

      return { success: true };
    } catch (err) {
      // Rollback
      const errorMsg = err instanceof Error ? err.message : 'Failed to create review';
      set((s) => ({
        reviews: s.reviews.filter((r) => r.tempId !== tempId),
        userReview: null,
        error: errorMsg,
        isSubmitting: false,
      }));
      return { success: false, error: errorMsg };
    }
  },

  // Update review with optimistic update
  updateReview: async (
    reviewId: string,
    updates: {
      rating?: number;
      title?: string;
      comment?: string;
      visitDate?: string;
    }
  ): Promise<{ success: boolean; error?: string }> => {
    const { userId, reviews, userReview } = get();

    if (!userId) {
      return { success: false, error: 'You must be logged in to update a review' };
    }

    set({ isSubmitting: true, error: null });

    // Store original for rollback
    const originalReviews = [...reviews];
    const originalUserReview = userReview;
    const now = toISOString();

    // Optimistic update
    set((s) => ({
      reviews: s.reviews.map((r) =>
        r.id === reviewId
          ? {
              ...r,
              rating: updates.rating ?? r.rating,
              title: updates.title ?? r.title,
              comment: updates.comment ?? r.comment,
              visit_date: updates.visitDate ?? r.visit_date,
              updated_at: now,
              isOptimistic: true,
            }
          : r
      ),
      userReview:
        s.userReview?.id === reviewId
          ? {
              ...s.userReview,
              rating: updates.rating ?? s.userReview.rating,
              title: updates.title ?? s.userReview.title,
              comment: updates.comment ?? s.userReview.comment,
              visit_date: updates.visitDate ?? s.userReview.visit_date,
              updated_at: now,
            }
          : s.userReview,
    }));

    try {
      // If offline, queue for later
      if (!isOnline()) {
        await syncQueue.enqueue(
          'UPDATE_REVIEW',
          { reviewId, ...updates },
          { priority: 2 }
        );

        set((s) => ({
          pendingCount: s.pendingCount + 1,
          isSubmitting: false,
        }));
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
        set({
          reviews: originalReviews,
          userReview: originalUserReview,
          error: result.error || 'Failed to update review',
          isSubmitting: false,
        });
        return { success: false, error: result.error };
      }

      // Mark as synced
      set((s) => ({
        reviews: s.reviews.map((r) =>
          r.id === reviewId ? { ...r, isOptimistic: false } : r
        ),
        isSubmitting: false,
      }));

      return { success: true };
    } catch (err) {
      // Rollback
      const errorMsg = err instanceof Error ? err.message : 'Failed to update review';
      set({
        reviews: originalReviews,
        userReview: originalUserReview,
        error: errorMsg,
        isSubmitting: false,
      });
      return { success: false, error: errorMsg };
    }
  },

  // Delete review with optimistic update
  deleteReview: async (
    reviewId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const { userId, reviews, userReview } = get();

    if (!userId) {
      return { success: false, error: 'You must be logged in to delete a review' };
    }

    set({ isSubmitting: true, error: null });

    // Store original for rollback
    const originalReviews = [...reviews];
    const originalUserReview = userReview;

    // Optimistic delete
    set((s) => ({
      reviews: s.reviews.filter((r) => r.id !== reviewId),
      userReview: s.userReview?.id === reviewId ? null : s.userReview,
    }));

    try {
      // If offline, queue for later
      if (!isOnline()) {
        await syncQueue.enqueue('DELETE_REVIEW', { reviewId }, { priority: 2 });

        set((s) => ({
          pendingCount: s.pendingCount + 1,
          isSubmitting: false,
        }));
        return { success: true };
      }

      const result = await deleteReviewService(reviewId);

      if (!result.success) {
        // Rollback
        set({
          reviews: originalReviews,
          userReview: originalUserReview,
          error: result.error || 'Failed to delete review',
          isSubmitting: false,
        });
        return { success: false, error: result.error };
      }

      set({ isSubmitting: false });
      return { success: true };
    } catch (err) {
      // Rollback
      const errorMsg = err instanceof Error ? err.message : 'Failed to delete review';
      set({
        reviews: originalReviews,
        userReview: originalUserReview,
        error: errorMsg,
        isSubmitting: false,
      });
      return { success: false, error: errorMsg };
    }
  },

  // Refresh reviews for current restaurant
  refreshReviews: async () => {
    const { currentRestaurantId } = get();
    if (currentRestaurantId) {
      await get().loadReviews(currentRestaurantId);
    }
  },

  // Clear reviews (when leaving restaurant)
  clearReviews: () => {
    set({
      reviews: [],
      userReview: null,
      currentRestaurantId: null,
      error: null,
    });
  },

  // Clear error
  clearError: () => set({ error: null }),
}));

// ============================================================================
// Selector Hooks (for optimized re-renders)
// ============================================================================

export const useReviews = () => useReviewsStore((s) => s.reviews);
export const useUserReview = () => useReviewsStore((s) => s.userReview);
export const useReviewsLoading = () => useReviewsStore((s) => s.isLoading);
export const useReviewsSubmitting = () => useReviewsStore((s) => s.isSubmitting);
export const useReviewsError = () => useReviewsStore((s) => s.error);
export const useReviewsPendingCount = () => useReviewsStore((s) => s.pendingCount);
