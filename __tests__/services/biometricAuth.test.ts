/**
 * Biometric Authentication Service Tests
 *
 * Tests for biometric authentication functionality including
 * capability detection, authentication flow, and settings management.
 */

import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";

// Mock modules before imports
jest.mock("expo-local-authentication");
jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/services/secureStorage", () => ({
  secureGet: jest.fn(),
  secureSet: jest.fn(),
  secureRemove: jest.fn(),
}));

// Import after mocks
import {
  configureBiometricLogin,
  getBiometricLoginState,
  getBiometricCapabilities,
  getStoredBiometricEmail,
  getBiometricTypeName,
  authenticateWithBiometrics,
  isBiometricEnabled,
  setBiometricEnabled,
  hasBiometricPromptBeenShown,
  markBiometricPromptShown,
  resetBiometricSettings,
  BiometricType,
} from "@/services/biometricAuth";
import { secureGet, secureSet, secureRemove } from "@/services/secureStorage";

const mockLocalAuthentication = LocalAuthentication as jest.Mocked<
  typeof LocalAuthentication
>;
const mockSecureGet = secureGet as jest.MockedFunction<typeof secureGet>;
const mockSecureSet = secureSet as jest.MockedFunction<typeof secureSet>;
const mockSecureRemove = secureRemove as jest.MockedFunction<
  typeof secureRemove
>;

describe("biometricAuth", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getBiometricCapabilities", () => {
    it("should return available capabilities when biometrics are enrolled", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FINGERPRINT],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );

      const result = await getBiometricCapabilities();

      expect(result.isAvailable).toBe(true);
      expect(result.biometricTypes).toContain("fingerprint");
      expect(result.isEnrolled).toBe(true);
      expect(result.securityLevel).toBe(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );
    });

    it("should return unavailable when no hardware", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(false);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(false);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.NONE,
      );

      const result = await getBiometricCapabilities();

      expect(result.isAvailable).toBe(false);
      expect(result.biometricTypes).toHaveLength(0);
    });

    it("should return unavailable when biometrics not enrolled", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(false);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FINGERPRINT],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.NONE,
      );

      const result = await getBiometricCapabilities();

      expect(result.isAvailable).toBe(false);
      expect(result.isEnrolled).toBe(false);
    });

    it("should handle errors gracefully", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockRejectedValue(
        new Error("Hardware error"),
      );

      const result = await getBiometricCapabilities();

      expect(result.isAvailable).toBe(false);
      expect(result.biometricTypes).toHaveLength(0);
      expect(result.securityLevel).toBe(LocalAuthentication.SecurityLevel.NONE);
    });

    it("should detect facial recognition", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );

      const result = await getBiometricCapabilities();

      expect(result.biometricTypes).toContain("facial");
    });
  });

  describe("getBiometricTypeName", () => {
    const originalPlatform = Platform.OS;

    afterEach(() => {
      Object.defineProperty(Platform, "OS", { value: originalPlatform });
    });

    it("should return Face ID on iOS for facial recognition", () => {
      Object.defineProperty(Platform, "OS", { value: "ios" });

      const result = getBiometricTypeName(["facial"]);

      expect(result).toBe("Face ID");
    });

    it("should return Face Recognition on Android for facial recognition", () => {
      Object.defineProperty(Platform, "OS", { value: "android" });

      const result = getBiometricTypeName(["facial"]);

      expect(result).toBe("Face Recognition");
    });

    it("should return Touch ID on iOS for fingerprint", () => {
      Object.defineProperty(Platform, "OS", { value: "ios" });

      const result = getBiometricTypeName(["fingerprint"]);

      expect(result).toBe("Touch ID");
    });

    it("should return Fingerprint on Android for fingerprint", () => {
      Object.defineProperty(Platform, "OS", { value: "android" });

      const result = getBiometricTypeName(["fingerprint"]);

      expect(result).toBe("Fingerprint");
    });

    it("should return Iris Scanner for iris", () => {
      const result = getBiometricTypeName(["iris"]);

      expect(result).toBe("Iris Scanner");
    });

    it("should return Biometric as fallback", () => {
      const result = getBiometricTypeName([]);

      expect(result).toBe("Biometric");
    });

    it("should prioritize facial over fingerprint", () => {
      Object.defineProperty(Platform, "OS", { value: "ios" });

      const result = getBiometricTypeName([
        "fingerprint",
        "facial",
      ] as BiometricType[]);

      expect(result).toBe("Face ID");
    });
  });

  describe("authenticateWithBiometrics", () => {
    beforeEach(() => {
      // Setup default successful capabilities
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FINGERPRINT],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );
    });

    it("should return success when authentication succeeds", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: true,
      });

      const result = await authenticateWithBiometrics();

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it("should return NOT_AVAILABLE when biometrics unavailable", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(false);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(false);

      const result = await authenticateWithBiometrics();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe("NOT_AVAILABLE");
    });

    it("should handle user cancellation", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: false,
        error: "user_cancel",
      });

      const result = await authenticateWithBiometrics();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe("USER_CANCEL");
    });

    it("should handle lockout", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: false,
        error: "lockout",
      });

      const result = await authenticateWithBiometrics();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe("LOCKOUT");
      expect(result.error).toContain("Too many failed attempts");
    });

    it("should handle authentication failure", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: false,
        error: "authentication_failed",
      });

      const result = await authenticateWithBiometrics();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe("AUTHENTICATION_FAILED");
    });

    it("should handle unexpected errors", async () => {
      mockLocalAuthentication.authenticateAsync.mockRejectedValue(
        new Error("Unexpected error"),
      );

      const result = await authenticateWithBiometrics();

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe("ERROR");
    });

    it("should use custom prompt message", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: true,
      });

      await authenticateWithBiometrics("Custom message");

      expect(mockLocalAuthentication.authenticateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          promptMessage: "Custom message",
        }),
      );
    });
  });

  describe("isBiometricEnabled", () => {
    it("should return true when enabled", async () => {
      mockSecureGet.mockResolvedValue("true");

      const result = await isBiometricEnabled();

      expect(result).toBe(true);
    });

    it("should return false when disabled", async () => {
      mockSecureGet.mockResolvedValue("false");

      const result = await isBiometricEnabled();

      expect(result).toBe(false);
    });

    it("should return false when not set", async () => {
      mockSecureGet.mockResolvedValue(null);

      const result = await isBiometricEnabled();

      expect(result).toBe(false);
    });

    it("should return false on error", async () => {
      mockSecureGet.mockRejectedValue(new Error("Storage error"));

      const result = await isBiometricEnabled();

      expect(result).toBe(false);
    });

    it("should migrate legacy biometric enabled key", async () => {
      mockSecureGet.mockResolvedValueOnce(null).mockResolvedValueOnce("true");
      mockSecureSet.mockResolvedValue(true);
      mockSecureRemove.mockResolvedValue(true);

      const result = await isBiometricEnabled();

      expect(result).toBe(true);
      expect(mockSecureSet).toHaveBeenCalledWith("biometric_enabled", "true");
      expect(mockSecureRemove).toHaveBeenCalledWith("biometric_auth_enabled");
    });
  });

  describe("getStoredBiometricEmail", () => {
    it("should return stored biometric email", async () => {
      mockSecureGet.mockResolvedValue("user@example.com");

      const result = await getStoredBiometricEmail();

      expect(result).toBe("user@example.com");
      expect(mockSecureGet).toHaveBeenCalledWith("biometric_user_email");
    });
  });

  describe("getBiometricLoginState", () => {
    it("should report ready state when enabled with stored email", async () => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FINGERPRINT],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );
      mockSecureGet
        .mockResolvedValueOnce("true")
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce("user@example.com");

      const result = await getBiometricLoginState();

      expect(result.isReady).toBe(true);
      expect(result.isEnabled).toBe(true);
      expect(result.storedEmail).toBe("user@example.com");
      expect(result.biometricName).toBe(getBiometricTypeName(["fingerprint"]));
    });
  });

  describe("setBiometricEnabled", () => {
    beforeEach(() => {
      // Setup default successful capabilities and auth
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FINGERPRINT],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );
    });

    it("should enable biometrics after successful authentication", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: true,
      });
      mockSecureSet.mockResolvedValue(true);

      const result = await setBiometricEnabled(true);

      expect(result).toBe(true);
      expect(mockSecureSet).toHaveBeenCalledWith("biometric_enabled", "true");
    });

    it("should not enable if authentication fails", async () => {
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: false,
        error: "user_cancel",
      });

      const result = await setBiometricEnabled(true);

      expect(result).toBe(false);
      expect(mockSecureSet).not.toHaveBeenCalled();
    });

    it("should disable without authentication", async () => {
      mockSecureSet.mockResolvedValue(true);

      const result = await setBiometricEnabled(false);

      expect(result).toBe(true);
      expect(mockSecureSet).toHaveBeenCalledWith("biometric_enabled", "false");
      expect(mockLocalAuthentication.authenticateAsync).not.toHaveBeenCalled();
    });
  });

  describe("configureBiometricLogin", () => {
    beforeEach(() => {
      mockLocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
      mockLocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
      mockLocalAuthentication.supportedAuthenticationTypesAsync.mockResolvedValue(
        [LocalAuthentication.AuthenticationType.FINGERPRINT],
      );
      mockLocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(
        LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG,
      );
      mockLocalAuthentication.authenticateAsync.mockResolvedValue({
        success: true,
      });
      mockSecureSet.mockResolvedValue(true);
      mockSecureRemove.mockResolvedValue(true);
    });

    it("should store normalized email when enabling biometric login", async () => {
      const result = await configureBiometricLogin(true, "User@Example.com ");

      expect(result).toBe(true);
      expect(mockSecureSet).toHaveBeenCalledWith("biometric_enabled", "true");
      expect(mockSecureSet).toHaveBeenCalledWith(
        "biometric_user_email",
        "user@example.com",
      );
    });

    it("should remove stored email when disabling biometric login", async () => {
      const result = await configureBiometricLogin(false, "user@example.com");

      expect(result).toBe(true);
      expect(mockSecureRemove).toHaveBeenCalledWith("biometric_user_email");
    });
  });

  describe("hasBiometricPromptBeenShown", () => {
    it("should return true when prompt was shown", async () => {
      mockSecureGet.mockResolvedValue("true");

      const result = await hasBiometricPromptBeenShown();

      expect(result).toBe(true);
    });

    it("should return false when prompt was not shown", async () => {
      mockSecureGet.mockResolvedValue(null);

      const result = await hasBiometricPromptBeenShown();

      expect(result).toBe(false);
    });
  });

  describe("markBiometricPromptShown", () => {
    it("should save that prompt was shown", async () => {
      mockSecureSet.mockResolvedValue(true);

      await markBiometricPromptShown();

      expect(mockSecureSet).toHaveBeenCalledWith(
        "biometric_prompt_shown",
        "true",
      );
    });
  });

  describe("resetBiometricSettings", () => {
    it("should remove all biometric settings", async () => {
      mockSecureRemove.mockResolvedValue(true);

      await resetBiometricSettings();

      expect(mockSecureRemove).toHaveBeenCalledWith("biometric_enabled");
      expect(mockSecureRemove).toHaveBeenCalledWith("biometric_auth_enabled");
      expect(mockSecureRemove).toHaveBeenCalledWith("biometric_user_email");
      expect(mockSecureRemove).toHaveBeenCalledWith("biometric_prompt_shown");
    });

    it("should handle errors gracefully", async () => {
      mockSecureRemove.mockRejectedValue(new Error("Storage error"));

      // Should not throw
      await expect(resetBiometricSettings()).resolves.toBeUndefined();
    });
  });
});
