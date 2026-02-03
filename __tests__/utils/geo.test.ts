/**
 * Unit tests for geo utilities
 * @module __tests__/utils/geo.test
 */

import {
    calculateBearing,
    calculateDistance,
    formatDistance,
    isWithinBounds,
} from "@/utils/geo";

describe("Geo Utilities", () => {
  // BSU Campus coordinates (Manila, Philippines)
  const bsuCenter = { lat: 14.858, lon: 120.815 };
  // Location about 1km away
  const nearbyLocation = { lat: 14.867, lon: 120.815 };
  // Location about 10km away
  const farLocation = { lat: 14.958, lon: 120.815 };

  describe("calculateDistance", () => {
    it("should calculate distance between two points correctly", () => {
      // Distance between BSU center and nearby location (~1km)
      const distance = calculateDistance(
        bsuCenter.lat,
        bsuCenter.lon,
        nearbyLocation.lat,
        nearbyLocation.lon,
      );

      // Should be approximately 1km (1000m) - allow 10% margin
      expect(distance).toBeGreaterThan(900);
      expect(distance).toBeLessThan(1100);
    });

    it("should return 0 for same point", () => {
      const distance = calculateDistance(
        bsuCenter.lat,
        bsuCenter.lon,
        bsuCenter.lat,
        bsuCenter.lon,
      );

      expect(distance).toBe(0);
    });

    it("should calculate longer distances correctly", () => {
      // Distance to far location (~11km)
      const distance = calculateDistance(
        bsuCenter.lat,
        bsuCenter.lon,
        farLocation.lat,
        farLocation.lon,
      );

      // Should be approximately 11km (11000m) - allow 10% margin
      expect(distance).toBeGreaterThan(10000);
      expect(distance).toBeLessThan(12000);
    });

    it("should handle negative coordinates (Western hemisphere)", () => {
      const newYork = { lat: 40.7128, lon: -74.006 };
      const losAngeles = { lat: 34.0522, lon: -118.2437 };

      const distance = calculateDistance(
        newYork.lat,
        newYork.lon,
        losAngeles.lat,
        losAngeles.lon,
      );

      // NYC to LA is about 3,940 km
      expect(distance).toBeGreaterThan(3800000);
      expect(distance).toBeLessThan(4100000);
    });

    it("should handle crossing equator", () => {
      const northPoint = { lat: 1.0, lon: 100.0 };
      const southPoint = { lat: -1.0, lon: 100.0 };

      const distance = calculateDistance(
        northPoint.lat,
        northPoint.lon,
        southPoint.lat,
        southPoint.lon,
      );

      // 2 degrees latitude ≈ 222km
      expect(distance).toBeGreaterThan(200000);
      expect(distance).toBeLessThan(250000);
    });
  });

  describe("formatDistance", () => {
    it("should format meters for short distances", () => {
      expect(formatDistance(500)).toBe("500 m");
      expect(formatDistance(999)).toBe("999 m");
    });

    it("should format kilometers for longer distances", () => {
      expect(formatDistance(1000)).toBe("1.0 km");
      expect(formatDistance(1500)).toBe("1.5 km");
      expect(formatDistance(10000)).toBe("10.0 km");
    });

    it("should round meters to nearest whole number", () => {
      expect(formatDistance(123.456)).toBe("123 m");
      expect(formatDistance(999.9)).toBe("1000 m");
    });

    it("should show one decimal place for kilometers", () => {
      expect(formatDistance(1234)).toBe("1.2 km");
      expect(formatDistance(2567)).toBe("2.6 km");
    });

    it("should handle 0 distance", () => {
      expect(formatDistance(0)).toBe("0 m");
    });
  });

  describe("calculateBearing", () => {
    it("should calculate bearing for due north", () => {
      const bearing = calculateBearing(
        14.858,
        120.815,
        14.868,
        120.815, // Same longitude, higher latitude = north
      );

      expect(bearing).toBeCloseTo(0, 0);
    });

    it("should calculate bearing for due east", () => {
      const bearing = calculateBearing(
        14.858,
        120.815,
        14.858,
        120.825, // Same latitude, higher longitude = east
      );

      expect(bearing).toBeCloseTo(90, 0);
    });

    it("should calculate bearing for due south", () => {
      const bearing = calculateBearing(
        14.858,
        120.815,
        14.848,
        120.815, // Same longitude, lower latitude = south
      );

      expect(bearing).toBeCloseTo(180, 0);
    });

    it("should calculate bearing for due west", () => {
      const bearing = calculateBearing(
        14.858,
        120.815,
        14.858,
        120.805, // Same latitude, lower longitude = west
      );

      expect(bearing).toBeCloseTo(270, 0);
    });

    it("should return bearing in range 0-360", () => {
      const bearing = calculateBearing(
        14.858,
        120.815,
        14.85,
        120.8, // Southwest
      );

      expect(bearing).toBeGreaterThanOrEqual(0);
      expect(bearing).toBeLessThan(360);
      // Southwest should be around 200-250 degrees
      expect(bearing).toBeGreaterThan(180);
      expect(bearing).toBeLessThan(270);
    });
  });

  describe("isWithinBounds", () => {
    const bounds = {
      north: 14.862,
      south: 14.855,
      east: 120.82,
      west: 120.81,
    };

    it("should return true for point inside bounds", () => {
      const result = isWithinBounds(14.858, 120.815, bounds);
      expect(result).toBe(true);
    });

    it("should return true for point on boundary", () => {
      // On north boundary
      expect(isWithinBounds(14.862, 120.815, bounds)).toBe(true);
      // On south boundary
      expect(isWithinBounds(14.855, 120.815, bounds)).toBe(true);
      // On east boundary
      expect(isWithinBounds(14.858, 120.82, bounds)).toBe(true);
      // On west boundary
      expect(isWithinBounds(14.858, 120.81, bounds)).toBe(true);
    });

    it("should return false for point north of bounds", () => {
      const result = isWithinBounds(14.87, 120.815, bounds);
      expect(result).toBe(false);
    });

    it("should return false for point south of bounds", () => {
      const result = isWithinBounds(14.85, 120.815, bounds);
      expect(result).toBe(false);
    });

    it("should return false for point east of bounds", () => {
      const result = isWithinBounds(14.858, 120.83, bounds);
      expect(result).toBe(false);
    });

    it("should return false for point west of bounds", () => {
      const result = isWithinBounds(14.858, 120.8, bounds);
      expect(result).toBe(false);
    });

    it("should return true for corner point", () => {
      // Northeast corner
      expect(isWithinBounds(14.862, 120.82, bounds)).toBe(true);
      // Southwest corner
      expect(isWithinBounds(14.855, 120.81, bounds)).toBe(true);
    });
  });
});
