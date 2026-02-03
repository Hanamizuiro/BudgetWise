/**
 * Unit tests for async utilities
 * @module __tests__/utils/async.test
 */

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/constants/config", () => ({
  TIMING: {
    API_TIMEOUT: 10000,
  },
}));

import { isSessionValid, withTimeout } from "@/utils/async";

describe("Async Utilities", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  describe("withTimeout", () => {
    it("should resolve when promise completes before timeout", async () => {
      const promise = Promise.resolve("success");
      const result = await withTimeout(promise, 5000);
      expect(result).toBe("success");
    });

    it("should reject when promise takes longer than timeout", async () => {
      const slowPromise = new Promise((resolve) => {
        setTimeout(() => resolve("too late"), 10000);
      });

      const timeoutPromise = withTimeout(slowPromise, 1000, "Timed out");

      // Fast-forward time
      jest.advanceTimersByTime(1500);

      await expect(timeoutPromise).rejects.toThrow("Timed out");
    });

    it("should use custom error message on timeout", async () => {
      const slowPromise = new Promise((resolve) => {
        setTimeout(() => resolve("data"), 5000);
      });

      const timeoutPromise = withTimeout(
        slowPromise,
        1000,
        "Custom timeout error",
      );

      jest.advanceTimersByTime(1500);

      await expect(timeoutPromise).rejects.toThrow("Custom timeout error");
    });

    it("should pass through rejection from original promise", async () => {
      const failingPromise = Promise.reject(new Error("Original error"));

      await expect(withTimeout(failingPromise, 5000)).rejects.toThrow(
        "Original error",
      );
    });

    it("should clean up timeout on successful resolution", async () => {
      const clearTimeoutSpy = jest.spyOn(global, "clearTimeout");
      const promise = Promise.resolve("success");

      await withTimeout(promise, 5000);

      expect(clearTimeoutSpy).toHaveBeenCalled();
      clearTimeoutSpy.mockRestore();
    });

    it("should clean up timeout on rejection", async () => {
      const clearTimeoutSpy = jest.spyOn(global, "clearTimeout");
      const promise = Promise.reject(new Error("error"));

      await expect(withTimeout(promise, 5000)).rejects.toThrow();

      expect(clearTimeoutSpy).toHaveBeenCalled();
      clearTimeoutSpy.mockRestore();
    });

    it("should handle zero timeout", async () => {
      const promise = new Promise((resolve) => {
        setTimeout(() => resolve("data"), 100);
      });

      const timeoutPromise = withTimeout(promise, 0, "Immediate timeout");

      jest.advanceTimersByTime(1);

      await expect(timeoutPromise).rejects.toThrow("Immediate timeout");
    });
  });

  describe("isSessionValid", () => {
    beforeEach(() => {
      jest.useRealTimers();
    });

    it("should return true for future expiration timestamp", () => {
      const futureTimestamp = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now
      expect(isSessionValid(futureTimestamp)).toBe(true);
    });

    it("should return false for past expiration timestamp", () => {
      const pastTimestamp = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago
      expect(isSessionValid(pastTimestamp)).toBe(false);
    });

    it("should handle ISO date string", () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      expect(isSessionValid(futureDate)).toBe(true);

      const pastDate = new Date(Date.now() - 3600000).toISOString();
      expect(isSessionValid(pastDate)).toBe(false);
    });

    it("should return false for null input", () => {
      expect(isSessionValid(null)).toBe(false);
    });

    it("should return false for undefined input", () => {
      expect(isSessionValid(undefined)).toBe(false);
    });

    it("should return false for invalid date string", () => {
      expect(isSessionValid("invalid-date")).toBe(false);
    });

    it("should handle Unix timestamp in seconds", () => {
      const futureUnixSeconds = Math.floor(Date.now() / 1000) + 3600;
      expect(isSessionValid(futureUnixSeconds)).toBe(true);
    });

    it("should handle edge case of current time", () => {
      const currentTime = Math.floor(Date.now() / 1000);
      // Current time should be considered expired (not strictly greater)
      expect(isSessionValid(currentTime)).toBe(false);
    });
  });
});
