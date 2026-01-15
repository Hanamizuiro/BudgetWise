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
import MapboxModule from "@rnmapbox/maps";
import { RealtimeChannel } from "@supabase/supabase-js";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { getDistance } from "geolib";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";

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
];

const MapScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { request: focusRequest, clearRequest } = useMapFocus();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
  const [budget, setBudget] = useState<string>("");
  const [maxBudget, setMaxBudget] = useState<number | undefined>(undefined);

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
  const [, setIsOfflineMode] = useState(!isOnline());
  const [showHeatmap] = useState(false);
  const [showCampusServices] = useState(true);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null); // GPS accuracy in meters
  const [userHeading, setUserHeading] = useState<number | null>(null); // Compass heading
  const [isRerouting, setIsRerouting] = useState(false); // Show rerouting state
  const [navigationDestination, setNavigationDestination] = useState<DiningSpot | null>(null); // Current navigation target
  const [distanceFromRoute, setDistanceFromRoute] = useState<number>(0); // Distance from closest point on route

  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
  const isMountedRef = useRef(true);
  const fetchSpotsRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const userLocationRef = useRef<{ latitude: number; longitude: number }>({
    latitude: BSU_COORDINATES[1],
    longitude: BSU_COORDINATES[0],
  });
  
  // GPS smoothing refs - prevents jittery location updates like Google Maps does
  const smoothedLocationRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const lastRawLocationRef = useRef<{ latitude: number; longitude: number; timestamp: number } | null>(null);
  const lastSpeedRef = useRef<number>(0); // meters per second
  const lastRerouteTimeRef = useRef<number>(0); // Timestamp of last reroute to prevent spam
  const REROUTE_COOLDOWN = 5000; // 5 seconds between reroutes
  const REROUTE_THRESHOLD = 50; // 50 meters deviation triggers reroute

  const sheetRef = useRef<BottomSheet>(null);
  const cameraRef = useRef<any>(null);
  const snapPoints = useMemo(() => ["25%", "50%", "90%"], []);

  const filteredSpots = useMemo(() => {
    if (showCampusServices) {
      return diningSpots;
    }
    return diningSpots.filter(
      (spot) => !spot.spot_type || spot.spot_type === "dining"
    );
  }, [diningSpots, showCampusServices]);

  const spotsGeoJSON = useMemo(
    () => convertToGeoJSON(filteredSpots),
    [filteredSpots]
  );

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

  // Ref for Mapbox cluster expansion helpers
  const diningSpotsSourceRef = useRef<any>(null);

  // Calculate distance between two coordinates using geolib (more accurate than custom Haversine)
  const calculateDistance = useCallback(
    (lat1: number, lon1: number, lat2: number, lon2: number): number => {
      return getDistance(
        { latitude: lat1, longitude: lon1 },
        { latitude: lat2, longitude: lon2 },
        0.01 // Accuracy in meters (higher precision)
      );
    },
    []
  );

  // GPS Location Smoothing - Exponential Moving Average (like Google Maps)
  // This filters out GPS jitter when user is stationary or moving slowly
  const smoothLocation = useCallback(
    (
      rawLat: number,
      rawLng: number,
      accuracy: number | undefined,
      speed: number | undefined
    ): { latitude: number; longitude: number } => {
      const now = Date.now();
      const rawLocation = { latitude: rawLat, longitude: rawLng };
      
      // First location - no smoothing possible yet
      if (!smoothedLocationRef.current || !lastRawLocationRef.current) {
        smoothedLocationRef.current = rawLocation;
        lastRawLocationRef.current = { ...rawLocation, timestamp: now };
        lastSpeedRef.current = speed || 0;
        return rawLocation;
      }

      const timeDelta = (now - lastRawLocationRef.current.timestamp) / 1000; // seconds
      const distanceMoved = calculateDistance(
        lastRawLocationRef.current.latitude,
        lastRawLocationRef.current.longitude,
        rawLat,
        rawLng
      );

      // Calculate actual speed from GPS data or measured distance
      const actualSpeed = speed ?? (timeDelta > 0 ? distanceMoved / timeDelta : 0);
      lastSpeedRef.current = actualSpeed;

      // Adaptive smoothing factor based on movement and accuracy
      // Higher alpha = more responsive (less smoothing)
      // Lower alpha = more stable (more smoothing)
      let alpha = 0.3; // Default smoothing

      // If user is moving fast (> 2 m/s walking speed), be more responsive
      if (actualSpeed > 2) {
        alpha = 0.6;
      } else if (actualSpeed > 1) {
        alpha = 0.45;
      }

      // If GPS accuracy is poor (> 20m), trust new readings less
      if (accuracy && accuracy > 20) {
        alpha *= 0.5;
      } else if (accuracy && accuracy > 10) {
        alpha *= 0.75;
      }

      // Minimum movement threshold - ignore micro-movements (GPS noise)
      // This is the key to preventing jitter when standing still
      const MIN_MOVEMENT_THRESHOLD = 3; // meters (like Google Maps)
      
      if (distanceMoved < MIN_MOVEMENT_THRESHOLD && actualSpeed < 0.5) {
        // User is essentially stationary - don't update position
        lastRawLocationRef.current = { ...rawLocation, timestamp: now };
        return smoothedLocationRef.current;
      }

      // Apply exponential moving average
      const smoothed = {
        latitude: smoothedLocationRef.current.latitude * (1 - alpha) + rawLat * alpha,
        longitude: smoothedLocationRef.current.longitude * (1 - alpha) + rawLng * alpha,
      };

      smoothedLocationRef.current = smoothed;
      lastRawLocationRef.current = { ...rawLocation, timestamp: now };

      return smoothed;
    },
    [calculateDistance]
  );

  // Trim route to show only remaining path ahead of user
  // Returns: trimmed geometry, remaining distance, and distance from route (for rerouting check)
  const getTrimmedRoute = useCallback(
    (
      fullGeometry: LineStringGeometry | null,
      userLat: number,
      userLng: number
    ): { geometry: LineStringGeometry | null; remainingDistance: number; distanceFromRoute: number } => {
      if (
        !fullGeometry ||
        !fullGeometry.coordinates ||
        fullGeometry.coordinates.length === 0
      ) {
        return { geometry: fullGeometry, remainingDistance: 0, distanceFromRoute: 0 };
      }

      const coords = fullGeometry.coordinates;
      let closestIndex = 0;
      let minDistance = Infinity;

      // Find closest point on route to user's current location
      // Also check for perpendicular distance to line segments for more accurate snapping
      for (let i = 0; i < coords.length; i++) {
        const [lng, lat] = coords[i];
        const dist = calculateDistance(userLat, userLng, lat, lng);
        if (dist < minDistance) {
          minDistance = dist;
          closestIndex = i;
        }
      }

      // Store the distance from route for rerouting check
      const distanceFromRoute = minDistance;

      // Calculate remaining distance along the route from closest point to end
      let remainingDistance = 0;
      for (let i = closestIndex; i < coords.length - 1; i++) {
        const [lng1, lat1] = coords[i];
        const [lng2, lat2] = coords[i + 1];
        remainingDistance += calculateDistance(lat1, lng1, lat2, lng2);
      }

      // Add distance from user to closest point on route (for accuracy)
      remainingDistance += minDistance;

      // Return only coordinates from closest point onwards (path ahead)
      // This ensures real-time trimming as user progresses
      return {
        geometry: {
          ...fullGeometry,
          coordinates: coords.slice(closestIndex),
        },
        remainingDistance,
        distanceFromRoute,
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
              // Update GPS accuracy indicator
              if (loc.coords.accuracy !== undefined && loc.coords.accuracy !== null) {
                setGpsAccuracy(Math.round(loc.coords.accuracy));
              }
              
              // Update heading if available
              if (loc.coords.heading !== undefined && loc.coords.heading !== null && loc.coords.heading >= 0) {
                setUserHeading(loc.coords.heading);
              }

              // Apply GPS smoothing to filter jitter (like Google Maps)
              const smoothedLocation = smoothLocation(
                loc.coords.latitude,
                loc.coords.longitude,
                loc.coords.accuracy ?? undefined,
                loc.coords.speed ?? undefined
              );

              // Update both state (for display) and ref (for fetchSpots)
              setUserLocation(smoothedLocation);
              userLocationRef.current = smoothedLocation;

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
                      smoothedLocation.latitude,
                      smoothedLocation.longitude,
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
                  const { geometry: trimmedGeometry, remainingDistance, distanceFromRoute: routeDeviation } =
                    getTrimmedRoute(
                      fullRouteGeometry,
                      smoothedLocation.latitude,
                      smoothedLocation.longitude
                    );

                  // Update distance from route for UI/rerouting
                  setDistanceFromRoute(routeDeviation);

                  // Check if user has deviated too far from route - set flag for reroute
                  const now = Date.now();
                  if (
                    routeDeviation > REROUTE_THRESHOLD &&
                    now - lastRerouteTimeRef.current > REROUTE_COOLDOWN &&
                    navigationDestination &&
                    !isRerouting
                  ) {
                    logger.log(
                      `[Map] User deviated ${routeDeviation.toFixed(0)}m from route, triggering reroute`
                    );
                    lastRerouteTimeRef.current = now;
                    setIsRerouting(true);
                    // Reroute will be handled by a separate useEffect
                  }

                  if (trimmedGeometry) {
                    // Update route display in real-time
                    setRouteGeoJSON({
                      type: "Feature",
                      properties: {},
                      geometry: trimmedGeometry,
                    });

                    // Update remaining distance (along route, not straight line)
                    setDistanceToDestination(remainingDistance);

                    // Calculate remaining time using actual speed or walking average
                    // This provides more accurate ETA like Google Maps
                    const actualSpeed = lastSpeedRef.current;
                    
                    if (actualSpeed > 0.5) {
                      // Use actual walking speed for ETA (more accurate)
                      setEstimatedTimeRemaining(
                        Math.round(remainingDistance / actualSpeed)
                      );
                    } else if (totalRouteDistance > 0 && totalRouteDuration > 0) {
                      // Use progress-based calculation if stationary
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
      // Reset smoothing refs on unmount
      smoothedLocationRef.current = null;
      lastRawLocationRef.current = null;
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
    smoothLocation,
    navigationDestination,
    isRerouting,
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
      logger.error("[Map] Error fetching food spots:", error);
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
        "[Map] Food spot changed, refreshing data:",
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
  const handleMarkerPress = useCallback(
    (
      spot: DiningSpot,
      menuItemId?: string,
      pressedCoordinate?: { longitude: number; latitude: number }
    ) => {
      haptics.light();

      if (menuItemId) {
        (spot as any)._highlightedMenuItemId = menuItemId;
      }

      logger.log("[Map] Marker pressed:", spot.name);

      setSelectedSpot(spot);

      setTimeout(() => {
        sheetRef.current?.snapToIndex(0);
      }, 0);

      safeSetCamera({
        centerCoordinate: [
          pressedCoordinate?.longitude ?? spot.longitude,
          pressedCoordinate?.latitude ?? spot.latitude,
        ],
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

      if (properties?.cluster === true) {
        haptics.light();
        logger.log("[Map] Cluster pressed, expanding:", {
          pointCount: properties.point_count,
          coordinates: [longitude, latitude],
        });

        // Use Mapbox's expansion zoom so clusters reliably break apart.
        let newZoom: number | null = null;

        try {
          if (
            diningSpotsSourceRef.current?.getClusterExpansionZoom
          ) {
            // NOTE: @rnmapbox/maps expects a GeoJSON Feature object here.
            const expansionZoom =
              await diningSpotsSourceRef.current.getClusterExpansionZoom(feature);
            // Add a small bump so we actually expand beyond the computed threshold.
            newZoom = Math.min(Number(expansionZoom ?? 0) + 0.75, 20);
          }
        } catch (error) {
          logger.warn("[Map] Failed to get cluster expansion zoom:", error);
        }

        if (newZoom === null) {
          const currentZoom = cameraRef.current?.state?.zoom || 15;
          newZoom = Math.min(currentZoom + 2.5, 20);
        }

        safeSetCamera({
          centerCoordinate: [longitude, latitude],
          zoomLevel: newZoom,
          animationDuration: 500,
        });
      } else {
        const spotId = properties?.id;
        if (spotId) {
          const spot = spotsById.get(spotId);
          if (spot) {
            handleMarkerPress(spot, undefined, { longitude, latitude });
          } else {
            logger.warn("[Map] Spot not found for id:", spotId);
          }
        }
      }
    },
    [safeSetCamera, spotsById, handleMarkerPress]
  );

  const handleSheetClose = useCallback(() => {
    setSelectedSpot(null);
  }, []);

  // Handle spot updates from child components (when reviews are added/updated)
  const handleSpotUpdate = useCallback((updatedSpot: DiningSpot) => {
    setDiningSpots((prevSpots) =>
      prevSpots.map((spot) => (spot.id === updatedSpot.id ? updatedSpot : spot))
    );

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
      zoomLevel: 19,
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
        const accessToken =
          Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
          mapboxToken;

        logger.log(
          "[Directions] Mapbox token available:",
          !!accessToken,
          `(length: ${accessToken?.length})`
        );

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

          setRouteSteps(route.legs[0].steps || []);
          setCurrentStepIndex(0);

          setTotalRouteDistance(route.distance);
          setTotalRouteDuration(route.duration);
          setDistanceToDestination(route.distance);
          setEstimatedTimeRemaining(route.duration);

          setFullRouteGeometry(route.geometry);
          setRouteGeoJSON(routeFeature);
          setNavigationDestination(destinationSpot); // Store destination for rerouting
          setIsNavigating(true);
          setDistanceFromRoute(0); // Reset distance from route

          sheetRef.current?.close();

          // Smoothly transition to navigation view with consistent two-step animation
          if (isMapReady) {
            // Step 1: Reset camera to a neutral overview position
            // This ensures we always start from the same state for consistency
            safeSetCamera({
              centerCoordinate: [
                currentLocation.longitude,
                currentLocation.latitude,
              ],
              zoomLevel: 14,
              pitch: 0,
              heading: 0,
              animationDuration: 300,
            });

            // Step 2: Smoothly zoom into navigation view (after reset completes)
            const navLocation = currentLocation;
            setTimeout(() => {
              safeSetCamera({
                centerCoordinate: [navLocation.longitude, navLocation.latitude],
                zoomLevel: 18.5,
                pitch: 60,
                heading: 0,
                animationDuration: 1200,
              });
            }, 350);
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

  // Handle rerouting when user deviates from route
  useEffect(() => {
    if (isRerouting && navigationDestination) {
      logger.log("[Map] Rerouting to:", navigationDestination.name);
      handleGetDirections(navigationDestination).finally(() => {
        setIsRerouting(false);
      });
    }
  }, [isRerouting, navigationDestination, handleGetDirections]);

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
        "[Map] Focus request received, waiting for food spots to load..."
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
    setRouteGeoJSON(null);
    setFullRouteGeometry(null);
    setRouteSteps([]);
    setCurrentStepIndex(0);
    setDistanceToDestination(null);
    setEstimatedTimeRemaining(0);
    setTotalRouteDistance(0);
    setTotalRouteDuration(0);
    setSelectedSpot(null);
    setNavigationDestination(null); // Clear navigation destination
    setDistanceFromRoute(0);
    setIsRerouting(false);
    sheetRef.current?.close();

    safeSetCamera({
      zoomLevel: 15,
      pitch: 0,
      animationDuration: 1000,
    });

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

          {/* Define icons for markers */}
          {Images && (
            <Images
              images={{
                "food-icon": require("@/assets/images/mapIcons/foodSpot.png"),
                "utility-icon": require("@/assets/images/mapIcons/utilitySpot.png"),
              }}
            />
          )}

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

          {/* Dotted line to destination marker - like Google Maps */}
          {isMapReady && isNavigating && navigationDestination && routeGeoJSON?.geometry?.coordinates && (
            <ShapeSource
              id="destinationLineSource"
              shape={{
                type: "Feature",
                properties: {},
                geometry: {
                  type: "LineString",
                  coordinates: [
                    // Last point of the current route
                    routeGeoJSON.geometry.coordinates[routeGeoJSON.geometry.coordinates.length - 1] || [
                      navigationDestination.longitude,
                      navigationDestination.latitude,
                    ],
                    // Destination point
                    [navigationDestination.longitude, navigationDestination.latitude],
                  ],
                },
              }}
            >
              <LineLayer
                id="destinationDottedLine"
                style={{
                  lineColor: "#E53935", // Red dotted line
                  lineWidth: 4,
                  lineDasharray: [2, 4], // Dotted pattern
                  lineCap: "round",
                  lineOpacity: 0.8,
                }}
              />
            </ShapeSource>
          )}

          {/* Destination marker - Red pin at the destination */}
          {isMapReady && isNavigating && navigationDestination && MarkerView && (
            <MarkerView
              id="destinationMarker"
              coordinate={[navigationDestination.longitude, navigationDestination.latitude]}
              anchor={{ x: 0.5, y: 1 }}
            >
              <View style={styles.destinationMarker}>
                <Ionicons name="location" size={36} color="#E53935" />
              </View>
            </MarkerView>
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
              ref={diningSpotsSourceRef}
              id="diningSpotsClustered"
              shape={spotsGeoJSON}
              cluster={true}
              clusterRadius={70}
              clusterMaxZoomLevel={16}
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

              {/* Individual unclustered point circles - Clean minimal design */}
              {/* Selection indicator - subtle outer ring for selected marker */}
              <CircleLayer
                id="unclusteredPointsOuter"
                filter={[
                  "all",
                  ["!", ["has", "point_count"]],
                  ["==", ["get", "id"], selectedSpot?.id || ""],
                ]}
                style={{
                  // Subtle glow ring around selected marker
                  circleColor: [
                    "case",
                    ["==", ["get", "spotType"], "campus_service"],
                    "rgba(63, 81, 181, 0.2)",
                    "rgba(76, 175, 80, 0.2)",
                  ],
                  circleRadius: 24,
                  circlePitchAlignment: "map",
                }}
              />

              {/* Main marker circles - white fill with colored stroke */}
              <CircleLayer
                id="unclusteredPoints"
                filter={["!", ["has", "point_count"]]}
                style={{
                  circleColor: "#FFFFFF",
                  circleRadius: 14,
                  circleStrokeWidth: 3,
                  circleStrokeColor: [
                    "case",
                    ["==", ["get", "spotType"], "campus_service"],
                    "#42A5F5", // Blue for utility
                    "#4CAF50", // Green for food
                  ],
                  circlePitchAlignment: "map",
                }}
              />

              {/* Icons in the center of markers */}
              <SymbolLayer
                id="markerIcons"
                filter={["!", ["has", "point_count"]]}
                style={{
                  iconImage: [
                    "case",
                    ["==", ["get", "spotType"], "campus_service"],
                    "utility-icon",
                    "food-icon",
                  ],
                  // Slightly larger so icons remain visible inside the marker circle
                  iconSize: 0.04,
                  // Turn off overlapping icons (enable collision detection)
                  iconAllowOverlap: false,
                  iconIgnorePlacement: false,
                  // If icons are optional, Mapbox may drop them aggressively under collisions.
                  iconOptional: false,
                  symbolSortKey: ["-", 5, ["get", "averageRating"]],
                }}
              />
            </ShapeSource>
          )}
        </>
      </MapView>

      {/* Navigation Panel - Google Maps style with turn-by-turn instructions */}
      {isNavigating && routeGeoJSON && (
        <NavigationPanel
          currentInstruction={routeSteps[currentStepIndex]?.maneuver?.instruction}
          distanceToNext={routeSteps[currentStepIndex]?.distance}
          distanceToDestination={distanceToDestination || 0}
          estimatedTime={estimatedTimeRemaining}
          onEndNavigation={handleEndNavigation}
          maneuverType={routeSteps[currentStepIndex]?.maneuver?.type}
          maneuverModifier={routeSteps[currentStepIndex]?.maneuver?.modifier}
          nextInstruction={routeSteps[currentStepIndex + 1]?.maneuver?.instruction}
          isRerouting={isRerouting}
          destinationName={navigationDestination?.name}
        />
      )}

      {/* GPS Accuracy Indicator - Shows signal quality like Google Maps */}
      {gpsAccuracy !== null && !isNavigating && (
        <View
          style={[
            styles.gpsIndicator,
            {
              backgroundColor:
                gpsAccuracy <= 5
                  ? "#4CAF50" // Excellent (green)
                  : gpsAccuracy <= 15
                  ? "#8BC34A" // Good (light green)
                  : gpsAccuracy <= 30
                  ? "#FFC107" // Fair (yellow)
                  : "#F44336", // Poor (red)
            },
          ]}
        >
          <Ionicons
            name={
              gpsAccuracy <= 15 ? "navigate" : "navigate-outline"
            }
            size={12}
            color="#FFFFFF"
          />
          <Text style={styles.gpsIndicatorText}>
            ±{gpsAccuracy}m
          </Text>
        </View>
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
  // GPS accuracy indicator
  gpsIndicator: {
    position: "absolute",
    top: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  gpsIndicatorText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
  },
  // Destination marker
  destinationMarker: {
    alignItems: "center",
    justifyContent: "center",
    // Add shadow for depth
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
});

export default MapScreen;
