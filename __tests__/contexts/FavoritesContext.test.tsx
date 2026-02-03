/**
 * FavoritesContext Tests
 *
 * Tests for the favorites context provider that wraps the Zustand store.
 * The context now delegates to useFavoritesStore for state management.
 */

import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react-native";

// Create mock store state that can be mutated between tests
let mockStoreState = {
  favorites: [] as any[],
  favoriteIds: new Set<string>(),
  isLoading: false,
  isRefreshing: false,
  isLoadingMore: false,
  hasMore: false,
  totalCount: 0,
  error: null as string | null,
  initialize: jest.fn(),
  cleanup: jest.fn(),
  addFavorite: jest.fn(),
  removeFavorite: jest.fn(),
  toggleFavorite: jest.fn(),
  isFavorite: jest.fn(),
  refreshFavorites: jest.fn(),
  loadMoreFavorites: jest.fn(),
};

// Helper to reset mock store state
const resetMockStoreState = () => {
  mockStoreState = {
    favorites: [],
    favoriteIds: new Set<string>(),
    isLoading: false,
    isRefreshing: false,
    isLoadingMore: false,
    hasMore: false,
    totalCount: 0,
    error: null,
    initialize: jest.fn(),
    cleanup: jest.fn(),
    addFavorite: jest.fn().mockResolvedValue(true),
    removeFavorite: jest.fn().mockResolvedValue(true),
    toggleFavorite: jest.fn().mockResolvedValue(true),
    isFavorite: jest.fn().mockReturnValue(false),
    refreshFavorites: jest.fn().mockResolvedValue(undefined),
    loadMoreFavorites: jest.fn().mockResolvedValue(undefined),
  };
};

// Mock the Zustand store BEFORE importing the context
jest.mock("@/stores/favoritesStore", () => ({
  useFavoritesStore: jest.fn((selector?: (s: typeof mockStoreState) => any) =>
    selector ? selector(mockStoreState) : mockStoreState
  ),
  useFavorites: jest.fn(() => mockStoreState.favorites),
  useFavoriteIds: jest.fn(() => mockStoreState.favoriteIds),
  useFavoritesLoading: jest.fn(() => mockStoreState.isLoading),
  useFavoritesError: jest.fn(() => mockStoreState.error),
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
  useFavoritesStore,
  useFavorites as useFavoritesSelector,
  useFavoriteIds,
  useFavoritesLoading,
  useFavoritesError,
} from "@/stores/favoritesStore";
import { DiningSpot } from "@/services/restaurantService";
import { Favorite } from "@/services/favoritesService";

// Mock user
const mockUser = {
  id: "user-123",
  email: "test@example.com",
};

// Mock dining spot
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
    resetMockStoreState();
    (useAuth as jest.Mock).mockReturnValue({ user: mockUser });
  });

  describe("useFavorites hook", () => {
    it("should throw error when used outside provider", () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() => {
        renderHook(() => useFavorites());
      }).toThrow("useFavorites must be used within a FavoritesProvider");

      consoleSpy.mockRestore();
    });
  });

  describe("initialization", () => {
    it("should initialize store when user is present", async () => {
      renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(mockStoreState.initialize).toHaveBeenCalledWith(mockUser.id);
      });
    });

    it("should not initialize when no user", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });
      
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await waitFor(() => {
        expect(result.current.favorites).toEqual([]);
      });
      
      expect(mockStoreState.initialize).not.toHaveBeenCalled();
    });

    it("should expose loading state from store", async () => {
      mockStoreState.isLoading = true;
      (useFavoritesLoading as jest.Mock).mockReturnValue(true);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.isLoading).toBe(true);
    });

    it("should expose favorites from store", async () => {
      mockStoreState.favorites = [mockFavorite];
      (useFavoritesSelector as jest.Mock).mockReturnValue([mockFavorite]);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.favorites).toHaveLength(1);
      expect(result.current.favorites[0].id).toBe(mockFavorite.id);
    });
  });

  describe("isFavorite", () => {
    it("should delegate to store isFavorite", async () => {
      mockStoreState.isFavorite.mockReturnValue(true);
      mockStoreState.favoriteIds = new Set([mockSpot.id]);
      (useFavoriteIds as jest.Mock).mockReturnValue(new Set([mockSpot.id]));

      const { result } = renderHook(() => useFavorites(), { wrapper });

      const isFav = result.current.isFavorite(mockSpot.id);
      
      expect(mockStoreState.isFavorite).toHaveBeenCalledWith(mockSpot.id);
    });

    it("should return false for non-favorited restaurants", async () => {
      mockStoreState.isFavorite.mockReturnValue(false);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      const isFav = result.current.isFavorite("non-existent-id");
      
      expect(isFav).toBe(false);
    });
  });

  describe("addFavorite", () => {
    it("should delegate to store addFavorite", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await act(async () => {
        await result.current.addFavorite(mockSpot);
      });

      expect(mockStoreState.addFavorite).toHaveBeenCalledWith(mockSpot);
    });

    it("should return false when user is not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });
      mockStoreState.addFavorite.mockResolvedValue(false);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      let success: boolean = false;
      await act(async () => {
        success = await result.current.addFavorite(mockSpot);
      });

      expect(success).toBe(false);
    });

    it("should return true on successful add", async () => {
      mockStoreState.addFavorite.mockResolvedValue(true);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      let success: boolean = false;
      await act(async () => {
        success = await result.current.addFavorite(mockSpot);
      });

      expect(success).toBe(true);
    });
  });

  describe("removeFavorite", () => {
    it("should delegate to store removeFavorite", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await act(async () => {
        await result.current.removeFavorite(mockSpot.id);
      });

      expect(mockStoreState.removeFavorite).toHaveBeenCalledWith(mockSpot.id);
    });

    it("should return false when user is not logged in", async () => {
      (useAuth as jest.Mock).mockReturnValue({ user: null });
      mockStoreState.removeFavorite.mockResolvedValue(false);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      let success: boolean = false;
      await act(async () => {
        success = await result.current.removeFavorite(mockSpot.id);
      });

      expect(success).toBe(false);
    });
  });

  describe("toggleFavorite", () => {
    it("should delegate to store toggleFavorite", async () => {
      mockStoreState.toggleFavorite.mockResolvedValue(true);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      await act(async () => {
        await result.current.toggleFavorite(mockSpot);
      });

      expect(mockStoreState.toggleFavorite).toHaveBeenCalledWith(mockSpot);
    });
  });

  describe("refreshFavorites", () => {
    it("should delegate to store refreshFavorites", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await act(async () => {
        await result.current.refreshFavorites();
      });

      expect(mockStoreState.refreshFavorites).toHaveBeenCalled();
    });

    it("should expose isRefreshing state", async () => {
      mockStoreState.isRefreshing = true;

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.isRefreshing).toBe(true);
    });
  });

  describe("loadMoreFavorites", () => {
    it("should delegate to store loadMoreFavorites", async () => {
      const { result } = renderHook(() => useFavorites(), { wrapper });

      await act(async () => {
        await result.current.loadMoreFavorites();
      });

      expect(mockStoreState.loadMoreFavorites).toHaveBeenCalled();
    });

    it("should expose hasMore state", async () => {
      mockStoreState.hasMore = true;

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.hasMore).toBe(true);
    });

    it("should expose isLoadingMore state", async () => {
      mockStoreState.isLoadingMore = true;

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.isLoadingMore).toBe(true);
    });
  });

  describe("error handling", () => {
    it("should expose error state from store", async () => {
      mockStoreState.error = "Network error";
      (useFavoritesError as jest.Mock).mockReturnValue("Network error");

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.error).toBe("Network error");
    });
  });

  describe("cleanup", () => {
    it("should call cleanup when user logs out", async () => {
      const { rerender } = renderHook(() => useFavorites(), { wrapper });

      // User logs out
      (useAuth as jest.Mock).mockReturnValue({ user: null });
      rerender({});

      await waitFor(() => {
        expect(mockStoreState.cleanup).toHaveBeenCalled();
      });
    });
  });

  describe("favoriteIds", () => {
    it("should expose favoriteIds Set from store", async () => {
      const ids = new Set(["spot-1", "spot-2"]);
      mockStoreState.favoriteIds = ids;
      (useFavoriteIds as jest.Mock).mockReturnValue(ids);

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.favoriteIds.has("spot-1")).toBe(true);
      expect(result.current.favoriteIds.has("spot-2")).toBe(true);
      expect(result.current.favoriteIds.has("spot-3")).toBe(false);
    });
  });

  describe("totalCount", () => {
    it("should expose totalCount from store", async () => {
      mockStoreState.totalCount = 42;

      const { result } = renderHook(() => useFavorites(), { wrapper });

      expect(result.current.totalCount).toBe(42);
    });
  });
});
