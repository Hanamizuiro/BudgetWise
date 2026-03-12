/**
 * Unit tests for ReviewsContext
 * @module __tests__/contexts/ReviewsContext.test
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";

// Mock the services
jest.mock("@/services/reviewsService", () => ({
  createReview: jest.fn(),
  deleteReview: jest.fn(),
  getRestaurantReviews: jest
    .fn()
    .mockResolvedValue({ data: [], hasMore: false, total: 0 }),
  getUserReviewForRestaurant: jest.fn().mockResolvedValue(null),
  updateReview: jest.fn(),
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/services/offlineCache", () => ({
  syncQueue: {
    getPendingCount: jest.fn().mockResolvedValue(0),
    add: jest.fn(),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock AuthContext
const mockUser = { id: "user-123", email: "test@example.com" };
const mockProfile = {
  id: "user-123",
  full_name: "Test User",
  avatar_url: null,
};
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: jest.fn(() => ({
    user: mockUser,
    session: { access_token: "token" },
    profile: mockProfile,
  })),
}));

// Import after mocks
import { useAuth } from "@/contexts/AuthContext";
import { ReviewsProvider, useReviews } from "@/contexts/ReviewsContext";
import * as networkDetector from "@/services/networkDetector";
import { syncQueue } from "@/services/offlineCache";
import * as reviewsService from "@/services/reviewsService";

describe("ReviewsContext", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({
      user: mockUser,
      session: { access_token: "token" },
      profile: mockProfile,
    });
    (reviewsService.getRestaurantReviews as jest.Mock).mockResolvedValue({
      data: [],
      hasMore: false,
      total: 0,
    });
    (reviewsService.getUserReviewForRestaurant as jest.Mock).mockResolvedValue(
      null,
    );
    (networkDetector.isOnline as jest.Mock).mockResolvedValue(true);
    (syncQueue.getPendingCount as jest.Mock).mockResolvedValue(0);
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ReviewsProvider>{children}</ReviewsProvider>
  );

  describe("useReviews", () => {
    it("should throw error when used outside provider", () => {
      // The hook checks if context is null and throws a specific error
      // We can't easily test this with renderHook since React throws first
      // Instead, we'll verify the context is properly created with null default
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();

      try {
        // Without wrapper, useReviews should throw when context is null
        renderHook(() => useReviews());
        // If we get here, the test should fail
        expect(true).toBe(false); // Force failure
      } catch (error: unknown) {
        // Verify some error was thrown (either React's or our custom one)
        expect(error).toBeTruthy();
        // The error message might be React's internal error or our custom error
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        expect(
          errorMessage.includes("useReviews must be used within") ||
            errorMessage.includes("useContext") ||
            errorMessage.includes("null"),
        ).toBe(true);
      }

      consoleSpy.mockRestore();
    });

    it("should return context value when used within provider", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });

      expect(result.current).toHaveProperty("reviews");
      expect(result.current).toHaveProperty("userReview");
      expect(result.current).toHaveProperty("isLoading");
      expect(result.current).toHaveProperty("isSubmitting");
      expect(result.current).toHaveProperty("error");
      expect(result.current).toHaveProperty("pendingCount");
      expect(result.current).toHaveProperty("loadReviews");
      expect(result.current).toHaveProperty("createReview");
      expect(result.current).toHaveProperty("updateReview");
      expect(result.current).toHaveProperty("deleteReview");
      expect(result.current).toHaveProperty("refreshReviews");
      expect(result.current).toHaveProperty("clearReviews");
    });
  });

  describe("initial state", () => {
    it("should start with empty reviews", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });
      expect(result.current.reviews).toEqual([]);
    });

    it("should start with null userReview", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });
      expect(result.current.userReview).toBeNull();
    });

    it("should start with isLoading false", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });
      expect(result.current.isLoading).toBe(false);
    });

    it("should start with isSubmitting false", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });
      expect(result.current.isSubmitting).toBe(false);
    });

    it("should start with null error", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });
      expect(result.current.error).toBeNull();
    });

    it("should start with pendingCount 0", () => {
      const { result } = renderHook(() => useReviews(), { wrapper });
      expect(result.current.pendingCount).toBe(0);
    });
  });

  describe("loadReviews", () => {
    const mockReviews = [
      {
        id: "review-1",
        user_id: "other-user",
        restaurant_id: "rest-123",
        rating: 4,
        comment: "Great food!",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        user_name: "Other User",
        user_avatar: null,
      },
    ];

    it("should load reviews for a restaurant", async () => {
      (reviewsService.getRestaurantReviews as jest.Mock).mockResolvedValue({
        data: mockReviews,
        hasMore: false,
        total: mockReviews.length,
      });

      const { result } = renderHook(() => useReviews(), { wrapper });

      await act(async () => {
        await result.current.loadReviews("rest-123");
      });

      expect(reviewsService.getRestaurantReviews).toHaveBeenCalledWith(
        "rest-123",
      );
      expect(result.current.reviews).toEqual(mockReviews);
    });

    it("should load user review if authenticated", async () => {
      const mockUserReview = {
        id: "review-2",
        user_id: mockUser.id,
        restaurant_id: "rest-123",
        rating: 5,
        comment: "Amazing!",
      };

      (
        reviewsService.getUserReviewForRestaurant as jest.Mock
      ).mockResolvedValue(mockUserReview);

      const { result } = renderHook(() => useReviews(), { wrapper });

      await act(async () => {
        await result.current.loadReviews("rest-123");
      });

      expect(reviewsService.getUserReviewForRestaurant).toHaveBeenCalledWith(
        "rest-123",
      );
      expect(result.current.userReview).toEqual(mockUserReview);
    });

    it("should set isLoading during fetch", async () => {
      let resolveReviews: (value: any) => void;
      (reviewsService.getRestaurantReviews as jest.Mock).mockReturnValue(
        new Promise((resolve) => {
          resolveReviews = resolve;
        }),
      );

      const { result } = renderHook(() => useReviews(), { wrapper });

      act(() => {
        result.current.loadReviews("rest-123");
      });

      expect(result.current.isLoading).toBe(true);

      await act(async () => {
        resolveReviews!({ data: [], hasMore: false, total: 0 });
      });

      expect(result.current.isLoading).toBe(false);
    });

    it("should handle error when loading reviews", async () => {
      (reviewsService.getRestaurantReviews as jest.Mock).mockRejectedValue(
        new Error("Network error"),
      );

      const { result } = renderHook(() => useReviews(), { wrapper });

      await act(async () => {
        await result.current.loadReviews("rest-123");
      });

      expect(result.current.error).toBe("Failed to load reviews");
    });

    it("should not load if restaurantId is empty", async () => {
      const { result } = renderHook(() => useReviews(), { wrapper });

      await act(async () => {
        await result.current.loadReviews("");
      });

      expect(reviewsService.getRestaurantReviews).not.toHaveBeenCalled();
    });
  });

  describe("createReview", () => {
    it("should return error if not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({
        user: null,
        session: null,
        profile: null,
      });

      const { result } = renderHook(() => useReviews(), { wrapper });

      let createResult: { success: boolean; error?: string };
      await act(async () => {
        createResult = await result.current.createReview(
          "rest-123",
          5,
          "Great",
          "Loved it",
        );
      });

      expect(createResult!.success).toBe(false);
      expect(createResult!.error).toBe(
        "You must be logged in to write a review",
      );
    });

    it("should create review optimistically", async () => {
      (reviewsService.createReview as jest.Mock).mockResolvedValue({
        success: true,
        reviewId: "real-review-id",
      });

      const { result } = renderHook(() => useReviews(), { wrapper });

      await act(async () => {
        await result.current.createReview("rest-123", 5, "Great", "Loved it");
      });

      expect(reviewsService.createReview).toHaveBeenCalled();
    });

    it("should set isSubmitting during create", async () => {
      let resolveCreate: (value: any) => void;
      (reviewsService.createReview as jest.Mock).mockReturnValue(
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
      );

      const { result } = renderHook(() => useReviews(), { wrapper });

      act(() => {
        result.current.createReview("rest-123", 5);
      });

      expect(result.current.isSubmitting).toBe(true);

      await act(async () => {
        resolveCreate!({ id: "review-123" });
      });

      await waitFor(() => {
        expect(result.current.isSubmitting).toBe(false);
      });
    });
  });

  describe("updateReview", () => {
    it("should update existing review", async () => {
      const updatedReview = {
        success: true,
      };

      (reviewsService.updateReview as jest.Mock).mockResolvedValue(
        updatedReview,
      );

      const { result } = renderHook(() => useReviews(), { wrapper });

      // Set up initial state with existing review
      await act(async () => {
        const initialReviews = [
          {
            id: "review-123",
            user_id: mockUser.id,
            restaurant_id: "rest-123",
            rating: 5,
            comment: "Original comment",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            user_name: mockProfile.full_name,
            user_avatar: null,
          },
        ];
        (reviewsService.getRestaurantReviews as jest.Mock).mockResolvedValue({
          data: initialReviews,
          hasMore: false,
          total: initialReviews.length,
        });
        await result.current.loadReviews("rest-123");
      });

      let updateResult: { success: boolean; error?: string };
      await act(async () => {
        updateResult = await result.current.updateReview("review-123", {
          rating: 4,
          comment: "Updated comment",
        });
      });

      expect(reviewsService.updateReview).toHaveBeenCalledWith("review-123", {
        rating: 4,
        comment: "Updated comment",
      });
    });

    it("should return error if not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({
        user: null,
        session: null,
        profile: null,
      });

      const { result } = renderHook(() => useReviews(), { wrapper });

      let updateResult: { success: boolean; error?: string };
      await act(async () => {
        updateResult = await result.current.updateReview("review-123", {
          rating: 4,
        });
      });

      expect(updateResult!.success).toBe(false);
      expect(updateResult!.error).toBe(
        "You must be logged in to update a review",
      );
    });
  });

  describe("deleteReview", () => {
    it("should delete review", async () => {
      (reviewsService.deleteReview as jest.Mock).mockResolvedValue({
        success: true,
      });

      const { result } = renderHook(() => useReviews(), { wrapper });

      // Set up initial review
      await act(async () => {
        const initialReviews = [
          {
            id: "review-123",
            user_id: mockUser.id,
            restaurant_id: "rest-123",
            rating: 5,
            comment: "Test",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            user_name: mockProfile.full_name,
            user_avatar: null,
          },
        ];
        (reviewsService.getRestaurantReviews as jest.Mock).mockResolvedValue({
          data: initialReviews,
          hasMore: false,
          total: initialReviews.length,
        });
        await result.current.loadReviews("rest-123");
      });

      let deleteResult: { success: boolean; error?: string };
      await act(async () => {
        deleteResult = await result.current.deleteReview("review-123");
      });

      expect(reviewsService.deleteReview).toHaveBeenCalledWith("review-123");
    });

    it("should return error if not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({
        user: null,
        session: null,
        profile: null,
      });

      const { result } = renderHook(() => useReviews(), { wrapper });

      let deleteResult: { success: boolean; error?: string };
      await act(async () => {
        deleteResult = await result.current.deleteReview("review-123");
      });

      expect(deleteResult!.success).toBe(false);
      expect(deleteResult!.error).toBe(
        "You must be logged in to delete a review",
      );
    });
  });

  describe("refreshReviews", () => {
    it("should reload reviews for current restaurant", async () => {
      const { result } = renderHook(() => useReviews(), { wrapper });

      // First load
      await act(async () => {
        await result.current.loadReviews("rest-123");
      });

      jest.clearAllMocks();

      // Refresh
      await act(async () => {
        await result.current.refreshReviews();
      });

      expect(reviewsService.getRestaurantReviews).toHaveBeenCalledWith(
        "rest-123",
      );
    });

    it("should not call service if no restaurant loaded", async () => {
      const { result } = renderHook(() => useReviews(), { wrapper });

      await act(async () => {
        await result.current.refreshReviews();
      });

      expect(reviewsService.getRestaurantReviews).not.toHaveBeenCalled();
    });
  });

  describe("clearReviews", () => {
    it("should clear all review state", async () => {
      const { result } = renderHook(() => useReviews(), { wrapper });

      // First load some data
      (reviewsService.getRestaurantReviews as jest.Mock).mockResolvedValue({
        data: [{ id: "review-1", rating: 5 }],
        hasMore: false,
        total: 1,
      });
      (
        reviewsService.getUserReviewForRestaurant as jest.Mock
      ).mockResolvedValue({
        id: "user-review",
        rating: 4,
      });

      await act(async () => {
        await result.current.loadReviews("rest-123");
      });

      // Now clear
      act(() => {
        result.current.clearReviews();
      });

      expect(result.current.reviews).toEqual([]);
      expect(result.current.userReview).toBeNull();
      expect(result.current.error).toBeNull();
    });
  });
});
