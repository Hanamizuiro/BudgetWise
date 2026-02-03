/**
 * Unit tests for MapFocusContext
 * @module __tests__/contexts/MapFocusContext.test
 */

import { useMapFocusStore } from "@/stores";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";

// Mock the stores module
jest.mock("@/stores", () => ({
  useMapFocusStore: jest.fn(),
}));

// Import after mocks
import { MapFocusProvider, useMapFocus } from "@/contexts/MapFocusContext";

describe("MapFocusContext", () => {
  const mockFocusOnSpot = jest.fn();
  const mockClearRequest = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useMapFocusStore as unknown as jest.Mock).mockReturnValue({
      request: null,
      focusOnSpot: mockFocusOnSpot,
      clearRequest: mockClearRequest,
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MapFocusProvider>{children}</MapFocusProvider>
  );

  describe("useMapFocus", () => {
    it("should throw error when used outside provider", () => {
      // Suppress console.error for this test
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();

      expect(() => {
        renderHook(() => useMapFocus());
      }).toThrow("useMapFocus must be used within a MapFocusProvider");

      consoleSpy.mockRestore();
    });

    it("should return context value when used within provider", () => {
      const { result } = renderHook(() => useMapFocus(), { wrapper });

      expect(result.current).toHaveProperty("request");
      expect(result.current).toHaveProperty("focusOnSpot");
      expect(result.current).toHaveProperty("clearRequest");
    });

    it("should return null request initially", () => {
      const { result } = renderHook(() => useMapFocus(), { wrapper });

      expect(result.current.request).toBeNull();
    });
  });

  describe("focusOnSpot", () => {
    it("should call store focusOnSpot", () => {
      const { result } = renderHook(() => useMapFocus(), { wrapper });

      const payload = {
        spotId: "spot-123",
        latitude: 14.858,
        longitude: 120.815,
      };

      act(() => {
        result.current.focusOnSpot(payload);
      });

      expect(mockFocusOnSpot).toHaveBeenCalledWith(payload);
    });

    it("should handle focus with all optional parameters", () => {
      const { result } = renderHook(() => useMapFocus(), { wrapper });

      const payload = {
        spotId: "spot-123",
        latitude: 14.858,
        longitude: 120.815,
        zoom: 15,
        animated: true,
      };

      act(() => {
        result.current.focusOnSpot(payload);
      });

      expect(mockFocusOnSpot).toHaveBeenCalledWith(payload);
    });
  });

  describe("clearRequest", () => {
    it("should call store clearRequest", () => {
      const { result } = renderHook(() => useMapFocus(), { wrapper });

      act(() => {
        result.current.clearRequest();
      });

      expect(mockClearRequest).toHaveBeenCalled();
    });
  });

  describe("request state", () => {
    it("should reflect store request state", () => {
      const mockRequest = {
        spotId: "spot-456",
        latitude: 14.86,
        longitude: 120.82,
        timestamp: Date.now(),
      };

      (useMapFocusStore as unknown as jest.Mock).mockReturnValue({
        request: mockRequest,
        focusOnSpot: mockFocusOnSpot,
        clearRequest: mockClearRequest,
      });

      const { result } = renderHook(() => useMapFocus(), { wrapper });

      expect(result.current.request).toEqual(mockRequest);
    });

    it("should update when store request changes", () => {
      let mockRequest: any = null;

      (useMapFocusStore as unknown as jest.Mock).mockImplementation(() => ({
        request: mockRequest,
        focusOnSpot: mockFocusOnSpot,
        clearRequest: mockClearRequest,
      }));

      const { result, rerender } = renderHook(() => useMapFocus(), { wrapper });

      expect(result.current.request).toBeNull();

      // Update mock
      mockRequest = {
        spotId: "spot-789",
        latitude: 14.865,
        longitude: 120.825,
        timestamp: Date.now(),
      };

      rerender({});

      expect(result.current.request).toEqual(mockRequest);
    });
  });
});
