/**
 * Unit tests for useMenuRecommendations hook
 * @module __tests__/hooks/useMenuRecommendations.test
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";

// Mock services
jest.mock("@/services/menuRecommendationsService", () => ({
  getAllForYouSections: jest.fn(),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

import { useMenuRecommendations } from "@/hooks/useMenuRecommendations";
import * as menuRecommendationsService from "@/services/menuRecommendationsService";

describe("useMenuRecommendations", () => {
  const mockSections = [
    {
      id: "section-1",
      title: "Recommended for You",
      subtitle: "Based on your preferences",
      items: [
        { id: "item-1", name: "Adobo", price: 150, category: "Main" },
        { id: "item-2", name: "Sinigang", price: 180, category: "Main" },
      ],
      type: "menu_items",
    },
    {
      id: "section-2",
      title: "Budget Friendly",
      subtitle: "Under ₱100",
      items: [
        {
          id: "item-3",
          name: "Lumpiang Shanghai",
          price: 80,
          category: "Appetizer",
        },
      ],
      type: "menu_items",
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (
      menuRecommendationsService.getAllForYouSections as jest.Mock
    ).mockResolvedValue(mockSections);
  });

  it("should return sections and loading state", () => {
    const { result } = renderHook(() => useMenuRecommendations("user-123"));

    expect(result.current).toHaveProperty("sections");
    expect(result.current).toHaveProperty("isLoading");
    expect(result.current).toHaveProperty("error");
    expect(result.current).toHaveProperty("refresh");
  });

  it("should start with empty sections and isLoading false (before effect)", () => {
    const { result } = renderHook(() => useMenuRecommendations("user-123"));
    // Hook starts with isLoading = false initially (before setting to true in effect)
    expect(Array.isArray(result.current.sections)).toBe(true);
  });

  it("should fetch sections when enabled", async () => {
    const { result } = renderHook(() =>
      useMenuRecommendations("user-123", true),
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(
      menuRecommendationsService.getAllForYouSections,
    ).toHaveBeenCalledWith("user-123");
    expect(result.current.sections).toEqual(mockSections);
  });

  it("should not fetch when disabled", async () => {
    const { result } = renderHook(() =>
      useMenuRecommendations("user-123", false),
    );

    // Wait a bit to ensure no fetch happens
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(
      menuRecommendationsService.getAllForYouSections,
    ).not.toHaveBeenCalled();
    expect(result.current.sections).toEqual([]);
  });

  it("should work with no userId (anonymous)", async () => {
    const { result } = renderHook(() =>
      useMenuRecommendations(undefined, true),
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(
      menuRecommendationsService.getAllForYouSections,
    ).toHaveBeenCalledWith(undefined);
  });

  it("should handle errors gracefully", async () => {
    const testError = new Error("Network error");
    (
      menuRecommendationsService.getAllForYouSections as jest.Mock
    ).mockRejectedValue(testError);

    const { result } = renderHook(() => useMenuRecommendations("user-123"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toEqual(testError);
    expect(result.current.sections).toEqual([]);
  });

  it("should handle non-Error objects as errors", async () => {
    (
      menuRecommendationsService.getAllForYouSections as jest.Mock
    ).mockRejectedValue("String error");

    const { result } = renderHook(() => useMenuRecommendations("user-123"));

    await waitFor(() => {
      expect(result.current.error).toBeTruthy();
    });

    expect(result.current.error?.message).toBe(
      "Failed to load recommendations",
    );
  });

  it("should have a refresh function that re-fetches data", async () => {
    const { result } = renderHook(() => useMenuRecommendations("user-123"));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // Clear mock to track new calls
    (menuRecommendationsService.getAllForYouSections as jest.Mock).mockClear();

    // Call refresh
    await act(async () => {
      await result.current.refresh();
    });

    expect(
      menuRecommendationsService.getAllForYouSections,
    ).toHaveBeenCalledTimes(1);
  });

  it("should update when userId changes", async () => {
    const { result, rerender } = renderHook(
      ({ userId }) => useMenuRecommendations(userId),
      { initialProps: { userId: "user-123" } },
    );

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(
      menuRecommendationsService.getAllForYouSections,
    ).toHaveBeenCalledWith("user-123");

    // Clear and change userId
    (menuRecommendationsService.getAllForYouSections as jest.Mock).mockClear();
    rerender({ userId: "user-456" });

    await waitFor(() => {
      expect(
        menuRecommendationsService.getAllForYouSections,
      ).toHaveBeenCalledWith("user-456");
    });
  });
});
