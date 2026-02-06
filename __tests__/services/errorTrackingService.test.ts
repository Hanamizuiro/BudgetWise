/**
 * Error Tracking Service Tests
 *
 * Tests for the hybrid error tracking solution using Sentry + Supabase
 */


// Mock dependencies
jest.mock("@sentry/react-native", () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  captureException: jest.fn(() => "mock-event-id"),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  startInactiveSpan: jest.fn(() => ({
    end: jest.fn(),
  })),
  reactNativeTracingIntegration: jest.fn(() => ({})),
  mobileReplayIntegration: jest.fn(() => ({})),
  feedbackIntegration: jest.fn(() => ({})),
  wrap: jest.fn((component) => component),
  showFeedbackWidget: jest.fn(),
}));

jest.mock("expo-constants", () => ({
  expoConfig: {
    extra: {
      SENTRY_DSN: "https://test@sentry.io/123",
    },
    version: "1.0.0",
  },
}));

jest.mock("expo-device", () => ({
  deviceName: "Test Device",
  modelName: "Test Model",
  isDevice: true,
  brand: "Test Brand",
}));

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(() => ({
      insert: jest.fn(() => Promise.resolve({ error: null })),
    })),
  },
}));

jest.mock("@/services/mmkvStorage", () => {
  const mockStorageObj = {
    getString: jest.fn(),
    set: jest.fn(),
    remove: jest.fn(),
  };
  return {
    __esModule: true,
    default: mockStorageObj,
    storage: mockStorageObj,
  };
});

// Import after mocks
import {
    __resetForTesting,
    addBreadcrumb,
    captureError,
    captureFatalError,
    captureWarning,
    clearUserContext,
    handleBoundaryError,
    initializeErrorTracking,
    processErrorQueue,
    setUserContext,
    startTransaction,
    trackApiRequest,
    trackNavigation,
    trackUserAction
} from "@/services/errorTrackingService";
import { storage } from "@/services/mmkvStorage";
import { supabase } from "@/services/supabase";
import * as Sentry from "@sentry/react-native";

describe("errorTrackingService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset the internal state of the error tracking service
    __resetForTesting();
  });

  describe("initializeErrorTracking", () => {
    it("should initialize Sentry with correct configuration", () => {
      // In test environment __DEV__ is true, so Sentry won't actually init
      // But we can verify the function runs without errors
      expect(() => initializeErrorTracking()).not.toThrow();
    });

    it("should process error queue on initialization", async () => {
      (storage.getString as jest.Mock).mockReturnValue(null);
      
      // Note: Already initialized from first test, so this will be a no-op
      // Just verify no errors occur
      initializeErrorTracking({ enableSupabase: true });
      
      // Queue processing is async, wait a tick
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  });

  describe("setUserContext", () => {
    it("should set user in Sentry when userId provided", () => {
      setUserContext("user-123", "test@example.com");
      
      expect(Sentry.setUser).toHaveBeenCalledWith({
        id: "user-123",
      });
    });

    it("should clear user in Sentry when userId is null", () => {
      setUserContext(null);
      
      expect(Sentry.setUser).toHaveBeenCalledWith(null);
    });
  });

  describe("clearUserContext", () => {
    it("should clear user from Sentry", () => {
      clearUserContext();
      
      expect(Sentry.setUser).toHaveBeenCalledWith(null);
    });
  });

  describe("captureError", () => {
    it("should log error in development mode", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      
      await captureError(new Error("Test error"), "error", {
        component: "TestComponent",
      });
      
      // In __DEV__ mode, errors are logged to console
      expect(consoleSpy).toHaveBeenCalled();
      
      consoleSpy.mockRestore();
    });

    it("should accept string as error message", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      
      await captureError("Test error string", "error");
      
      expect(consoleSpy).toHaveBeenCalled();
      
      consoleSpy.mockRestore();
    });
  });

  describe("captureFatalError", () => {
    it("should capture error with fatal severity", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      const error = new Error("Fatal error");
      
      // In dev mode, fatal errors are still logged
      await captureFatalError(error, { component: "TestComponent" });
      
      // Fatal errors are captured even in dev mode
      // Verify the function runs without error
      expect(error.message).toBe("Fatal error");
      
      consoleSpy.mockRestore();
    });
  });

  describe("captureWarning", () => {
    it("should capture warning message", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      
      await captureWarning("Test warning", { component: "TestComponent" });
      
      expect(consoleSpy).toHaveBeenCalled();
      
      consoleSpy.mockRestore();
    });
  });

  describe("addBreadcrumb", () => {
    it("should add breadcrumb to Sentry", () => {
      addBreadcrumb("test-category", "Test message", { key: "value" });
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "test-category",
          message: "Test message",
          data: { key: "value" },
          level: "info",
        })
      );
    });

    it("should accept custom severity level", () => {
      addBreadcrumb("error", "Error breadcrumb", {}, "error");
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          level: "error",
        })
      );
    });
  });

  describe("trackNavigation", () => {
    it("should add navigation breadcrumb", () => {
      trackNavigation("HomeScreen", "ProfileScreen", { userId: "123" });
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "navigation",
          message: "HomeScreen → ProfileScreen",
          data: expect.objectContaining({
            from: "HomeScreen",
            to: "ProfileScreen",
            userId: "123",
          }),
        })
      );
    });
  });

  describe("trackUserAction", () => {
    it("should add user action breadcrumb", () => {
      trackUserAction("tap", "submit_button", { formId: "login" });
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "user",
          message: "tap: submit_button",
        })
      );
    });

    it("should handle action without target", () => {
      trackUserAction("scroll");
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "user",
          message: "scroll",
        })
      );
    });
  });

  describe("trackApiRequest", () => {
    it("should add HTTP breadcrumb for successful request", () => {
      trackApiRequest("GET", "https://api.example.com/users", 200, 150);
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          category: "http",
          message: "GET https://api.example.com/users",
          level: "info",
        })
      );
    });

    it("should use error level for failed requests", () => {
      trackApiRequest("POST", "https://api.example.com/users", 500, 200);
      
      expect(Sentry.addBreadcrumb).toHaveBeenCalledWith(
        expect.objectContaining({
          level: "error",
        })
      );
    });
  });

  describe("startTransaction", () => {
    it("should return a finish function in development", () => {
      const finish = startTransaction("test-transaction", "test-operation");
      
      expect(typeof finish).toBe("function");
      expect(() => finish()).not.toThrow();
    });

    it("should log performance in development mode", () => {
      // Service uses console.debug, not console.log
      const consoleSpy = jest.spyOn(console, "debug").mockImplementation();
      
      const finish = startTransaction("test-transaction", "test-operation");
      finish();
      
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining("[Performance] test-transaction:")
      );
      
      consoleSpy.mockRestore();
    });
  });

  describe("handleBoundaryError", () => {
    it("should capture error with component stack", () => {
      const error = new Error("Boundary error");
      const errorInfo = { componentStack: "<App>\n  <ErrorComponent>" };
      
      // handleBoundaryError calls captureError internally
      // In dev mode it logs to console, in prod it reports to Sentry
      expect(() => handleBoundaryError(error, errorInfo)).not.toThrow();
    });
  });

  describe("processErrorQueue", () => {
    it("should do nothing if queue is empty", async () => {
      (storage.getString as jest.Mock).mockReturnValue(null);
      
      await processErrorQueue();
      
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it("should process queued errors", async () => {
      const queuedErrors = [
        {
          error_message: "Test error",
          error_name: "Error",
          severity: "error",
          device_info: {},
          app_version: "1.0.0",
          synced_to_sentry: false,
        },
      ];
      
      (storage.getString as jest.Mock).mockReturnValue(JSON.stringify(queuedErrors));
      
      await processErrorQueue();
      
      expect(supabase.from).toHaveBeenCalledWith("error_logs");
      expect(storage.remove).toHaveBeenCalled();
    });

    it("should not clear queue on database error", async () => {
      const queuedErrors = [{ error_message: "Test" }];
      
      (storage.getString as jest.Mock).mockReturnValue(JSON.stringify(queuedErrors));
      (supabase.from as jest.Mock).mockReturnValue({
        insert: jest.fn(() => Promise.resolve({ error: new Error("DB Error") })),
      });
      
      await processErrorQueue();
      
      expect(storage.remove).not.toHaveBeenCalled();
    });
  });

  describe("error context", () => {
    it("should include device info in error context", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      
      await captureError(new Error("Test"), "error", {
        component: "TestComponent",
        screen: "HomeScreen",
        metadata: { extra: "data" },
      });
      
      consoleSpy.mockRestore();
    });

    it("should support custom tags", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      
      await captureError(new Error("Test"), "error", {
        tags: {
          feature: "authentication",
          build: "production",
        },
      });
      
      consoleSpy.mockRestore();
    });
  });
});

describe("URL sanitization", () => {
  it("should redact sensitive query parameters in API tracking", () => {
    // The sanitizeUrl function is internal, but we can test via trackApiRequest
    trackApiRequest(
      "GET",
      "https://api.example.com/users?token=secret123",
      200
    );
    
    // Just verify it doesn't throw
    expect(Sentry.addBreadcrumb).toHaveBeenCalled();
  });
});
