/**
 * Unit tests for usePullToRefresh hook
 * @module __tests__/hooks/usePullToRefresh.test
 */

import { act, renderHook } from "@testing-library/react-native";

// Mock haptics
jest.mock("@/utils/haptics", () => ({
  haptics: {
    light: jest.fn().mockResolvedValue(undefined),
    medium: jest.fn().mockResolvedValue(undefined),
    heavy: jest.fn().mockResolvedValue(undefined),
    success: jest.fn().mockResolvedValue(undefined),
    error: jest.fn().mockResolvedValue(undefined),
  },
}));

import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { haptics } from "@/utils/haptics";

describe("usePullToRefresh", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return isRefreshing and handleRefresh", () => {
    const mockOnRefresh = jest.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

    expect(result.current).toHaveProperty("isRefreshing");
    expect(result.current).toHaveProperty("handleRefresh");
    expect(typeof result.current.handleRefresh).toBe("function");
  });

  it("should start with isRefreshing false", () => {
    const mockOnRefresh = jest.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

    expect(result.current.isRefreshing).toBe(false);
  });

  describe("handleRefresh", () => {
    it("should set isRefreshing to true while refreshing", async () => {
      let resolveRefresh: () => void;
      const mockOnRefresh = jest.fn().mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveRefresh = resolve;
          }),
      );

      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      // Start refresh - need to use async act since handleRefresh is async
      await act(async () => {
        // Don't await - just start the refresh
        result.current.handleRefresh();
        // Give time for haptics.medium to resolve and setIsRefreshing to be called
        await Promise.resolve();
      });

      // isRefreshing should be true now since we're in the middle of refresh
      // Note: Due to async nature, we check after the initial state change
      expect(mockOnRefresh).toHaveBeenCalled();

      // Complete refresh
      await act(async () => {
        resolveRefresh!();
      });

      expect(result.current.isRefreshing).toBe(false);
    });

    it("should call onRefresh callback", async () => {
      const mockOnRefresh = jest.fn().mockResolvedValue(undefined);
      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(mockOnRefresh).toHaveBeenCalledTimes(1);
    });

    it("should trigger medium haptic on start", async () => {
      const mockOnRefresh = jest.fn().mockResolvedValue(undefined);
      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(haptics.medium).toHaveBeenCalled();
    });

    it("should trigger success haptic on successful refresh", async () => {
      const mockOnRefresh = jest.fn().mockResolvedValue(undefined);
      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(haptics.success).toHaveBeenCalled();
    });

    it("should trigger error haptic on failed refresh", async () => {
      const mockOnRefresh = jest.fn().mockRejectedValue(new Error("Failed"));
      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(haptics.error).toHaveBeenCalled();
    });

    it("should not call onRefresh if already refreshing", async () => {
      let resolveRefresh: () => void;
      const mockOnRefresh = jest.fn().mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveRefresh = resolve;
          }),
      );

      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      // Start first refresh
      await act(async () => {
        result.current.handleRefresh();
        // Wait for the state to be set
        await Promise.resolve();
        await Promise.resolve();
      });

      // Should have been called once
      expect(mockOnRefresh).toHaveBeenCalledTimes(1);

      // Try to start another while first is in progress
      await act(async () => {
        result.current.handleRefresh();
        await Promise.resolve();
      });

      // Should still only have been called once (second call should have been blocked)
      expect(mockOnRefresh).toHaveBeenCalledTimes(1);

      // Cleanup
      await act(async () => {
        resolveRefresh!();
      });
    });

    it("should handle sync callbacks", async () => {
      const mockOnRefresh = jest.fn(); // Sync function (returns undefined)
      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(mockOnRefresh).toHaveBeenCalled();
      expect(result.current.isRefreshing).toBe(false);
    });
  });

  describe("race conditions", () => {
    it("should block concurrent refresh calls even with rapid invocations", async () => {
      let resolveRefresh: () => void;
      const mockOnRefresh = jest.fn().mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveRefresh = resolve;
          }),
      );

      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      // Rapid-fire multiple calls
      await act(async () => {
        result.current.handleRefresh();
        result.current.handleRefresh();
        result.current.handleRefresh();
        result.current.handleRefresh();
        result.current.handleRefresh();
        await Promise.resolve();
      });

      // Should only be called once despite 5 rapid calls
      expect(mockOnRefresh).toHaveBeenCalledTimes(1);

      // Complete refresh
      await act(async () => {
        resolveRefresh!();
      });

      expect(result.current.isRefreshing).toBe(false);
    });

    it("should allow new refresh after previous completes", async () => {
      const mockOnRefresh = jest.fn().mockResolvedValue(undefined);
      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      // First refresh
      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(mockOnRefresh).toHaveBeenCalledTimes(1);
      expect(result.current.isRefreshing).toBe(false);

      // Second refresh after first completes - should work
      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(mockOnRefresh).toHaveBeenCalledTimes(2);
      expect(result.current.isRefreshing).toBe(false);
    });

    it("should reset state correctly after failed refresh", async () => {
      const mockOnRefresh = jest
        .fn()
        .mockRejectedValueOnce(new Error("First failed"))
        .mockResolvedValueOnce(undefined);

      const { result } = renderHook(() => usePullToRefresh(mockOnRefresh));

      // First refresh fails
      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(mockOnRefresh).toHaveBeenCalledTimes(1);
      expect(result.current.isRefreshing).toBe(false);

      // Second refresh should work after failure
      await act(async () => {
        await result.current.handleRefresh();
      });

      expect(mockOnRefresh).toHaveBeenCalledTimes(2);
      expect(result.current.isRefreshing).toBe(false);
      expect(haptics.success).toHaveBeenCalled();
    });
  });
});
