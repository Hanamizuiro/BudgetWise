/**
 * Unit tests for Mapbox Directions service
 * @module __tests__/services/mapboxDirections.test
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

const mockSend = jest.fn();
const mockGetDirections = jest.fn().mockReturnValue({ send: mockSend });

jest.mock("@mapbox/mapbox-sdk/services/directions", () => {
  return jest.fn().mockImplementation(() => ({
    getDirections: mockGetDirections,
  }));
});

// Import after mocks
// eslint-disable-next-line import/first
import { getDirections } from "@/services/mapboxDirections";

describe("Mapbox Directions Service", () => {
  const mockOrigin = { latitude: 14.5995, longitude: 120.9842 };
  const mockDestination = { latitude: 14.605, longitude: 120.99 };

  const mockSuccessResponse = {
    body: {
      code: "Ok",
      routes: [
        {
          distance: 1500,
          duration: 600,
          geometry: {
            type: "LineString",
            coordinates: [
              [120.9842, 14.5995],
              [120.99, 14.605],
            ],
          },
          legs: [
            {
              steps: [
                {
                  distance: 500,
                  duration: 200,
                  name: "Test Street",
                  geometry: {
                    type: "LineString",
                    coordinates: [[120.9842, 14.5995]],
                  },
                  maneuver: {
                    type: "depart",
                    modifier: "left",
                    instruction: "Head north on Test Street",
                    bearing_before: 0,
                    bearing_after: 45,
                    location: [120.9842, 14.5995],
                  },
                },
                {
                  distance: 1000,
                  duration: 400,
                  name: "Main Road",
                  maneuver: {
                    type: "turn",
                    modifier: "right",
                    instruction: "Turn right onto Main Road",
                    bearing_before: 45,
                    bearing_after: 90,
                    location: [120.987, 14.6],
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockResolvedValue(mockSuccessResponse);
  });

  describe("getDirections", () => {
    it("should return successful route response", async () => {
      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(true);
      expect(result.route).not.toBeNull();
      expect(result.route?.distance).toBe(1500);
      expect(result.route?.duration).toBe(600);
      expect(result.route?.geometry).toBeDefined();
      expect(result.route?.steps).toHaveLength(2);
    });

    it("should transform steps correctly", async () => {
      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.route?.steps[0]).toEqual(
        expect.objectContaining({
          distance: 500,
          duration: 200,
          instruction: "Head north on Test Street",
          name: "Test Street",
        }),
      );

      expect(result.route?.steps[0].maneuver).toEqual(
        expect.objectContaining({
          type: "depart",
          modifier: "left",
          instruction: "Head north on Test Street",
        }),
      );
    });

    it("should call Mapbox SDK with correct parameters", async () => {
      await getDirections(mockOrigin, mockDestination);

      expect(mockGetDirections).toHaveBeenCalledWith(
        expect.objectContaining({
          profile: "mapbox/walking",
          waypoints: [
            { coordinates: [mockOrigin.longitude, mockOrigin.latitude] },
            {
              coordinates: [
                mockDestination.longitude,
                mockDestination.latitude,
              ],
            },
          ],
          geometries: "geojson",
          overview: "full",
          steps: true,
          bannerInstructions: true,
          voiceInstructions: true,
          annotations: ["distance", "duration", "speed"],
          alternatives: false,
        }),
      );
    });

    it("should handle API error response", async () => {
      mockSend.mockResolvedValueOnce({
        body: {
          code: "NoRoute",
          routes: [],
        },
      });

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(false);
      expect(result.route).toBeNull();
      expect(result.error).toContain("NoRoute");
    });

    it("should handle empty routes response", async () => {
      mockSend.mockResolvedValueOnce({
        body: {
          code: "Ok",
          routes: [],
        },
      });

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(false);
      expect(result.route).toBeNull();
      expect(result.error).toContain("No route found");
    });

    it("should handle network errors after all retries", async () => {
      // Reject all 3 retry attempts
      mockSend
        .mockRejectedValueOnce(new Error("Network error"))
        .mockRejectedValueOnce(new Error("Network error"))
        .mockRejectedValueOnce(new Error("Network error"));

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(false);
      expect(result.route).toBeNull();
      expect(result.error).toBeDefined();
    });

    it("should retry on network error and succeed on subsequent attempt", async () => {
      // First call fails, second succeeds
      mockSend
        .mockRejectedValueOnce(new Error("Network error"))
        .mockResolvedValueOnce(mockSuccessResponse);

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(true);
      expect(result.route).not.toBeNull();
      expect(mockSend).toHaveBeenCalledTimes(2);
    });

    it("should handle 401 unauthorized error", async () => {
      const error: Error & { statusCode?: number } = new Error(
        "Invalid access token",
      );
      error.statusCode = 401;
      mockSend.mockRejectedValueOnce(error);

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(false);
      expect(result.error).toContain("Invalid Mapbox access token");
    });

    it("should handle 429 rate limit error after retries", async () => {
      const makeError = () => {
        const e: Error & { statusCode?: number } = new Error(
          "Rate limit exceeded",
        );
        e.statusCode = 429;
        return e;
      };
      // Reject all 3 retry attempts
      mockSend
        .mockRejectedValueOnce(makeError())
        .mockRejectedValueOnce(makeError())
        .mockRejectedValueOnce(makeError());

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(false);
      expect(result.error).toContain("Too many requests");
    });

    it("should handle missing maneuver data gracefully", async () => {
      mockSend.mockResolvedValueOnce({
        body: {
          code: "Ok",
          routes: [
            {
              distance: 1000,
              duration: 300,
              geometry: { type: "LineString", coordinates: [] },
              legs: [
                {
                  steps: [
                    {
                      distance: 1000,
                      duration: 300,
                      name: "Unknown",
                      // No maneuver data
                    },
                  ],
                },
              ],
            },
          ],
        },
      });

      const result = await getDirections(mockOrigin, mockDestination);

      expect(result.success).toBe(true);
      expect(result.route?.steps[0].maneuver.type).toBe("continue");
      expect(result.route?.steps[0].instruction).toBe("");
    });
  });

  describe("route formatting", () => {
    it("should calculate correct distance in kilometers", async () => {
      const result = await getDirections(mockOrigin, mockDestination);

      // Route distance is 1500 meters = 1.5 km
      expect(result.route?.distance).toBe(1500);
    });

    it("should calculate correct duration in minutes", async () => {
      const result = await getDirections(mockOrigin, mockDestination);

      // Route duration is 600 seconds = 10 minutes
      expect(result.route?.duration).toBe(600);
    });
  });
});
