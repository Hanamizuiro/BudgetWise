import NavigationPanel from "@/components/features/map/NavigationPanel";
import SearchBar from "@/components/features/map/SearchBar";
import RestaurantBottomSheet from "@/components/features/restaurant/RestaurantBottomSheet";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { LOCATION, NAVIGATION, TIMING } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useMapFocus } from "@/contexts/MapFocusContext";
import { useTheme } from "@/contexts/ThemeContext";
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
import { LineStringGeometry, RouteFeature, RouteStep } from "@/types";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import {
  clusterCircleColor,
  clusterCircleRadius,
  convertToGeoJSON,
  heatmapConfig,
} from "@/utils/mapClustering";
import { Ionicons } from "@expo/vector-icons";
import BottomSheet from "@gorhom/bottom-sheet";
import { RealtimeChannel } from "@supabase/supabase-js";
import Constants from "expo-constants";
import * as Location from "expo-location";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

// Initialize Mapbox with error handling, but guard against module load failures so tabs can still register
const mapboxToken =
  Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
  "pk.PLACEHOLDER";

let MapView: any = null;
let Camera: any = null;
let LocationPuck: any = null;
let ShapeSource: any = null;
let LineLayer: any = null;
let CircleLayer: any = null;
let SymbolLayer: any = null;
let HeatmapLayer: any = null;
let Images: any = null;
let MarkerView: any = null;
let mapboxInitializationError: Error | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rawMapboxModule = require("@rnmapbox/maps");
  const MapboxModule = rawMapboxModule?.default ?? rawMapboxModule;

  logger.log("[Map] Attempting to initialize Mapbox module");

  if (!mapboxToken || mapboxToken === "pk.PLACEHOLDER") {
    logger.error("[Map] CRITICAL: Mapbox access token is missing!");
    logger.error(
      "[Map] Map functionality will be limited. Check EAS Secrets configuration."
    );
  } else {
    logger.log(
      "[Map] Mapbox token found:",
      mapboxToken.substring(0, 10) + "..."
    );
  }

  if (typeof MapboxModule?.setAccessToken === "function") {
    try {
      MapboxModule.setAccessToken(mapboxToken);
      logger.log("[Map] Mapbox.setAccessToken() executed");
    } catch (error) {
      logger.error("[Map] Mapbox.setAccessToken() threw an error:", error);
    }
  } else {
    logger.error("[Map] Mapbox module did not expose setAccessToken");
  }

  MapView = MapboxModule?.MapView ?? null;
  Camera = MapboxModule?.Camera ?? null;
  LocationPuck = MapboxModule?.LocationPuck ?? null;
  ShapeSource = MapboxModule?.ShapeSource ?? null;
  LineLayer = MapboxModule?.LineLayer ?? null;
  CircleLayer = MapboxModule?.CircleLayer ?? null;
  SymbolLayer = MapboxModule?.SymbolLayer ?? null;
  HeatmapLayer = MapboxModule?.HeatmapLayer ?? null;
  Images = MapboxModule?.Images ?? null;
  MarkerView = MapboxModule?.MarkerView ?? null;

  logger.log("[Map] Mapbox components availability check:", {
    MapView: !!MapView,
    Camera: !!Camera,
    LocationPuck: !!LocationPuck,
    ShapeSource: !!ShapeSource,
    LineLayer: !!LineLayer,
    CircleLayer: !!CircleLayer,
    SymbolLayer: !!SymbolLayer,
    HeatmapLayer: !!HeatmapLayer,
    Images: !!Images,
  });
} catch (error) {
  mapboxInitializationError = error as Error;
  logger.error("[Map] Failed to load Mapbox module:", error);
}

const BSU_COORDINATES = [
  LOCATION.BSU_COORDINATES.longitude,
  LOCATION.BSU_COORDINATES.latitude,
]; // [longitude, latitude]

const MapScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { request: focusRequest, clearRequest } = useMapFocus();
  const { showAlert, AlertComponent } = useCustomAlert();

  // State management with TypeScript types
  const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
  const [budget, setBudget] = useState<string>(""); // Budget input string for search bar
  const [maxBudget, setMaxBudget] = useState<number | undefined>(undefined); // Actual peso amount for filtering (e.g., 50, 100, 200)

  // Debounce budget input to prevent excessive API calls (Performance Optimization)
  const debouncedBudget = useDebounce(budget, TIMING.DEBOUNCE_DELAY);

  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  }>({
    latitude: BSU_COORDINATES[1],
    longitude: BSU_COORDINATES[0],
  });
  const [routeGeoJSON, setRouteGeoJSON] = useState<RouteFeature | null>(null);
  const [fullRouteGeometry, setFullRouteGeometry] =
    useState<LineStringGeometry | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [distanceToDestination, setDistanceToDestination] = useState<
    number | null
  >(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] =
    useState<number>(0);
  const [totalRouteDuration, setTotalRouteDuration] = useState<number>(0);
  const [totalRouteDistance, setTotalRouteDistance] = useState<number>(0);
  const [isMapReady, setIsMapReady] = useState(false);
  // Track offline mode for potential UI indicators
  const [, setIsOfflineMode] = useState(!isOnline());
  // Heatmap toggle for affordability visualization
  const [showHeatmap, setShowHeatmap] = useState(false);
  // Campus services toggle to show/hide non-food spots
  const [showCampusServices, setShowCampusServices] = useState(true);

  // Real-time sync refs
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

  // Track if component is mounted to prevent memory leaks
  const isMountedRef = useRef(true);

  // Use ref for fetchSpots to avoid recreating subscriptions when fetchSpots changes
  const fetchSpotsRef = useRef<() => Promise<void>>(() => Promise.resolve());

  // Use ref for userLocation to avoid triggering fetchSpots on every location update
  const userLocationRef = useRef<{ latitude: number; longitude: number }>({
    latitude: BSU_COORDINATES[1],
    longitude: BSU_COORDINATES[0],
  });

  // Bottom sheet setup
  const sheetRef = useRef<BottomSheet>(null);
  const cameraRef = useRef<any>(null);
  const snapPoints = useMemo(() => ["25%", "50%", "90%"], []);

  // Filter spots based on campus services toggle, then convert to GeoJSON
  const filteredSpots = useMemo(() => {
    if (showCampusServices) {
      return diningSpots; // Show all spots
    }
    // Filter out campus services, show only dining spots
    return diningSpots.filter(
      (spot) => !spot.spot_type || spot.spot_type === "dining"
    );
  }, [diningSpots, showCampusServices]);

  // Convert filtered dining spots to GeoJSON for clustering
  const spotsGeoJSON = useMemo(
    () => convertToGeoJSON(filteredSpots),
    [filteredSpots]
  );

  // Lookup map for quick spot retrieval when cluster marker is tapped
  const spotsById = useMemo(() => {
    const map = new Map<string, DiningSpot>();
    diningSpots.forEach((spot) => map.set(spot.id, spot));
    return map;
  }, [diningSpots]);

  const safeSetCamera = useCallback(
    (config: Record<string, unknown>) => {
      if (!isMapReady || !cameraRef.current) return;
      cameraRef.current.setCamera(config);
    },
    [isMapReady]
  );

  // Calculate distance between two coordinates (Haversine formula)
  const calculateDistance = useCallback(
    (lat1: number, lon1: number, lat2: number, lon2: number): number => {
      const R = 6371e3; // Earth's radius in meters
      const φ1 = (lat1 * Math.PI) / 180;
      const φ2 = (lat2 * Math.PI) / 180;
      const Δφ = ((lat2 - lat1) * Math.PI) / 180;
      const Δλ = ((lon2 - lon1) * Math.PI) / 180;

      const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

      return R * c; // Distance in meters
    },
    []
  );

  // Trim route to show only remaining path ahead of user
  // Also returns the remaining distance along the route
  const getTrimmedRoute = useCallback(
    (
      fullGeometry: LineStringGeometry | null,
      userLat: number,
      userLng: number
    ): { geometry: LineStringGeometry | null; remainingDistance: number } => {
      if (
        !fullGeometry ||
        !fullGeometry.coordinates ||
        fullGeometry.coordinates.length === 0
      ) {
        return { geometry: fullGeometry, remainingDistance: 0 };
      }

      const coords = fullGeometry.coordinates;
      let closestIndex = 0;
      let minDistance = Infinity;

      // Find closest point on route to user's current location
      for (let i = 0; i < coords.length; i++) {
        const [lng, lat] = coords[i];
        const dist = calculateDistance(userLat, userLng, lat, lng);
        if (dist < minDistance) {
          minDistance = dist;
          closestIndex = i;
        }
      }

      // Calculate remaining distance along the route from closest point to end
      let remainingDistance = 0;
      for (let i = closestIndex; i < coords.length - 1; i++) {
        const [lng1, lat1] = coords[i];
        const [lng2, lat2] = coords[i + 1];
        remainingDistance += calculateDistance(lat1, lng1, lat2, lng2);
      }

      // Return only coordinates from closest point onwards (path ahead)
      return {
        geometry: {
          ...fullGeometry,
          coordinates: coords.slice(closestIndex),
        },
        remainingDistance,
      };
    },
    [calculateDistance]
  );

  // Focus camera on BSU once the map has finished loading
  useEffect(() => {
    if (!isMapReady) {
      return;
    }

    const timer = setTimeout(() => {
      safeSetCamera({
        centerCoordinate: BSU_COORDINATES,
        zoomLevel: 15,
        pitch: 0,
        animationDuration: 1000,
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [isMapReady, safeSetCamera]);

  // Subscribe to real-time location updates
  useEffect(() => {
    // Set mounted flag on mount
    isMountedRef.current = true;

    let subscriber: Location.LocationSubscription | null = null;

    const startWatching = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          logger.warn("Location permission not granted");
          return;
        }

        subscriber = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Highest,
            timeInterval: 1000, // Update every second during navigation
            distanceInterval: 2,
          },
          (loc) => {
            // Guard against state updates after unmount (memory leak prevention)
            if (!isMountedRef.current) return;

            if (loc && loc.coords) {
              const newLocation = {
                latitude: loc.coords.latitude,
                longitude: loc.coords.longitude,
              };

              // Update both state (for display) and ref (for fetchSpots)
              setUserLocation(newLocation);
              userLocationRef.current = newLocation;

              // Update navigation progress if navigating
              if (
                isNavigating &&
                routeSteps.length > 0 &&
                currentStepIndex < routeSteps.length
              ) {
                const currentStep = routeSteps[currentStepIndex];
                if (currentStep && currentStep.maneuver) {
                  const stepLocation = currentStep.maneuver.location;
                  if (stepLocation) {
                    const distanceToManeuver = calculateDistance(
                      newLocation.latitude,
                      newLocation.longitude,
                      stepLocation[1],
                      stepLocation[0]
                    );

                    // Auto-advance to next step if within threshold of maneuver
                    if (
                      distanceToManeuver < NAVIGATION.STEP_ADVANCE_THRESHOLD &&
                      currentStepIndex < routeSteps.length - 1
                    ) {
                      logger.log(
                        "[Map] Advancing to next step:",
                        currentStepIndex + 1
                      );
                      setCurrentStepIndex(currentStepIndex + 1);
                    }
                  }
                }

                // Trim route to show only path ahead and get accurate remaining distance
                if (fullRouteGeometry) {
                  const { geometry: trimmedGeometry, remainingDistance } =
                    getTrimmedRoute(
                      fullRouteGeometry,
                      newLocation.latitude,
                      newLocation.longitude
                    );

                  if (trimmedGeometry) {
                    // Update route display
                    setRouteGeoJSON({
                      type: "Feature",
                      properties: {},
                      geometry: trimmedGeometry,
                    });

                    // Update remaining distance (along route, not straight line)
                    setDistanceToDestination(remainingDistance);

                    // Calculate remaining time based on distance traveled
                    // Use average walking speed of ~5 km/h (83.33 m/min) if we don't have original data
                    if (totalRouteDistance > 0 && totalRouteDuration > 0) {
                      const progressRatio =
                        remainingDistance / totalRouteDistance;
                      const newEstimatedTime = Math.round(
                        totalRouteDuration * progressRatio
                      );
                      setEstimatedTimeRemaining(newEstimatedTime);
                    } else {
                      // Fallback: assume average walking speed of 5 km/h
                      const walkingSpeedMps = 5000 / 3600; // ~1.39 m/s
                      setEstimatedTimeRemaining(
                        Math.round(remainingDistance / walkingSpeedMps)
                      );
                    }
                  }
                }
              }
            }
          }
        );
      } catch (err) {
        logger.error("Error starting location watch:", err);
      }
    };

    startWatching();

    return () => {
      // Mark as unmounted to prevent state updates
      isMountedRef.current = false;
      if (subscriber) {
        subscriber.remove();
      }
    };
  }, [
    isNavigating,
    routeSteps,
    currentStepIndex,
    totalRouteDistance,
    totalRouteDuration,
    calculateDistance,
    fullRouteGeometry,
    getTrimmedRoute,
  ]);

  // Handle budget input - convert to actual peso amount for filtering
  const handleBudgetChange = useCallback((value: string) => {
    setBudget(value);
  }, []);

  // Update maxBudget when debounced budget changes (prevents excessive API calls)
  useEffect(() => {
    // If empty or just whitespace, clear the filter
    if (!debouncedBudget || debouncedBudget.trim() === "") {
      setMaxBudget(undefined); // No filter - show all restaurants
      return;
    }

    // Parse budget as actual peso amount
    const budgetNum = parseInt(debouncedBudget);

    // If not a valid number or 0, clear filter
    if (isNaN(budgetNum) || budgetNum === 0) {
      setMaxBudget(undefined); // No filter - show all restaurants
    } else {
      setMaxBudget(budgetNum); // Filter by actual budget amount (e.g., 10, 50, 100 pesos)
    }
  }, [debouncedBudget]);

  // Fetch data based on budget changes
  // Note: Using userLocationRef instead of userLocation state to avoid refetching on every location update
  const fetchSpots = useCallback(async () => {
    const userId = user?.id;

    logger.log("[Map] Fetching spots with filters:", {
      maxBudget,
      budgetString: budget,
      hasUser: !!userId,
    });

    try {
      // Update offline mode indicator
      setIsOfflineMode(!isOnline());

      // Use offline-enabled function with ref location
      const spots = await getDiningSpotsOffline(
        maxBudget,
        "none",
        userLocationRef.current
      );
      logger.log("[Map] Loaded filtered spots:", {
        count: spots.length,
        maxBudget,
        firstFewSpots: spots
          .slice(0, 3)
          .map((s) => ({ id: s.id, name: s.name, min_price: s.min_price })),
      });
      setDiningSpots(spots);
    } catch (error) {
      logger.error("[Map] Error fetching dining spots:", error);
      // On error, try to get cached data without filter
      const spots = await getDiningSpotsOffline(
        undefined,
        "none",
        userLocationRef.current
      );
      logger.log("[Map] Fallback spots loaded:", spots.length);
      setDiningSpots(spots);
    }
  }, [maxBudget, budget, user?.id]); // Added budget to see the string value

  // Keep ref updated with latest fetchSpots
  useEffect(() => {
    fetchSpotsRef.current = fetchSpots;
  }, [fetchSpots]);

  useEffect(() => {
    fetchSpots();
  }, [fetchSpots]);

  // Real-time synchronization: Refresh data when admin updates database
  // Using ref to avoid recreating subscriptions when fetchSpots changes
  useEffect(() => {
    logger.log("[Map] Setting up real-time subscriptions");

    // Subscribe to dining spots changes - use ref to get latest fetchSpots
    const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
      logger.log(
        "[Map] Dining spot changed, refreshing data:",
        payload.eventType
      );
      fetchSpotsRef.current();
    });

    // Subscribe to reviews changes (affects ratings)
    const reviewsChannel = subscribeToReviewsChanges((payload) => {
      logger.log("[Map] Review changed, refreshing data:", payload.eventType);
      fetchSpotsRef.current();
    });

    realtimeChannelsRef.current = [diningSpotsChannel, reviewsChannel];

    // Cleanup subscriptions on unmount
    return () => {
      logger.log("[Map] Cleaning up real-time subscriptions");
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, []); // Empty deps - subscriptions created once, use ref for latest callback

  // **OPTIMIZED: Ultra-responsive marker press handler**
  // Uses requestAnimationFrame and batched updates for instant feedback
  const handleMarkerPress = useCallback(
    (spot: DiningSpot, menuItemId?: string) => {
      // Immediate haptic feedback (non-blocking)
      haptics.light();

      // Store menu item ID if provided (for deep linking)
      if (menuItemId) {
        (spot as any)._highlightedMenuItemId = menuItemId;
      }

      logger.log("[Map] Marker pressed:", spot.name);

      // Set selected spot and open bottom sheet immediately
      // Removed requestAnimationFrame wrapper for better Android compatibility
      setSelectedSpot(spot);

      // Use setTimeout to ensure state update is processed before snapToIndex
      setTimeout(() => {
        sheetRef.current?.snapToIndex(0);
      }, 0);

      // Camera animation with reduced duration for snappier feel
      safeSetCamera({
        centerCoordinate: [spot.longitude, spot.latitude],
        zoomLevel: 17,
        animationDuration: 300,
      });
    },
    [safeSetCamera]
  );

  // Handle cluster press - zoom in to expand cluster or show individual marker
  const handleClusterPress = useCallback(
    async (feature: any) => {
      const geometry = feature.geometry;
      const properties = feature.properties;

      if (!geometry || !geometry.coordinates) {
        logger.warn("[Map] Cluster press - invalid geometry");
        return;
      }

      const [longitude, latitude] = geometry.coordinates;

      // Check if this is a cluster or individual point
      if (properties?.cluster === true) {
        // It's a cluster - zoom in to expand it
        haptics.light();
        logger.log("[Map] Cluster pressed, expanding:", {
          pointCount: properties.point_count,
          coordinates: [longitude, latitude],
        });

        // Zoom in to expand the cluster
        // Use expansion zoom if available, otherwise zoom in by 2 levels
        const currentZoom = cameraRef.current?.state?.zoom || 15;
        const newZoom = Math.min(currentZoom + 2, 18);

        safeSetCamera({
          centerCoordinate: [longitude, latitude],
          zoomLevel: newZoom,
          animationDuration: 500,
        });
      } else {
        // It's an individual point - show the restaurant details
        const spotId = properties?.id;
        if (spotId) {
          const spot = spotsById.get(spotId);
          if (spot) {
            handleMarkerPress(spot);
          } else {
            logger.warn("[Map] Spot not found for id:", spotId);
          }
        }
      }
    },
    [safeSetCamera, spotsById, handleMarkerPress]
  );

  // Toggle heatmap visibility
  const toggleHeatmap = useCallback(() => {
    setShowHeatmap((prev) => !prev);
    haptics.light();
  }, []);

  // Toggle campus services visibility
  const toggleCampusServices = useCallback(() => {
    setShowCampusServices((prev) => !prev);
    haptics.light();
  }, []);

  // **CHANGE 2: A handler to sync state when the user manually closes the sheet**
  const handleSheetClose = useCallback(() => {
    setSelectedSpot(null);
    // Don't clear route when sheet closes - keep it visible for reference
  }, []);

  // Handle spot updates from child components (when reviews are added/updated)
  const handleSpotUpdate = useCallback((updatedSpot: DiningSpot) => {
    // Update in the main list
    setDiningSpots((prevSpots) =>
      prevSpots.map((spot) => (spot.id === updatedSpot.id ? updatedSpot : spot))
    );

    // Update selected spot if it matches
    setSelectedSpot((prevSpot) =>
      prevSpot?.id === updatedSpot.id ? updatedSpot : prevSpot
    );
  }, []);
  // Auto-follow user during navigation with smooth camera updates
  useEffect(() => {
    if (!isNavigating) {
      return;
    }

    safeSetCamera({
      centerCoordinate: [userLocation.longitude, userLocation.latitude],
      zoomLevel: 19, // Close zoom like Google Maps navigation
      pitch: 60,
      heading: 0,
      animationDuration: 750,
    });
  }, [userLocation, isNavigating, safeSetCamera]);

  // Fetch walking directions from Mapbox Directions API with enhanced navigation
  const handleGetDirections = useCallback(
    async (targetSpot: DiningSpot) => {
      const destinationSpot = targetSpot;

      if (!destinationSpot) {
        logger.log("[Directions] No destination spot provided");
        return;
      }

      // Validate destination coordinates first
      logger.log("[Directions] Destination spot object:", {
        id: destinationSpot.id,
        name: destinationSpot.name,
        latitude: destinationSpot.latitude,
        longitude: destinationSpot.longitude,
        keys: Object.keys(destinationSpot),
      });

      if (!destinationSpot.latitude || !destinationSpot.longitude) {
        logger.error(
          "[Directions] Missing coordinates in destination spot:",
          destinationSpot
        );
        showAlert({
          title: "Invalid Location",
          message:
            "This restaurant does not have valid coordinates. Please select another location.",
          buttons: [{ text: "OK" }],
        });
        return;
      }

      // Get fresh location from device to avoid using stale BSU coordinates
      let currentLocation = userLocation;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          logger.log("[Directions] Location permission not granted");
          showAlert({
            title: "Location Required",
            message: "Please enable location services to get directions.",
            buttons: [{ text: "OK" }],
          });
          return;
        }

        const freshLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

        if (freshLocation && freshLocation.coords) {
          currentLocation = {
            latitude: freshLocation.coords.latitude,
            longitude: freshLocation.coords.longitude,
          };
          // Update state with fresh location
          setUserLocation(currentLocation);
          userLocationRef.current = currentLocation;
          logger.log(
            "[Directions] Got fresh device location:",
            currentLocation
          );
        }
      } catch (locationError) {
        logger.warn(
          "[Directions] Could not get fresh location, using cached:",
          locationError
        );
        // Fall back to cached location if fresh location fails
      }

      if (!currentLocation) {
        logger.log("[Directions] No user location available");
        showAlert({
          title: "Location Required",
          message: "Please enable location services to get directions.",
          buttons: [{ text: "OK" }],
        });
        return;
      }

      logger.log("[Directions] Starting directions request", {
        destination: destinationSpot.name,
        userLocation: `${currentLocation.latitude}, ${currentLocation.longitude}`,
        destinationLocation: `${destinationSpot.latitude}, ${destinationSpot.longitude}`,
      });

      setIsLoadingRoute(true);
      setRouteGeoJSON(null);

      try {
        const origin = `${currentLocation.longitude},${currentLocation.latitude}`;
        const destination = `${destinationSpot.longitude},${destinationSpot.latitude}`;
        // Use Constants.expoConfig to get token (same as module initialization)
        const accessToken =
          Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
          mapboxToken;

        logger.log(
          "[Directions] Mapbox token available:",
          !!accessToken,
          `(length: ${accessToken?.length})`
        );

        // Enhanced Mapbox Directions API with voice instructions and banner instructions
        const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${origin};${destination}?geometries=geojson&overview=full&steps=true&banner_instructions=true&voice_instructions=true&annotations=distance,duration,speed&alternatives=false&access_token=${accessToken}`;

        logger.log(
          "[Directions] API URL:",
          url.replace(accessToken || "", "pk.***")
        );

        const response = await fetch(url);
        logger.log(
          "[Directions] Response status:",
          response.status,
          response.statusText
        );

        const data = await response.json();
        logger.log("[Directions] API Response:", {
          hasRoutes: !!data.routes,
          routesCount: data.routes?.length || 0,
          code: data.code,
          message: data.message,
          error: data.error,
        });

        if (data.routes && data.routes.length > 0) {
          const route = data.routes[0];
          logger.log("[Directions] Route found:", {
            distance: route.distance,
            duration: route.duration,
            steps: route.legs[0]?.steps?.length || 0,
          });

          const routeFeature: RouteFeature = {
            type: "Feature" as const,
            properties: {},
            geometry: route.geometry,
          };

          // Store route steps for turn-by-turn navigation
          setRouteSteps(route.legs[0].steps || []);
          setCurrentStepIndex(0);

          // Store total route distance and duration for accurate progress tracking
          setTotalRouteDistance(route.distance);
          setTotalRouteDuration(route.duration);
          setDistanceToDestination(route.distance);
          setEstimatedTimeRemaining(route.duration);

          // Store both full route and initial display route
          setFullRouteGeometry(route.geometry);
          setRouteGeoJSON(routeFeature);
          setIsNavigating(true);

          // Close the bottom sheet when navigation starts
          sheetRef.current?.close();

          // Smoothly transition to navigation view with consistent two-step animation
          // Use currentLocation (fresh device location) instead of userLocation state
          if (isMapReady) {
            // Step 1: Reset camera to a neutral overview position (fast, 300ms)
            // This ensures we always start from the same state for consistency
            safeSetCamera({
              centerCoordinate: [
                currentLocation.longitude,
                currentLocation.latitude,
              ],
              zoomLevel: 14, // Overview level
              pitch: 0,
              heading: 0,
              animationDuration: 300, // Quick reset
            });

            // Step 2: Smoothly zoom into navigation view (after reset completes)
            // Capture currentLocation in closure to use correct value
            const navLocation = currentLocation;
            setTimeout(() => {
              safeSetCamera({
                centerCoordinate: [navLocation.longitude, navLocation.latitude],
                zoomLevel: 18.5, // Close zoom like Google Maps navigation
                pitch: 60,
                heading: 0,
                animationDuration: 1200, // Smooth zoom in
              });
            }, 350); // Start after reset animation completes
          }
        } else {
          logger.error("[Directions] No routes returned by API", {
            fullResponse: JSON.stringify(data, null, 2),
            origin,
            destination,
          });
          showAlert({
            title: "No Route Found",
            message:
              data.message ||
              data.error ||
              "Could not find a walking route to this location. This might be due to:\n\n• Location too far away\n• No pedestrian paths available\n• Invalid coordinates\n\nPlease try a closer location.",
            buttons: [{ text: "OK" }],
          });
        }
      } catch (error) {
        logger.error("[Directions] Error fetching directions:", error);
        showAlert({
          title: "Connection Error",
          message: `Failed to fetch directions: ${error instanceof Error ? error.message : "Unknown error"}. Please check your internet connection and try again.`,
          buttons: [{ text: "OK" }],
        });
      } finally {
        setIsLoadingRoute(false);
      }
    },
    [safeSetCamera, isMapReady, showAlert, userLocation]
  );

  const processedRequestRef = useRef<string | null>(null);

  // React to focus requests from other parts of the app (e.g., "Locate on Map" button)
  useEffect(() => {
    if (!focusRequest || !isMapReady) {
      return;
    }

    if (processedRequestRef.current === focusRequest.id) {
      return;
    }

    if (diningSpots.length === 0) {
      logger.log(
        "[Map] Focus request received, waiting for dining spots to load..."
      );
      return;
    }

    const spot = diningSpots.find((item) => item.id === focusRequest.spotId);

    if (!spot) {
      logger.warn("[Map] Focus request spot not found:", focusRequest.spotId);
      processedRequestRef.current = focusRequest.id;
      clearRequest();
      return;
    }

    processedRequestRef.current = focusRequest.id;

    logger.log("[Map] Focusing map on requested spot:", spot.name);

    handleMarkerPress(spot);

    const targetLat = focusRequest.latitude ?? spot.latitude;
    const targetLng = focusRequest.longitude ?? spot.longitude;

    setTimeout(() => {
      safeSetCamera({
        centerCoordinate: [targetLng, targetLat],
        zoomLevel: 18,
        pitch: 0,
        animationDuration: 1200,
      });
    }, 350);

    if (focusRequest.autoNavigate) {
      setTimeout(() => {
        handleGetDirections(spot);
      }, 700);
    }

    clearRequest();
  }, [
    focusRequest,
    diningSpots,
    handleMarkerPress,
    handleGetDirections,
    clearRequest,
    safeSetCamera,
    isMapReady,
  ]);

  // End navigation mode
  const handleEndNavigation = useCallback(() => {
    // Clear route and navigation UI first
    setRouteGeoJSON(null);
    setFullRouteGeometry(null);
    setRouteSteps([]);
    setCurrentStepIndex(0);
    setDistanceToDestination(null);
    setEstimatedTimeRemaining(0);
    setTotalRouteDistance(0);
    setTotalRouteDuration(0);
    setSelectedSpot(null);
    sheetRef.current?.close();

    safeSetCamera({
      zoomLevel: 15,
      pitch: 0,
      animationDuration: 1000,
    });

    // CRITICAL FIX: Delay setting isNavigating to false
    // This prevents MapView styleURL from changing immediately
    // which causes markers to unmount/disappear
    setTimeout(() => {
      setIsNavigating(false);
    }, 100);
  }, [safeSetCamera]);

  // Check if all required Mapbox components are available
  const isMapboxReady =
    !!MapView &&
    !!Camera &&
    !!ShapeSource &&
    !!LineLayer &&
    !!LocationPuck &&
    !!MarkerView;

  useEffect(() => {
    if (!isMapboxReady) {
      logger.error("[Map] Mapbox components unavailable; showing fallback UI", {
        hasToken: !!mapboxToken && mapboxToken !== "pk.PLACEHOLDER",
        mapboxInitializationError: mapboxInitializationError?.message,
      });
    }
  }, [isMapboxReady]);

  if (!isMapboxReady) {
    return (
      <View style={styles.mapUnavailableContainer}>
        <Text style={styles.mapUnavailableTitle}>Map Unavailable</Text>
        <Text style={styles.mapUnavailableMessage}>
          {mapboxInitializationError
            ? "We could not load the map components on this device. Please restart the app or contact support."
            : "Map configuration appears to be missing. Please verify the Mapbox token in EAS Secrets and rebuild the app."}
        </Text>
      </View>
    );
  }

  const mapStyle = "mapbox://styles/mapbox/streets-v12";

  return (
    <View style={styles.container}>
      {AlertComponent}
      <MapView
        style={styles.map}
        styleURL={mapStyle}
        onDidFinishLoadingMap={() => setIsMapReady(true)}
        onDidFinishRenderingFrameFully={() => setIsMapReady(true)}
      >
        <>
          <Camera
            ref={cameraRef}
            zoomLevel={15}
            centerCoordinate={BSU_COORDINATES}
            pitch={isNavigating ? 60 : 0}
            animationDuration={2000}
          />
          <LocationPuck
            pulsing={{ isEnabled: true }}
            puckBearingEnabled={true}
            puckBearing="heading"
          />

          {/* Render enhanced walking route with 3D effect */}
          {isMapReady && routeGeoJSON && routeGeoJSON.geometry && (
            <ShapeSource
              id="routeSource"
              shape={{
                type: "FeatureCollection",
                features: [routeGeoJSON],
              }}
            >
              {/* Route outline for better visibility */}
              <LineLayer
                id="routeOutline"
                style={{
                  lineColor: isNavigating ? "#1976D2" : theme.colors.primary,
                  lineWidth: isNavigating ? 12 : 8,
                  lineCap: "round",
                  lineJoin: "round",
                  lineOpacity: 0.6,
                }}
              />
              {/* Main route line */}
              <LineLayer
                id="routeLine"
                style={{
                  lineColor: isNavigating ? "#2196F3" : theme.colors.primary,
                  lineWidth: isNavigating ? 8 : 5,
                  lineCap: "round",
                  lineJoin: "round",
                  lineOpacity: 1,
                }}
              />
            </ShapeSource>
          )}

          {/* Affordability Heatmap Layer - Shows budget-friendly areas */}
          {isMapReady &&
            showHeatmap &&
            HeatmapLayer &&
            spotsGeoJSON.features.length > 0 && (
              <ShapeSource id="heatmapSource" shape={spotsGeoJSON}>
                <HeatmapLayer
                  id="affordabilityHeatmap"
                  sourceID="heatmapSource"
                  style={{
                    heatmapWeight: heatmapConfig.heatmapWeight,
                    heatmapIntensity: heatmapConfig.heatmapIntensity,
                    heatmapColor: heatmapConfig.heatmapColor,
                    heatmapRadius: heatmapConfig.heatmapRadius,
                    heatmapOpacity: heatmapConfig.heatmapOpacity,
                  }}
                />
              </ShapeSource>
            )}

          {/* Clustered dining spot markers using Mapbox built-in clustering */}
          {isMapReady && spotsGeoJSON.features.length > 0 && ShapeSource && (
            <ShapeSource
              id="diningSpotsClustered"
              shape={spotsGeoJSON}
              cluster={true}
              clusterRadius={50}
              clusterMaxZoomLevel={14}
              onPress={(e: { features: any[] | undefined }) => {
                if (e.features && e.features.length > 0) {
                  handleClusterPress(e.features[0]);
                }
              }}
            >
              {/* Cluster circles */}
              <CircleLayer
                id="clusterCircles"
                filter={["has", "point_count"]}
                style={{
                  circleColor: clusterCircleColor,
                  circleRadius: clusterCircleRadius,
                  circleStrokeWidth: 2,
                  circleStrokeColor: "#FFFFFF",
                  circlePitchAlignment: "map",
                }}
              />

              {/* Cluster count labels */}
              <SymbolLayer
                id="clusterCount"
                filter={["has", "point_count"]}
                style={{
                  textField: ["get", "point_count_abbreviated"],
                  textSize: 14,
                  textColor: "#FFFFFF",
                  textFont: ["DIN Pro Bold", "Arial Unicode MS Bold"],
                  textAllowOverlap: true,
                  textIgnorePlacement: true,
                }}
              />

              {/* Individual unclustered point circles */}
              <CircleLayer
                id="unclusteredPoints"
                filter={["!", ["has", "point_count"]]}
                style={{
                  circleColor: [
                    "case",
                    // Campus services get indigo color
                    ["==", ["get", "spotType"], "campus_service"],
                    "#3F51B5", // Indigo for campus services
                    // Dining spots use price tier colors
                    [
                      "match",
                      ["get", "priceTier"],
                      1,
                      "#4CAF50", // Budget - green
                      2,
                      "#FFC107", // Moderate - yellow
                      3,
                      "#FF9800", // Premium - orange
                      4,
                      "#F44336", // Expensive - red
                      "#4CAF50", // Default
                    ],
                  ],
                  circleRadius: [
                    "case",
                    ["==", ["get", "id"], selectedSpot?.id || ""],
                    14, // Selected marker larger
                    10, // Normal size
                  ],
                  circleStrokeWidth: [
                    "case",
                    ["==", ["get", "id"], selectedSpot?.id || ""],
                    3, // Selected marker thicker border
                    2, // Normal border
                  ],
                  circleStrokeColor: "#FFFFFF",
                  circlePitchAlignment: "map",
                }}
              />

              {/* Restaurant icon for unclustered points */}
              <SymbolLayer
                id="unclusteredIcon"
                filter={["!", ["has", "point_count"]]}
                style={{
                  iconImage: "restaurant",
                  iconSize: 0.8,
                  iconColor: "#FFFFFF",
                  iconAllowOverlap: true,
                  iconIgnorePlacement: true,
                }}
              />
            </ShapeSource>
          )}

          {/* Selected spot highlight marker (rendered on top) */}
          {isMapReady && selectedSpot && MarkerView && (
            <MarkerView
              key={`selected-${selectedSpot.id}`}
              id={`selected-marker-${selectedSpot.id}`}
              coordinate={[selectedSpot.longitude, selectedSpot.latitude]}
              anchor={{ x: 0.5, y: 0.5 }}
              allowOverlap={true}
              allowOverlapWithPuck={true}
            >
              <Pressable
                onPress={() => handleMarkerPress(selectedSpot)}
                style={styles.markerTouchAreaSelected}
                hitSlop={{ top: 25, bottom: 25, left: 25, right: 25 }}
                accessibilityRole="button"
                accessibilityLabel={`${selectedSpot.name}, selected${selectedSpot.average_rating ? `, rated ${selectedSpot.average_rating.toFixed(1)} stars` : ""}`}
                accessibilityHint="Tap to view restaurant details"
              >
                <View style={styles.markerContainerSelected}>
                  <Ionicons name="restaurant" size={16} color="#4CAF50" />
                </View>
              </Pressable>
            </MarkerView>
          )}
        </>
      </MapView>

      {/* Map Toggle Buttons Container */}
      {!isNavigating && (
        <View style={styles.toggleButtonsContainer}>
          {/* Heatmap Toggle Button */}
          <Pressable
            style={[
              styles.toggleButton,
              showHeatmap && styles.toggleButtonActive,
              { backgroundColor: theme.colors.surface },
            ]}
            onPress={toggleHeatmap}
            accessibilityRole="button"
            accessibilityLabel={
              showHeatmap
                ? "Hide affordability heatmap"
                : "Show affordability heatmap"
            }
            accessibilityState={{ selected: showHeatmap }}
          >
            <Ionicons
              name={showHeatmap ? "flame" : "flame-outline"}
              size={24}
              color={showHeatmap ? "#4CAF50" : theme.colors.textSecondary}
            />
          </Pressable>

          {/* Campus Services Toggle Button */}
          <Pressable
            style={[
              styles.toggleButton,
              showCampusServices && styles.toggleButtonActive,
              { backgroundColor: theme.colors.surface },
            ]}
            onPress={toggleCampusServices}
            accessibilityRole="button"
            accessibilityLabel={
              showCampusServices
                ? "Hide campus services"
                : "Show campus services"
            }
            accessibilityState={{ selected: showCampusServices }}
          >
            <Ionicons
              name={showCampusServices ? "storefront" : "storefront-outline"}
              size={24}
              color={
                showCampusServices ? "#3F51B5" : theme.colors.textSecondary
              }
            />
          </Pressable>
        </View>
      )}

      {/* Navigation Panel - Google Maps style centered at top */}
      {isNavigating && routeGeoJSON && (
        <NavigationPanel
          distanceToDestination={distanceToDestination || 0}
          estimatedTime={estimatedTimeRemaining}
          onEndNavigation={handleEndNavigation}
        />
      )}

      {/* Search Bar - Always visible unless navigating */}
      {!isNavigating && (
        <SearchBar
          budget={budget}
          onBudgetChange={handleBudgetChange}
          allSpots={diningSpots}
          onRestaurantSelect={handleMarkerPress}
          userLocation={userLocation}
          maxBudget={maxBudget}
        />
      )}

      {/* **Optimized BottomSheet with faster animation** */}
      <BottomSheet
        ref={sheetRef}
        index={-1} // Start closed
        snapPoints={snapPoints}
        enablePanDownToClose={true}
        enableDynamicSizing={false}
        onClose={handleSheetClose}
        backgroundStyle={{
          backgroundColor: theme.colors.surface,
          borderRadius: 24,
        }}
        handleIndicatorStyle={{ backgroundColor: theme.colors.border }}
        animateOnMount={false}
        enableContentPanningGesture={true}
        enableHandlePanningGesture={true}
      >
        {/* We now conditionally render the *content* inside the sheet. */}
        {/* The `key` prop is crucial: it forces the component to remount with fresh data when the spot changes. */}
        {selectedSpot && (
          <RestaurantBottomSheet
            key={selectedSpot.id} // Updated from dining_spot_id
            spot={selectedSpot}
            onGetDirections={handleGetDirections}
            isLoadingDirections={isLoadingRoute}
            hasRoute={!!routeGeoJSON}
            onSpotUpdate={handleSpotUpdate}
          />
        )}
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  // Larger touch area wrapper for better tap detection on all Android devices
  markerTouchArea: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  markerTouchAreaSelected: {
    width: 72,
    height: 72,
  },
  markerContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#4CAF50",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  markerContainerSelected: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 3,
    borderColor: "#4CAF50",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 6,
  },
  mapUnavailableContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    padding: 24,
  },
  mapUnavailableTitle: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 12,
    color: "#1A1A1A",
    textAlign: "center",
  },
  mapUnavailableMessage: {
    fontSize: 14,
    color: "#555555",
    textAlign: "center",
    lineHeight: 20,
  },
  bottomSheetBackground: {
    backgroundColor: "#f8f8f8",
    borderRadius: 24,
  },
  // Toggle buttons container
  toggleButtonsContainer: {
    position: "absolute",
    top: 120,
    right: 16,
    gap: 12,
  },
  // Generic toggle button style
  toggleButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  toggleButtonActive: {
    borderWidth: 2,
    borderColor: "#4CAF50",
  },
  // Legacy heatmap styles (kept for compatibility)
  heatmapToggle: {
    position: "absolute",
    top: 120,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  heatmapToggleActive: {
    borderWidth: 2,
    borderColor: "#4CAF50",
  },
});

export default MapScreen;
