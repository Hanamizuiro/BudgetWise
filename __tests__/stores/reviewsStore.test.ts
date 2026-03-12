/**
 * Reviews Store Tests
 *
 * Tests for the Zustand reviews store with optimistic updates
 */

// Mock dependencies before imports
jest.mock("@/services/reviewsService", () => ({
  getRestaurantReviews: jest.fn(),
  getUserReviewForRestaurant: jest.fn(),
  createReview: jest.fn(),
  updateReview: jest.fn(),
  deleteReview: jest.fn(),
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  syncQueue: {
    enqueue: jest.fn(),
    getPendingCount: jest.fn(() => 0),
  },
}));

jest.mock("@/services/activationService", () => ({
  trackFirstValueEvent: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

jest.mock("@/utils/date", () => ({
  toISOString: jest.fn(
    (date) => date?.toISOString?.() || new Date().toISOString(),
  ),
}));

// Import after mocks
import { isOnline } from "@/services/networkDetector";
import {
  createReview as createReviewService,
  deleteReview as deleteReviewService,
  getRestaurantReviews,
  getUserReviewForRestaurant,
  updateReview as updateReviewService,
} from "@/services/reviewsService";
import { useReviewsStore } from "@/stores/reviewsStore";
import { act } from "@testing-library/react-native";

describe("reviewsStore", () => {
  const mockUserId = "user-123";
  const mockRestaurantId = "restaurant-1";
  const mockProfile = {
    full_name: "John Doe",
    avatar_url: "https://example.com/avatar.jpg",
  };

  const mockReview = {
    id: "review-1",
    user_id: mockUserId,
    restaurant_id: mockRestaurantId,
    rating: 4,
    title: "Great food!",
    comment: "Loved the pasta",
    visit_date: new Date().toISOString(),
    photo_urls: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    profiles: mockProfile,
    user_name: mockProfile.full_name,
    user_avatar: mockProfile.avatar_url,
  };

  beforeEach(() => {
    // Reset store state
    useReviewsStore.setState({
      reviews: [],
      userReview: null,
      currentRestaurantId: null,
      isLoading: false,
      isSubmitting: false,
      error: null,
      pendingCount: 0,
      userId: null,
      userProfile: null,
    });
    jest.clearAllMocks();
  });

  describe("initial state", () => {
    it("should have empty reviews array", () => {
      const { reviews } = useReviewsStore.getState();
      expect(reviews).toEqual([]);
    });

    it("should have null userReview", () => {
      const { userReview } = useReviewsStore.getState();
      expect(userReview).toBeNull();
    });

    it("should not be loading", () => {
      const { isLoading } = useReviewsStore.getState();
      expect(isLoading).toBe(false);
    });
  });

  describe("setUser", () => {
    it("should set userId and profile", () => {
      act(() => {
        useReviewsStore.getState().setUser(mockUserId, mockProfile);
      });

      const { userId, userProfile } = useReviewsStore.getState();
      expect(userId).toBe(mockUserId);
      expect(userProfile).toEqual(mockProfile);
    });

    it("should handle null user", () => {
      act(() => {
        useReviewsStore.getState().setUser(null, null);
      });

      const { userId, userProfile } = useReviewsStore.getState();
      expect(userId).toBeNull();
      expect(userProfile).toBeNull();
    });
  });

  describe("loadReviews", () => {
    beforeEach(() => {
      useReviewsStore.setState({
        userId: mockUserId,
        userProfile: mockProfile,
      });
    });

    it("should set isLoading while loading", async () => {
      (getRestaurantReviews as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () => resolve({ data: [], hasMore: false, total: 0 }),
              100,
            ),
          ),
      );
      (getUserReviewForRestaurant as jest.Mock).mockResolvedValue(null);

      const loadPromise = useReviewsStore
        .getState()
        .loadReviews(mockRestaurantId);
      expect(useReviewsStore.getState().isLoading).toBe(true);
      await loadPromise;
    });

    it("should load reviews on success", async () => {
      (getRestaurantReviews as jest.Mock).mockResolvedValue({
        data: [mockReview],
        hasMore: false,
        total: 1,
      });
      (getUserReviewForRestaurant as jest.Mock).mockResolvedValue(null);

      await act(async () => {
        await useReviewsStore.getState().loadReviews(mockRestaurantId);
      });

      const { reviews, currentRestaurantId } = useReviewsStore.getState();
      expect(reviews).toHaveLength(1);
      expect(currentRestaurantId).toBe(mockRestaurantId);
    });

    it("should set userReview if user has reviewed", async () => {
      (getRestaurantReviews as jest.Mock).mockResolvedValue({
        data: [mockReview],
        hasMore: false,
        total: 1,
      });
      (getUserReviewForRestaurant as jest.Mock).mockResolvedValue(mockReview);

      await act(async () => {
        await useReviewsStore.getState().loadReviews(mockRestaurantId);
      });

      const { userReview } = useReviewsStore.getState();
      expect(userReview).toEqual(mockReview);
    });

    it("should handle errors", async () => {
      (getRestaurantReviews as jest.Mock).mockRejectedValue(
        new Error("Failed to load reviews"),
      );
      (getUserReviewForRestaurant as jest.Mock).mockResolvedValue(null);

      await act(async () => {
        await useReviewsStore.getState().loadReviews(mockRestaurantId);
      });

      const { error, isLoading } = useReviewsStore.getState();
      expect(error).toBeTruthy();
      expect(isLoading).toBe(false);
    });
  });

  describe("createReview", () => {
    beforeEach(() => {
      useReviewsStore.setState({
        userId: mockUserId,
        userProfile: mockProfile,
        currentRestaurantId: mockRestaurantId,
      });
    });

    it("should create review with optimistic update", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      (createReviewService as jest.Mock).mockResolvedValue({
        success: true,
        reviewId: "review-1",
      });

      await act(async () => {
        const result = await useReviewsStore
          .getState()
          .createReview(mockRestaurantId, 4, "Great food!", "Loved the pasta");
        expect(result.success).toBe(true);
      });
    });

    it("should return error if no userId", async () => {
      useReviewsStore.setState({ userId: null });

      const result = await useReviewsStore
        .getState()
        .createReview(mockRestaurantId, 4, "Great food!", "Loved the pasta");

      expect(result.success).toBe(false);
      expect(result.error).toBeTruthy();
    });

    it("should handle service errors", async () => {
      (createReviewService as jest.Mock).mockResolvedValue({
        success: false,
        error: "Failed to create review",
      });

      const result = await useReviewsStore
        .getState()
        .createReview(mockRestaurantId, 4, "Great food!", "Loved the pasta");

      expect(result.success).toBe(false);
    });
  });

  describe("updateReview", () => {
    beforeEach(() => {
      useReviewsStore.setState({
        userId: mockUserId,
        userProfile: mockProfile,
        userReview: mockReview,
        reviews: [mockReview],
        currentRestaurantId: mockRestaurantId,
      });
    });

    it("should update review with optimistic update", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      (updateReviewService as jest.Mock).mockResolvedValue({
        success: true,
      });

      await act(async () => {
        const result = await useReviewsStore
          .getState()
          .updateReview("review-1", {
            rating: 5,
          });
        expect(result.success).toBe(true);
      });
    });

    it("should handle update errors", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      (updateReviewService as jest.Mock).mockResolvedValue({
        success: false,
        error: "Failed to update",
      });

      const result = await useReviewsStore.getState().updateReview("review-1", {
        rating: 5,
      });

      expect(result.success).toBe(false);
    });
  });

  describe("deleteReview", () => {
    beforeEach(() => {
      useReviewsStore.setState({
        userId: mockUserId,
        userReview: mockReview,
        reviews: [mockReview],
        currentRestaurantId: mockRestaurantId,
      });
    });

    it("should delete review with optimistic update", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      (deleteReviewService as jest.Mock).mockResolvedValue({ success: true });

      await act(async () => {
        const result = await useReviewsStore
          .getState()
          .deleteReview("review-1");
        expect(result.success).toBe(true);
      });

      const { userReview } = useReviewsStore.getState();
      expect(userReview).toBeNull();
    });

    it("should handle delete errors", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      (deleteReviewService as jest.Mock).mockResolvedValue({
        success: false,
        error: "Failed to delete",
      });

      const result = await useReviewsStore.getState().deleteReview("review-1");
      expect(result.success).toBe(false);
    });
  });

  describe("clearReviews", () => {
    it("should clear all review state", () => {
      useReviewsStore.setState({
        reviews: [mockReview],
        userReview: mockReview,
        currentRestaurantId: mockRestaurantId,
      });

      act(() => {
        useReviewsStore.getState().clearReviews();
      });

      const state = useReviewsStore.getState();
      expect(state.reviews).toEqual([]);
      expect(state.userReview).toBeNull();
      expect(state.currentRestaurantId).toBeNull();
    });
  });

  describe("clearError", () => {
    it("should clear error state", () => {
      useReviewsStore.setState({ error: "Some error" });

      act(() => {
        useReviewsStore.getState().clearError();
      });

      expect(useReviewsStore.getState().error).toBeNull();
    });
  });

  describe("refreshReviews", () => {
    beforeEach(() => {
      useReviewsStore.setState({
        userId: mockUserId,
        currentRestaurantId: mockRestaurantId,
      });
    });

    it("should reload reviews for current restaurant", async () => {
      (getRestaurantReviews as jest.Mock).mockResolvedValue({
        data: [mockReview],
        error: null,
      });
      (getUserReviewForRestaurant as jest.Mock).mockResolvedValue({
        data: null,
      });

      await act(async () => {
        await useReviewsStore.getState().refreshReviews();
      });

      expect(getRestaurantReviews).toHaveBeenCalledWith(mockRestaurantId);
    });

    it("should not refresh if no current restaurant", async () => {
      useReviewsStore.setState({ currentRestaurantId: null });

      await act(async () => {
        await useReviewsStore.getState().refreshReviews();
      });

      expect(getRestaurantReviews).not.toHaveBeenCalled();
    });
  });
});
