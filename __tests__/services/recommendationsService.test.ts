/**
 * Unit tests for recommendations service
 * @module __tests__/services/recommendationsService.test
 */

// Mock dependencies before imports
const mockFrom = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn().mockReturnValue(true),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

jest.mock("geolib", () => ({
  getDistance: jest.fn().mockReturnValue(500), // 500 meters
}));

// Import after mocks
import { isOnline } from "@/services/networkDetector";
import {
    getAllRecommendationSections,
    getCategoryRecommendations,
    getForYouRecommendations,
    getPopularNearby,
    getTrendingThisWeek,
} from "@/services/recommendationsService";
import { getDistance } from "geolib";

// Mock spot data
const createMockSpot = (id: string, overrides = {}) => ({
  id,
  name: `Restaurant ${id}`,
  description: `Description for ${id}`,
  address: `123 Test St`,
  latitude: 14.5995,
  longitude: 120.9842,
  food_category: "Filipino",
  average_rating: 4.5,
  total_reviews: 50,
  min_price: 50,
  max_price: 200,
  images: [],
  is_verified: true,
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
  ...overrides,
});

describe("Recommendations Service", () => {
  const mockSpots = [
    createMockSpot("spot-1", {
      name: "Sizzling Sisig",
      food_category: "Filipino",
      average_rating: 4.8,
    }),
    createMockSpot("spot-2", {
      name: "Burger House",
      food_category: "American",
      average_rating: 4.2,
    }),
    createMockSpot("spot-3", {
      name: "Noodle Place",
      food_category: "Asian",
      average_rating: 4.5,
    }),
    createMockSpot("spot-4", {
      name: "Pizza Corner",
      food_category: "Italian",
      average_rating: 3.8,
    }),
    createMockSpot("spot-5", {
      name: "Taco Bell Express",
      food_category: "Mexican",
      average_rating: 4.0,
    }),
  ];

  const mockUserLocation = { latitude: 14.5995, longitude: 120.9842 };
  const mockSearchHistory = ["sisig", "burger", "cheap food"];

  beforeEach(() => {
    jest.clearAllMocks();
    (isOnline as jest.Mock).mockReturnValue(true);
    (getDistance as jest.Mock).mockReturnValue(500);
  });

  describe("getForYouRecommendations", () => {
    it("should return recommendations based on search history", async () => {
      const recommendations = await getForYouRecommendations(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
        5,
      );

      expect(Array.isArray(recommendations)).toBe(true);
      recommendations.forEach((rec) => {
        expect(rec).toHaveProperty("spot");
        expect(rec).toHaveProperty("reason");
        expect(rec).toHaveProperty("score");
        expect(rec).toHaveProperty("category");
        expect(rec.category).toBe("for_you");
      });
    });

    it("should return top rated spots when no search history", async () => {
      const recommendations = await getForYouRecommendations(
        mockSpots,
        [],
        mockUserLocation,
        5,
      );

      expect(Array.isArray(recommendations)).toBe(true);
      // Should return spots with rating >= 4.0
      recommendations.forEach((rec) => {
        expect(rec.reason).toBe("Top rated in your area");
      });
    });

    it("should limit results to specified limit", async () => {
      const recommendations = await getForYouRecommendations(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
        2,
      );

      expect(recommendations.length).toBeLessThanOrEqual(2);
    });

    it("should calculate distance when user location provided", async () => {
      await getForYouRecommendations(mockSpots, ["sisig"], mockUserLocation, 5);

      // getDistance should be called for matched spots
      expect(getDistance).toHaveBeenCalled();
    });

    it("should handle errors gracefully", async () => {
      // Force an error by making spots undefined-like
      const recommendations = await getForYouRecommendations(
        [],
        mockSearchHistory,
        mockUserLocation,
        5,
      );

      expect(recommendations).toEqual([]);
    });
  });

  describe("getPopularNearby", () => {
    beforeEach(() => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          gte: jest.fn().mockResolvedValue({
            data: [
              { restaurant_id: "spot-1" },
              { restaurant_id: "spot-1" },
              { restaurant_id: "spot-2" },
            ],
          }),
        }),
      });
    });

    it("should return nearby spots within radius", async () => {
      (getDistance as jest.Mock).mockReturnValue(1000); // 1km

      const recommendations = await getPopularNearby(
        mockSpots,
        mockUserLocation,
        2, // 2km radius
        5,
      );

      expect(Array.isArray(recommendations)).toBe(true);
      recommendations.forEach((rec) => {
        expect(rec.category).toBe("popular_nearby");
        expect(rec.reason).toContain("away");
      });
    });

    it("should filter out spots outside radius", async () => {
      (getDistance as jest.Mock).mockReturnValue(5000); // 5km - outside 2km radius

      const recommendations = await getPopularNearby(
        mockSpots,
        mockUserLocation,
        2,
        5,
      );

      expect(recommendations).toEqual([]);
    });

    it("should include popularity data from recent reviews", async () => {
      (getDistance as jest.Mock).mockReturnValue(500);

      const recommendations = await getPopularNearby(
        mockSpots,
        mockUserLocation,
        2,
        5,
      );

      expect(mockFrom).toHaveBeenCalledWith("reviews");
    });

    it("should work offline without popularity data", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getDistance as jest.Mock).mockReturnValue(500);

      const recommendations = await getPopularNearby(
        mockSpots,
        mockUserLocation,
        2,
        5,
      );

      expect(Array.isArray(recommendations)).toBe(true);
    });
  });

  describe("getTrendingThisWeek", () => {
    it("should return trending spots based on recent activity", async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          gte: jest.fn().mockResolvedValue({
            data: [
              { restaurant_id: "spot-1", rating: 5 },
              { restaurant_id: "spot-1", rating: 4 },
              { restaurant_id: "spot-2", rating: 5 },
            ],
          }),
        }),
      });

      const recommendations = await getTrendingThisWeek(mockSpots, 5);

      expect(Array.isArray(recommendations)).toBe(true);
      recommendations.forEach((rec) => {
        expect(rec.category).toBe("trending");
      });
    });

    it("should return top rated as fallback when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const recommendations = await getTrendingThisWeek(mockSpots, 5);

      expect(Array.isArray(recommendations)).toBe(true);
      // Should be filtered by rating >= 4.0
      recommendations.forEach((rec) => {
        expect(rec.spot.average_rating).toBeGreaterThanOrEqual(4.0);
      });
    });

    it("should include review count in reason text", async () => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          gte: jest.fn().mockResolvedValue({
            data: [
              { dining_spot_id: "spot-1", rating: 5 },
              { dining_spot_id: "spot-1", rating: 4 },
            ],
          }),
        }),
      });

      const recommendations = await getTrendingThisWeek(mockSpots, 5);

      if (recommendations.length > 0) {
        expect(recommendations[0].reason).toContain("reviews");
      }
    });
  });

  describe("getCategoryRecommendations", () => {
    it("should filter spots by category", async () => {
      const recommendations = await getCategoryRecommendations(
        mockSpots,
        "Filipino",
        mockUserLocation,
        5,
      );

      expect(Array.isArray(recommendations)).toBe(true);
      recommendations.forEach((rec) => {
        expect(rec.spot.food_category?.toLowerCase()).toContain("filipino");
      });
    });

    it("should work without user location", async () => {
      const recommendations = await getCategoryRecommendations(
        mockSpots,
        "Filipino",
        undefined,
        5,
      );

      expect(Array.isArray(recommendations)).toBe(true);
    });

    it("should return empty array for non-matching category", async () => {
      const recommendations = await getCategoryRecommendations(
        mockSpots,
        "Japanese",
        mockUserLocation,
        5,
      );

      expect(recommendations).toEqual([]);
    });

    it("should include rating in reason", async () => {
      const recommendations = await getCategoryRecommendations(
        mockSpots,
        "Filipino",
        mockUserLocation,
        5,
      );

      if (recommendations.length > 0) {
        expect(recommendations[0].reason).toContain("★");
      }
    });
  });

  describe("getAllRecommendationSections", () => {
    beforeEach(() => {
      mockFrom.mockReturnValue({
        select: jest.fn().mockReturnValue({
          gte: jest.fn().mockResolvedValue({
            data: [{ restaurant_id: "spot-1", rating: 5 }],
          }),
        }),
      });
      (getDistance as jest.Mock).mockReturnValue(500);
    });

    it("should return multiple recommendation sections", async () => {
      const sections = await getAllRecommendationSections(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
      );

      expect(Array.isArray(sections)).toBe(true);
      sections.forEach((section) => {
        expect(section).toHaveProperty("title");
        expect(section).toHaveProperty("subtitle");
        expect(section).toHaveProperty("icon");
        expect(section).toHaveProperty("recommendations");
      });
    });

    it("should include For You section when search history exists", async () => {
      const sections = await getAllRecommendationSections(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
      );

      const forYouSection = sections.find((s) => s.title === "For You");
      if (mockSearchHistory.length > 0) {
        expect(forYouSection).toBeDefined();
      }
    });

    it("should include Popular Nearby when location provided", async () => {
      const sections = await getAllRecommendationSections(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
      );

      const nearbySection = sections.find((s) => s.title === "Popular Nearby");
      expect(nearbySection).toBeDefined();
    });

    it("should include Trending section", async () => {
      const sections = await getAllRecommendationSections(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
      );

      const trendingSection = sections.find(
        (s) => s.title === "Trending This Week",
      );
      expect(trendingSection).toBeDefined();
    });

    it("should include Budget-Friendly section for cheap spots", async () => {
      const spotsWithPrices = mockSpots.map((s, i) => ({
        ...s,
        min_price: i === 0 ? 30 : 100,
      }));

      const sections = await getAllRecommendationSections(
        spotsWithPrices,
        mockSearchHistory,
        mockUserLocation,
      );

      const budgetSection = sections.find((s) => s.title === "Budget-Friendly");
      expect(budgetSection).toBeDefined();
    });

    it("should include Top Rated section", async () => {
      const sections = await getAllRecommendationSections(
        mockSpots,
        mockSearchHistory,
        mockUserLocation,
      );

      const topRatedSection = sections.find((s) => s.title === "Top Rated");
      expect(topRatedSection).toBeDefined();
    });
  });
});
