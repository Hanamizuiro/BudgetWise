/**
 * Unit tests for SearchContext
 * @module __tests__/contexts/SearchContext.test
 */

import { act, renderHook } from "@testing-library/react-native";
import React from "react";

// Mock functions
const mockAddToHistory = jest.fn();
const mockClearHistory = jest.fn();
const mockRemoveFromHistory = jest.fn();
const mockSetActiveFilters = jest.fn();
const mockSetHighlightedMenuItemId = jest.fn();

// Must use "mock" prefix for jest.mock factory access
let mockCurrentState: Record<string, any> = {};

const getDefaultStoreState = () => ({
  searchHistory: [] as string[],
  addToHistory: mockAddToHistory,
  clearHistory: mockClearHistory,
  removeFromHistory: mockRemoveFromHistory,
  activeFilters: {},
  setActiveFilters: mockSetActiveFilters,
  highlightedMenuItemId: null as string | null,
  setHighlightedMenuItemId: mockSetHighlightedMenuItemId,
});

// Create the mock with getState static method
jest.mock("@/stores", () => {
  // Create mock function with "mock" prefix variable
  const mockFn = jest.fn(() => mockCurrentState);
  // Add getState method
  (mockFn as any).getState = jest.fn(() => mockCurrentState);
  return {
    useSearchStore: mockFn,
  };
});

// Import stores mock to reset getState in beforeEach
import { useSearchStore } from "@/stores";

// Import after mocks
import { SearchProvider, useSearch } from "@/contexts/SearchContext";

describe("SearchContext", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentState = getDefaultStoreState();
    // Update both the hook and getState
    (useSearchStore as unknown as jest.Mock).mockImplementation(
      () => mockCurrentState,
    );
    (
      useSearchStore as unknown as { getState: jest.Mock }
    ).getState.mockImplementation(() => mockCurrentState);
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <SearchProvider>{children}</SearchProvider>
  );

  describe("useSearch", () => {
    it("should throw error when used outside provider", () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();

      expect(() => {
        renderHook(() => useSearch());
      }).toThrow("useSearch must be used within SearchProvider");

      consoleSpy.mockRestore();
    });

    it("should return context value when used within provider", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      expect(result.current).toHaveProperty("searchHistory");
      expect(result.current).toHaveProperty("addToHistory");
      expect(result.current).toHaveProperty("clearHistory");
      expect(result.current).toHaveProperty("removeFromHistory");
      expect(result.current).toHaveProperty("activeFilters");
      expect(result.current).toHaveProperty("setActiveFilters");
      expect(result.current).toHaveProperty("highlightedMenuItemId");
      expect(result.current).toHaveProperty("setHighlightedMenuItemId");
    });
  });

  describe("searchHistory", () => {
    it("should return empty array initially", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });
      expect(result.current.searchHistory).toEqual([]);
    });

    it("should return search history from store", () => {
      const mockHistory = ["sisig", "burger", "pizza"];
      mockCurrentState = {
        ...getDefaultStoreState(),
        searchHistory: mockHistory,
      };
      (useSearchStore as unknown as jest.Mock).mockImplementation(
        () => mockCurrentState,
      );
      (
        useSearchStore as unknown as { getState: jest.Mock }
      ).getState.mockImplementation(() => mockCurrentState);

      const { result } = renderHook(() => useSearch(), { wrapper });
      expect(result.current.searchHistory).toEqual(mockHistory);
    });
  });

  describe("addToHistory", () => {
    it("should call store addToHistory", async () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      await act(async () => {
        await result.current.addToHistory("new search");
      });

      expect(mockAddToHistory).toHaveBeenCalledWith("new search");
    });

    it("should return a promise", async () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      const promise = result.current.addToHistory("test");
      expect(promise).toBeInstanceOf(Promise);
      await promise;
    });
  });

  describe("clearHistory", () => {
    it("should call store clearHistory", async () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      await act(async () => {
        await result.current.clearHistory();
      });

      expect(mockClearHistory).toHaveBeenCalled();
    });

    it("should return a promise", async () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      const promise = result.current.clearHistory();
      expect(promise).toBeInstanceOf(Promise);
      await promise;
    });
  });

  describe("removeFromHistory", () => {
    it("should call store removeFromHistory", async () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      await act(async () => {
        await result.current.removeFromHistory("old search");
      });

      expect(mockRemoveFromHistory).toHaveBeenCalledWith("old search");
    });
  });

  describe("activeFilters", () => {
    it("should return empty object initially", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });
      expect(result.current.activeFilters).toEqual({});
    });

    it("should return active filters from store", () => {
      const mockFilters = {
        priceRange: { min: 50, max: 200 },
        rating: 4,
        category: "Filipino",
      };

      mockCurrentState = {
        ...getDefaultStoreState(),
        activeFilters: mockFilters,
      };
      (useSearchStore as unknown as jest.Mock).mockImplementation(
        () => mockCurrentState,
      );
      (
        useSearchStore as unknown as { getState: jest.Mock }
      ).getState.mockImplementation(() => mockCurrentState);

      const { result } = renderHook(() => useSearch(), { wrapper });
      expect(result.current.activeFilters).toEqual(mockFilters);
    });
  });

  describe("setActiveFilters", () => {
    it("should call store setActiveFilters", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      const newFilters = { priceRange: { min: 100, max: 300 } };

      act(() => {
        result.current.setActiveFilters(newFilters);
      });

      expect(mockSetActiveFilters).toHaveBeenCalledWith(newFilters);
    });

    it("should handle empty filters", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      act(() => {
        result.current.setActiveFilters({});
      });

      expect(mockSetActiveFilters).toHaveBeenCalledWith({});
    });
  });

  describe("highlightedMenuItemId", () => {
    it("should return null initially", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });
      expect(result.current.highlightedMenuItemId).toBeNull();
    });

    it("should return highlighted menu item id from store", () => {
      mockCurrentState = {
        ...getDefaultStoreState(),
        highlightedMenuItemId: "menu-item-123",
      };
      (useSearchStore as unknown as jest.Mock).mockImplementation(
        () => mockCurrentState,
      );
      (
        useSearchStore as unknown as { getState: jest.Mock }
      ).getState.mockImplementation(() => mockCurrentState);

      const { result } = renderHook(() => useSearch(), { wrapper });
      expect(result.current.highlightedMenuItemId).toBe("menu-item-123");
    });
  });

  describe("setHighlightedMenuItemId", () => {
    it("should call store setHighlightedMenuItemId", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      act(() => {
        result.current.setHighlightedMenuItemId("menu-item-456");
      });

      expect(mockSetHighlightedMenuItemId).toHaveBeenCalledWith(
        "menu-item-456",
      );
    });

    it("should handle null to clear highlight", () => {
      const { result } = renderHook(() => useSearch(), { wrapper });

      act(() => {
        result.current.setHighlightedMenuItemId(null);
      });

      expect(mockSetHighlightedMenuItemId).toHaveBeenCalledWith(null);
    });
  });
});
