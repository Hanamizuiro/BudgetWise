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
    subscribeToDiningSpotsChanges,
    subscribeToReviewsChanges,
    unsubscribeChannel,
} from "@/services/realtimeSync";
import {
    DiningSpot,
    getDiningSpotsOffline,
} from "@/services/restaurantService";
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
  filteredSpots: DiningSpot[];
  spotsGeoJSON: ReturnType<typeof convertToGeoJSON>;
  spotsById: Map<string, DiningSpot>;
  selectedSpot: DiningSpot | null;
  
  // Budget filter
  budget: string;
  maxBudget: number | undefined;
  handleBudgetChange: (value: string) => void;
  
  // Actions
  setSelectedSpot: React.Dispatch<React.SetStateAction<DiningSpot | null>>;
  handleSpotUpdate: (updatedSpot: DiningSpot) => void;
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
  const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
  const [budget, setBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState<number | undefined>(undefined);
  const [isOfflineMode, setIsOfflineMode] = useState(!isOnline());

  // Debounced budget for API calls
  const debouncedBudget = useDebounce(budget, TIMING.DEBOUNCE_DELAY);

  // Refs for real-time subscriptions
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
  const fetchSpotsRef = useRef<() => Promise<void>>(() => Promise.resolve());

  // Filter spots based on campus services toggle
  const filteredSpots = useMemo(() => {
    if (showCampusServices) {
      return diningSpots;
    }
    return diningSpots.filter(
      (spot) => !spot.spot_type || spot.spot_type === "dining"
    );
  }, [diningSpots, showCampusServices]);

  // Convert to GeoJSON for Mapbox
  const spotsGeoJSON = useMemo(
    () => convertToGeoJSON(filteredSpots),
    [filteredSpots]
  );

  // Create lookup map by ID
  const spotsById = useMemo(() => {
    const map = new Map<string, DiningSpot>();
    diningSpots.forEach((spot) => map.set(spot.id, spot));
    return map;
  }, [diningSpots]);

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
      budgetString: budget,
      hasUser: !!userId,
    });

    try {
      setIsOfflineMode(!isOnline());

      const spots = await getDiningSpotsOffline(
        maxBudget,
        "none",
        userLocationRef.current
      );

      logger.log("[MapData] Loaded filtered spots:", {
        count: spots.length,
        maxBudget,
        firstFewSpots: spots
          .slice(0, 3)
          .map((s) => ({ id: s.id, name: s.name, min_price: s.min_price })),
      });

      setDiningSpots(spots);
    } catch (error) {
      logger.error("[MapData] Error fetching food spots:", error);
      
      // Fallback to cached data without filter
      const spots = await getDiningSpotsOffline(
        undefined,
        "none",
        userLocationRef.current
      );
      
      logger.log("[MapData] Fallback spots loaded:", spots.length);
      setDiningSpots(spots);
    }
  }, [maxBudget, budget, userId, userLocationRef]);

  // Keep ref updated with latest fetchSpots
  useEffect(() => {
    fetchSpotsRef.current = fetchSpots;
  }, [fetchSpots]);

  // Fetch on filter changes
  useEffect(() => {
    fetchSpots();
  }, [fetchSpots]);

  // Real-time synchronization
  useEffect(() => {
    logger.log("[MapData] Setting up real-time subscriptions");

    const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
      logger.log("[MapData] Food spot changed, refreshing:", payload.eventType);
      fetchSpotsRef.current();
    });

    const reviewsChannel = subscribeToReviewsChanges((payload) => {
      logger.log("[MapData] Review changed, refreshing:", payload.eventType);
      fetchSpotsRef.current();
    });

    realtimeChannelsRef.current = [diningSpotsChannel, reviewsChannel];

    return () => {
      logger.log("[MapData] Cleaning up real-time subscriptions");
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, []);

  // Handle spot updates from child components
  const handleSpotUpdate = useCallback((updatedSpot: DiningSpot) => {
    setDiningSpots((prevSpots) =>
      prevSpots.map((spot) => (spot.id === updatedSpot.id ? updatedSpot : spot))
    );

    setSelectedSpot((prevSpot) =>
      prevSpot?.id === updatedSpot.id ? updatedSpot : prevSpot
    );
  }, []);

  return {
    // Data
    diningSpots,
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
    refreshSpots: fetchSpots,

    // Status
    isOfflineMode,
  };
}

export default useMapData;
