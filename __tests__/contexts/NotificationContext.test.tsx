/**
 * Unit tests for NotificationContext
 * @module __tests__/contexts/NotificationContext.test
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";

// Mock the notification service
jest.mock("@/services/notificationService", () => ({
  addNotificationReceivedListener: jest.fn(),
  addNotificationResponseListener: jest.fn(),
  addPushTokenListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
  clearBadgeCount: jest.fn(),
  getLastNotificationResponse: jest.fn().mockResolvedValue(null),
  getUnreadNotificationCount: jest.fn().mockResolvedValue(0),
  getUserNotifications: jest.fn().mockResolvedValue([]),
  getUserNotificationsSince: jest.fn().mockResolvedValue([]),
  playInAppNotificationCue: jest.fn(),
  refreshPushTokenIfNeeded: jest.fn().mockResolvedValue(null),
  registerForPushNotifications: jest.fn().mockResolvedValue(null),
  savePushToken: jest.fn().mockResolvedValue(true),
  setBadgeCount: jest.fn(),
  triggerUnsentPushDelivery: jest.fn().mockResolvedValue(0),
}));

// Mock logger
jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock expo-router
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
}));

// Mock AuthContext
const mockUser = { id: "user-123", email: "test@example.com" };
const mockSession = { access_token: "token-123" };
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: jest.fn(() => ({
    user: mockUser,
    session: mockSession,
  })),
}));

// Import after mocks
import { useAuth } from "@/contexts/AuthContext";
import {
  NotificationProvider,
  useNotifications,
} from "@/contexts/NotificationContext";
import * as notificationService from "@/services/notificationService";

describe("NotificationContext", () => {
  const mockRemove = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (
      notificationService.addNotificationReceivedListener as jest.Mock
    ).mockReturnValue({
      remove: mockRemove,
    });
    (
      notificationService.addNotificationResponseListener as jest.Mock
    ).mockReturnValue({
      remove: mockRemove,
    });
    (
      notificationService.getLastNotificationResponse as jest.Mock
    ).mockResolvedValue(null);
    (
      notificationService.getUnreadNotificationCount as jest.Mock
    ).mockResolvedValue(0);
    (notificationService.getUserNotifications as jest.Mock).mockResolvedValue(
      [],
    );
    (
      notificationService.registerForPushNotifications as jest.Mock
    ).mockResolvedValue(null);
    (
      notificationService.refreshPushTokenIfNeeded as jest.Mock
    ).mockResolvedValue(null);
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <NotificationProvider>{children}</NotificationProvider>
  );

  describe("useNotifications", () => {
    it("should throw error when used outside provider", () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();

      expect(() => {
        renderHook(() => useNotifications());
      }).toThrow("useNotifications must be used within a NotificationProvider");

      consoleSpy.mockRestore();
    });

    it("should return context value when used within provider", () => {
      const { result } = renderHook(() => useNotifications(), { wrapper });

      expect(result.current).toHaveProperty("unreadCount");
      expect(result.current).toHaveProperty("refreshUnreadCount");
      expect(result.current).toHaveProperty("notificationsEnabled");
      expect(result.current).toHaveProperty("pushSupported");
    });
  });

  describe("unreadCount", () => {
    it("should start with 0", () => {
      const { result } = renderHook(() => useNotifications(), { wrapper });
      expect(result.current.unreadCount).toBe(0);
    });

    it("should update when refreshUnreadCount is called", async () => {
      const mockNotifications = Array.from({ length: 5 }, (_, i) => ({
        id: `notif-${i}`,
        userId: mockUser.id,
        restaurantId: "r1",
        restaurantName: "Test",
        notificationType: "price_change",
        isRead: false,
        readAt: null,
        pushSent: true,
        pushSentAt: null,
        priority: "normal",
        createdAt: new Date().toISOString(),
      }));
      (notificationService.getUserNotifications as jest.Mock).mockResolvedValue(
        mockNotifications,
      );

      const { result } = renderHook(() => useNotifications(), { wrapper });

      await act(async () => {
        await result.current.refreshUnreadCount();
      });

      expect(result.current.unreadCount).toBe(5);
      expect(notificationService.setBadgeCount).toHaveBeenCalledWith(5);
    });
  });

  describe("refreshUnreadCount", () => {
    it("should fetch unread count from service", async () => {
      const mockNotifications = Array.from({ length: 3 }, (_, i) => ({
        id: `notif-${i}`,
        userId: mockUser.id,
        restaurantId: "r1",
        restaurantName: "Test",
        notificationType: "price_change",
        isRead: false,
        readAt: null,
        pushSent: true,
        pushSentAt: null,
        priority: "normal",
        createdAt: new Date().toISOString(),
      }));
      (notificationService.getUserNotifications as jest.Mock).mockResolvedValue(
        mockNotifications,
      );

      const { result } = renderHook(() => useNotifications(), { wrapper });

      await act(async () => {
        await result.current.refreshUnreadCount();
      });

      expect(notificationService.getUserNotifications).toHaveBeenCalledWith(
        mockUser.id,
      );
    });

    it("should not fetch when user is null", async () => {
      (useAuth as jest.Mock).mockReturnValue({
        user: null,
        session: null,
      });

      const { result } = renderHook(() => useNotifications(), { wrapper });

      await act(async () => {
        await result.current.refreshUnreadCount();
      });

      // Should not be called because user is null
      expect(notificationService.getUserNotifications).not.toHaveBeenCalled();

      // Reset mock
      (useAuth as jest.Mock).mockReturnValue({
        user: mockUser,
        session: mockSession,
      });
    });

    it("should handle errors gracefully", async () => {
      (notificationService.getUserNotifications as jest.Mock).mockRejectedValue(
        new Error("Network error"),
      );

      const { result } = renderHook(() => useNotifications(), { wrapper });

      // Should not throw
      await act(async () => {
        await result.current.refreshUnreadCount();
      });

      // Count should remain 0
      expect(result.current.unreadCount).toBe(0);
    });
  });

  describe("push notification setup", () => {
    it("should enable notifications when push token is received", async () => {
      (
        notificationService.registerForPushNotifications as jest.Mock
      ).mockResolvedValue("ExpoPushToken[xxx]");

      const { result } = renderHook(() => useNotifications(), { wrapper });

      await waitFor(() => {
        expect(result.current.pushSupported).toBe(true);
        expect(result.current.notificationsEnabled).toBe(true);
      });
    });

    it("should save push token to database", async () => {
      (
        notificationService.registerForPushNotifications as jest.Mock
      ).mockResolvedValue("ExpoPushToken[xxx]");
      (notificationService.savePushToken as jest.Mock).mockResolvedValue(true);

      renderHook(() => useNotifications(), { wrapper });

      await waitFor(() => {
        expect(notificationService.savePushToken).toHaveBeenCalledWith(
          mockUser.id,
          "ExpoPushToken[xxx]",
        );
      });
    });

    it("should handle push not supported", async () => {
      (
        notificationService.registerForPushNotifications as jest.Mock
      ).mockResolvedValue(null);

      const { result } = renderHook(() => useNotifications(), { wrapper });

      await waitFor(() => {
        expect(result.current.pushSupported).toBe(false);
      });
    });
  });

  describe("notification listeners", () => {
    it("should setup notification received listener", () => {
      renderHook(() => useNotifications(), { wrapper });

      expect(
        notificationService.addNotificationReceivedListener,
      ).toHaveBeenCalled();
    });

    it("should setup notification response listener", () => {
      renderHook(() => useNotifications(), { wrapper });

      expect(
        notificationService.addNotificationResponseListener,
      ).toHaveBeenCalled();
    });

    it("should remove listeners on unmount", () => {
      const { unmount } = renderHook(() => useNotifications(), { wrapper });

      unmount();

      expect(mockRemove).toHaveBeenCalledTimes(2); // Both listeners removed
    });

    it("should check for last notification response on mount", () => {
      renderHook(() => useNotifications(), { wrapper });

      expect(
        notificationService.getLastNotificationResponse,
      ).toHaveBeenCalled();
    });
  });

  describe("user logout", () => {
    it("should clear badge count when user logs out", async () => {
      // Start with user
      const { rerender } = renderHook(() => useNotifications(), { wrapper });

      // Simulate logout
      (useAuth as jest.Mock).mockReturnValue({
        user: null,
        session: null,
      });

      // Rerender with new wrapper to trigger effects
      const loggedOutWrapper = ({
        children,
      }: {
        children: React.ReactNode;
      }) => <NotificationProvider>{children}</NotificationProvider>;

      renderHook(() => useNotifications(), { wrapper: loggedOutWrapper });

      await waitFor(() => {
        expect(notificationService.clearBadgeCount).toHaveBeenCalled();
      });

      // Reset mock
      (useAuth as jest.Mock).mockReturnValue({
        user: mockUser,
        session: mockSession,
      });
    });
  });
});
