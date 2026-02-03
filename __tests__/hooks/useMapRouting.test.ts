/**
 * Unit tests for useMapRouting hook
 * @module __tests__/hooks/useMapRouting.test
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";

// Mock expo-location
jest.mock("expo-location", () => ({
  getCurrentPositionAsync: jest.fn().mockResolvedValue({
    coords: { latitude: 14.5, longitude: 121.0 },
  }),
  getLastKnownPositionAsync: jest.fn().mockResolvedValue({
    coords: { latitude: 14.5, longitude: 121.0 },
  }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({
    status: "granted",
  }),
  Accuracy: {
    High: 6,
  },
}));

// Mock expo-constants
jest.mock("expo-constants", () => ({
  expoConfig: {
    extra: {
      mapboxToken: "test-mapbox-token",
    },
  },
}));

// Mock logger
jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock global fetch
global.fetch = jest.fn();

import {
  formatDistance,
  formatDuration,
  useMapRouting,
} from "@/hooks/useMapRouting";
import * as Location from "expo-location";

describe("useMapRouting", () => {
  const mockRouteResponse = {
    routes: [
      {
        distance: 1500,
        duration: 900,
        geometry: {
          type: "LineString",
          coordinates: [
            [121.0, 14.5],
            [121.05, 14.55],
          ],
        },
        legs: [
          {
            steps: [
              {
                maneuver: { instruction: "Head north" },
                distance: 500,
                duration: 300,
              },
              {
                maneuver: { instruction: "Turn right" },
                distance: 1000,
                duration: 600,
              },
            ],
          },
        ],
      },
    ],
  };

  const mockDestination = {
    id: "rest-123",
    name: "Test Restaurant",
    latitude: 14.55,
    longitude: 121.05,
    description: null,
    address: "123 Test St",
    spot_type: "dining" as const,
    service_category: null,
    price_range: 2,
    min_price: 50,
    max_price: 200,
    price_range_text: "₱50 - ₱200",
    food_category: "Filipino",
    image_url: null,
    logo_image: null,
    phone: null,
    website: null,
    foodpanda_url: null,
    hours: null,
    average_rating: 4.5,
    total_reviews: 10,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockRouteResponse),
    });
  });

  it("should return initial state", () => {
    const { result } = renderHook(() => useMapRouting({}));

    expect(result.current.routeGeoJSON).toBeNull();
    expect(result.current.isLoadingRoute).toBe(false);
    expect(result.current.hasRoute).toBe(false);
    expect(result.current.routeInfo).toBeNull();
    expect(result.current.travelMode).toBe("walking");
  });

  describe("formatDuration", () => {
    it("should format seconds less than 60", () => {
      expect(formatDuration(30)).toBe("< 1 min");
    });

    it("should format minutes", () => {
      expect(formatDuration(120)).toBe("2 min");
      expect(formatDuration(600)).toBe("10 min");
    });

    it("should format hours", () => {
      expect(formatDuration(3600)).toBe("1 hr");
      expect(formatDuration(7200)).toBe("2 hr");
    });

    it("should format hours and minutes", () => {
      expect(formatDuration(3900)).toBe("1 hr 5 min");
      expect(formatDuration(5400)).toBe("1 hr 30 min");
    });
  });

  describe("formatDistance", () => {
    it("should format meters", () => {
      expect(formatDistance(500)).toBe("500 m");
      expect(formatDistance(999)).toBe("999 m");
    });

    it("should format kilometers", () => {
      expect(formatDistance(1000)).toBe("1.0 km");
      expect(formatDistance(1500)).toBe("1.5 km");
      expect(formatDistance(10000)).toBe("10.0 km");
    });
  });

  describe("setTravelMode", () => {
    it("should change travel mode", () => {
      const { result } = renderHook(() => useMapRouting({}));

      act(() => {
        result.current.setTravelMode("driving");
      });

      expect(result.current.travelMode).toBe("driving");
    });
  });

  describe("getDirections", () => {
    it("should fetch route from API", async () => {
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token" }),
      );

      await act(async () => {
        await result.current.getDirections(mockDestination, {
          latitude: 14.5,
          longitude: 121.0,
        });
      });

      expect(global.fetch).toHaveBeenCalled();
      expect(result.current.hasRoute).toBe(true);
      expect(result.current.routeGeoJSON).toBeTruthy();
    });

    it("should set isLoadingRoute during fetch", async () => {
      let resolvePromise: (value: any) => void;
      (global.fetch as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolvePromise = () =>
              resolve({
                ok: true,
                json: () => Promise.resolve(mockRouteResponse),
              });
          }),
      );

      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token" }),
      );

      act(() => {
        result.current.getDirections(mockDestination, {
          latitude: 14.5,
          longitude: 121.0,
        });
      });

      expect(result.current.isLoadingRoute).toBe(true);

      await act(async () => {
        resolvePromise!(undefined);
      });

      await waitFor(() => {
        expect(result.current.isLoadingRoute).toBe(false);
      });
    });

    it("should get current location if not provided", async () => {
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token" }),
      );

      await act(async () => {
        await result.current.getDirections(mockDestination);
      });

      expect(Location.getCurrentPositionAsync).toHaveBeenCalled();
    });

    it("should use specified travel mode", async () => {
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token" }),
      );

      await act(async () => {
        await result.current.getDirections(
          mockDestination,
          { latitude: 14.5, longitude: 121.0 },
          "cycling",
        );
      });

      const fetchUrl = (global.fetch as jest.Mock).mock.calls[0][0];
      expect(fetchUrl).toContain("cycling");
    });

    it("should handle API error", async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500,
      });

      const onRouteError = jest.fn();
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token", onRouteError }),
      );

      await act(async () => {
        await result.current.getDirections(mockDestination, {
          latitude: 14.5,
          longitude: 121.0,
        });
      });

      expect(result.current.hasRoute).toBe(false);
    });

    it("should call onRouteCalculated callback", async () => {
      const onRouteCalculated = jest.fn();
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token", onRouteCalculated }),
      );

      await act(async () => {
        await result.current.getDirections(mockDestination, {
          latitude: 14.5,
          longitude: 121.0,
        });
      });

      expect(onRouteCalculated).toHaveBeenCalled();
    });
  });

  describe("clearRoute", () => {
    it("should clear route state", async () => {
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token" }),
      );

      // First get a route
      await act(async () => {
        await result.current.getDirections(mockDestination, {
          latitude: 14.5,
          longitude: 121.0,
        });
      });

      expect(result.current.hasRoute).toBe(true);

      // Clear route
      act(() => {
        result.current.clearRoute();
      });

      expect(result.current.routeGeoJSON).toBeNull();
      expect(result.current.hasRoute).toBe(false);
      expect(result.current.routeInfo).toBeNull();
    });
  });

  describe("formattedDuration and formattedDistance", () => {
    it("should format route info", async () => {
      const { result } = renderHook(() =>
        useMapRouting({ mapboxToken: "test-token" }),
      );

      await act(async () => {
        await result.current.getDirections(mockDestination, {
          latitude: 14.5,
          longitude: 121.0,
        });
      });

      expect(result.current.formattedDuration).toBe("15 min");
      expect(result.current.formattedDistance).toBe("1.5 km");
    });

    it("should return empty strings when no route", () => {
      const { result } = renderHook(() => useMapRouting({}));

      expect(result.current.formattedDuration).toBe("");
      expect(result.current.formattedDistance).toBe("");
    });
  });
});
