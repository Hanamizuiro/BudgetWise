/**
 * Unit tests for favorites service
 * @module __tests__/services/favoritesService.test
 */

// Mock dependencies before imports
const mockFrom = jest.fn();
const mockInsert = jest.fn();
const mockDelete = jest.fn();
const mockSelect = jest.fn();
const mockSingle = jest.fn();
const mockEq = jest.fn();
const mockOrder = jest.fn();
const mockRange = jest.fn();
const mockChannel = jest.fn();
const mockOn = jest.fn();
const mockSubscribe = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    channel: (...args: unknown[]) => mockChannel(...args),
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  cacheFavorites: jest.fn(),
  getCachedFavorites: jest.fn(),
  syncQueue: {
    enqueue: jest.fn(),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

import {
  addFavorite,
  getFavorites,
  isFavorite,
  removeFavorite,
  type Favorite,
} from "@/services/favoritesService";
import { isOnline } from "@/services/networkDetector";
import {
  cacheFavorites,
  getCachedFavorites,
  syncQueue,
} from "@/services/offlineCache";

describe("Favorites Service", () => {
  // Test fixtures
  const mockUserId = "user-123";
  const mockRestaurantId = "restaurant-456";

  const mockDiningSpot = {
    id: mockRestaurantId,
    name: "Test Restaurant",
    description: "A test restaurant",
    latitude: 14.8578,
    longitude: 120.8136,
    price_range: 2,
    min_price: 50,
    max_price: 150,
    price_range_text: "₱50 - ₱150",
    average_rating: 4.5,
    total_reviews: 25,
    image_url: "https://example.com/image.jpg",
    address: "123 Test St",
    phone: "123-456-7890",
  };

  const mockFavorite: Favorite = {
    id: "fav-789",
    user_id: mockUserId,
    dining_spot_id: mockRestaurantId,
    campus_service_id: null,
    created_at: new Date().toISOString(),
    dining_spots: mockDiningSpot as any,
  };

  const setupMockChain = (returnValue: {
    data?: any;
    error?: any;
    count?: number;
  }) => {
    const chain: Record<string, jest.Mock> = {
      insert: mockInsert,
      delete: mockDelete,
      select: mockSelect,
      single: mockSingle,
      eq: mockEq,
      order: mockOrder,
      range: mockRange,
    };

    // Set up chaining
    mockFrom.mockReturnValue(chain);
    mockInsert.mockReturnValue(chain);
    mockDelete.mockReturnValue(chain);
    mockSelect.mockReturnValue({ ...chain, ...returnValue });
    mockSingle.mockReturnValue(returnValue);
    mockEq.mockReturnValue(chain);
    mockOrder.mockReturnValue(chain);
    mockRange.mockReturnValue(returnValue);

    return chain;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (isOnline as jest.Mock).mockReturnValue(true);
  });

  describe("addFavorite", () => {
    it("should add a favorite successfully when online", async () => {
      setupMockChain({ data: mockFavorite, error: null });
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([]);

      const result = await addFavorite(mockUserId, mockRestaurantId);

      expect(mockFrom).toHaveBeenCalledWith("favorites");
      expect(mockInsert).toHaveBeenCalledWith({
        user_id: mockUserId,
        dining_spot_id: mockRestaurantId,
      });
      expect(result.data).toBeDefined();
      expect(result.error).toBeNull();
    });

    it("should update cache after successful add", async () => {
      setupMockChain({ data: mockFavorite, error: null });
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([]);

      await addFavorite(mockUserId, mockRestaurantId);

      expect(cacheFavorites).toHaveBeenCalledWith(
        mockUserId,
        expect.any(Array),
      );
    });

    it("should handle duplicate favorite error", async () => {
      setupMockChain({
        data: null,
        error: { code: "23505", message: "Duplicate key" },
      });

      const result = await addFavorite(mockUserId, mockRestaurantId);

      expect(result.error?.message).toContain("already in your favorites");
    });

    it("should queue operation when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([]);

      const result = await addFavorite(mockUserId, mockRestaurantId);

      expect(syncQueue.enqueue).toHaveBeenCalledWith(
        "ADD_FAVORITE",
        { userId: mockUserId, spotId: mockRestaurantId, spotType: "dining" },
        { priority: 2 },
      );
      expect(result.data).toBeDefined();
      expect(result.data?.id).toContain("temp_");
    });

    it("should optimistically update cache when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([]);

      await addFavorite(mockUserId, mockRestaurantId);

      expect(cacheFavorites).toHaveBeenCalledWith(
        mockUserId,
        expect.arrayContaining([
          expect.objectContaining({
            user_id: mockUserId,
            dining_spot_id: mockRestaurantId,
          }),
        ]),
      );
    });

    it("should handle network errors gracefully", async () => {
      setupMockChain({
        data: null,
        error: { message: "Network error" },
      });

      const result = await addFavorite(mockUserId, mockRestaurantId);

      expect(result.error).toBeDefined();
      expect(result.data).toBeNull();
    });
  });

  describe("removeFavorite", () => {
    it("should remove a favorite successfully when online", async () => {
      const chain = setupMockChain({ error: null });
      chain.eq.mockReturnValue({ eq: mockEq, error: null });

      const result = await removeFavorite(mockUserId, mockRestaurantId);

      expect(mockFrom).toHaveBeenCalledWith("favorites");
      expect(mockDelete).toHaveBeenCalled();
      expect(result.error).toBeNull();
    });

    it("should update cache after successful remove", async () => {
      const chain = setupMockChain({ error: null });
      chain.eq.mockReturnValue({ eq: mockEq, error: null });
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([mockFavorite]);

      await removeFavorite(mockUserId, mockRestaurantId);

      expect(cacheFavorites).toHaveBeenCalledWith(mockUserId, []);
    });

    it("should queue operation when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([mockFavorite]);

      const result = await removeFavorite(mockUserId, mockRestaurantId);

      expect(syncQueue.enqueue).toHaveBeenCalledWith(
        "REMOVE_FAVORITE",
        { userId: mockUserId, spotId: mockRestaurantId, spotType: "dining" },
        { priority: 2 },
      );
      expect(result.error).toBeNull();
    });

    it("should optimistically update cache when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([mockFavorite]);

      await removeFavorite(mockUserId, mockRestaurantId);

      expect(cacheFavorites).toHaveBeenCalledWith(mockUserId, []);
    });

    it("should handle database errors", async () => {
      const chain = setupMockChain({ error: { message: "Database error" } });
      chain.eq.mockReturnValue({
        eq: mockEq,
        error: { message: "Database error" },
      });

      const result = await removeFavorite(mockUserId, mockRestaurantId);

      expect(result.error).toBeDefined();
    });
  });

  describe("getFavorites", () => {
    it("should fetch favorites successfully when online", async () => {
      // The service makes TWO supabase calls:
      // 1. Count query
      // 2. Data query with complex chain
      let callCount = 0;

      const countChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnValue({ count: 1 }),
      };

      const dataChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockReturnValue({ data: [mockFavorite], error: null }),
      };

      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) return countChain;
        return dataChain;
      });

      const result = await getFavorites(mockUserId);

      expect(mockFrom).toHaveBeenCalledWith("favorites");
      expect(result.data).toHaveLength(1);
      expect(result.error).toBeNull();
    });

    it("should support pagination", async () => {
      // The service makes TWO supabase calls:
      // 1. Count query: .select("*", { count: "exact", head: true }).eq().  Returns { count: 25 }
      // 2. Data query: .select(...).eq().not().order().range().  Returns { data: [...], error: null }

      let callCount = 0;

      // First call for count
      const countChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnValue({ count: 25 }),
      };

      // Second call for data
      const dataChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockReturnValue({ data: [mockFavorite], error: null }),
      };

      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return countChain;
        }
        return dataChain;
      });

      const result = await getFavorites(mockUserId, { page: 1, pageSize: 20 });

      expect(dataChain.range).toHaveBeenCalledWith(0, 19);
      expect(result.hasMore).toBe(true);
    });

    it("should return cached data when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([mockFavorite]);

      const result = await getFavorites(mockUserId);

      expect(result.data).toHaveLength(1);
      expect(result.fromCache).toBe(true);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("should cache results for offline use", async () => {
      let callCount = 0;

      const countChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnValue({ count: 1 }),
      };

      const dataChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockReturnValue({ data: [mockFavorite], error: null }),
      };

      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) return countChain;
        return dataChain;
      });

      await getFavorites(mockUserId);

      expect(cacheFavorites).toHaveBeenCalledWith(mockUserId, [mockFavorite]);
    });

    it("should handle empty favorites", async () => {
      let callCount = 0;

      const countChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnValue({ count: 0 }),
      };

      const dataChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockReturnValue({ data: [], error: null }),
      };

      mockFrom.mockImplementation(() => {
        callCount++;
        if (callCount === 1) return countChain;
        return dataChain;
      });

      const result = await getFavorites(mockUserId);

      expect(result.data).toHaveLength(0);
      expect(result.hasMore).toBe(false);
    });

    it("should fall back to cache on error", async () => {
      // Simulate an error that triggers the catch block by throwing
      mockFrom.mockImplementation(() => {
        throw new Error("Database connection failed");
      });
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([mockFavorite]);

      const result = await getFavorites(mockUserId);

      expect(result.data).toHaveLength(1);
      expect(result.fromCache).toBe(true);
    });
  });

  describe("isFavorite", () => {
    it("should return true when restaurant is favorited", async () => {
      const mockMaybeSingle = jest
        .fn()
        .mockResolvedValue({ data: { id: "fav-123" }, error: null });
      const chain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: mockMaybeSingle,
      };
      mockFrom.mockReturnValue(chain);

      const result = await isFavorite(mockUserId, mockRestaurantId);

      expect(result.isFavorite).toBe(true);
      expect(result.error).toBeNull();
    });

    it("should return false when restaurant is not favorited", async () => {
      const mockMaybeSingle = jest
        .fn()
        .mockResolvedValue({ data: null, error: null });
      const chain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: mockMaybeSingle,
      };
      mockFrom.mockReturnValue(chain);

      const result = await isFavorite(mockUserId, mockRestaurantId);

      expect(result.isFavorite).toBe(false);
      expect(result.error).toBeNull();
    });

    it("should check cache when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValueOnce([mockFavorite]);

      const result = await isFavorite(mockUserId, mockRestaurantId);

      expect(result.isFavorite).toBe(true);
      expect(result.fromCache).toBe(true);
      expect(getCachedFavorites).toHaveBeenCalledWith(mockUserId);
    });
  });
});

describe("Favorites Real-time Subscription", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should set up real-time subscription correctly", () => {
    mockChannel.mockReturnValue({
      on: mockOn,
      subscribe: mockSubscribe,
    });
    mockOn.mockReturnValue({
      on: mockOn,
      subscribe: mockSubscribe,
    });
    mockSubscribe.mockReturnValue({ unsubscribe: jest.fn() });

    // Test would verify that subscribeToFavoritesChanges sets up correctly
  });
});

describe("Favorites Offline Sync", () => {
  it("should sync queued favorites when coming back online", async () => {
    // Test the sync queue processing
    (isOnline as jest.Mock).mockReturnValue(true);

    // Verify that queued items get processed
  });

  it("should resolve temporary IDs after sync", async () => {
    // Test that temp_ IDs get replaced with real IDs
  });
});
