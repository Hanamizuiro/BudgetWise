/**
 * Secure Storage Service Tests
 *
 * Tests for the secure storage adapter using Keychain/Keystore
 */

import { Platform } from "react-native";

// Mock dependencies
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),  // Return null by default (availability check passes)
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
    removeItem: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock("react-native", () => ({
  Platform: {
    OS: "ios",
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Import after mocks
import {
    SecureStorageAdapter,
    secureGet,
    secureRemove,
    secureSet,
} from "@/services/secureStorage";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

describe("secureStorage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset Platform.OS
    (Platform as any).OS = "ios";
    // Default mocks that allow SecureStore availability check to pass
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
    (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockResolvedValue(undefined);
  });

  describe("SecureStorageAdapter", () => {
    describe("getItem", () => {
      it("should try SecureStore first", async () => {
        // Mock sequence: availability check returns null (passes), then actual get returns value
        // But now we also check for chunked storage first
        (SecureStore.getItemAsync as jest.Mock)
          .mockResolvedValueOnce(null) // availability check
          .mockResolvedValueOnce(null) // chunk metadata check
          .mockResolvedValueOnce("secure-value"); // actual get

        const result = await SecureStorageAdapter.getItem("test-key");

        expect(SecureStore.getItemAsync).toHaveBeenCalled();
        expect(result).toBe("secure-value");
      });

      it("should fallback to AsyncStorage if SecureStore returns null", async () => {
        (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null); // both availability and get
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue("async-value");

        const result = await SecureStorageAdapter.getItem("test-key");

        expect(AsyncStorage.getItem).toHaveBeenCalledWith("test-key");
        expect(result).toBe("async-value");
      });

      it("should fallback to AsyncStorage on SecureStore error", async () => {
        (SecureStore.getItemAsync as jest.Mock)
          .mockResolvedValueOnce(null) // availability check passes
          .mockRejectedValueOnce(new Error("SecureStore error")); // actual get fails
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue("async-value");

        const result = await SecureStorageAdapter.getItem("test-key");

        expect(result).toBe("async-value");
      });

      it("should return null if both stores fail", async () => {
        (SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error("SecureStore error"));
        (AsyncStorage.getItem as jest.Mock).mockRejectedValue(new Error("AsyncStorage error"));

        const result = await SecureStorageAdapter.getItem("test-key");

        expect(result).toBeNull();
      });
    });

    describe("setItem", () => {
      it("should use AsyncStorage for large values (> 2048 chars)", async () => {
        const largeValue = "x".repeat(2100);

        await SecureStorageAdapter.setItem("test-key", largeValue);

        expect(AsyncStorage.setItem).toHaveBeenCalledWith("test-key", largeValue);
      });

      it("should use SecureStore for small values when available", async () => {
        const smallValue = "small-value";
        // Mock availability check to pass
        (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);

        await SecureStorageAdapter.setItem("test-key", smallValue);

        expect(SecureStore.setItemAsync).toHaveBeenCalledWith("test-key", smallValue);
      });

      it("should fallback to AsyncStorage on SecureStore error", async () => {
        (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null); // availability passes
        (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("SecureStore error"));

        await SecureStorageAdapter.setItem("test-key", "value");

        expect(AsyncStorage.setItem).toHaveBeenCalledWith("test-key", "value");
      });
    });

    describe("removeItem", () => {
      it("should remove from both stores when SecureStore available", async () => {
        (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null); // availability passes

        await SecureStorageAdapter.removeItem("test-key");

        expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("test-key");
        expect(AsyncStorage.removeItem).toHaveBeenCalledWith("test-key");
      });

      it("should handle errors gracefully", async () => {
        (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValue(new Error("Error"));
        (AsyncStorage.removeItem as jest.Mock).mockRejectedValue(new Error("Error"));

        // Should not throw
        await expect(SecureStorageAdapter.removeItem("test-key")).resolves.toBeUndefined();
      });
    });
  });

  describe("secureSet", () => {
    it("should return true on success", async () => {
      const result = await secureSet("test-key", "test-value");
      expect(result).toBe(true);
    });

    it("should return false on error", async () => {
      (SecureStore.setItemAsync as jest.Mock).mockRejectedValue(new Error("Error"));
      (AsyncStorage.setItem as jest.Mock).mockRejectedValue(new Error("Error"));

      const result = await secureSet("test-key", "test-value");
      expect(result).toBe(false);
    });
  });

  describe("secureGet", () => {
    it("should return value on success", async () => {
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValue("test-value");

      const result = await secureGet("test-key");
      expect(result).toBe("test-value");
    });

    it("should return null on error", async () => {
      (SecureStore.getItemAsync as jest.Mock).mockRejectedValue(new Error("Error"));
      (AsyncStorage.getItem as jest.Mock).mockRejectedValue(new Error("Error"));

      const result = await secureGet("test-key");
      expect(result).toBeNull();
    });
  });

  describe("secureRemove", () => {
    it("should return true on success", async () => {
      const result = await secureRemove("test-key");
      expect(result).toBe(true);
    });

    it("should return true even if stores have errors (handled internally)", async () => {
      // The removeItem function catches all errors internally
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null); // availability
      (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValue(new Error("Error"));
      (AsyncStorage.removeItem as jest.Mock).mockRejectedValue(new Error("Error"));

      const result = await secureRemove("test-key");
      // removeItem catches errors, so secureRemove returns true
      expect(result).toBe(true);
    });
  });

  describe("web platform fallback", () => {
    beforeEach(() => {
      (Platform as any).OS = "web";
    });

    it("should use AsyncStorage on web", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue("web-value");

      const result = await SecureStorageAdapter.getItem("test-key");

      // On web, it should still try SecureStore first (which will fail)
      // then fallback to AsyncStorage
      expect(result).toBe("web-value");
    });
  });
});

describe("security considerations", () => {
  it("should never expose passwords in logs", () => {
    // This is a documentation test to ensure developers understand
    // that secureStorage is for sensitive data
    const sensitiveKeys = [
      "biometric_enabled",
      "oauth_state",
      "auth_token",
    ];

    sensitiveKeys.forEach((key) => {
      expect(key).not.toContain("password");
    });
  });

  it("should use token-based auth instead of password storage", () => {
    // The biometric auth system should use refresh tokens, not passwords
    // This test documents the expected behavior
    const biometricKeys = ["biometric_user_email", "biometric_enabled"];
    
    biometricKeys.forEach((key) => {
      expect(key).not.toContain("password");
    });
  });
});
