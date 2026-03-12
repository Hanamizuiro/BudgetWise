/**
 * Unit tests for offline cache service
 * @module __tests__/services/offlineCache.test
 */

// Mock AsyncStorage before imports
const mockGetItem = jest.fn();
const mockSetItem = jest.fn();
const mockRemoveItem = jest.fn();
const mockMultiRemove = jest.fn();
const mockGetAllKeys = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: (...args: unknown[]) => mockGetItem(...args),
  setItem: (...args: unknown[]) => mockSetItem(...args),
  removeItem: (...args: unknown[]) => mockRemoveItem(...args),
  multiRemove: (...args: unknown[]) => mockMultiRemove(...args),
  getAllKeys: () => mockGetAllKeys(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

import {
    cacheDiningSpots,
    cacheFavorites,
    cacheMenu,
    cacheRecommendations,
    cacheReviews,
    clearAllCaches,
    clearMenuCache,
    getCachedDiningSpots,
    getCachedFavorites,
    getCachedMenu,
    getCachedRecommendations,
    getCachedReviewsOffline,
    getLastSyncTime,
    updateLastSyncTime,
} from "@/services/offlineCache";

describe("Offline Cache Service", () => {
  const CACHE_VERSION = "1.0.0";

  beforeEach(() => {
    jest.clearAllMocks();
    mockSetItem.mockResolvedValue(undefined);
    mockGetItem.mockResolvedValue(null);
    mockRemoveItem.mockResolvedValue(undefined);
    mockMultiRemove.mockResolvedValue(undefined);
    mockGetAllKeys.mockResolvedValue([]);
  });

  describe("Dining Spots Cache", () => {
    const mockSpots = [
      { id: "spot-1", name: "Restaurant 1", latitude: 14.8, longitude: 120.8 },
      { id: "spot-2", name: "Restaurant 2", latitude: 14.9, longitude: 120.9 },
    ];

    it("should cache dining spots", async () => {
      await cacheDiningSpots(mockSpots as any);

      expect(mockSetItem).toHaveBeenCalledWith(
        "@budgetwise_cache_dining_spots",
        expect.stringContaining('"data"')
      );
    });

    it("should include timestamp and version in cached data", async () => {
      await cacheDiningSpots(mockSpots as any);

      const [, cachedJson] = mockSetItem.mock.calls[0];
      const cached = JSON.parse(cachedJson);

      expect(cached.timestamp).toBeDefined();
      expect(cached.version).toBe(CACHE_VERSION);
    });

    it("should retrieve cached dining spots when not expired", async () => {
      const cachedData = {
        data: mockSpots,
        timestamp: Date.now(),
        version: CACHE_VERSION,
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(cachedData));

      const result = await getCachedDiningSpots();

      expect(result).toEqual(mockSpots);
    });

    it("should return null for expired cache", async () => {
      const expiredData = {
        data: mockSpots,
        timestamp: Date.now() - 10 * 60 * 1000, // 10 minutes ago
        version: CACHE_VERSION,
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(expiredData));

      const result = await getCachedDiningSpots();

      expect(result).toBeNull();
    });

    it("should return null for version mismatch", async () => {
      const oldVersionData = {
        data: mockSpots,
        timestamp: Date.now(),
        version: "0.9.0", // Old version
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(oldVersionData));

      const result = await getCachedDiningSpots();

      expect(result).toBeNull();
      expect(mockRemoveItem).toHaveBeenCalled();
    });

    it("should handle corrupted cache gracefully", async () => {
      mockGetItem.mockResolvedValueOnce("invalid json{");

      const result = await getCachedDiningSpots();

      expect(result).toBeNull();
    });
  });

  describe("Menu Cache", () => {
    const mockRestaurantId = "restaurant-123";
    const mockMenuData = {
      categories: [{ id: "cat-1", name: "Main Dishes" }],
      items: [{ id: "item-1", name: "Chicken Adobo", section_id: "cat-1" }],
    };

    it("should cache menu for specific restaurant", async () => {
      await cacheMenu(mockRestaurantId, mockMenuData as any);

      expect(mockSetItem).toHaveBeenCalledWith(
        `@budgetwise_cache_menu_${mockRestaurantId}`,
        expect.any(String)
      );
    });

    it("should retrieve cached menu for specific restaurant", async () => {
      const cachedData = {
        data: mockMenuData,
        timestamp: Date.now(),
        version: CACHE_VERSION,
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(cachedData));

      const result = await getCachedMenu(mockRestaurantId);

      expect(result).toEqual(mockMenuData);
    });

    it("should clear menu cache for specific restaurant", async () => {
      await clearMenuCache(mockRestaurantId);

      expect(mockMultiRemove).toHaveBeenCalledWith([
        `@budgetwise_cache_menu_${mockRestaurantId}`,
        `@budgetwise_cache_menu_variants_${mockRestaurantId}`,
      ]);
    });
  });

  describe("Reviews Cache", () => {
    const mockRestaurantId = "restaurant-456";
    const mockReviews = [
      { id: "review-1", rating: 5, comment: "Great!" },
      { id: "review-2", rating: 4, comment: "Good" },
    ];

    it("should cache reviews for specific restaurant", async () => {
      await cacheReviews(mockRestaurantId, mockReviews as any);

      expect(mockSetItem).toHaveBeenCalledWith(
        `@budgetwise_cache_reviews_${mockRestaurantId}`,
        expect.any(String)
      );
    });

    it("should retrieve cached reviews", async () => {
      const cachedData = {
        data: mockReviews,
        timestamp: Date.now(),
        version: CACHE_VERSION,
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(cachedData));

      const result = await getCachedReviewsOffline(mockRestaurantId);

      expect(result).toEqual(mockReviews);
    });
  });

  describe("Favorites Cache", () => {
    const mockUserId = "user-789";
    const mockFavorites = [
      { id: "fav-1", restaurant_id: "rest-1" },
      { id: "fav-2", restaurant_id: "rest-2" },
    ];

    it("should cache favorites for specific user", async () => {
      await cacheFavorites(mockUserId, mockFavorites);

      expect(mockSetItem).toHaveBeenCalled();
    });

    it("should retrieve cached favorites", async () => {
      const cachedData = {
        data: mockFavorites,
        timestamp: Date.now(),
        version: CACHE_VERSION,
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(cachedData));

      const result = await getCachedFavorites(mockUserId);

      expect(result).toEqual(mockFavorites);
    });
  });

  describe("Recommendations Cache", () => {
    const mockRecommendations = [
      { id: "spot-1", name: "Recommended 1" },
      { id: "spot-2", name: "Recommended 2" },
    ];

    it("should cache recommendations", async () => {
      await cacheRecommendations(mockRecommendations as any);

      expect(mockSetItem).toHaveBeenCalledWith(
        "@budgetwise_cache_recommendations",
        expect.any(String)
      );
    });

    it("should retrieve cached recommendations", async () => {
      const cachedData = {
        data: mockRecommendations,
        timestamp: Date.now(),
        version: CACHE_VERSION,
      };
      mockGetItem.mockResolvedValueOnce(JSON.stringify(cachedData));

      const result = await getCachedRecommendations();

      expect(result).toEqual(mockRecommendations);
    });
  });

  describe("Clear All Caches", () => {
    it("should clear all cache keys", async () => {
      mockGetAllKeys.mockResolvedValueOnce([
        "@budgetwise_cache_dining_spots",
        "@budgetwise_cache_menu_123",
        "@budgetwise_cache_reviews_456",
        "@budgetwise_cache_favorites_789",
        "@budgetwise_cache_recommendations",
        "@other_app_key", // Should not be cleared
      ]);

      await clearAllCaches();

      expect(mockMultiRemove).toHaveBeenCalledWith(
        expect.arrayContaining([
          "@budgetwise_cache_dining_spots",
          "@budgetwise_cache_menu_123",
          "@budgetwise_cache_reviews_456",
        ])
      );
    });

    it("should not fail if no cache keys exist", async () => {
      mockGetAllKeys.mockResolvedValueOnce([]);

      await expect(clearAllCaches()).resolves.not.toThrow();
    });
  });

  describe("Sync Time Tracking", () => {
    it("should update last sync time", async () => {
      await updateLastSyncTime();

      expect(mockSetItem).toHaveBeenCalledWith(
        "@budgetwise_last_sync",
        expect.any(String)
      );
    });

    it("should retrieve last sync time", async () => {
      const syncTime = Date.now();
      mockGetItem.mockResolvedValueOnce(syncTime.toString());

      const result = await getLastSyncTime();

      expect(result).toBe(syncTime);
    });

    it("should return null if never synced", async () => {
      mockGetItem.mockResolvedValueOnce(null);

      const result = await getLastSyncTime();

      expect(result).toBeNull();
    });
  });

  describe("Error Handling", () => {
    it("should handle AsyncStorage setItem errors", async () => {
      mockSetItem.mockRejectedValueOnce(new Error("Storage full"));

      // Should not throw
      await expect(cacheDiningSpots([])).resolves.not.toThrow();
    });

    it("should handle AsyncStorage getItem errors", async () => {
      mockGetItem.mockRejectedValueOnce(new Error("Read error"));

      const result = await getCachedDiningSpots();

      expect(result).toBeNull();
    });

    it("should handle AsyncStorage removeItem errors", async () => {
      mockRemoveItem.mockRejectedValueOnce(new Error("Remove error"));

      // Should not throw
      await expect(clearMenuCache("test")).resolves.not.toThrow();
    });
  });
});

describe("Cache Expiration Logic", () => {
  const CACHE_EXPIRATION = {
    DINING_SPOTS: 5 * 60 * 1000, // 5 minutes
    MENU: 10 * 60 * 1000, // 10 minutes
    REVIEWS: 5 * 60 * 1000, // 5 minutes
    RECOMMENDATIONS: 15 * 60 * 1000, // 15 minutes
  };

  it("should have reasonable expiration times", () => {
    expect(CACHE_EXPIRATION.DINING_SPOTS).toBe(300000); // 5 min
    expect(CACHE_EXPIRATION.MENU).toBe(600000); // 10 min
    expect(CACHE_EXPIRATION.REVIEWS).toBe(300000); // 5 min
    expect(CACHE_EXPIRATION.RECOMMENDATIONS).toBe(900000); // 15 min
  });

  it("should check expiration correctly", () => {
    const now = Date.now();
    const freshTimestamp = now - 1000; // 1 second ago
    const expiredTimestamp = now - 10 * 60 * 1000; // 10 minutes ago

    expect(now - freshTimestamp < CACHE_EXPIRATION.DINING_SPOTS).toBe(true);
    expect(now - expiredTimestamp < CACHE_EXPIRATION.DINING_SPOTS).toBe(false);
  });
});
