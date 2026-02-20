/**
 * useMapData Hook
 *
 * Handles dining spot data fetching, filtering,
 * real-time synchronization, and GeoJSON conversion for the map.
 */

import { TIMING } from "@/constants/config";
import { useDebounce } from "@/hooks/useDebounce";
import { isOnline } from "@/services/networkDetector";
import {
  subscribeToCampusServicesChanges,
  subscribeToDiningSpotsChanges,
  subscribeToMenuItemsChanges,
  subscribeToReviewsChanges,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import {
  CampusService,
  DiningSpot,
  getCampusServicesForMap,
  getDiningSpotsOffline,
} from "@/services/restaurantService";
import { UnifiedSpot } from "@/types";
import { logger } from "@/utils/logger";
import { convertToGeoJSON } from "@/utils/mapClustering";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface UseMapDataOptions {
  userLocationRef: React.RefObject<{ latitude: number; longitude: number }>;
  userId?: string;
  showCampusServices?: boolean;
}

interface UseMapDataReturn {
  // Data
  diningSpots: DiningSpot[];
  campusServices: CampusService[];
  allSpots: UnifiedSpot[];
  filteredSpots: UnifiedSpot[];
  spotsGeoJSON: ReturnType<typeof convertToGeoJSON>;
  spotsById: Map<string, UnifiedSpot>;
  selectedSpot: UnifiedSpot | null;

  // Budget filter
  budget: string;
  maxBudget: number | undefined;
  handleBudgetChange: (value: string) => void;

  // Actions
  setSelectedSpot: React.Dispatch<React.SetStateAction<UnifiedSpot | null>>;
  handleSpotUpdate: (updatedSpot: UnifiedSpot) => void;
  refreshSpots: () => Promise<void>;

  // Status
  isOfflineMode: boolean;
}

/**
 * Hook for managing map dining spot data
 */
export function useMapData(options: UseMapDataOptions): UseMapDataReturn {
  const { userLocationRef, userId, showCampusServices = true } = options;

  // State
  const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
  const [campusServices, setCampusServices] = useState<CampusService[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<UnifiedSpot | null>(null);
  const [budget, setBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState<number | undefined>(undefined);
  const [isOfflineMode, setIsOfflineMode] = useState(!isOnline());

  // Debounced budget for API calls
  const debouncedBudget = useDebounce(budget, TIMING.DEBOUNCE_DELAY);

  // Refs for real-time subscriptions
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
  const fetchSpotsRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFetchInProgressRef = useRef(false);
  const hasPendingFetchRef = useRef(false);

  // Combine dining spots and campus services into unified spots with spot_type
  const allSpots = useMemo((): UnifiedSpot[] => {
    const diningWithType: UnifiedSpot[] = diningSpots.map((spot) => ({
      ...spot,
      spot_type: "dining" as const,
    }));

    const servicesWithType: UnifiedSpot[] = campusServices.map((spot) => ({
      ...spot,
      spot_type: "campus_service" as const,
    }));

    return [...diningWithType, ...servicesWithType];
  }, [diningSpots, campusServices]);

  // Filter spots based on campus services toggle
  const filteredSpots = useMemo(() => {
    if (showCampusServices) {
      return allSpots;
    }
    // Only show dining spots when campus services toggle is off
    return allSpots.filter((spot) => spot.spot_type === "dining");
  }, [allSpots, showCampusServices]);

  // Convert to GeoJSON for Mapbox
  const spotsGeoJSON = useMemo(
    () => convertToGeoJSON(filteredSpots),
    [filteredSpots],
  );

  // Create lookup map by ID
  const spotsById = useMemo(() => {
    const map = new Map<string, UnifiedSpot>();
    allSpots.forEach((spot) => map.set(spot.id, spot));
    return map;
  }, [allSpots]);

  // Handle budget input
  const handleBudgetChange = useCallback((value: string) => {
    setBudget(value);
  }, []);

  // Update maxBudget when debounced budget changes
  useEffect(() => {
    if (!debouncedBudget || debouncedBudget.trim() === "") {
      setMaxBudget(undefined);
      return;
    }

    const budgetNum = parseInt(debouncedBudget);
    if (isNaN(budgetNum) || budgetNum === 0) {
      setMaxBudget(undefined);
    } else {
      setMaxBudget(budgetNum);
    }
  }, [debouncedBudget]);

  // Fetch spots function
  const fetchSpots = useCallback(async () => {
    logger.log("[MapData] Fetching spots with filters:", {
      maxBudget,
      hasUser: !!userId,
      showCampusServices,
    });

    try {
      setIsOfflineMode(!isOnline());

      // Fetch both dining spots and campus services in parallel
      const [diningData, servicesData] = await Promise.all([
        getDiningSpotsOffline(maxBudget, "none", userLocationRef.current),
        getCampusServicesForMap(),
      ]);

      logger.log("[MapData] Loaded filtered spots:", {
        diningCount: diningData.length,
        servicesCount: servicesData.length,
        maxBudget,
      });

      setDiningSpots(diningData);
      setCampusServices(servicesData);
    } catch (error) {
      logger.error("[MapData] Error fetching spots:", error);

      // Fallback to cached data without filter
      try {
        const spots = await getDiningSpotsOffline(
          undefined,
          "none",
          userLocationRef.current,
        );

        logger.log("[MapData] Fallback spots loaded:", spots.length);
        setDiningSpots(spots);
      } catch (fallbackError) {
        logger.error("[MapData] Fallback also failed:", fallbackError);
      }
    }
  }, [maxBudget, userId, userLocationRef, showCampusServices]);

  const runFetchSpots = useCallback(async () => {
    if (isFetchInProgressRef.current) {
      hasPendingFetchRef.current = true;
      return;
    }

    do {
      hasPendingFetchRef.current = false;
      isFetchInProgressRef.current = true;
      try {
        await fetchSpots();
      } finally {
        isFetchInProgressRef.current = false;
      }
    } while (hasPendingFetchRef.current);
  }, [fetchSpots]);

  // Keep ref updated with latest fetchSpots
  useEffect(() => {
    fetchSpotsRef.current = runFetchSpots;
  }, [runFetchSpots]);

  // Fetch on filter changes
  useEffect(() => {
    void runFetchSpots();
  }, [runFetchSpots]);

  // Real-time synchronization
  useEffect(() => {
    logger.log("[MapData] Setting up real-time subscriptions");
    const shouldIncludeCampusService = (service: CampusService) => {
      return service.is_visible !== false;
    };

    const applyCampusServiceRealtimeChange = (payload: {
      eventType: "INSERT" | "UPDATE" | "DELETE";
      new: CampusService | null;
      old: CampusService | null;
    }) => {
      const targetId = payload.new?.id || payload.old?.id;
      if (!targetId) return;

      setCampusServices((prevServices) => {
        const existingIndex = prevServices.findIndex(
          (service) => service.id === targetId,
        );

        if (payload.eventType === "DELETE") {
          if (existingIndex === -1) return prevServices;
          return prevServices.filter((service) => service.id !== targetId);
        }

        if (!payload.new) return prevServices;

        const existingService =
          existingIndex >= 0 ? prevServices[existingIndex] : undefined;
        const mergedService = {
          ...existingService,
          ...payload.new,
        } as CampusService;

        if (!shouldIncludeCampusService(mergedService)) {
          if (existingIndex === -1) return prevServices;
          return prevServices.filter((service) => service.id !== targetId);
        }

        if (existingIndex === -1) {
          return [mergedService, ...prevServices];
        }

        const nextServices = [...prevServices];
        nextServices[existingIndex] = mergedService;
        return nextServices;
      });

      setSelectedSpot((prevSpot) => {
        if (
          !prevSpot ||
          prevSpot.id !== targetId ||
          prevSpot.spot_type !== "campus_service"
        ) {
          return prevSpot;
        }

        if (payload.eventType === "DELETE") {
          return null;
        }

        if (!payload.new) return prevSpot;

        const mergedSelectedSpot = {
          ...prevSpot,
          ...payload.new,
          spot_type: "campus_service" as const,
        };

        if (!shouldIncludeCampusService(mergedSelectedSpot as CampusService)) {
          return null;
        }

        return mergedSelectedSpot;
      });
    };

    const scheduleRefresh = () => {
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
      refreshTimeoutRef.current = setTimeout(() => {
        void fetchSpotsRef.current();
      }, 300);
    };

    const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
      logger.log("[MapData] Food spot changed, refreshing:", payload.eventType);
      scheduleRefresh();
    });

    const reviewsChannel = subscribeToReviewsChanges((payload) => {
      logger.log("[MapData] Review changed, refreshing:", payload.eventType);
      scheduleRefresh();
    });

    const campusServicesChannel = subscribeToCampusServicesChanges((payload) => {
      logger.log(
        "[MapData] Campus service changed, refreshing:",
        payload.eventType,
      );
      applyCampusServiceRealtimeChange({
        eventType: payload.eventType,
        new: payload.new as CampusService | null,
        old: payload.old as CampusService | null,
      });
      scheduleRefresh();
    });

    const menuItemsChannel = subscribeToMenuItemsChanges((payload) => {
      logger.log("[MapData] Menu item changed, refreshing:", payload.eventType);
      scheduleRefresh();
    });

    realtimeChannelsRef.current = [
      diningSpotsChannel,
      reviewsChannel,
      campusServicesChannel,
      menuItemsChannel,
    ];

    return () => {
      logger.log("[MapData] Cleaning up real-time subscriptions");
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
        refreshTimeoutRef.current = null;
      }
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, []);

  // Handle spot updates from child components
  const handleSpotUpdate = useCallback((updatedSpot: UnifiedSpot) => {
    if (updatedSpot.spot_type === "dining") {
      setDiningSpots((prevSpots) =>
        prevSpots.map((spot) =>
          spot.id === updatedSpot.id ? updatedSpot : spot,
        ),
      );
    } else {
      setCampusServices((prevSpots) =>
        prevSpots.map((spot) =>
          spot.id === updatedSpot.id ? updatedSpot : spot,
        ),
      );
    }

    setSelectedSpot((prevSpot) =>
      prevSpot?.id === updatedSpot.id ? updatedSpot : prevSpot,
    );
  }, []);

  return {
    // Data
    diningSpots,
    campusServices,
    allSpots,
    filteredSpots,
    spotsGeoJSON,
    spotsById,
    selectedSpot,

    // Budget filter
    budget,
    maxBudget,
    handleBudgetChange,

    // Actions
    setSelectedSpot,
    handleSpotUpdate,
    refreshSpots: runFetchSpots,

    // Status
    isOfflineMode,
  };
}

export default useMapData;
