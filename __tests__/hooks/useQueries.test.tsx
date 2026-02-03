/**
 * Unit tests for useQueries hook
 * @module __tests__/hooks/useQueries.test
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";

// Mock services
jest.mock("@/services/restaurantService", () => ({
  getDiningSpotsOffline: jest.fn().mockResolvedValue([]),
  getDiningSpotById: jest.fn().mockResolvedValue(null),
  searchDiningSpots: jest.fn().mockResolvedValue([]),
  getPersonalizedRecommendationsOffline: jest.fn().mockResolvedValue([]),
  getTopReviewedRestaurants: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/services/menuService", () => ({
  getRestaurantMenuOffline: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/services/favoritesService", () => ({
  getFavorites: jest.fn().mockResolvedValue([]),
  addFavorite: jest.fn().mockResolvedValue({}),
  removeFavorite: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/services/reviewsService", () => ({
  getRestaurantReviews: jest.fn().mockResolvedValue([]),
  createReview: jest.fn().mockResolvedValue({}),
  updateReview: jest.fn().mockResolvedValue({}),
  deleteReview: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock AuthContext
const mockUser = { id: "user-123", email: "test@example.com" };
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: jest.fn(() => ({
    user: mockUser,
    session: { access_token: "token" },
  })),
}));

// Mock queryClient
jest.mock("@/lib/queryClient", () => ({
  queryKeys: {
    restaurants: {
      all: () => ["restaurants"],
      lists: () => ["restaurants", "list"],
      detail: (id: string) => ["restaurants", "detail", id],
      search: (query: string) => ["restaurants", "search", query],
    },
    menus: {
      all: () => ["menu"],
      detail: (id: string) => ["menu", id],
    },
    menu: {
      all: () => ["menu"],
      detail: (id: string) => ["menu", id],
    },
    favorites: {
      all: () => ["favorites"],
      user: (userId: string) => ["favorites", userId],
    },
    reviews: {
      all: () => ["reviews"],
      restaurant: (id: string) => ["reviews", id],
    },
    recommendations: {
      all: () => ["recommendations"],
      personalized: (userId: string) => [
        "recommendations",
        "personalized",
        userId,
      ],
      topReviewed: () => ["recommendations", "top-reviewed"],
    },
  },
  invalidateFavorites: jest.fn(),
  invalidateRestaurant: jest.fn(),
}));

import {
    useMenu,
    useRestaurant,
    useRestaurants,
    useSearchRestaurants,
} from "@/hooks/useQueries";
import * as menuService from "@/services/menuService";
import * as restaurantService from "@/services/restaurantService";

describe("useQueries", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  describe("useRestaurants", () => {
    const mockRestaurants = [
      { id: "rest-1", name: "Restaurant 1" },
      { id: "rest-2", name: "Restaurant 2" },
    ];

    it("should return loading state property", () => {
      const { result } = renderHook(() => useRestaurants(), { wrapper });
      expect(result.current).toHaveProperty("isLoading");
    });

    it("should have data property", async () => {
      const { result } = renderHook(() => useRestaurants(), { wrapper });
      expect(result.current).toHaveProperty("data");
      expect(result.current).toHaveProperty("isLoading");
      expect(result.current).toHaveProperty("isError");
    });
  });

  describe("useRestaurant", () => {
    const mockRestaurant = {
      id: "rest-123",
      name: "Test Restaurant",
      location: { lat: 14.5, lng: 121.0 },
    };

    it("should not fetch when ID is undefined", async () => {
      const { result } = renderHook(() => useRestaurant(undefined), {
        wrapper,
      });

      // Wait a bit to ensure no fetch happens
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(restaurantService.getDiningSpotById).not.toHaveBeenCalled();
      expect(result.current.isLoading).toBe(false);
      expect(result.current.data).toBeUndefined();
    });

    it("should return hook result structure", () => {
      const { result } = renderHook(() => useRestaurant("rest-123"), {
        wrapper,
      });
      expect(result.current).toHaveProperty("data");
      expect(result.current).toHaveProperty("isLoading");
      expect(result.current).toHaveProperty("isError");
    });
  });

  describe("useSearchRestaurants", () => {
    it("should not search when query is empty", async () => {
      const { result } = renderHook(() => useSearchRestaurants(""), {
        wrapper,
      });

      // Wait a bit
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(restaurantService.searchDiningSpots).not.toHaveBeenCalled();
      expect(result.current.data).toBeUndefined();
    });

    it("should not search when query is whitespace", async () => {
      const { result } = renderHook(() => useSearchRestaurants("   "), {
        wrapper,
      });

      // Wait a bit
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(restaurantService.searchDiningSpots).not.toHaveBeenCalled();
    });

    it("should return hook result structure", () => {
      const { result } = renderHook(() => useSearchRestaurants("pizza"), {
        wrapper,
      });
      expect(result.current).toHaveProperty("data");
      expect(result.current).toHaveProperty("isLoading");
    });
  });

  describe("useMenu", () => {
    it("should not fetch when restaurantId is undefined", async () => {
      const { result } = renderHook(() => useMenu(undefined), { wrapper });

      // Wait a bit
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(menuService.getRestaurantMenuOffline).not.toHaveBeenCalled();
      expect(result.current.data).toBeUndefined();
    });

    it("should return hook result structure", () => {
      const { result } = renderHook(() => useMenu("rest-123"), { wrapper });
      expect(result.current).toHaveProperty("data");
      expect(result.current).toHaveProperty("isLoading");
    });
  });
});
