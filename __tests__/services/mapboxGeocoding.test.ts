/**
 * Unit tests for Mapbox Geocoding service
 * @module __tests__/services/mapboxGeocoding.test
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
    BSU_BOUNDS,
    BSU_CENTER,
    forwardGeocode,
    reverseGeocode,
} from "@/services/mapboxGeocoding";

describe("Mapbox Geocoding Service", () => {
  const mockForwardResponse = {
    type: "FeatureCollection",
    query: ["valencia", "hall"],
    features: [
      {
        id: "poi.123",
        type: "Feature",
        place_type: ["poi"],
        relevance: 1,
        properties: {
          category: "college, university",
          landmark: true,
        },
        text: "Valencia Hall",
        place_name: "Valencia Hall, Bulacan State University, Malolos",
        center: [120.815, 14.858],
        geometry: {
          type: "Point",
          coordinates: [120.815, 14.858],
        },
        context: [
          { id: "place.123", text: "Malolos" },
          { id: "region.456", text: "Bulacan" },
        ],
      },
    ],
    attribution: "NOTICE: © Mapbox",
  };

  const mockReverseResponse = {
    type: "FeatureCollection",
    query: [120.815, 14.858],
    features: [
      {
        id: "address.123",
        type: "Feature",
        place_type: ["address"],
        relevance: 1,
        properties: {},
        text: "Campus Road",
        place_name: "Campus Road, Bulacan State University",
        center: [120.815, 14.858],
        geometry: {
          type: "Point",
          coordinates: [120.815, 14.858],
        },
      },
    ],
    attribution: "NOTICE: © Mapbox",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockForwardResponse),
    });
  });

  describe("Constants", () => {
    it("should have correct BSU bounds", () => {
      expect(BSU_BOUNDS).toEqual([120.81, 14.855, 120.82, 14.862]);
    });

    it("should have correct BSU center", () => {
      expect(BSU_CENTER).toEqual({
        latitude: 14.858,
        longitude: 120.815,
      });
    });
  });

  describe("forwardGeocode", () => {
    it("should return search results for valid query", async () => {
      const result = await forwardGeocode("Valencia Hall");

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].text).toBe("Valencia Hall");
      expect(result.data[0].center).toEqual([120.815, 14.858]);
    });

    it("should call API with correct URL parameters", async () => {
      await forwardGeocode("Valencia Hall", {
        country: "PH",
        limit: 5,
        language: "en",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("mapbox.places/Valencia%20Hall.json"),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("country=PH"),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("limit=5"),
        expect.anything(),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("language=en"),
        expect.anything(),
      );
    });

    it("should include proximity parameter when provided", async () => {
      await forwardGeocode("Restaurant", {
        proximity: BSU_CENTER,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining(
          `proximity=${BSU_CENTER.longitude}%2C${BSU_CENTER.latitude}`,
        ),
        expect.anything(),
      );
    });

    it("should include bbox parameter when provided", async () => {
      await forwardGeocode("Restaurant", {
        bbox: BSU_BOUNDS,
      });

      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining("bbox="), expect.anything());
    });

    it("should filter by place types when provided", async () => {
      await forwardGeocode("Restaurant", {
        types: ["poi", "address"],
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("types=poi%2Caddress"),
        expect.anything(),
      );
    });

    it("should handle empty results", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            type: "FeatureCollection",
            features: [],
          }),
      });

      const result = await forwardGeocode("NonexistentPlace12345");

      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it("should handle API error response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: "Unauthorized",
      });

      const result = await forwardGeocode("Test");

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.data).toEqual([]);
    });

    it("should handle network errors", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await forwardGeocode("Test");

      expect(result.success).toBe(false);
      expect(result.error).toContain("Network error");
    });

    it("should handle missing access token", async () => {
      jest.resetModules();
      jest.doMock("expo-constants", () => ({
        expoConfig: {
          extra: {
            EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN: "pk.PLACEHOLDER",
          },
        },
      }));

      const { forwardGeocode: fg } = require("@/services/mapboxGeocoding");
      const result = await fg("Test");

      expect(result.success).toBe(false);
      expect(result.error).toContain("token");
    });
  });

  describe("reverseGeocode", () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockReverseResponse),
      });
    });

    it("should return address for valid coordinates", async () => {
      const result = await reverseGeocode({
        latitude: 14.858,
        longitude: 120.815,
      });

      expect(result.success).toBe(true);
      expect(result.address).toBe("Campus Road, Bulacan State University");
      expect(result.feature).not.toBeNull();
    });

    it("should call API with correct coordinates", async () => {
      await reverseGeocode({
        latitude: 14.858,
        longitude: 120.815,
      });

      // Mapbox API uses comma-separated coordinates (not URL-encoded)
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("120.815,14.858.json"),
        expect.anything(),
      );
    });

    it("should return null address when no results", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            type: "FeatureCollection",
            features: [],
          }),
      });

      const result = await reverseGeocode({
        latitude: 0,
        longitude: 0,
      });

      expect(result.success).toBe(true);
      expect(result.address).toBeNull();
      expect(result.feature).toBeNull();
    });

    it("should handle API errors", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: "Server Error",
      });

      const result = await reverseGeocode({
        latitude: 14.858,
        longitude: 120.815,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("should filter by types when provided", async () => {
      await reverseGeocode(
        { latitude: 14.858, longitude: 120.815 },
        { types: ["address", "poi"] },
      );

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("types=address%2Cpoi"),
        expect.anything(),
      );
    });
  });
});
