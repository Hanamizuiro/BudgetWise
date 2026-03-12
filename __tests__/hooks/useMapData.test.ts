/**
 * Unit tests for useMapData hook
 * @module __tests__/hooks/useMapData.test
 */

import { act, renderHook } from "@testing-library/react-native";

import { useMapData } from "@/hooks/useMapData";
import { isOnline } from "@/services/networkDetector";
import {
  getCampusServicesForMap,
  getDiningSpotsOffline,
} from "@/services/restaurantService";
import { UnifiedSpot } from "@/types";

// Mock dependencies
jest.mock("@/hooks/useDebounce", () => ({
  useDebounce: jest.fn((value) => value),
}));

jest.mock("@/hooks/useDomainRealtime", () => ({
  useDomainRealtime: jest.fn(),
}));

jest.mock("@/hooks/useRealtimeRefresh", () => ({
  useRealtimeRefresh: jest.fn(),
}));

jest.mock("@/services/networkDetector", () => ({
  isOnline: jest.fn(() => true),
  subscribeToNetworkChanges: jest.fn(() => jest.fn()),
}));

jest.mock("@/services/realtimeSync", () => ({
  subscribeToDiningSpotsChanges: jest
    .fn()
    .mockReturnValue({ unsubscribe: jest.fn() }),
  subscribeToReviewsChanges: jest
    .fn()
    .mockReturnValue({ unsubscribe: jest.fn() }),
  subscribeToTableSet: jest.fn().mockReturnValue([]),
  unsubscribeChannel: jest.fn(),
}));

jest.mock("@/services/restaurantService", () => ({
  getDiningSpotsOffline: jest.fn().mockResolvedValue([]),
  getCampusServicesForMap: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

jest.mock("@/utils/mapClustering", () => ({
  convertToGeoJSON: jest.fn((spots) => ({
    type: "FeatureCollection",
    features: spots.map((s: any) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [
          s.longitude ?? s.location?.lng,
          s.latitude ?? s.location?.lat,
        ],
      },
      properties: { id: s.id, name: s.name },
    })),
  })),
}));

jest.mock("@/constants/config", () => ({
  TIMING: {
    DEBOUNCE_DELAY: 300,
  },
  LIMITS: {
    MAX_COMMENT_LENGTH: 200,
  },
}));

describe("useMapData", () => {
  const mockSpots: UnifiedSpot[] = [
    {
      id: "spot-1",
      name: "Restaurant 1",
      description: null,
      address: "123 Test St",
      latitude: 14.5,
      longitude: 121.0,
      spot_type: "dining",
      service_category: null,
      price_range: 2,
      min_price: 50,
      max_price: 200,
      price_range_text: "₱50 - ₱200",
      food_category: "Filipino",
      image_url: null,
      logo_image: null,
      phone: null,
      website: null,
      foodpanda_url: null,
      hours: null,
      average_rating: 4.0,
      total_reviews: 5,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "spot-2",
      name: "Restaurant 2",
      description: null,
      address: "456 Test Ave",
      latitude: 14.51,
      longitude: 121.01,
      spot_type: "dining",
      service_category: null,
      price_range: 3,
      min_price: 100,
      max_price: 400,
      price_range_text: "₱100 - ₱400",
      food_category: "Fast Food",
      image_url: null,
      logo_image: null,
      phone: null,
      website: null,
      foodpanda_url: null,
      hours: null,
      average_rating: 4.5,
      total_reviews: 10,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "spot-3",
      name: "Campus Service",
      description: null,
      address: "789 Campus Rd",
      latitude: 14.52,
      longitude: 121.02,
      spot_type: "campus_service",
      service_category: "printing",
      price_range: 1,
      min_price: 5,
      max_price: 50,
      price_range_text: "₱5 - ₱50",
      food_category: null,
      image_url: null,
      logo_image: null,
      phone: null,
      website: null,
      foodpanda_url: null,
      hours: null,
      average_rating: 4.2,
      total_reviews: 3,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];

  const userLocationRef = { current: { latitude: 14.5, longitude: 121.0 } };
  const mockDiningSpots = mockSpots.filter(
    (spot) => spot.spot_type === "dining",
  );
  const mockCampusServices = mockSpots.filter(
    (spot) => spot.spot_type === "campus_service",
  );

  const renderMapDataHook = async (
    options: Partial<Parameters<typeof useMapData>[0]> = {},
  ) => {
    const rendered = renderHook(() =>
      useMapData({ userLocationRef, ...options }),
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    return rendered;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (getDiningSpotsOffline as jest.Mock).mockResolvedValue(mockDiningSpots);
    (getCampusServicesForMap as jest.Mock).mockResolvedValue(
      mockCampusServices,
    );
    (isOnline as jest.Mock).mockReturnValue(true);
  });

  it("should return loaded state", async () => {
    const { result } = await renderMapDataHook();

    expect(result.current.diningSpots).toEqual(mockDiningSpots);
    expect(result.current.filteredSpots).toEqual(mockSpots);
    expect(result.current.selectedSpot).toBeNull();
    expect(result.current.budget).toBe("");
    expect(result.current.isOfflineMode).toBe(false);
  });

  it("should have all required return properties", async () => {
    const { result } = await renderMapDataHook();

    expect(result.current).toHaveProperty("diningSpots");
    expect(result.current).toHaveProperty("filteredSpots");
    expect(result.current).toHaveProperty("spotsGeoJSON");
    expect(result.current).toHaveProperty("spotsById");
    expect(result.current).toHaveProperty("selectedSpot");
    expect(result.current).toHaveProperty("budget");
    expect(result.current).toHaveProperty("maxBudget");
    expect(result.current).toHaveProperty("handleBudgetChange");
    expect(result.current).toHaveProperty("setSelectedSpot");
    expect(result.current).toHaveProperty("handleSpotUpdate");
    expect(result.current).toHaveProperty("refreshSpots");
    expect(result.current).toHaveProperty("isOfflineMode");
  });

  describe("handleBudgetChange", () => {
    it("should update budget", async () => {
      const { result } = await renderMapDataHook();

      act(() => {
        result.current.handleBudgetChange("150");
      });

      expect(result.current.budget).toBe("150");
    });
  });

  describe("setSelectedSpot", () => {
    it("should update selected spot", async () => {
      const { result } = await renderMapDataHook();

      act(() => {
        result.current.setSelectedSpot(mockSpots[0]);
      });

      expect(result.current.selectedSpot).toEqual(mockSpots[0]);
    });

    it("should clear selected spot", async () => {
      const { result } = await renderMapDataHook();

      act(() => {
        result.current.setSelectedSpot(mockSpots[0]);
      });

      act(() => {
        result.current.setSelectedSpot(null);
      });

      expect(result.current.selectedSpot).toBeNull();
    });
  });

  describe("filteredSpots", () => {
    it("should filter out campus services when showCampusServices is false", async () => {
      const { result } = await renderMapDataHook({ showCampusServices: false });

      expect(result.current.filteredSpots).toEqual(mockDiningSpots);
    });

    it("should include all spots when showCampusServices is true", async () => {
      const { result } = await renderMapDataHook({ showCampusServices: true });

      expect(result.current.filteredSpots).toEqual(mockSpots);
    });
  });

  describe("spotsGeoJSON", () => {
    it("should convert spots to GeoJSON", async () => {
      const { result } = await renderMapDataHook();

      expect(result.current.spotsGeoJSON).toBeDefined();
      expect(result.current.spotsGeoJSON.type).toBe("FeatureCollection");
      expect(result.current.spotsGeoJSON.features).toHaveLength(3);
    });
  });

  describe("spotsById", () => {
    it("should return a Map", async () => {
      const { result } = await renderMapDataHook();

      expect(result.current.spotsById).toBeInstanceOf(Map);
      expect(result.current.spotsById.size).toBe(3);
    });
  });

  describe("handleSpotUpdate", () => {
    it("should be a function", async () => {
      const { result } = await renderMapDataHook();

      expect(typeof result.current.handleSpotUpdate).toBe("function");
    });
  });

  describe("refreshSpots", () => {
    it("should be a function", async () => {
      const { result } = await renderMapDataHook();

      expect(typeof result.current.refreshSpots).toBe("function");
    });

    it("should return a promise", async () => {
      const { result } = await renderMapDataHook();

      const refreshPromise = result.current.refreshSpots();
      expect(refreshPromise).toBeInstanceOf(Promise);
      await act(async () => {
        await refreshPromise;
      });
    });
  });

  describe("isOfflineMode", () => {
    it("should return true when offline", async () => {
      (isOnline as jest.Mock).mockReturnValue(false);

      const { result } = await renderMapDataHook();

      expect(result.current.isOfflineMode).toBe(true);
    });

    it("should return false when online", async () => {
      (isOnline as jest.Mock).mockReturnValue(true);

      const { result } = await renderMapDataHook();

      expect(result.current.isOfflineMode).toBe(false);
    });
  });
});
