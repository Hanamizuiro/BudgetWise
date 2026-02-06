/**
 * Unit tests for Mapbox Isochrone service
 * @module __tests__/services/mapboxIsochrone.test
 */

// Mock dependencies before imports
jest.mock("expo-constants", () => ({
  expoConfig: {
    extra: {
      EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN: "pk.test-token",
    },
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Import after mocks
import {
    getIsochrone,
    getMultipleIsochrones,
    ISOCHRONE_COLORS,
} from "@/services/mapboxIsochrone";

describe("Mapbox Isochrone Service", () => {
  const mockLocation = { latitude: 14.858, longitude: 120.815 };

  const mockIsochroneResponse = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {
          contour: 5,
          color: "#22c55e",
          opacity: 0.33,
          fill: "#22c55e",
          "fill-opacity": 0.33,
          metric: "time",
        },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [120.81, 14.855],
              [120.82, 14.855],
              [120.82, 14.862],
              [120.81, 14.862],
              [120.81, 14.855],
            ],
          ],
        },
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockIsochroneResponse),
    });
  });

  describe("ISOCHRONE_COLORS", () => {
    it("should have colors for standard time intervals", () => {
      expect(ISOCHRONE_COLORS[5]).toBe("#22c55e");
      expect(ISOCHRONE_COLORS[10]).toBe("#84cc16");
      expect(ISOCHRONE_COLORS[15]).toBe("#eab308");
      expect(ISOCHRONE_COLORS[20]).toBe("#f97316");
      expect(ISOCHRONE_COLORS[30]).toBe("#ef4444");
    });
  });

  describe("getIsochrone", () => {
    it("should return isochrone data for valid location", async () => {
      const result = await getIsochrone(mockLocation, { minutes: 5 });

      expect(result.success).toBe(true);
      expect(result.data).not.toBeNull();
      expect(result.data?.type).toBe("FeatureCollection");
      expect(result.data?.features).toHaveLength(1);
    });

    it("should call API with correct parameters for walking profile", async () => {
      await getIsochrone(mockLocation, {
        minutes: 5,
        profile: "walking",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("isochrone/v1/mapbox/walking"),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(
          `${mockLocation.longitude},${mockLocation.latitude}`,
        ),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("contours_minutes=5"),
        expect.anything(),
      );
    });

    it("should support cycling profile", async () => {
      await getIsochrone(mockLocation, {
        minutes: 10,
        profile: "cycling",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("isochrone/v1/mapbox/cycling"),
        expect.anything(),
      );
    });

    it("should support driving profile", async () => {
      await getIsochrone(mockLocation, {
        minutes: 15,
        profile: "driving",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("isochrone/v1/mapbox/driving"),
        expect.anything(),
      );
    });

    it("should request polygons by default", async () => {
      await getIsochrone(mockLocation, { minutes: 5 });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("polygons=true"),
        expect.anything(),
      );
    });

    it("should request linestrings when polygons is false", async () => {
      await getIsochrone(mockLocation, {
        minutes: 5,
        polygons: false,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("polygons=false"),
        expect.anything(),
      );
    });

    it("should include denoise parameter", async () => {
      await getIsochrone(mockLocation, {
        minutes: 5,
        denoise: 0.5,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("denoise=0.5"),
        expect.anything(),
      );
    });

    it("should include generalize parameter", async () => {
      await getIsochrone(mockLocation, {
        minutes: 5,
        generalize: 100,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("generalize=100"),
        expect.anything(),
      );
    });

    it("should clamp minutes to valid range (1-60)", async () => {
      // Test lower bound
      await getIsochrone(mockLocation, { minutes: 0 });
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("contours_minutes=1"),
        expect.anything(),
      );

      // Test upper bound
      mockFetch.mockClear();
      await getIsochrone(mockLocation, { minutes: 100 });
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("contours_minutes=60"),
        expect.anything(),
      );
    });

    it("should handle API error response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: "Bad Request",
      });

      const result = await getIsochrone(mockLocation, { minutes: 5 });

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toBeDefined();
    });

    it("should handle network errors", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await getIsochrone(mockLocation, { minutes: 5 });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Network error");
    });

    it("should return error for missing access token", async () => {
      jest.resetModules();
      jest.doMock("expo-constants", () => ({
        expoConfig: {
          extra: {
            EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN: "pk.PLACEHOLDER",
          },
        },
      }));

      const { getIsochrone: gi } = require("@/services/mapboxIsochrone");
      const result = await gi(mockLocation, { minutes: 5 });

      expect(result.success).toBe(false);
      expect(result.error).toContain("token");
    });

    it("should include access token in request", async () => {
      await getIsochrone(mockLocation, { minutes: 5 });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("access_token=pk.test-token"),
        expect.anything(),
      );
    });
  });

  describe("getMultipleIsochrones", () => {
    const mockMultiResponse = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { contour: 5 },
          geometry: { type: "Polygon", coordinates: [] },
        },
        {
          type: "Feature",
          properties: { contour: 10 },
          geometry: { type: "Polygon", coordinates: [] },
        },
      ],
    };

    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockMultiResponse),
      });
    });

    it("should fetch isochrones for multiple time intervals", async () => {
      const result = await getMultipleIsochrones(mockLocation, [5, 10], {
        profile: "walking",
      });

      expect(result.success).toBe(true);
      expect(result.data).not.toBeNull();
    });

    it("should include multiple contour minutes in request", async () => {
      await getMultipleIsochrones(mockLocation, [5, 10, 15], {
        profile: "walking",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("contours_minutes=5%2C10%2C15"),
        expect.anything(),
      );
    });

    it("should handle errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("API Error"));

      const result = await getMultipleIsochrones(mockLocation, [5, 10], {
        profile: "walking",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
