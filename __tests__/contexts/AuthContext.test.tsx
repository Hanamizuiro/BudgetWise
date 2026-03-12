/**
 * Unit tests for AuthContext
 * @module __tests__/contexts/AuthContext.test
 */

import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import * as authService from "@/services/authService";
import * as biometricAuth from "@/services/biometricAuth";
import * as networkDetector from "@/services/networkDetector";
import { supabase } from "@/services/supabase";
import { renderHook, act, waitFor } from "@testing-library/react-native";
import React, { ReactNode } from "react";

// Mock dependencies
jest.mock("@/services/supabase", () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      signOut: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
  },
}));

jest.mock("@/services/authService", () => ({
  getCurrentSession: jest.fn(),
  getCurrentUser: jest.fn(),
  getUserProfile: jest.fn(),
}));

jest.mock("@/services/biometricAuth", () => ({
  resetBiometricSettings: jest.fn().mockResolvedValue(undefined),
  setStoredBiometricEmail: jest.fn().mockResolvedValue(true),
}));

jest.mock("@/services/networkDetector", () => ({
  initializeNetworkMonitoring: jest.fn(),
  isOnline: jest.fn(),
  getNetworkStatus: jest.fn().mockReturnValue("online"),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getAllKeys: jest.fn().mockResolvedValue([]),
  multiRemove: jest.fn().mockResolvedValue(undefined),
}));

// Type the mocked modules
const mockedSupabase = supabase as jest.Mocked<typeof supabase>;
const mockedAuthService = authService as jest.Mocked<typeof authService>;
const mockedBiometricAuth = biometricAuth as jest.Mocked<typeof biometricAuth>;
const mockedNetworkDetector = networkDetector as jest.Mocked<
  typeof networkDetector
>;

// Mock data
const mockUser = {
  id: "test-user-id",
  email: "test@example.com",
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
  created_at: "2024-01-01T00:00:00.000Z",
};

const mockSession = {
  user: mockUser,
  access_token: "test-access-token",
  refresh_token: "test-refresh-token",
  expires_in: 3600,
  expires_at: Date.now() / 1000 + 3600,
  token_type: "bearer" as const,
};

const mockProfile = {
  id: "test-user-id",
  email: "test@example.com",
  full_name: "Test User",
  avatar_url: undefined,
  role: "user" as const,
  created_at: "2024-01-01T00:00:00.000Z",
  updated_at: "2024-01-01T00:00:00.000Z",
};

describe("AuthContext", () => {
  // Wrapper component for providing context
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthProvider>{children}</AuthProvider>
  );

  let authChangeCallback: ((event: string, session: any) => void) | null = null;
  let unsubscribeMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    authChangeCallback = null;
    unsubscribeMock = jest.fn();

    // Default mocks
    mockedNetworkDetector.isOnline.mockReturnValue(true);
    mockedNetworkDetector.initializeNetworkMonitoring.mockImplementation(
      () => {},
    );

    mockedAuthService.getCurrentSession.mockResolvedValue(null);
    mockedAuthService.getCurrentUser.mockResolvedValue(null);
    mockedAuthService.getUserProfile.mockResolvedValue(null);

    // Capture auth state change callback
    (mockedSupabase.auth.onAuthStateChange as jest.Mock).mockImplementation(
      (callback) => {
        authChangeCallback = callback;
        return { data: { subscription: { unsubscribe: unsubscribeMock } } };
      },
    );

    (mockedSupabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: null },
      error: null,
    });

    (mockedSupabase.auth.signOut as jest.Mock).mockResolvedValue({
      error: null,
    });
  });

  describe("initial state", () => {
    it("should start with loading true", () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      // Initially loading
      expect(result.current.isLoading).toBe(true);
    });

    it("should initialize network monitoring on mount", async () => {
      renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(
          mockedNetworkDetector.initializeNetworkMonitoring,
        ).toHaveBeenCalled();
      });
    });

    it("should set up auth state change listener", async () => {
      renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(mockedSupabase.auth.onAuthStateChange).toHaveBeenCalled();
      });
    });
  });

  describe("authenticated state", () => {
    beforeEach(() => {
      mockedAuthService.getCurrentSession.mockResolvedValue(mockSession);
      mockedAuthService.getCurrentUser.mockResolvedValue(mockUser);
      mockedAuthService.getUserProfile.mockResolvedValue(mockProfile);
    });

    it("should load user session and profile when online", async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.session).toEqual(mockSession);
      expect(result.current.user).toEqual(mockUser);
      expect(result.current.profile).toEqual(mockProfile);
      expect(mockedBiometricAuth.setStoredBiometricEmail).toHaveBeenCalledWith(
        mockUser.email,
      );
    });

    it("should update state on auth state change", async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Clear previous profile for test
      mockedAuthService.getCurrentSession.mockResolvedValue(null);
      mockedAuthService.getCurrentUser.mockResolvedValue(null);

      // Simulate sign out via auth state change
      act(() => {
        if (authChangeCallback) {
          authChangeCallback("SIGNED_OUT", null);
        }
      });

      await waitFor(() => {
        expect(result.current.session).toBeNull();
        expect(result.current.user).toBeNull();
      });
    });
  });

  describe("offline mode", () => {
    beforeEach(() => {
      mockedNetworkDetector.isOnline.mockReturnValue(false);
    });

    it("should check for cached session when offline", async () => {
      mockedAuthService.getCurrentSession.mockResolvedValue(mockSession);

      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(mockedAuthService.getCurrentSession).toHaveBeenCalled();
      expect(result.current.session).toEqual(mockSession);
    });

    it("should not fetch profile when offline", async () => {
      mockedAuthService.getCurrentSession.mockResolvedValue(mockSession);

      renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(mockedAuthService.getUserProfile).not.toHaveBeenCalled();
      });
    });
  });

  describe("signOut", () => {
    beforeEach(() => {
      mockedAuthService.getCurrentSession.mockResolvedValue(mockSession);
      mockedAuthService.getCurrentUser.mockResolvedValue(mockUser);
      mockedAuthService.getUserProfile.mockResolvedValue(mockProfile);
    });

    it("should sign out and clear state", async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.signOut();
      });

      expect(mockedSupabase.auth.signOut).toHaveBeenCalled();
      expect(mockedBiometricAuth.resetBiometricSettings).toHaveBeenCalled();
      expect(result.current.session).toBeNull();
      expect(result.current.user).toBeNull();
      expect(result.current.profile).toBeNull();
    });

    it("should prevent multiple simultaneous sign out calls", async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Call signOut twice simultaneously
      await act(async () => {
        await Promise.all([result.current.signOut(), result.current.signOut()]);
      });

      // Should only call supabase signOut once
      expect(mockedSupabase.auth.signOut).toHaveBeenCalledTimes(1);
    });
  });

  describe("refreshProfile", () => {
    beforeEach(() => {
      mockedAuthService.getCurrentSession.mockResolvedValue(mockSession);
      mockedAuthService.getCurrentUser.mockResolvedValue(mockUser);
      mockedAuthService.getUserProfile.mockResolvedValue(mockProfile);
    });

    it("should refresh user profile", async () => {
      const { result } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const updatedProfile = { ...mockProfile, full_name: "Updated Name" };
      mockedAuthService.getUserProfile.mockResolvedValue(updatedProfile);

      await act(async () => {
        await result.current.refreshProfile();
      });

      expect(result.current.profile).toEqual(updatedProfile);
    });
  });

  describe("cleanup", () => {
    it("should unsubscribe from auth changes on unmount", async () => {
      const { unmount } = renderHook(() => useAuth(), { wrapper });

      await waitFor(() => {
        expect(mockedSupabase.auth.onAuthStateChange).toHaveBeenCalled();
      });

      unmount();

      expect(unsubscribeMock).toHaveBeenCalled();
    });
  });
});

describe("useAuth hook", () => {
  it("should throw error when used outside provider", () => {
    // Suppress console.error for this test
    const consoleSpy = jest.spyOn(console, "error").mockImplementation();

    expect(() => {
      renderHook(() => useAuth());
    }).toThrow("useAuth must be used within an AuthProvider");

    consoleSpy.mockRestore();
  });
});
