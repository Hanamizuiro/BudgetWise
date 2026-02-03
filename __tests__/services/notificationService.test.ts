/**
 * Unit tests for notification service
 * @module __tests__/services/notificationService.test
 */

import { Platform } from "react-native";

// Mock dependencies before imports
const mockFrom = jest.fn();

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock expo-device
jest.mock("expo-device", () => ({
  isDevice: true,
}));

// Mock expo-notifications (extends jest.setup.js)
const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockGetExpoPushTokenAsync = jest.fn();
const mockSetNotificationChannelAsync = jest.fn();

jest.mock("expo-notifications", () => ({
  getPermissionsAsync: () => mockGetPermissionsAsync(),
  requestPermissionsAsync: () => mockRequestPermissionsAsync(),
  getExpoPushTokenAsync: (...args: unknown[]) =>
    mockGetExpoPushTokenAsync(...args),
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: (...args: unknown[]) =>
    mockSetNotificationChannelAsync(...args),
  AndroidImportance: {
    DEFAULT: 3,
    HIGH: 4,
  },
}));

// Import after mocks
import {
    registerForPushNotifications,
    removePushToken,
    savePushToken,
} from "@/services/notificationService";

describe("Notification Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = "ios";

    mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockGetExpoPushTokenAsync.mockResolvedValue({
      data: "ExponentPushToken[test-token]",
    });
    mockSetNotificationChannelAsync.mockResolvedValue(undefined);
  });

  describe("registerForPushNotifications", () => {
    it("should return push token when permissions granted", async () => {
      const result = await registerForPushNotifications();

      expect(result).not.toBeNull();
      expect(result?.token).toBe("ExponentPushToken[test-token]");
      expect(result?.platform).toBe("ios");
    });

    it("should request permissions if not already granted", async () => {
      mockGetPermissionsAsync.mockResolvedValueOnce({ status: "undetermined" });
      mockRequestPermissionsAsync.mockResolvedValueOnce({ status: "granted" });

      const result = await registerForPushNotifications();

      expect(mockRequestPermissionsAsync).toHaveBeenCalled();
      expect(result).not.toBeNull();
    });

    it("should return null when permissions denied", async () => {
      mockGetPermissionsAsync.mockResolvedValueOnce({ status: "denied" });
      mockRequestPermissionsAsync.mockResolvedValueOnce({ status: "denied" });

      const result = await registerForPushNotifications();

      expect(result).toBeNull();
    });

    it("should configure Android notification channels on Android", async () => {
      (Platform as any).OS = "android";

      await registerForPushNotifications();

      expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
        "price-alerts",
        expect.objectContaining({
          name: "Price Alerts",
        }),
      );
      expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
        "general",
        expect.objectContaining({
          name: "General",
        }),
      );
    });

    it("should handle registration errors gracefully", async () => {
      mockGetExpoPushTokenAsync.mockRejectedValueOnce(
        new Error("E_REGISTRATION_FAILED"),
      );

      const result = await registerForPushNotifications();

      expect(result).toBeNull();
    });

    it("should return null on simulator/emulator", async () => {
      jest.resetModules();
      jest.doMock("expo-device", () => ({ isDevice: false }));

      // Re-import with new mock
      const {
        registerForPushNotifications: register,
      } = require("@/services/notificationService");
      const result = await register();

      expect(result).toBeNull();
    });
  });

  describe("savePushToken", () => {
    it("should save push token to database", async () => {
      const mockUpsert = jest.fn().mockResolvedValue({ error: null });
      mockFrom.mockReturnValueOnce({ upsert: mockUpsert });

      const result = await savePushToken("user-123", {
        token: "ExponentPushToken[test]",
        platform: "ios",
      });

      expect(result).toBe(true);
      expect(mockFrom).toHaveBeenCalledWith("user_push_tokens");
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "user-123",
          push_token: "ExponentPushToken[test]",
          platform: "ios",
        }),
        expect.objectContaining({
          onConflict: "user_id",
        }),
      );
    });

    it("should return false on database error", async () => {
      const mockUpsert = jest.fn().mockResolvedValue({
        error: { message: "Database error" },
      });
      mockFrom.mockReturnValueOnce({ upsert: mockUpsert });

      const result = await savePushToken("user-123", {
        token: "ExponentPushToken[test]",
        platform: "ios",
      });

      expect(result).toBe(false);
    });

    it("should handle unexpected errors", async () => {
      mockFrom.mockImplementationOnce(() => {
        throw new Error("Unexpected error");
      });

      const result = await savePushToken("user-123", {
        token: "ExponentPushToken[test]",
        platform: "ios",
      });

      expect(result).toBe(false);
    });
  });

  describe("removePushToken", () => {
    it("should remove push token from database", async () => {
      const mockDelete = jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ error: null }),
      });
      mockFrom.mockReturnValueOnce({ delete: mockDelete });

      await removePushToken("user-123");

      expect(mockFrom).toHaveBeenCalledWith("user_push_tokens");
      expect(mockDelete).toHaveBeenCalled();
    });

    it("should handle deletion errors gracefully", async () => {
      mockFrom.mockImplementationOnce(() => {
        throw new Error("Delete error");
      });

      // Should not throw
      await expect(removePushToken("user-123")).resolves.toBeUndefined();
    });
  });
});
