/**
 * Unit tests for reviews service
 * @module __tests__/services/reviewsService.test
 */

// Mock dependencies before imports
const mockFrom = jest.fn();
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
const mockEq = jest.fn();
const mockOrder = jest.fn();
const mockSingle = jest.fn();
const mockIn = jest.fn();
const mockOr = jest.fn();
const mockGetUser = jest.fn();
const mockSyncQueueEnqueue = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    auth: {
      getUser: () => mockGetUser(),
    },
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  cacheReviews: jest.fn(),
  getCachedReviewsOffline: jest.fn(),
  mutateCachedReviews: jest.fn().mockResolvedValue(undefined),
  syncQueue: {
    enqueue: (...args: unknown[]) => mockSyncQueueEnqueue(...args),
  },
}));

jest.mock("@/utils/profanityFilter", () => ({
  validateNoProfanity: jest.fn(() => null),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

import { isOnline } from "@/services/networkDetector";
import { cacheReviews, getCachedReviewsOffline } from "@/services/offlineCache";
import {
  createReview,
  deleteReview,
  getRestaurantReviews,
  getUserReviewForRestaurant,
  updateReview,
  type ReviewWithProfile,
} from "@/services/reviewsService";
import { validateNoProfanity } from "@/utils/profanityFilter";

describe("Reviews Service", () => {
  // Test fixtures
  const mockUserId = "user-123";
  const mockRestaurantId = "restaurant-456";

  const mockUser = {
    id: mockUserId,
    email: "test@example.com",
  };

  const mockReview = {
    id: "review-789",
    user_id: mockUserId,
    dining_spot_id: mockRestaurantId,
    campus_service_id: null,
    rating: 4,
    title: "Great food!",
    comment: "Really enjoyed the chicken adobo.",
    visit_date: "2024-01-15",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_visible: true,
  };

  const mockReviewWithProfile: ReviewWithProfile = {
    ...mockReview,
    user_name: "Test User",
    user_avatar: null,
    photo_urls: [],
  };
  const setupMockChain = (
    returnValue: { data?: unknown; error?: unknown; count?: number | null },
    profilesReturnValue?: { data?: unknown; error?: unknown },
  ) => {
    // Create separate chains for reviews and profiles queries
    const reviewsChain: Record<string, jest.Mock> = {
      select: jest.fn(),
      insert: mockInsert,
      update: mockUpdate,
      delete: mockDelete,
      eq: jest.fn(),
      or: jest.fn(),
      order: jest.fn(),
      range: jest.fn(),
      single: mockSingle,
      maybeSingle: jest.fn(),
      in: mockIn,
    };

    const profilesChain: Record<string, jest.Mock> = {
      select: jest.fn(),
      in: jest.fn(),
    };

    // Setup reviews chain — order returns chain so .range() can be called
    reviewsChain.select.mockReturnValue(reviewsChain);
    reviewsChain.eq.mockReturnValue(reviewsChain);
    reviewsChain.or.mockReturnValue(reviewsChain);
    reviewsChain.order.mockReturnValue(reviewsChain);
    reviewsChain.range.mockReturnValue(returnValue);
    reviewsChain.maybeSingle.mockReturnValue(returnValue);

    // Setup profiles chain
    profilesChain.select.mockReturnValue(profilesChain);
    profilesChain.in.mockReturnValue(
      profilesReturnValue || {
        data: [{ id: mockUserId, full_name: "Test User", avatar_url: null }],
        error: null,
      },
    );

    // Mock from() to return appropriate chain based on table name
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return profilesChain;
      }
      return reviewsChain;
    });

    mockInsert.mockReturnValue(reviewsChain);
    mockUpdate.mockReturnValue(reviewsChain);
    mockDelete.mockReturnValue(reviewsChain);
    mockSingle.mockReturnValue(returnValue);

    return reviewsChain;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFrom.mockReset();
    (isOnline as jest.Mock).mockReturnValue(true);
    mockGetUser.mockResolvedValue({ data: { user: mockUser } });
    mockSyncQueueEnqueue.mockResolvedValue("sync_1");
  });

  describe("getRestaurantReviews", () => {
    it("should fetch reviews with user profiles when online", async () => {
      setupMockChain({
        data: [
          {
            ...mockReview,
            profiles: {
              id: mockUserId,
              full_name: "Test User",
              avatar_url: null,
            },
          },
        ],
        error: null,
        count: 1,
      });

      const result = await getRestaurantReviews(mockRestaurantId);

      expect(mockFrom).toHaveBeenCalledWith("reviews_with_profiles");
      expect(result.data).toHaveLength(1);
      expect(result.data[0].rating).toBe(4);
    });

    it("should cache reviews after successful fetch", async () => {
      setupMockChain({
        data: [
          {
            ...mockReview,
            profiles: {
              id: mockUserId,
              full_name: "Test User",
              avatar_url: null,
            },
          },
        ],
        error: null,
        count: 1,
      });

      await getRestaurantReviews(mockRestaurantId);

      expect(cacheReviews).toHaveBeenCalledWith(
        mockRestaurantId,
        expect.arrayContaining([
          expect.objectContaining({
            rating: 4,
          }),
        ]),
      );
    });

    it("should return cached reviews when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedReviewsOffline as jest.Mock).mockResolvedValueOnce([
        mockReviewWithProfile,
      ]);

      const result = await getRestaurantReviews(mockRestaurantId);

      expect(mockFrom).not.toHaveBeenCalled();
      expect(result.data).toHaveLength(1);
    });

    it("should fall back to cache on database error", async () => {
      setupMockChain({ data: null, error: { message: "Database error" } });
      (getCachedReviewsOffline as jest.Mock).mockResolvedValueOnce([
        mockReviewWithProfile,
      ]);

      const result = await getRestaurantReviews(mockRestaurantId);

      expect(result.data).toHaveLength(1);
    });

    it("should return empty array when no reviews and no cache", async () => {
      setupMockChain({ data: [], error: null, count: 0 });

      const result = await getRestaurantReviews(mockRestaurantId);

      expect(result.data).toEqual([]);
    });
  });

  describe("getUserReviewForRestaurant", () => {
    it("should return user's review if exists", async () => {
      setupMockChain({ data: mockReview, error: null });

      const result = await getUserReviewForRestaurant(mockRestaurantId);

      expect(result).toEqual(mockReview);
    });

    it("should return null if user not authenticated", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null } });

      const result = await getUserReviewForRestaurant(mockRestaurantId);

      expect(result).toBeNull();
    });

    it("should return null if no review exists (PGRST116)", async () => {
      setupMockChain({ data: null, error: { code: "PGRST116" } });

      const result = await getUserReviewForRestaurant(mockRestaurantId);

      expect(result).toBeNull();
    });
  });

  describe("createReview", () => {
    it("should create a new review successfully", async () => {
      const chain = setupMockChain({ data: mockReview, error: null });
      chain.select = jest.fn().mockReturnValue({
        single: jest.fn().mockReturnValue({ data: mockReview, error: null }),
      });
      mockInsert.mockReturnValue(chain);

      const result = await createReview(
        mockRestaurantId,
        4,
        "Great food!",
        "Really enjoyed the chicken adobo.",
        "2024-01-15",
      );

      expect(result.success).toBe(true);
      expect(result.reviewId).toBeDefined();
    });

    it("should queue when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const result = await createReview(mockRestaurantId, 4);

      expect(result.success).toBe(true);
      expect(mockSyncQueueEnqueue).toHaveBeenCalledWith(
        "CREATE_REVIEW",
        expect.any(Object),
        expect.objectContaining({
          dedupeKey: `review:create:${mockUserId}:${mockRestaurantId}`,
        }),
      );
    });

    it("should fail when user not authenticated", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null } });

      const result = await createReview(mockRestaurantId, 4);

      expect(result.success).toBe(false);
      expect(result.error).toContain("not authenticated");
    });

    it("should validate rating range (1-5)", async () => {
      const resultLow = await createReview(mockRestaurantId, 0);
      expect(resultLow.success).toBe(false);
      expect(resultLow.error).toContain("Rating must be between 1 and 5");

      const resultHigh = await createReview(mockRestaurantId, 6);
      expect(resultHigh.success).toBe(false);
    });

    it("should validate title length (max 100)", async () => {
      const longTitle = "a".repeat(101);

      const result = await createReview(mockRestaurantId, 4, longTitle);

      expect(result.success).toBe(false);
      expect(result.error).toContain("100 characters");
    });

    it("should check for profanity in title", async () => {
      (validateNoProfanity as jest.Mock).mockReturnValueOnce(
        "Profanity detected",
      );

      const result = await createReview(mockRestaurantId, 4, "Bad word here");

      expect(result.success).toBe(false);
      expect(result.error).toContain("Profanity");
    });

    it("should check for profanity in comment", async () => {
      (validateNoProfanity as jest.Mock)
        .mockReturnValueOnce(null) // Title OK
        .mockReturnValueOnce("Profanity detected"); // Comment fails

      const result = await createReview(
        mockRestaurantId,
        4,
        "Good title",
        "Bad comment with profanity",
      );

      expect(result.success).toBe(false);
    });
  });

  describe("updateReview", () => {
    it("should update review successfully", async () => {
      const chain = setupMockChain({ data: mockReview, error: null });
      chain.select = jest.fn().mockReturnValue({
        single: jest.fn().mockReturnValue({ data: mockReview, error: null }),
      });
      mockUpdate.mockReturnValue(chain);

      const result = await updateReview("review-789", {
        rating: 5,
        comment: "Updated comment",
      });

      expect(result.success).toBe(true);
    });

    it("should queue when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const result = await updateReview("review-789", { rating: 5 });

      expect(result.success).toBe(true);
      expect(mockSyncQueueEnqueue).toHaveBeenCalledWith(
        "UPDATE_REVIEW",
        expect.any(Object),
        expect.objectContaining({
          dedupeKey: "review:update:review-789",
        }),
      );
    });

    it("should validate updated rating", async () => {
      const result = await updateReview("review-789", { rating: 10 });

      expect(result.success).toBe(false);
    });
  });

  describe("deleteReview", () => {
    it("should delete review successfully", async () => {
      mockFrom
        .mockReturnValueOnce({
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          maybeSingle: jest.fn().mockResolvedValue({
            data: {
              dining_spot_id: mockRestaurantId,
              campus_service_id: null,
            },
            error: null,
          }),
        })
        .mockReturnValueOnce({
          delete: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
        });

      const result = await deleteReview("review-789");

      expect(result.success).toBe(true);
    });

    it("should queue when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const result = await deleteReview("review-789");

      expect(result.success).toBe(true);
      expect(mockSyncQueueEnqueue).toHaveBeenCalledWith(
        "DELETE_REVIEW",
        expect.any(Object),
        expect.objectContaining({
          dedupeKey: "review:delete:review-789",
        }),
      );
    });

    it("should fail when user not authenticated", async () => {
      mockGetUser.mockResolvedValueOnce({ data: { user: null } });

      const result = await deleteReview("review-789");

      expect(result.success).toBe(false);
    });
  });
});

describe("Review Statistics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (isOnline as jest.Mock).mockReturnValue(true);
  });

  it("should calculate correct average rating", () => {
    const reviews = [
      { rating: 5 },
      { rating: 4 },
      { rating: 3 },
      { rating: 4 },
      { rating: 4 },
    ];

    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const average = sum / reviews.length;

    expect(average).toBe(4);
  });

  it("should handle empty reviews array", () => {
    const reviews: { rating: number }[] = [];
    const average =
      reviews.length > 0
        ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length
        : 0;

    expect(average).toBe(0);
  });
});
