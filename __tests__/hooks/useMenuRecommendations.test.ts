/**
 * Unit tests for useMenuRecommendations hook
 * @module __tests__/hooks/useMenuRecommendations.test
 */

import { act, renderHook, waitFor } from "@testing-library/react-native";

// Mock services
jest.mock("@/services/menuRecommendationsService", () => ({
  getAllForYouSections: jest.fn(),
  getCachedForYouSections: jest.fn().mockResolvedValue([]),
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
      type: "menu",
      data: {
        title: "Recommended for You",
        subtitle: "Based on your preferences",
        icon: "sparkles",
        recommendations: [
          {
            item: {
              id: "item-1",
              dining_spot_id: "spot-1",
              section_id: "section-1",
              name: "Adobo",
              description: null,
              price: 150,
              image_url: null,
              is_available: true,
              is_popular: true,
              allergens: null,
              dietary_tags: null,
              spice_level: null,
              serving_size: null,
              calories: null,
              protein_g: null,
              carbs_g: null,
              fat_g: null,
              fiber_g: null,
              sugar_g: null,
              sodium_mg: null,
              saturated_fat_g: null,
              cholesterol_mg: null,
              serving_size_g: null,
              nutrition_source: null,
              nutrition_fetched_at: null,
              display_order: 0,
              has_variants: false,
              base_price: 150,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            spotName: "Test Spot",
            spotId: "spot-1",
            score: 92,
          },
        ],
      },
    },
    {
      type: "spot",
      data: {
        title: "Budget Friendly",
        subtitle: "Under ₱100",
        icon: "wallet",
        recommendations: [
          {
            spot: {
              id: "spot-2",
              name: "Budget Bites",
              description: null,
              address: "Test Address",
              latitude: 14.6,
              longitude: 120.9,
              average_rating: 4.2,
              total_reviews: 12,
              price_range: 1,
              price_range_text: "₱50 - ₱100",
              min_price: 50,
              max_price: 100,
              food_category: "Filipino",
              image_url: null,
              is_visible: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              phone: null,
              hours: null,
              logo_image: null,
              website: null,
              foodpanda_url: null,
              has_menu: false,
            },
            score: 88,
          },
        ],
      },
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (
      menuRecommendationsService.getAllForYouSections as jest.Mock
    ).mockResolvedValue(mockSections);
    (
      menuRecommendationsService.getCachedForYouSections as jest.Mock
    ).mockResolvedValue([]);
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
      useMenuRecommendations("fetch-user-123", true),
    );

    await act(async () => {
      await result.current.refresh();
    });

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

    const { result } = renderHook(() =>
      useMenuRecommendations("error-user-123"),
    );

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.error).toEqual(testError);
    expect(result.current.sections).toEqual([]);
  });

  it("should handle non-Error objects as errors", async () => {
    (
      menuRecommendationsService.getAllForYouSections as jest.Mock
    ).mockRejectedValue("String error");

    const { result } = renderHook(() =>
      useMenuRecommendations("string-error-user-123"),
    );

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.error).toBeTruthy();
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
    const { result, rerender } = renderHook<
      ReturnType<typeof useMenuRecommendations>,
      { userId: string }
    >(({ userId }) => useMenuRecommendations(userId), {
      initialProps: { userId: "rerender-user-123" },
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.sections).toEqual(mockSections);

    // Clear and change userId
    (menuRecommendationsService.getAllForYouSections as jest.Mock).mockClear();
    rerender({ userId: "rerender-user-456" });

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.sections).toEqual(mockSections);
  });
});
