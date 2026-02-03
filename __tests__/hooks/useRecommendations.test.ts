/**
 * useRecommendations Hook Tests
 *
 * Tests for the personalized recommendations hook
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";

// Mock dependencies
jest.mock("@/services/recommendationsService", () => ({
  getAllRecommendationSections: jest.fn(),
}));

jest.mock("@/stores", () => ({
  useSearchStore: jest.fn(() => ({
    searchHistory: [],
  })),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("expo-location", () => ({
  getForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: {
    Balanced: 3,
  },
}));

import { useRecommendations } from "@/hooks/useRecommendations";
import { getAllRecommendationSections } from "@/services/recommendationsService";
import { DiningSpot } from "@/services/restaurantService";
import { useSearchStore } from "@/stores";
import { logger } from "@/utils/logger";
import * as Location from "expo-location";

// Mock dining spots - use partial type to avoid specifying all fields
const mockSpots = [
  {
    id: "1",
    name: "Restaurant A",
    description: "A great place",
    cuisine_type: "Filipino",
    price_range: 1,
    rating: 4.5,
    created_at: new Date().toISOString(),
    longitude: 120.9842,
    latitude: 14.5995,
    spot_type: "dining",
  } as unknown as DiningSpot,
  {
    id: "2",
    name: "Restaurant B",
    description: "Another place",
    cuisine_type: "Japanese",
    price_range: 2,
    rating: 4.0,
    created_at: new Date().toISOString(),
    longitude: 120.9850,
    latitude: 14.6000,
    spot_type: "dining",
  } as unknown as DiningSpot,
];

// Mock recommendation sections
const mockSections = [
  {
    id: "near-you",
    title: "Near You",
    type: "nearby",
    spots: [mockSpots[0]],
    priority: 1,
  },
  {
    id: "top-rated",
    title: "Top Rated",
    type: "top-rated",
    spots: mockSpots,
    priority: 2,
  },
];

describe("useRecommendations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAllRecommendationSections as jest.Mock).mockResolvedValue(mockSections);
    (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValue({
      status: "granted",
    });
    (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue({
      coords: { latitude: 14.5995, longitude: 120.9842 },
    });
    (useSearchStore as unknown as jest.Mock).mockReturnValue({
      searchHistory: [],
    });
  });

  describe("initial state", () => {
    it("should start with empty sections", () => {
      const { result } = renderHook(() => useRecommendations([], false));

      expect(result.current.sections).toEqual([]);
      expect(result.current.isLoading).toBe(false);
      expect(result.current.error).toBeNull();
    });

    it("should not load when disabled", async () => {
      renderHook(() => useRecommendations(mockSpots, false));

      // Wait a tick
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });

      expect(getAllRecommendationSections).not.toHaveBeenCalled();
    });

    it("should not load with empty spots", async () => {
      renderHook(() => useRecommendations([], true));

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });

      expect(getAllRecommendationSections).not.toHaveBeenCalled();
    });
  });

  describe("loading recommendations", () => {
    it("should load recommendations when enabled with spots", async () => {
      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(result.current.sections).toEqual(mockSections);
      });

      expect(getAllRecommendationSections).toHaveBeenCalled();
    });

    it("should set loading state while fetching", async () => {
      // Delay the response
      (getAllRecommendationSections as jest.Mock).mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(mockSections), 100))
      );

      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      // Check loading state
      await waitFor(() => {
        expect(result.current.isLoading).toBe(true);
      });

      // Wait for completion
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.sections).toEqual(mockSections);
      });
    });

    it("should pass search history to recommendations service", async () => {
      const mockHistory = ["Filipino", "Japanese"];
      (useSearchStore as unknown as jest.Mock).mockReturnValue({
        searchHistory: mockHistory,
      });

      renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(getAllRecommendationSections).toHaveBeenCalledWith(
          mockSpots,
          mockHistory,
          expect.anything()
        );
      });
    });
  });

  describe("location handling", () => {
    it("should get user location when permission granted", async () => {
      renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled();
        expect(Location.getCurrentPositionAsync).toHaveBeenCalled();
      });
    });

    it("should handle location permission denied", async () => {
      (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValue({
        status: "denied",
      });

      renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
      });
    });

    it("should handle location error gracefully", async () => {
      (Location.getCurrentPositionAsync as jest.Mock).mockRejectedValue(
        new Error("Location error")
      );

      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(logger.warn).toHaveBeenCalled();
      });

      // Should still work without location
      expect(result.current.error).toBeNull();
    });
  });

  describe("error handling", () => {
    it("should set error state on fetch failure", async () => {
      const error = new Error("Fetch failed");
      (getAllRecommendationSections as jest.Mock).mockRejectedValue(error);

      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(result.current.error).toEqual(error);
        expect(result.current.isLoading).toBe(false);
      });
    });

    it("should wrap non-Error exceptions in Error", async () => {
      (getAllRecommendationSections as jest.Mock).mockRejectedValue("string error");

      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(result.current.error).toBeInstanceOf(Error);
        expect(result.current.error?.message).toBe("Failed to load recommendations");
      });
    });

    it("should log errors", async () => {
      const error = new Error("Fetch failed");
      (getAllRecommendationSections as jest.Mock).mockRejectedValue(error);

      renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(logger.error).toHaveBeenCalled();
      });
    });
  });

  describe("refresh function", () => {
    it("should provide a refresh function", async () => {
      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(result.current.sections).toEqual(mockSections);
      });

      expect(typeof result.current.refresh).toBe("function");
    });

    it("should reload data when refresh is called", async () => {
      const { result } = renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(result.current.sections).toEqual(mockSections);
      });

      // Clear mock to track new calls
      (getAllRecommendationSections as jest.Mock).mockClear();

      // Update mock to return different data
      const newSections = [{ ...mockSections[0], title: "Updated" }];
      (getAllRecommendationSections as jest.Mock).mockResolvedValue(newSections);

      await act(async () => {
        await result.current.refresh();
      });

      await waitFor(() => {
        expect(getAllRecommendationSections).toHaveBeenCalled();
        expect(result.current.sections).toEqual(newSections);
      });
    });
  });

  describe("logging", () => {
    it("should log when loading recommendations", async () => {
      renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(logger.log).toHaveBeenCalledWith(
          "[useRecommendations] Loading recommendations...",
          expect.objectContaining({
            spotsCount: 2,
            historyCount: 0,
          })
        );
      });
    });

    it("should log section count after loading", async () => {
      renderHook(() => useRecommendations(mockSpots, true));

      await waitFor(() => {
        expect(logger.log).toHaveBeenCalledWith(
          "[useRecommendations] Loaded",
          2,
          "sections"
        );
      });
    });
  });
});
