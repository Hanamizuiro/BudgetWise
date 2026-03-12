/**
 * Unit tests for restaurant service
 * @module __tests__/services/restaurantService.test
 */

// Mock dependencies before imports
const mockSelect = jest.fn();
const mockSingle = jest.fn();
const mockEq = jest.fn();
const mockGt = jest.fn();
const mockLte = jest.fn();
const mockNot = jest.fn();
const mockOrder = jest.fn();
const mockLimit = jest.fn();
const mockRpc = jest.fn();
const mockMaybeSingle = jest.fn();
const mockFrom = jest.fn();
const mockOr = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  cacheDiningSpots: jest.fn(),
  cacheRecommendations: jest.fn(),
  getCachedDiningSpots: jest.fn(),
  getCachedDiningSpotsOffline: jest.fn(),
  getCachedRecommendations: jest.fn(),
  updateLastSyncTime: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

import { isOnline } from "@/services/networkDetector";
import {
  cacheDiningSpots,
  getCachedDiningSpots,
  getCachedDiningSpotsOffline,
} from "@/services/offlineCache";
import {
  calculateDistance,
  formatPriceRange,
  getDiningSpotById,
  getDiningSpots,
  getDiningSpotsOffline,
  getNearbyDiningSpots,
  getPersonalizedRecommendations,
  getTopRatedRestaurants,
  getTopReviewedRestaurants,
  type DiningSpot,
} from "@/services/restaurantService";

describe("Restaurant Service", () => {
  // Test fixtures
  const mockDiningSpot: DiningSpot = {
    id: "spot-123",
    name: "Test Restaurant",
    description: "A test restaurant",
    address: "123 Test St",
    latitude: 14.8578,
    longitude: 120.8136,
    phone: "123-456-7890",
    hours: "9:00 AM - 9:00 PM",
    price_range: 2,
    price_range_text: "₱50 - ₱150",
    min_price: 50,
    max_price: 150,
    average_rating: 4.5,
    total_reviews: 25,
    food_category: "Filipino",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    image_url: "https://example.com/image.jpg",
    is_visible: true,
    logo_image: null,
    website: null,
    foodpanda_url: null,
    has_menu: false,
  };

  const mockSpots: DiningSpot[] = [
    mockDiningSpot,
    {
      ...mockDiningSpot,
      id: "spot-456",
      name: "Another Restaurant",
      average_rating: 4.0,
      total_reviews: 10,
      latitude: 14.86,
      longitude: 120.82,
      min_price: 100,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();

    // Create a chainable mock object that also acts as a Promise
    const createChain = (
      data: unknown[] | unknown | null,
      error: unknown = null,
    ) => {
      const chain: Record<string, jest.Mock> & { then: jest.Mock } = {
        select: mockSelect,
        single: mockSingle,
        eq: mockEq,
        gt: mockGt,
        lte: mockLte,
        or: mockOr,
        not: mockNot,
        order: mockOrder,
        limit: mockLimit,
        maybeSingle: mockMaybeSingle,
        // Make the chain thenable (awaitable)
        then: jest.fn((resolve) => resolve({ data, error })),
      };
      return chain;
    };

    // Default chain returns mockSpots
    const defaultChain = createChain(mockSpots);
    const singleChain = createChain(null);
    singleChain.then = jest.fn((resolve) =>
      resolve({ data: mockDiningSpot, error: null }),
    );

    // Create maybeSingle chain that returns single spot
    const maybeSingleChain = {
      then: jest.fn((resolve) =>
        resolve({ data: mockDiningSpot, error: null }),
      ),
    };

    // Setup the mock chain
    mockFrom.mockReturnValue(defaultChain);
    mockSelect.mockReturnValue(defaultChain);
    mockEq.mockReturnValue(defaultChain);
    mockGt.mockReturnValue(defaultChain);
    mockOr.mockReturnValue(defaultChain);
    mockOrder.mockReturnValue(defaultChain);
    mockLte.mockReturnValue(defaultChain);
    mockNot.mockReturnValue(defaultChain);
    mockLimit.mockReturnValue(defaultChain);
    mockSingle.mockReturnValue(singleChain);
    mockMaybeSingle.mockReturnValue(maybeSingleChain);
    (getCachedDiningSpotsOffline as jest.Mock).mockResolvedValue(null);
  });

  describe("calculateDistance", () => {
    it("should calculate distance between two points correctly", () => {
      // BSU to Manila (approximately 44 km)
      const distance = calculateDistance(14.8578, 120.8136, 14.5995, 120.9842);

      // Should be approximately 35-45 km
      expect(distance).toBeGreaterThan(30);
      expect(distance).toBeLessThan(50);
    });

    it("should return 0 for same coordinates", () => {
      const distance = calculateDistance(14.8578, 120.8136, 14.8578, 120.8136);
      expect(distance).toBe(0);
    });

    it("should handle negative coordinates", () => {
      // Sydney to Melbourne (approximately 714 km)
      const distance = calculateDistance(
        -33.8688,
        151.2093,
        -37.8136,
        144.9631,
      );
      expect(distance).toBeGreaterThan(600);
      expect(distance).toBeLessThan(800);
    });

    it("should be commutative (same distance in both directions)", () => {
      const d1 = calculateDistance(14.8578, 120.8136, 14.5995, 120.9842);
      const d2 = calculateDistance(14.5995, 120.9842, 14.8578, 120.8136);
      expect(d1).toBeCloseTo(d2, 5);
    });
  });

  describe("formatPriceRange", () => {
    it("should return price_range_text when available", () => {
      const result = formatPriceRange({
        price_range_text: "₱50 - ₱150",
        min_price: 50,
        max_price: 150,
      });
      expect(result).toBe("₱50 - ₱150");
    });

    it("should format from min/max prices when text not available", () => {
      const result = formatPriceRange({
        price_range_text: "",
        min_price: 100,
        max_price: 300,
      });
      expect(result).toContain("₱100");
      expect(result).toContain("₱300");
    });

    it("should use fallback for numeric price_range", () => {
      const result = formatPriceRange({
        price_range: 2,
      });
      expect(result).toBe("Price not set");
    });

    it('should return "Price not set" when no price data', () => {
      const result = formatPriceRange({});
      expect(result).toBe("Price not set");
    });

    it("should handle price_range of 1", () => {
      const result = formatPriceRange({ price_range: 1 });
      expect(result).toBe("Price not set");
    });

    it("should handle price_range of 4", () => {
      const result = formatPriceRange({ price_range: 4 });
      expect(result).toBe("Price not set");
    });
  });

  describe("getDiningSpots", () => {
    it("should fetch all dining spots without filter", async () => {
      // The chain already returns mockSpots by default from beforeEach
      const spots = await getDiningSpots(undefined, "none", undefined, {
        bypassCache: true,
      });

      expect(mockFrom).toHaveBeenCalledWith("dining_spots");
      expect(spots).toEqual(mockSpots);
    });

    it("should filter by maxBudget", async () => {
      await getDiningSpots(100);

      expect(mockLte).toHaveBeenCalledWith("min_price", 100);
    });

    it("should sort by distance when sortBy is closest", async () => {
      const userLocation = { latitude: 14.8578, longitude: 120.8136 };
      const spots = (await getDiningSpots(
        undefined,
        "closest",
        userLocation,
      )) as Array<DiningSpot & { distance?: number }>;

      // First spot should be the closest
      expect(spots[0].distance).toBeDefined();
      expect(spots[0].distance).toBeLessThan(spots[1].distance || Infinity);
    });

    it("should sort by rating when sortBy is highest-rated", async () => {
      const spots = await getDiningSpots(undefined, "highest-rated");

      // Higher rated should come first
      expect(spots[0].average_rating).toBeGreaterThanOrEqual(
        spots[1].average_rating || 0,
      );
    });

    it("should handle database errors gracefully", async () => {
      // Create an error-returning chain with all methods including limit
      const errorChain: Record<string, jest.Mock> = {
        select: mockSelect,
        eq: mockEq,
        lte: mockLte,
        or: mockOr,
        not: mockNot,
        order: mockOrder,
        limit: jest.fn(),
        then: jest.fn((resolve) =>
          resolve({ data: null, error: { message: "Database error" } }),
        ),
      };
      // limit returns the same thenable chain
      errorChain.limit.mockReturnValue(errorChain);
      mockFrom.mockReturnValue(errorChain);
      mockSelect.mockReturnValue(errorChain);
      mockEq.mockReturnValue(errorChain);
      mockOr.mockReturnValue(errorChain);
      mockLte.mockReturnValue(errorChain);
      mockNot.mockReturnValue(errorChain);
      mockLimit.mockReturnValue(errorChain);
      mockOrder.mockReturnValue(errorChain);

      const spots = await getDiningSpots(undefined, "none", undefined, {
        bypassCache: true,
      });

      expect(spots).toEqual([]);
    });
  });

  describe("getDiningSpotById", () => {
    it("should fetch a single dining spot", async () => {
      // Service uses maybeSingle(), so we need to mock that
      mockMaybeSingle.mockReturnValue({
        then: jest.fn((resolve) =>
          resolve({ data: mockDiningSpot, error: null }),
        ),
      });

      const spot = await getDiningSpotById("spot-123");

      expect(mockFrom).toHaveBeenCalledWith("dining_spots");
      expect(mockEq).toHaveBeenCalledWith("id", "spot-123");
      expect(spot).toEqual(mockDiningSpot);
    });

    it("should return null for non-existent spot", async () => {
      mockMaybeSingle.mockReturnValue({
        then: jest.fn((resolve) =>
          resolve({ data: null, error: { message: "Not found" } }),
        ),
      });

      const spot = await getDiningSpotById("non-existent");

      expect(spot).toBeNull();
    });
  });

  describe("getNearbyDiningSpots", () => {
    it("should call RPC with correct parameters", async () => {
      mockRpc.mockResolvedValueOnce({
        data: [{ ...mockDiningSpot, distance_miles: 0.5 }],
        error: null,
      });

      const spots = await getNearbyDiningSpots(14.8578, 120.8136, 5, 20);

      expect(mockRpc).toHaveBeenCalledWith("get_nearby_dining_spots", {
        user_latitude: 14.8578,
        user_longitude: 120.8136,
        radius_miles: 5,
        result_limit: 20,
      });
      expect(spots[0].distance_miles).toBe(0.5);
    });

    it("should handle RPC errors", async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { message: "RPC error" },
      });

      const spots = await getNearbyDiningSpots(14.8578, 120.8136);

      expect(spots).toEqual([]);
    });
  });

  describe("getTopRatedRestaurants", () => {
    it("should return restaurants sorted by rating", async () => {
      // Create a thenable chain for limit
      const limitChain = {
        then: jest.fn((resolve) => resolve({ data: mockSpots, error: null })),
      };
      mockLimit.mockReturnValue(limitChain);

      const spots = await getTopRatedRestaurants(10);

      expect(mockOrder).toHaveBeenCalledWith("average_rating", {
        ascending: false,
      });
      expect(spots).toEqual(mockSpots);
    });
  });

  describe("getTopReviewedRestaurants", () => {
    it("should return restaurants sorted by review count", async () => {
      // Create a thenable chain for limit
      const limitChain = {
        then: jest.fn((resolve) => resolve({ data: mockSpots, error: null })),
      };
      mockLimit.mockReturnValue(limitChain);

      const spots = await getTopReviewedRestaurants(10);

      expect(mockGt).toHaveBeenCalledWith("total_reviews", 0);
      expect(mockOrder).toHaveBeenCalledWith("total_reviews", {
        ascending: false,
      });
    });
  });

  describe("getPersonalizedRecommendations", () => {
    it("should return fallback for missing userId", async () => {
      // Create a thenable chain for limit (used in fallback)
      const limitChain = {
        then: jest.fn((resolve) => resolve({ data: mockSpots, error: null })),
      };
      mockLimit.mockReturnValue(limitChain);

      const spots = await getPersonalizedRecommendations("", 10);

      // Should fall back to getTopReviewedRestaurants
      expect(spots).toBeDefined();
    });

    it("should fetch user preferences and recommendations", async () => {
      mockMaybeSingle.mockReturnValue({
        data: { food_categories: ["Filipino", "Asian"] },
        error: null,
      });
      mockRpc.mockResolvedValueOnce({
        data: mockSpots,
        error: null,
      });

      // Need to set up the chain for this test
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });

      const spots = await getPersonalizedRecommendations("user-123", 10);

      expect(spots).toBeDefined();
    });

    it("should fall back when preferences query fails", async () => {
      // Setup preferences query to fail
      mockMaybeSingle.mockReturnValue({
        data: null,
        error: { message: "Error" },
      });

      // Create the preferences chain: from().select().eq().maybeSingle()
      const preferencesEq = jest
        .fn()
        .mockReturnValue({ maybeSingle: mockMaybeSingle });
      const preferencesSelect = jest
        .fn()
        .mockReturnValue({ eq: preferencesEq });

      // Create the fallback chain for getTopReviewedRestaurants: from().select().gt().order().order().limit()
      const limitChain = {
        then: jest.fn((resolve) => resolve({ data: mockSpots, error: null })),
      };
      const orderChain2 = jest
        .fn()
        .mockReturnValue({ limit: jest.fn().mockReturnValue(limitChain) });
      const orderChain1 = jest.fn().mockReturnValue({ order: orderChain2 });
      const gtChain = jest.fn().mockReturnValue({ order: orderChain1 });
      const fallbackSelect = jest.fn().mockReturnValue({ gt: gtChain });

      // First call is for preferences, second is for fallback
      mockFrom
        .mockReturnValueOnce({ select: preferencesSelect }) // Preferences query
        .mockReturnValueOnce({ select: fallbackSelect }); // Fallback query

      const spots = await getPersonalizedRecommendations("user-123");

      // Should return some data from fallback
      expect(spots).toBeDefined();
      expect(spots.length).toBeGreaterThan(0);
    });
  });

  describe("getDiningSpotsOffline", () => {
    it("should use cache when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedDiningSpotsOffline as jest.Mock).mockResolvedValueOnce(
        mockSpots,
      );

      const spots = await getDiningSpotsOffline();

      expect(getCachedDiningSpotsOffline).toHaveBeenCalled();
      expect(spots).toEqual(mockSpots);
    });

    it("should fetch from server when online", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      // The chain is already set up to return mockSpots from beforeEach

      const spots = await getDiningSpotsOffline();

      expect(mockFrom).toHaveBeenCalledWith("dining_spots");
      expect(spots).toEqual(mockSpots);
    });

    it("should cache data after successful fetch", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      // The chain is already set up to return mockSpots from beforeEach

      await getDiningSpotsOffline();

      expect(cacheDiningSpots).toHaveBeenCalledWith(mockSpots);
    });

    it("should fall back to cache when server fails", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);

      // Create an error-returning thenable chain
      const errorChain = {
        select: mockSelect,
        eq: mockEq,
        lte: mockLte,
        not: mockNot,
        then: jest.fn((resolve) =>
          resolve({ data: null, error: { message: "Error" } }),
        ),
      };
      mockFrom.mockReturnValue(errorChain);
      mockSelect.mockReturnValue(errorChain);
      mockEq.mockReturnValue(errorChain);

      (getCachedDiningSpotsOffline as jest.Mock).mockResolvedValueOnce(
        mockSpots,
      );

      const spots = await getDiningSpotsOffline();

      expect(getCachedDiningSpotsOffline).toHaveBeenCalled();
      expect(spots).toEqual(mockSpots);
    });
  });
});
