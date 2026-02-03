/**
 * Unit tests for usePreferencesCheck hook
 * @module __tests__/hooks/usePreferencesCheck.test
 */

import { renderHook, waitFor } from "@testing-library/react-native";

// Mock dependencies
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("@/services/supabase", () => ({
  supabase: {
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          maybeSingle: jest.fn(),
        })),
      })),
    })),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

jest.mock("@/constants/config", () => ({
  getPreferencesKey: jest.fn((userId) => `preferences_${userId}`),
}));

// Mock AuthContext
const mockUser = { id: "user-123", email: "test@example.com" };
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: jest.fn(() => ({
    user: mockUser,
  })),
}));

import { useAuth } from "@/contexts/AuthContext";
import { usePreferencesCheck } from "@/hooks/usePreferencesCheck";
import { supabase } from "@/services/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";

describe("usePreferencesCheck", () => {
  const mockMaybeSingle = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();

    (useAuth as jest.Mock).mockReturnValue({ user: mockUser });
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);

    // Setup supabase chain mock
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    (supabase.from as jest.Mock).mockReturnValue({
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          maybeSingle: mockMaybeSingle,
        }),
      }),
    });
  });

  it("should return hasPreferences and isChecking", async () => {
    const { result } = renderHook(() => usePreferencesCheck());

    await waitFor(() => {
      expect(result.current).toHaveProperty("hasPreferences");
      expect(result.current).toHaveProperty("isChecking");
    });
  });

  it("should start with isChecking true", () => {
    const { result } = renderHook(() => usePreferencesCheck());
    expect(result.current.isChecking).toBe(true);
  });

  describe("when user is null", () => {
    it("should set hasPreferences to null", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
        expect(result.current.hasPreferences).toBeNull();
      });
    });
  });

  describe("when user is logged in", () => {
    it("should check AsyncStorage cache first", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue("true");

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
      });

      expect(AsyncStorage.getItem).toHaveBeenCalledWith("preferences_user-123");
      expect(result.current.hasPreferences).toBe(true);
    });

    it("should return true from cache without querying database", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue("true");

      renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        // Should not have queried database
        expect(supabase.from).not.toHaveBeenCalled();
      });
    });

    it("should query database when cache is empty", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
      mockMaybeSingle.mockResolvedValue({
        data: { user_id: mockUser.id },
        error: null,
      });

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
      });

      expect(supabase.from).toHaveBeenCalledWith("user_preferences");
      expect(result.current.hasPreferences).toBe(true);
    });

    it("should cache result when preferences found in database", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
      mockMaybeSingle.mockResolvedValue({
        data: { user_id: mockUser.id },
        error: null,
      });

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
      });

      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        "preferences_user-123",
        "true",
      );
    });

    it("should not cache when no preferences found", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
      mockMaybeSingle.mockResolvedValue({ data: null, error: null });

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
      });

      expect(result.current.hasPreferences).toBe(false);
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });

    it("should handle database error gracefully", async () => {
      (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
      mockMaybeSingle.mockResolvedValue({
        data: null,
        error: new Error("Database error"),
      });

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
      });

      expect(result.current.hasPreferences).toBe(false);
    });

    it("should handle AsyncStorage error gracefully", async () => {
      (AsyncStorage.getItem as jest.Mock).mockRejectedValue(
        new Error("Storage error"),
      );

      const { result } = renderHook(() => usePreferencesCheck());

      await waitFor(() => {
        expect(result.current.isChecking).toBe(false);
      });

      expect(result.current.hasPreferences).toBe(false);
    });
  });
});
