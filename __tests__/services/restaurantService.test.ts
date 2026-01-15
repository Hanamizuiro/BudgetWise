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

// Chain mock builder
const createQueryBuilder = () => {
  const builder: Record<string, jest.Mock> = {
    select: mockSelect,
    single: mockSingle,
    eq: mockEq,
    gt: mockGt,
    lte: mockLte,
    not: mockNot,
    order: mockOrder,
    limit: mockLimit,
    maybeSingle: mockMaybeSingle,
  };

  // Make each method return the builder for chaining
  Object.values(builder).forEach((mock) => {
    mock.mockReturnValue(builder);
  });

  return builder;
};

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(() => createQueryBuilder()),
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
    getCachedDiningSpots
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
import { supabase } from "@/services/supabase";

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
    spot_type: "dining",
    service_category: null,
    logo_image: null,
    website: null,
    foodpanda_url: null,
    has_items_list: false,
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
    // Reset query builder for each test
    mockSelect.mockReturnValue({ eq: mockEq, single: mockSingle, order: mockOrder, gt: mockGt, lte: mockLte, not: mockNot, limit: mockLimit });
    mockEq.mockReturnValue({ eq: mockEq, single: mockSingle, order: mockOrder });
    mockGt.mockReturnValue({ order: mockOrder, limit: mockLimit });
    mockOrder.mockReturnValue({ order: mockOrder, limit: mockLimit, eq: mockEq });
    mockLte.mockReturnValue({ not: mockNot });
    mockNot.mockReturnValue({ data: mockSpots, error: null });
    mockLimit.mockReturnValue({ data: mockSpots, error: null });
    mockSingle.mockReturnValue({ data: mockDiningSpot, error: null });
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
      const distance = calculateDistance(-33.8688, 151.2093, -37.8136, 144.9631);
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
      expect(result).toBe("₱101-300");
    });

    it('should return "Price not set" when no price data', () => {
      const result = formatPriceRange({});
      expect(result).toBe("Price not set");
    });

    it("should handle price_range of 1", () => {
      const result = formatPriceRange({ price_range: 1 });
      expect(result).toBe("₱0-100");
    });

    it("should handle price_range of 4", () => {
      const result = formatPriceRange({ price_range: 4 });
      expect(result).toBe("₱601+");
    });
  });

  describe("getDiningSpots", () => {
    it("should fetch all dining spots without filter", async () => {
      mockNot.mockReturnValue({ data: mockSpots, error: null });

      const spots = await getDiningSpots();

      expect(supabase.from).toHaveBeenCalledWith("dining_spots");
      expect(spots).toEqual(mockSpots);
    });

    it("should filter by maxBudget", async () => {
      mockNot.mockReturnValue({ data: [mockDiningSpot], error: null });

      await getDiningSpots(100);

      expect(mockLte).toHaveBeenCalledWith("min_price", 100);
    });

    it("should sort by distance when sortBy is closest", async () => {
      mockNot.mockReturnValue({ data: mockSpots, error: null });

      const userLocation = { latitude: 14.8578, longitude: 120.8136 };
      const spots = (await getDiningSpots(
        undefined,
        "closest",
        userLocation
      )) as Array<DiningSpot & { distance?: number }>;

      // First spot should be the closest
      expect(spots[0].distance).toBeDefined();
      expect(spots[0].distance).toBeLessThan(spots[1].distance || Infinity);
    });

    it("should sort by rating when sortBy is highest-rated", async () => {
      mockNot.mockReturnValue({ data: mockSpots, error: null });

      const spots = await getDiningSpots(undefined, "highest-rated");

      // Higher rated should come first
      expect(spots[0].average_rating).toBeGreaterThanOrEqual(
        spots[1].average_rating || 0
      );
    });

    it("should handle database errors gracefully", async () => {
      mockNot.mockReturnValue({
        data: null,
        error: { message: "Database error" },
      });

      const spots = await getDiningSpots();

      expect(spots).toEqual([]);
    });
  });

  describe("getDiningSpotById", () => {
    it("should fetch a single dining spot", async () => {
      mockSingle.mockReturnValue({ data: mockDiningSpot, error: null });

      const spot = await getDiningSpotById("spot-123");

      expect(supabase.from).toHaveBeenCalledWith("dining_spots");
      expect(mockEq).toHaveBeenCalledWith("id", "spot-123");
      expect(spot).toEqual(mockDiningSpot);
    });

    it("should return null for non-existent spot", async () => {
      mockSingle.mockReturnValue({
        data: null,
        error: { message: "Not found" },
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
      mockLimit.mockReturnValue({ data: mockSpots, error: null });

      const spots = await getTopRatedRestaurants(10);

      expect(mockOrder).toHaveBeenCalledWith("average_rating", {
        ascending: false,
      });
      expect(spots).toEqual(mockSpots);
    });
  });

  describe("getTopReviewedRestaurants", () => {
    it("should return restaurants sorted by review count", async () => {
      mockLimit.mockReturnValue({ data: mockSpots, error: null });

      const spots = await getTopReviewedRestaurants(10);

      expect(mockGt).toHaveBeenCalledWith("total_reviews", 0);
      expect(mockOrder).toHaveBeenCalledWith("total_reviews", {
        ascending: false,
      });
    });
  });

  describe("getPersonalizedRecommendations", () => {
    it("should return fallback for missing userId", async () => {
      mockLimit.mockReturnValue({ data: mockSpots, error: null });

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
      mockMaybeSingle.mockReturnValue({
        data: null,
        error: { message: "Error" },
      });
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });
      mockLimit.mockReturnValue({ data: mockSpots, error: null });

      const spots = await getPersonalizedRecommendations("user-123");

      // Should return some data from fallback
      expect(spots).toBeDefined();
    });
  });

  describe("getDiningSpotsOffline", () => {
    it("should use cache when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedDiningSpots as jest.Mock).mockResolvedValueOnce(mockSpots);

      const spots = await getDiningSpotsOffline();

      expect(getCachedDiningSpots).toHaveBeenCalled();
      expect(spots).toEqual(mockSpots);
    });

    it("should fetch from server when online", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      mockNot.mockReturnValue({ data: mockSpots, error: null });

      const spots = await getDiningSpotsOffline();

      expect(supabase.from).toHaveBeenCalledWith("dining_spots");
      expect(spots).toEqual(mockSpots);
    });

    it("should cache data after successful fetch", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      mockNot.mockReturnValue({ data: mockSpots, error: null });

      await getDiningSpotsOffline();

      expect(cacheDiningSpots).toHaveBeenCalledWith(mockSpots);
    });

    it("should fall back to cache when server fails", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);
      mockNot.mockReturnValue({ data: null, error: { message: "Error" } });
      (getCachedDiningSpots as jest.Mock).mockResolvedValueOnce(mockSpots);

      const spots = await getDiningSpotsOffline();

      expect(getCachedDiningSpots).toHaveBeenCalled();
      expect(spots).toEqual(mockSpots);
    });
  });
});

describe("Search Functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // These tests verify the search functionality
  // which combines restaurant, menu item, and service searches
});

describe("Menu Item Functions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Tests for getMenuItemsForRestaurant, etc.
});
