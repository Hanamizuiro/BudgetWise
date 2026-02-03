/**
 * FavoritesContext Tests
 *
 * Tests for the favorites context provider
 */

import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react-native";

// Mock dependencies
jest.mock("@/services/favoritesService", () => ({
  addFavorite: jest.fn(),
  getFavorites: jest.fn(),
  removeFavorite: jest.fn(),
  subscribeFavorites: jest.fn(() => ({ unsubscribe: jest.fn() })),
  unsubscribeFavorites: jest.fn(),
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
}));

jest.mock("@/services/offlineCache", () => ({
  cacheFavorites: jest.fn(),
  getCachedFavorites: jest.fn(),
}));

jest.mock("@/services/realtimeSync", () => ({
  subscribeToDiningSpotsChanges: jest.fn(() => ({ unsubscribe: jest.fn() })),
  unsubscribeChannel: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: jest.fn(),
}));

import { FavoritesProvider, useFavorites } from "@/contexts/FavoritesContext";
import { useAuth } from "@/contexts/AuthContext";
import {
  addFavorite as addFavoriteService,
  getFavorites,
  removeFavorite as removeFavoriteService,
} from "@/services/favoritesService";
import { isOnline } from "@/services/networkDetector";
import { getCachedFavorites, cacheFavorites } from "@/services/offlineCache";
import { DiningSpot } from "@/services/restaurantService";
import { Favorite } from "@/services/favoritesService";

// Mock user
const mockUser = {
  id: "user-123",
  email: "test@example.com",
};

// Mock dining spot - use partial type to avoid specifying all fields
const mockSpot = {
  id: "spot-1",
  name: "Test Restaurant",
  description: "A test restaurant",
  cuisine_type: "Filipino",
  price_range: 1,
  rating: 4.5,
  created_at: new Date().toISOString(),
  longitude: 120.9842,
  latitude: 14.5995,
  spot_type: "dining",
  address: "Test Address",
} as unknown as DiningSpot;

// Mock favorite
const mockFavorite: Favorite = {
  id: "fav-1",
  user_id: mockUser.id,
  restaurant_id: mockSpot.id,
  created_at: new Date().toISOString(),
  dining_spots: mockSpot,
};

// Wrapper component
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <FavoritesProvider>{children}</FavoritesProvider>
);

describe("FavoritesContext", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({ user: mockUser });
    (isOnline as jest.Mock).mockReturnValue(true);
    (getCachedFavorites as jest.Mock).mockResolvedValue([]);
    (getFavorites as jest.Mock).mockResolvedValue({
      data: [],
      error: null,
      hasMore: false,
      totalCount: 0,
    });
  });

  describe("useFavorites hook", () => {
    it("should throw error when used outside provider", () => {
      // Suppress console.error for this test
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() => {
        renderHook(() => useFavorites());
      }).toThrow("useFavorites must be used within a FavoritesProvider");

      consoleSpy.mockRestore();
    });
  });

  describe("initialization", () => {
    it("should start with loading state", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      // Initially loading
      expect(result.current.isLoading).toBe(true);

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });

    it("should have empty favorites initially when no user", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.favorites).toEqual([]);
        expect(result.current.favoriteIds.size).toBe(0);
      });
    });

    it("should load favorites when user is present", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.favorites).toHaveLength(1);
        expect(result.current.favoriteIds.has(mockSpot.id)).toBe(true);
      });
    });
  });

  describe("isFavorite", () => {
    it("should return true for favorited restaurants", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isFavorite(mockSpot.id)).toBe(true);
      });
    });

    it("should return false for non-favorited restaurants", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [],
        error: null,
        hasMore: false,
        totalCount: 0,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.isFavorite("non-existent")).toBe(false);
    });
  });

  describe("addFavorite", () => {
    it("should add a favorite optimistically", async () => {
      (addFavoriteService as jest.Mock).mockResolvedValue({
        data: { ...mockFavorite },
        error: null,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      let success: boolean;
      await act(async () => {
        success = await result.current.addFavorite(mockSpot);
      });

      expect(success!).toBe(true);
      expect(addFavoriteService).toHaveBeenCalledWith(mockUser.id, mockSpot.id);
    });

    it("should return false when user is not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      let success: boolean;
      await act(async () => {
        success = await result.current.addFavorite(mockSpot);
      });

      expect(success!).toBe(false);
      expect(result.current.error).toBe("You must be logged in to add favorites");
    });

    it("should handle add favorite error", async () => {
      (addFavoriteService as jest.Mock).mockResolvedValue({
        data: null,
        error: { message: "Failed to add" },
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      let success: boolean;
      await act(async () => {
        success = await result.current.addFavorite(mockSpot);
      });

      expect(success!).toBe(false);
    });
  });

  describe("removeFavorite", () => {
    it("should remove a favorite", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });
      (removeFavoriteService as jest.Mock).mockResolvedValue({
        error: null,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.favorites).toHaveLength(1);
      });

      let success: boolean;
      await act(async () => {
        success = await result.current.removeFavorite(mockSpot.id);
      });

      expect(success!).toBe(true);
      expect(removeFavoriteService).toHaveBeenCalledWith(mockUser.id, mockSpot.id);
    });

    it("should return false when user is not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      let success: boolean;
      await act(async () => {
        success = await result.current.removeFavorite(mockSpot.id);
      });

      expect(success!).toBe(false);
    });
  });

  describe("toggleFavorite", () => {
    it("should add favorite if not favorited", async () => {
      (addFavoriteService as jest.Mock).mockResolvedValue({
        data: mockFavorite,
        error: null,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.toggleFavorite(mockSpot);
      });

      expect(addFavoriteService).toHaveBeenCalled();
    });

    it("should remove favorite if already favorited", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });
      (removeFavoriteService as jest.Mock).mockResolvedValue({
        error: null,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.favorites).toHaveLength(1);
      });

      await act(async () => {
        await result.current.toggleFavorite(mockSpot);
      });

      expect(removeFavoriteService).toHaveBeenCalled();
    });
  });

  describe("refreshFavorites", () => {
    it("should refresh favorites list", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      (getFavorites as jest.Mock).mockClear();
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });

      await act(async () => {
        await result.current.refreshFavorites();
      });

      expect(getFavorites).toHaveBeenCalled();
    });

    it("should set refreshing state", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Start refresh
      let refreshPromise: Promise<void>;
      act(() => {
        refreshPromise = result.current.refreshFavorites();
      });

      // Should be refreshing
      expect(result.current.isRefreshing).toBe(true);

      await act(async () => {
        await refreshPromise;
      });

      expect(result.current.isRefreshing).toBe(false);
    });
  });

  describe("offline mode", () => {
    it("should use cached favorites when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);
      (getCachedFavorites as jest.Mock).mockResolvedValue([mockFavorite]);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.favorites).toHaveLength(1);
        expect(result.current.favorites[0].id).toBe(mockFavorite.id);
      });

      // Should not call online API
      expect(getFavorites).not.toHaveBeenCalled();
    });

    it("should cache favorites after fetching", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });

      renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(cacheFavorites).toHaveBeenCalledWith(mockUser.id, [mockFavorite]);
      });
    });
  });

  describe("error handling", () => {
    it("should set error on fetch failure", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [],
        error: { message: "Network error" },
        hasMore: false,
        totalCount: 0,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.error).toBe("Network error");
      });
    });

    it("should handle exception during fetch", async () => {
      (getFavorites as jest.Mock).mockRejectedValue(new Error("Unexpected error"));

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.error).toBe("Unexpected error");
      });
    });
  });

  describe("pagination", () => {
    it("should load more favorites", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: true,
        totalCount: 2,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.hasMore).toBe(true);
      });

      const moreFavorite = { ...mockFavorite, id: "fav-2", restaurant_id: "spot-2" };
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [moreFavorite],
        error: null,
        hasMore: false,
        totalCount: 2,
      });

      await act(async () => {
        await result.current.loadMoreFavorites();
      });

      expect(result.current.favorites).toHaveLength(2);
    });

    it("should not load more when hasMore is false", async () => {
      (getFavorites as jest.Mock).mockResolvedValue({
        data: [mockFavorite],
        error: null,
        hasMore: false,
        totalCount: 1,
      });

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.hasMore).toBe(false);
      });

      (getFavorites as jest.Mock).mockClear();

      await act(async () => {
        await result.current.loadMoreFavorites();
      });

      // Should not call API again
      expect(getFavorites).not.toHaveBeenCalled();
    });
  });
});
