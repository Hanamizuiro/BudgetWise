import FilterSheet, {
    FilterSheetRef,
} from "@/components/features/map/FilterSheet";
import LongPressLocationPopup, {
    LongPressLocation,
} from "@/components/features/map/LongPressLocationPopup";
import MapLayerToggle from "@/components/features/map/MapLayerToggle";
import NavigationPanel from "@/components/features/map/NavigationPanel";
import OfflineMapSettings from "@/components/features/map/OfflineMapSettings";
import SearchBar from "@/components/features/map/SearchBar";
import RestaurantBottomSheet from "@/components/features/restaurant/RestaurantBottomSheet";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { LOCATION, NAVIGATION, TIMING } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useMapFocus } from "@/contexts/MapFocusContext";
import { useAStarPathfinding } from "@/hooks/useAStarPathfinding";
import { useDebounce } from "@/hooks/useDebounce";
import { getMapStyle, getMapStyleURL } from "@/services/appSettings";
import { pathToGeoJSON } from "@/services/astarPathfinding";
import { getDirections as getMapboxDirections } from "@/services/mapboxDirections";
import { isOnline } from "@/services/networkDetector";
import {
    subscribeToDiningSpotsChanges,
    subscribeToReviewsChanges,
    unsubscribeChannel,
} from "@/services/realtimeSync";
import {
    CampusService,
    DiningSpot,
    getCampusServicesForMap,
    getDiningSpotsOffline,
} from "@/services/restaurantService";
import { useMapLayerStore } from "@/stores";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import {
    LineStringGeometry,
    RouteFeature,
    RouteStep,
    UnifiedSpot,
    UnifiedSpotWithHighlight,
} from "@/types";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import {
    clusterCircleColor,
    clusterCircleRadius,
    convertToGeoJSON,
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
import { Modal, Animated as RNAnimated, StyleSheet, Text, View } from "react-native";
import IsochroneLayer from "../../components/features/map/IsochroneLayer";

// Initialize Mapbox with error handling, but guard against module load failures so tabs can still register
const mapboxToken =
  Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
  "pk.PLACEHOLDER";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let MapView: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Camera: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let LocationPuck: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ShapeSource: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let LineLayer: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let CircleLayer: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SymbolLayer: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let FillLayer: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Images: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let MarkerView: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let FillExtrusionLayer: any = null;
let mapboxInitializationError: Error | null = null;

try {
  logger.log("[Map] Attempting to initialize Mapbox module");

  if (!mapboxToken || mapboxToken === "pk.PLACEHOLDER") {
    logger.error("[Map] CRITICAL: Mapbox access token is missing!");
    logger.error(
      "[Map] Map functionality will be limited. Check EAS Secrets configuration.",
    );
  } else {
    logger.log(
      "[Map] Mapbox token found:",
      mapboxToken.substring(0, 10) + "...",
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
  FillLayer = MapboxModule?.FillLayer ?? null;
  Images = MapboxModule?.Images ?? null;
  MarkerView = MapboxModule?.MarkerView ?? null;
  FillExtrusionLayer = MapboxModule?.FillExtrusionLayer ?? null;

  logger.log("[Map] Mapbox components availability check:", {
    MapView: !!MapView,
    Camera: !!Camera,
    LocationPuck: !!LocationPuck,
    ShapeSource: !!ShapeSource,
    LineLayer: !!LineLayer,
    CircleLayer: !!CircleLayer,
    SymbolLayer: !!SymbolLayer,
    FillLayer: !!FillLayer,
    Images: !!Images,
    FillExtrusionLayer: !!FillExtrusionLayer,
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

  // A* Pathfinding for offline navigation
  const { isReady: isAStarReady, calculatePath: calculateAStarPath } =
    useAStarPathfinding();

  const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
  const [campusServices, setCampusServices] = useState<CampusService[]>([]);
  const [selectedSpot, setSelectedSpot] =
    useState<UnifiedSpotWithHighlight | null>(null);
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
  // State for snapping location to route during navigation
  const [snappedLocation, setSnappedLocation] = useState<{
    latitude: number;
    longitude: number;
    distance: number;
  } | null>(null);
  const [totalRouteDuration, setTotalRouteDuration] = useState<number>(0);
  const [totalRouteDistance, setTotalRouteDistance] = useState<number>(0);
  const [isMapReady, setIsMapReady] = useState(false);
  const [, setIsOfflineMode] = useState(!isOnline());
  const [mapStyleURL, setMapStyleURL] = useState<string>(
    "mapbox://styles/mapbox/streets-v12",
  );
  // Layer visibility from store - persisted via MMKV
  const { showFoodSpots, showCampusServices, show3DBuildings } =
    useMapLayerStore();
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null); // GPS accuracy in meters
  const [userHeading, setUserHeading] = useState<number | null>(null); // Compass heading
  const [isRerouting, setIsRerouting] = useState(false); // Show rerouting state
  const [navigationDestination, setNavigationDestination] =
    useState<UnifiedSpot | null>(null); // Current navigation target
  const [_distanceFromRoute, setDistanceFromRoute] = useState<number>(0); // Distance from closest point on route
  const [longPressLocation, setLongPressLocation] =
    useState<LongPressLocation | null>(null); // Long-press dropped pin
  const [showLongPressPopup, setShowLongPressPopup] = useState(false); // Show dropped pin popup
  const [mapBearing, setMapBearing] = useState(0); // Current map bearing/heading for compass

  // Walk radius (isochrone) visibility toggle
  const [showWalkRadius, setShowWalkRadius] = useState(false);
  // Offline map settings modal
  const [showOfflineMapModal, setShowOfflineMapModal] = useState(false);
  // Track if filter sheet is open to prevent overlapping with restaurant sheet
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isSearchActive, setIsSearchActive] = useState(false); // Track if search overlay is visible
  const isFilterSheetOpenRef = useRef(false); // Ref for immediate access in callbacks

  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
  const isMountedRef = useRef(true);
  const fetchSpotsRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const userLocationRef = useRef<{ latitude: number; longitude: number }>({
    latitude: BSU_COORDINATES[1],
    longitude: BSU_COORDINATES[0],
  });

  // GPS smoothing refs - prevents jittery location updates like Google Maps does
  const smoothedLocationRef = useRef<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const lastRawLocationRef = useRef<{
    latitude: number;
    longitude: number;
    timestamp: number;
  } | null>(null);
  const lastSpeedRef = useRef<number>(0); // meters per second
  const lastRerouteTimeRef = useRef<number>(0); // Timestamp of last reroute to prevent spam
  const smoothedHeadingRef = useRef<number | null>(null); // Smoothed heading for camera rotation
  const filterSheetRef = useRef<FilterSheetRef>(null); // Filter bottom sheet ref
  const compassRotation = useRef(new RNAnimated.Value(0)).current; // Compass icon rotation
  const REROUTE_COOLDOWN = 5000; // 5 seconds between reroutes
  const REROUTE_THRESHOLD = 30; // 30 meters deviation triggers reroute (tighter than before)
  const ARRIVAL_THRESHOLD = 15; // 15 meters to consider arrived at destination
  const HEADING_SMOOTHING_ALPHA = 0.3; // Heading smoothing factor (lower = smoother)

  const sheetRef = useRef<BottomSheet>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cameraRef = useRef<any>(null);
  const snapPoints = useMemo(() => ["25%", "50%", "90%"], []);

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

  // Filter spots based on layer toggle states
  const filteredSpots = useMemo(() => {
    return allSpots.filter((spot) => {
      if (spot.spot_type === "dining" && showFoodSpots) return true;
      if (spot.spot_type === "campus_service" && showCampusServices)
        return true;
      return false;
    });
  }, [allSpots, showFoodSpots, showCampusServices]);

  // Calculate spot counts for toggle badges
  const _spotCounts = useMemo(() => {
    return {
      foodCount: diningSpots.length,
      serviceCount: campusServices.length,
    };
  }, [diningSpots, campusServices]);

  const spotsGeoJSON = useMemo(
    () => convertToGeoJSON(filteredSpots),
    [filteredSpots],
  );

  const spotsById = useMemo(() => {
    const map = new Map<string, UnifiedSpot>();
    allSpots.forEach((spot) => map.set(spot.id, spot));
    return map;
  }, [allSpots]);

  const safeSetCamera = useCallback(
    (config: Record<string, unknown>) => {
      if (!isMapReady || !cameraRef.current) return;
      cameraRef.current.setCamera(config);
    },
    [isMapReady],
  );

  // Ref for Mapbox cluster expansion helpers
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const diningSpotsSourceRef = useRef<any>(null);

  // Calculate distance between two coordinates using geolib (more accurate than custom Haversine)
  const calculateDistance = useCallback(
    (lat1: number, lon1: number, lat2: number, lon2: number): number => {
      return getDistance(
        { latitude: lat1, longitude: lon1 },
        { latitude: lat2, longitude: lon2 },
        0.01, // Accuracy in meters (higher precision)
      );
    },
    [],
  );

  /**
   * Project a point onto a line segment (for snap-to-route behavior like Google Maps)
   * Returns the closest point on the segment and the parametric position (0-1)
   *
   * This is essential for accurate route trimming - instead of just finding the nearest
   * coordinate point, we find the exact position on the route line where the user is.
   */
  const projectPointToLineSegment = useCallback(
    (
      pointLat: number,
      pointLng: number,
      segStartLat: number,
      segStartLng: number,
      segEndLat: number,
      segEndLng: number,
    ): { lat: number; lng: number; t: number; distance: number } => {
      // Vector from segment start to point
      const dx = pointLng - segStartLng;
      const dy = pointLat - segStartLat;

      // Vector from segment start to segment end
      const segDx = segEndLng - segStartLng;
      const segDy = segEndLat - segStartLat;

      // Squared length of segment
      const segLengthSq = segDx * segDx + segDy * segDy;

      // Handle degenerate case (segment is a point)
      if (segLengthSq === 0) {
        return {
          lat: segStartLat,
          lng: segStartLng,
          t: 0,
          distance: calculateDistance(
            pointLat,
            pointLng,
            segStartLat,
            segStartLng,
          ),
        };
      }

      // Parametric position along segment (0 = start, 1 = end)
      // Clamped to [0, 1] to stay within segment bounds
      const t = Math.max(
        0,
        Math.min(1, (dx * segDx + dy * segDy) / segLengthSq),
      );

      // Calculate projected point
      const projLat = segStartLat + t * segDy;
      const projLng = segStartLng + t * segDx;

      // Calculate distance from original point to projected point
      const distance = calculateDistance(pointLat, pointLng, projLat, projLng);

      return { lat: projLat, lng: projLng, t, distance };
    },
    [calculateDistance],
  );

  /**
   * Find the closest point on the entire route polyline to user's position
   * Returns the projected point, segment index, and parametric position
   */
  const findClosestPointOnRoute = useCallback(
    (
      coords: [number, number][],
      userLat: number,
      userLng: number,
    ): {
      closestPoint: { lat: number; lng: number };
      segmentIndex: number;
      t: number;
      distanceFromRoute: number;
    } => {
      let minDistance = Infinity;
      let closestPoint = { lat: coords[0][1], lng: coords[0][0] };
      let bestSegmentIndex = 0;
      let bestT = 0;

      // Check each segment of the route
      for (let i = 0; i < coords.length - 1; i++) {
        const [lng1, lat1] = coords[i];
        const [lng2, lat2] = coords[i + 1];

        const projection = projectPointToLineSegment(
          userLat,
          userLng,
          lat1,
          lng1,
          lat2,
          lng2,
        );

        if (projection.distance < minDistance) {
          minDistance = projection.distance;
          closestPoint = { lat: projection.lat, lng: projection.lng };
          bestSegmentIndex = i;
          bestT = projection.t;
        }
      }

      return {
        closestPoint,
        segmentIndex: bestSegmentIndex,
        t: bestT,
        distanceFromRoute: minDistance,
      };
    },
    [projectPointToLineSegment],
  );

  // GPS Location Smoothing - Exponential Moving Average (like Google Maps)
  // This filters out GPS jitter when user is stationary or moving slowly
  const smoothLocation = useCallback(
    (
      rawLat: number,
      rawLng: number,
      accuracy: number | undefined,
      speed: number | undefined,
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
        rawLng,
      );

      // Calculate actual speed from GPS data or measured distance
      const actualSpeed =
        speed ?? (timeDelta > 0 ? distanceMoved / timeDelta : 0);
      lastSpeedRef.current = actualSpeed;

      // Adaptive smoothing factor based on movement and accuracy
      // Higher alpha = more responsive (less smoothing)
      // Lower alpha = more stable (more smoothing)
      let alpha = 0.25; // Default smoothing (more conservative than before)

      // If user is moving fast (> 2 m/s walking speed), be more responsive
      if (actualSpeed > 2) {
        alpha = 0.55;
      } else if (actualSpeed > 1) {
        alpha = 0.4;
      }

      // If GPS accuracy is poor (> 20m), trust new readings less
      if (accuracy && accuracy > 20) {
        alpha *= 0.5;
      } else if (accuracy && accuracy > 10) {
        alpha *= 0.75;
      }

      // Minimum movement threshold - ignore micro-movements (GPS noise)
      // This is the key to preventing jitter when standing still or moving slowly
      const MIN_MOVEMENT_THRESHOLD = 5; // meters (increased for better stability)

      if (distanceMoved < MIN_MOVEMENT_THRESHOLD && actualSpeed < 0.5) {
        // User is essentially stationary - don't update position
        lastRawLocationRef.current = { ...rawLocation, timestamp: now };
        return smoothedLocationRef.current;
      }

      // Apply exponential moving average
      const smoothed = {
        latitude:
          smoothedLocationRef.current.latitude * (1 - alpha) + rawLat * alpha,
        longitude:
          smoothedLocationRef.current.longitude * (1 - alpha) + rawLng * alpha,
      };

      smoothedLocationRef.current = smoothed;
      lastRawLocationRef.current = { ...rawLocation, timestamp: now };

      return smoothed;
    },
    [calculateDistance],
  );

  /**
   * Trim route to show only remaining path ahead of user (like Google Maps)
   * Uses segment projection for accurate trimming - route starts exactly at user's projected position
   * Returns: trimmed geometry, remaining distance, distance from route, and snapped position
   */
  const getTrimmedRoute = useCallback(
    (
      fullGeometry: LineStringGeometry | null,
      userLat: number,
      userLng: number,
    ): {
      geometry: LineStringGeometry | null;
      remainingDistance: number;
      distanceFromRoute: number;
      snappedPosition: { lat: number; lng: number } | null;
    } => {
      if (
        !fullGeometry ||
        !fullGeometry.coordinates ||
        fullGeometry.coordinates.length === 0
      ) {
        return {
          geometry: fullGeometry,
          remainingDistance: 0,
          distanceFromRoute: 0,
          snappedPosition: null,
        };
      }

      const coords = fullGeometry.coordinates;

      // Use segment-aware projection for accurate route snapping (like Google Maps)
      const { closestPoint, segmentIndex, t, distanceFromRoute } =
        findClosestPointOnRoute(coords, userLat, userLng);

      // Build trimmed route starting from the projected point on the current segment
      const trimmedCoords: [number, number][] = [];

      // Start with the projected point (exact position on route)
      trimmedCoords.push([closestPoint.lng, closestPoint.lat]);

      // If we're not at the end of the current segment, add the segment endpoint
      if (t < 1 && segmentIndex < coords.length - 1) {
        trimmedCoords.push(coords[segmentIndex + 1]);
      }

      // Add all remaining coordinates after the current segment
      for (let i = segmentIndex + 2; i < coords.length; i++) {
        trimmedCoords.push(coords[i]);
      }

      // Calculate remaining distance along the trimmed route
      let remainingDistance = 0;
      for (let i = 0; i < trimmedCoords.length - 1; i++) {
        const [lng1, lat1] = trimmedCoords[i];
        const [lng2, lat2] = trimmedCoords[i + 1];
        remainingDistance += calculateDistance(lat1, lng1, lat2, lng2);
      }

      return {
        geometry: {
          ...fullGeometry,
          coordinates: trimmedCoords,
        },
        remainingDistance,
        distanceFromRoute,
        snappedPosition: closestPoint,
      };
    },
    [calculateDistance, findClosestPointOnRoute],
  );

  // Update snapped location when user moves during navigation
  useEffect(() => {
    if (isNavigating && routeGeoJSON?.geometry?.coordinates) {
      const result = findClosestPointOnRoute(
        routeGeoJSON.geometry.coordinates as [number, number][],
        userLocation.latitude,
        userLocation.longitude,
      );
      setSnappedLocation({
        latitude: result.closestPoint.lat,
        longitude: result.closestPoint.lng,
        distance: result.distanceFromRoute,
      });
    } else {
      setSnappedLocation(null);
    }
  }, [userLocation, routeGeoJSON, isNavigating, findClosestPointOnRoute]);

  // Focus camera on BSU once the map has finished loading
  // Load map style preference on mount
  useEffect(() => {
    const loadMapStyle = async () => {
      try {
        const styleName = await getMapStyle();
        const styleURL = getMapStyleURL(styleName);
        setMapStyleURL(styleURL);
      } catch (error) {
        logger.error("[Map] Failed to load map style preference", error);
      }
    };

    loadMapStyle();
  }, []);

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
            timeInterval: 1500, // Update every 1.5 seconds during navigation to filter noise
            distanceInterval: 3,
          },
          (loc) => {
            // Guard against state updates after unmount (memory leak prevention)
            if (!isMountedRef.current) return;

            if (loc && loc.coords) {
              // Update GPS accuracy indicator
              if (
                loc.coords.accuracy !== undefined &&
                loc.coords.accuracy !== null
              ) {
                setGpsAccuracy(Math.round(loc.coords.accuracy));
              }

              // Update and smooth heading for camera rotation (like Google Maps)
              if (
                loc.coords.heading !== undefined &&
                loc.coords.heading !== null &&
                loc.coords.heading >= 0
              ) {
                const rawHeading = loc.coords.heading;

                // Apply heading smoothing to prevent jerky camera rotation
                if (smoothedHeadingRef.current === null) {
                  smoothedHeadingRef.current = rawHeading;
                } else {
                  // Handle wrap-around at 360 degrees for smooth interpolation
                  let diff = rawHeading - smoothedHeadingRef.current;
                  if (diff > 180) diff -= 360;
                  if (diff < -180) diff += 360;

                  smoothedHeadingRef.current =
                    (smoothedHeadingRef.current +
                      diff * HEADING_SMOOTHING_ALPHA +
                      360) %
                    360;
                }

                setUserHeading(smoothedHeadingRef.current);
              }

              // Apply GPS smoothing to filter jitter (like Google Maps)
              const smoothedLocation = smoothLocation(
                loc.coords.latitude,
                loc.coords.longitude,
                loc.coords.accuracy ?? undefined,
                loc.coords.speed ?? undefined,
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
                      stepLocation[0],
                    );

                    // Auto-advance to next step if within threshold of maneuver
                    if (
                      distanceToManeuver < NAVIGATION.STEP_ADVANCE_THRESHOLD &&
                      currentStepIndex < routeSteps.length - 1
                    ) {
                      logger.log(
                        "[Map] Advancing to next step:",
                        currentStepIndex + 1,
                      );
                      setCurrentStepIndex(currentStepIndex + 1);
                    }
                  }
                }

                // Trim route to show only path ahead and get accurate remaining distance
                if (fullRouteGeometry) {
                  const {
                    geometry: trimmedGeometry,
                    remainingDistance,
                    distanceFromRoute: routeDeviation,
                    snappedPosition: _snappedPosition,
                  } = getTrimmedRoute(
                    fullRouteGeometry,
                    smoothedLocation.latitude,
                    smoothedLocation.longitude,
                  );

                  // Update distance from route for UI/rerouting
                  setDistanceFromRoute(routeDeviation);

                  // Check for arrival at destination (like Google Maps)
                  if (
                    navigationDestination &&
                    remainingDistance < ARRIVAL_THRESHOLD
                  ) {
                    logger.log(
                      "[Map] Arrived at destination:",
                      navigationDestination.name,
                    );
                    haptics.success();
                    showAlert({
                      title: "You've Arrived! 🎉",
                      message: `You have arrived at ${navigationDestination.name}`,
                      buttons: [
                        {
                          text: "End Navigation",
                          onPress: () => {
                            setIsNavigating(false);
                            setRouteGeoJSON(null);
                            setFullRouteGeometry(null);
                            setNavigationDestination(null);
                            setRouteSteps([]);
                            setCurrentStepIndex(0);
                            // Reset camera to normal view
                            safeSetCamera({
                              zoomLevel: 16,
                              pitch: 0,
                              heading: 0,
                              animationDuration: 800,
                            });
                          },
                        },
                        { text: "Continue", style: "cancel" },
                      ],
                    });
                    return; // Stop processing this update
                  }

                  // Check if user has deviated too far from route - set flag for reroute
                  const now = Date.now();
                  if (
                    routeDeviation > REROUTE_THRESHOLD &&
                    now - lastRerouteTimeRef.current > REROUTE_COOLDOWN &&
                    navigationDestination &&
                    !isRerouting
                  ) {
                    logger.log(
                      `[Map] User deviated ${routeDeviation.toFixed(0)}m from route, triggering reroute`,
                    );
                    lastRerouteTimeRef.current = now;
                    setIsRerouting(true);
                    haptics.light(); // Subtle feedback for reroute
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
                        Math.round(remainingDistance / actualSpeed),
                      );
                    } else if (
                      totalRouteDistance > 0 &&
                      totalRouteDuration > 0
                    ) {
                      // Use progress-based calculation if stationary
                      const progressRatio =
                        remainingDistance / totalRouteDistance;
                      const newEstimatedTime = Math.round(
                        totalRouteDuration * progressRatio,
                      );
                      setEstimatedTimeRemaining(newEstimatedTime);
                    } else {
                      // Fallback: assume average walking speed of 5 km/h
                      const walkingSpeedMps = 5000 / 3600; // ~1.39 m/s
                      setEstimatedTimeRemaining(
                        Math.round(remainingDistance / walkingSpeedMps),
                      );
                    }
                  }
                }
              }
            }
          },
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
      smoothedHeadingRef.current = null;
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
    safeSetCamera,
    showAlert,
  ]);

  // Camera follow mode during navigation - rotates to match user heading (like Google Maps)
  useEffect(() => {
    if (!isNavigating || !isMapReady || smoothedHeadingRef.current === null) {
      return;
    }

    // Only update camera heading when user is moving (speed > 0.5 m/s)
    // This prevents constant rotation when standing still
    if (lastSpeedRef.current > 0.5) {
      safeSetCamera({
        heading: smoothedHeadingRef.current,
        centerCoordinate: [userLocation.longitude, userLocation.latitude],
        zoomLevel: 18.5,
        pitch: 60,
        animationDuration: 500, // Smooth transition
      });
    }
  }, [isNavigating, isMapReady, userHeading, userLocation, safeSetCamera]);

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

    // Parse budget as actual peso amount (strict check for numbers/currency only)
    // Avoids strings like "4gd" triggering parseInt(4)
    const isNumeric = /^[₱\s]*\d+([,.]\d+)*[\s]*$/.test(debouncedBudget);
    const budgetNum = isNumeric ? parseInt(debouncedBudget.replace(/[^\d]/g, "")) : NaN;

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

      // Fetch both dining spots and campus services in parallel
      const [diningData, servicesData] = await Promise.all([
        getDiningSpotsOffline(maxBudget, "none", userLocationRef.current),
        getCampusServicesForMap(),
      ]);

      logger.log("[Map] Loaded filtered spots:", {
        diningCount: diningData.length,
        servicesCount: servicesData.length,
        maxBudget,
      });

      setDiningSpots(diningData);
      setCampusServices(servicesData);
    } catch (error) {
      logger.error("[Map] Error fetching spots:", error);
      // On error, try to get cached data without filter
      try {
        const spots = await getDiningSpotsOffline(
          undefined,
          "none",
          userLocationRef.current,
        );
        logger.log("[Map] Fallback spots loaded:", spots.length);
        setDiningSpots(spots);
      } catch (fallbackError) {
        logger.error("[Map] Fallback also failed:", fallbackError);
      }
    }
  }, [maxBudget, user?.id]); // Removed budget to prevent refreshing on every keystroke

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
        payload.eventType,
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
      spot: UnifiedSpot,
      menuItemId?: string,
      pressedCoordinate?: { longitude: number; latitude: number },
    ) => {
      haptics.light();

      // Close the filter sheet if it's open and update state immediately
      const wasFilterOpen = isFilterSheetOpenRef.current;
      if (wasFilterOpen) {
        filterSheetRef.current?.close();
        isFilterSheetOpenRef.current = false;
        setIsFilterSheetOpen(false);
      }

      // Create a highlighted spot if there's a menu item to highlight (only for dining spots)
      const spotToSelect: UnifiedSpotWithHighlight =
        menuItemId && spot.spot_type === "dining"
          ? { ...spot, _highlightedMenuItemId: menuItemId }
          : spot;

      logger.log("[Map] Marker pressed:", spot.name);

      setSelectedSpot(spotToSelect);

      setTimeout(
        () => {
          // If a specific item is being highlighted (from search), open to full height
          // to ensure there's enough room to scroll to it.
          // Note: menuItemId comes from Food search, _highlightedServiceItemId might already be in spot from Services search
          const isHighlighting = menuItemId || (spot as any)._highlightedServiceItemId;
          
          if (isHighlighting) {
            sheetRef.current?.snapToIndex(2); // Open at 90% (full)
          } else {
            sheetRef.current?.snapToIndex(1); // Open at 50% (halfway)
          }
        },
        wasFilterOpen ? 200 : 50,
      );

      safeSetCamera({
        centerCoordinate: [
          pressedCoordinate?.longitude ?? spot.longitude,
          pressedCoordinate?.latitude ?? spot.latitude,
        ],
        zoomLevel: 20,
        animationDuration: 300,
      });
    },
    [safeSetCamera],
  );

  // Handle cluster press - zoom in to expand cluster or show individual marker
  const handleClusterPress = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
          if (diningSpotsSourceRef.current?.getClusterExpansionZoom) {
            // NOTE: @rnmapbox/maps expects a GeoJSON Feature object here.
            const expansionZoom =
              await diningSpotsSourceRef.current.getClusterExpansionZoom(
                feature,
              );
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
    [safeSetCamera, spotsById, handleMarkerPress],
  );

  // Handle long-press on map to show dropped pin with reverse geocoding
  const handleMapLongPress = useCallback(
    (event: { geometry: { coordinates: number[] } }) => {
      if (!event.geometry?.coordinates) return;

      const [longitude, latitude] = event.geometry.coordinates;
      haptics.medium();

      logger.log("[Map] Long press detected:", { latitude, longitude });

      // Set the dropped pin location and show popup
      setLongPressLocation({ latitude, longitude });
      setShowLongPressPopup(true);

      // Close bottom sheet if open
      if (sheetRef.current) {
        sheetRef.current.close();
      }
      setSelectedSpot(null);
    },
    [],
  );

  // Handle getting directions to a dropped pin location
  const handleDirectionsToDroppedPin = useCallback(
    async (location: LongPressLocation) => {
      setShowLongPressPopup(false);
      setIsLoadingRoute(true);

      try {
        const result = await getMapboxDirections(
          {
            latitude: userLocation.latitude,
            longitude: userLocation.longitude,
          },
          { latitude: location.latitude, longitude: location.longitude },
        );

        if (result.success && result.route) {
          const route = result.route;
          const routeCoords = route.geometry.coordinates as [number, number][];

          const routeFeature: RouteFeature = {
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: routeCoords,
            },
            properties: {
              name: "Dropped Pin Route",
            },
          };

          setRouteGeoJSON(routeFeature);
          setFullRouteGeometry(routeFeature.geometry);
          setRouteSteps(route.steps || []);
          setTotalRouteDistance(route.distance || 0);
          setTotalRouteDuration(route.duration || 0);
          setEstimatedTimeRemaining(route.duration || 0);
          setDistanceToDestination(route.distance || 0);

          logger.log("[Map] Route to dropped pin calculated:", {
            distance: route.distance,
            duration: route.duration,
          });
        } else {
          // Show the error message from the directions service
          showAlert({
            title: "Route Error",
            message:
              result.error || "Could not calculate route to this location.",
            buttons: [{ text: "OK", style: "default" }],
          });
        }
      } catch (error) {
        logger.error("[Map] Failed to get directions to dropped pin:", error);
        showAlert({
          title: "Route Error",
          message: "Could not calculate route to this location.",
          buttons: [{ text: "OK", style: "default" }],
        });
      } finally {
        setIsLoadingRoute(false);
        setLongPressLocation(null);
      }
    },
    [userLocation, showAlert],
  );

  // Close long-press popup
  const handleCloseLongPressPopup = useCallback(() => {
    setShowLongPressPopup(false);
    setLongPressLocation(null);
  }, []);

  const handleSheetClose = useCallback(() => {
    setSelectedSpot(null);
  }, []);

  // Handle spot updates from child components (when reviews are added/updated)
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

  useEffect(() => {
    // Only run this check if:
    // 1. We have a selected spot
    // 2. Data has finished loading (allSpots.length > 0)
    // 3. The search bar is NOT active (if user is searching, don't auto-close)
    if (!selectedSpot || allSpots.length === 0 || budget.trim().length > 0) return;

    const spotExists = allSpots.some((spot) => spot.id === selectedSpot.id);

    if (!spotExists) {
      logger.log("[Map] Selected spot no longer in filtered list, closing sheet:", selectedSpot.name);
      sheetRef.current?.close();
      setSelectedSpot(null);
    }
  }, [selectedSpot, allSpots, budget]);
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

  // Fetch directions using Mapbox SDK
  const handleGetDirections = useCallback(
    async (targetSpot: UnifiedSpot) => {
      const destinationSpot = targetSpot;

      if (!destinationSpot) {
        logger.log("[Directions] No destination spot provided");
        return;
      }

      if (!destinationSpot.latitude || !destinationSpot.longitude) {
        logger.error("[Directions] Missing coordinates:", destinationSpot.name);
        showAlert({
          title: "Invalid Location",
          message:
            "This location does not have valid coordinates. Please select another location.",
          buttons: [{ text: "OK" }],
        });
        return;
      }

      // Get fresh user location
      let currentLocation = userLocation;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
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

        if (freshLocation?.coords) {
          currentLocation = {
            latitude: freshLocation.coords.latitude,
            longitude: freshLocation.coords.longitude,
          };
          setUserLocation(currentLocation);
          userLocationRef.current = currentLocation;
        }
      } catch (locationError) {
        logger.warn("[Directions] Using cached location:", locationError);
      }

      if (!currentLocation) {
        showAlert({
          title: "Location Required",
          message: "Please enable location services to get directions.",
          buttons: [{ text: "OK" }],
        });
        return;
      }

      // Pre-check: Validate that user location is within reasonable distance of the campus
      // Campus is roughly at 14.86°N, 120.81°E (Philippines)
      // If user location is more than 50km away, it's likely an emulator/mock location
      const CAMPUS_CENTER = { latitude: 14.858, longitude: 120.814 };
      const MAX_DISTANCE_FROM_CAMPUS = 50000; // 50km

      const distanceFromCampus = getDistance(currentLocation, CAMPUS_CENTER);

      if (distanceFromCampus > MAX_DISTANCE_FROM_CAMPUS) {
        logger.warn("[Directions] User location too far from campus:", {
          userLocation: currentLocation,
          distanceFromCampus: distanceFromCampus,
          campusCenter: CAMPUS_CENTER,
        });

        showAlert({
          title: "Location Not Available",
          message:
            "Your current location appears to be outside the campus area. Please make sure you're on campus or check your device's location settings.",
          buttons: [{ text: "OK" }],
        });
        setIsLoadingRoute(false);
        return;
      }

      setIsLoadingRoute(true);
      setRouteGeoJSON(null);

      // Check if online - use Mapbox API, otherwise fall back to A* pathfinding
      const online = isOnline();
      let routeFeature: RouteFeature | null = null;
      let steps: RouteStep[] = [];
      let totalDistance = 0;
      let totalDuration = 0;
      let routeGeometry: LineStringGeometry | null = null;

      if (online) {
        // Use the Mapbox SDK service when online
        const result = await getMapboxDirections(currentLocation, {
          latitude: destinationSpot.latitude,
          longitude: destinationSpot.longitude,
        });

        if (!result.success || !result.route) {
          // Try A* fallback if Mapbox fails
          logger.log("[Map] Mapbox failed, trying A* fallback");
          const astarResult = calculateAStarPath(currentLocation, {
            latitude: destinationSpot.latitude,
            longitude: destinationSpot.longitude,
          });

          if (!astarResult.success || astarResult.path.length === 0) {
            showAlert({
              title: "No Route Found",
              message:
                result.error || "Could not find a route to this location.",
              buttons: [{ text: "OK" }],
            });
            setIsLoadingRoute(false);
            return;
          }

          // Use A* result
          const astarGeoJSON = pathToGeoJSON(astarResult.path);
          routeFeature = {
            type: "Feature" as const,
            properties: {},
            geometry: {
              type: "LineString" as const,
              coordinates: astarGeoJSON.geometry.coordinates as [
                number,
                number,
              ][],
            },
          };
          totalDistance = astarResult.totalDistance;
          // Estimate walking time: ~1.4 m/s average walking speed
          totalDuration = astarResult.totalDistance / 1.4;
          routeGeometry = {
            type: "LineString" as const,
            coordinates: astarGeoJSON.geometry.coordinates as [
              number,
              number,
            ][],
          };
          // Create simplified steps for A* route
          steps = [
            {
              distance: astarResult.totalDistance,
              duration: totalDuration,
              maneuver: {
                type: "arrive",
                instruction: `Walk to ${destinationSpot.name}`,
                location: [
                  destinationSpot.longitude,
                  destinationSpot.latitude,
                ] as [number, number],
              },
            },
          ];
        } else {
          // Use Mapbox result
          routeFeature = {
            type: "Feature" as const,
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: result.route.geometry.coordinates as [
                number,
                number,
              ][],
            },
          };
          steps = result.route.steps.map((step) => ({
            distance: step.distance,
            duration: step.duration,
            maneuver: step.maneuver,
            name: step.name,
            geometry: step.geometry,
          })) as RouteStep[];
          totalDistance = result.route.distance;
          totalDuration = result.route.duration;
          routeGeometry = result.route.geometry as LineStringGeometry;
        }
      } else {
        // Offline mode - use A* pathfinding
        logger.log("[Map] Offline mode - using A* pathfinding");

        if (!isAStarReady) {
          showAlert({
            title: "Offline Navigation Unavailable",
            message: "Please wait for the navigation graph to load.",
            buttons: [{ text: "OK" }],
          });
          setIsLoadingRoute(false);
          return;
        }

        const astarResult = calculateAStarPath(currentLocation, {
          latitude: destinationSpot.latitude,
          longitude: destinationSpot.longitude,
        });

        if (!astarResult.success || astarResult.path.length === 0) {
          showAlert({
            title: "No Route Found",
            message:
              astarResult.error ||
              "Could not find a walking path. You may be too far from known walkways.",
            buttons: [{ text: "OK" }],
          });
          setIsLoadingRoute(false);
          return;
        }

        const astarGeoJSON = pathToGeoJSON(astarResult.path);
        routeFeature = {
          type: "Feature" as const,
          properties: {},
          geometry: {
            type: "LineString" as const,
            coordinates: astarGeoJSON.geometry.coordinates as [
              number,
              number,
            ][],
          },
        };
        totalDistance = astarResult.totalDistance;
        // Estimate walking time: ~1.4 m/s average walking speed
        totalDuration = astarResult.totalDistance / 1.4;
        routeGeometry = {
          type: "LineString" as const,
          coordinates: astarGeoJSON.geometry.coordinates as [number, number][],
        };
        // Create simplified steps for A* route
        steps = [
          {
            distance: astarResult.totalDistance,
            duration: totalDuration,
            maneuver: {
              type: "arrive",
              instruction: `Walk to ${destinationSpot.name}`,
              location: [
                destinationSpot.longitude,
                destinationSpot.latitude,
              ] as [number, number],
            },
          },
        ];
      }

      // Validate route is reasonable (campus app - routes over 5km are suspicious)
      const MAX_REASONABLE_DISTANCE = 5000; // 5km max for campus navigation

      // Apply the route - defined before use in alert callback
      const applyRoute = () => {
        setRouteSteps(steps);
        setCurrentStepIndex(0);
        setTotalRouteDistance(totalDistance);
        setTotalRouteDuration(totalDuration);
        setDistanceToDestination(totalDistance);
        setEstimatedTimeRemaining(totalDuration);
        setFullRouteGeometry(routeGeometry);
        setRouteGeoJSON(routeFeature);
        setNavigationDestination(destinationSpot);
        setIsNavigating(true);
        setDistanceFromRoute(0);

        sheetRef.current?.close();

        // Animate camera to navigation view
        if (isMapReady) {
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

          setTimeout(() => {
            safeSetCamera({
              centerCoordinate: [
                currentLocation.longitude,
                currentLocation.latitude,
              ],
              zoomLevel: 18.5,
              pitch: 60,
              heading: 0,
              animationDuration: 1200,
            });
          }, 350);
        }

        setIsLoadingRoute(false);
      };

      if (totalDistance > MAX_REASONABLE_DISTANCE) {
        logger.warn("[Directions] Long route detected:", {
          distance: totalDistance,
          duration: totalDuration,
          destination: destinationSpot.name,
          destCoords: {
            lat: destinationSpot.latitude,
            lon: destinationSpot.longitude,
          },
          origin: currentLocation,
        });

        showAlert({
          title: "Long Route",
          message: `This route is ${(totalDistance / 1000).toFixed(1)} km. That's quite a walk! Are you sure you want to navigate?`,
          buttons: [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => {
                setIsLoadingRoute(false);
              },
            },
            {
              text: "Navigate",
              onPress: () => {
                // Continue with navigation
                applyRoute();
              },
            },
          ],
        });
        return;
      }

      applyRoute();
    },
    [
      safeSetCamera,
      isMapReady,
      showAlert,
      userLocation,
      isAStarReady,
      calculateAStarPath,
    ],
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

    if (diningSpots.length === 0 && campusServices.length === 0) {
      logger.log("[Map] Focus request received, waiting for spots to load...");
      return;
    }

    // Try to find the spot in dining spots first, then campus services
    const diningSpot = diningSpots.find(
      (item) => item.id === focusRequest.spotId,
    );
    const campusServiceSpot = campusServices.find(
      (item) => item.id === focusRequest.spotId,
    );

    const spot: UnifiedSpot | undefined = diningSpot
      ? { ...diningSpot, spot_type: "dining" as const }
      : campusServiceSpot
        ? { ...campusServiceSpot, spot_type: "campus_service" as const }
        : undefined;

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
    campusServices,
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

  // Recenter map on user location during navigation
  const handleRecenter = useCallback(() => {
    haptics.light();
    safeSetCamera({
      centerCoordinate: [userLocation.longitude, userLocation.latitude],
      zoomLevel: 19,
      pitch: 60,
      animationDuration: 500,
    });
  }, [userLocation, safeSetCamera]);

  // Reset map orientation to North
  const handleCompassPress = useCallback(() => {
    haptics.light();
    safeSetCamera({
      heading: 0,
      animationDuration: 300,
    });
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

  return (
    <View style={styles.container}>
      {AlertComponent}
      <MapView
        style={styles.map}
        styleURL={mapStyleURL}
        onDidFinishLoadingMap={() => setIsMapReady(true)}
        onDidFinishRenderingFrameFully={() => setIsMapReady(true)}
        onLongPress={handleMapLongPress}
        onCameraChanged={(event: { properties: { center: number[]; zoom: number; heading: number; pitch: number } }) => {
          if (event?.properties?.heading !== undefined) {
            const bearing = event.properties.heading;
            setMapBearing(bearing);
            // Animate compass rotation (negative to counter-rotate)
            RNAnimated.timing(compassRotation, {
              toValue: -bearing,
              duration: 150,
              useNativeDriver: true,
            }).start();
          }
        }}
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
          {Images ? (
            <Images
              images={{
                "food-icon": require("@/assets/images/mapIcons/foodSpot.png"),
                "utility-icon": require("@/assets/images/mapIcons/utilitySpot.png"),
              }}
            />
          ) : null}

          {/* Location Puck - Native Mapbox component for real-time location */}
          {/* Hide when navigating if we want to show a custom snapped marker */}
          <LocationPuck
            pulsing={{ isEnabled: true }}
            puckBearingEnabled={true}
            puckBearing="heading"
            visible={!isNavigating} // Hide when navigating to show snapped marker
          />

          {/* 3D Buildings Layer - Extrudes building footprints */}
          {isMapReady && show3DBuildings && FillLayer ? (
            <FillExtrusionLayer
              id="3d-buildings"
              sourceID="composite"
              sourceLayerID="building"
              filter={["==", "extrude", "true"]}
              style={{
                fillExtrusionColor: theme.colors.surface,
                fillExtrusionHeight: ["get", "height"],
                fillExtrusionBase: ["get", "min_height"],
                fillExtrusionOpacity: 0.8,
              }}
            />
          ) : null}

          {/* Walk Radius Isochrone Layer - Shows reachable areas within walking time */}
          {isMapReady && ShapeSource && FillLayer && LineLayer ? (
            <IsochroneLayer
              userLocation={userLocation}
              visible={showWalkRadius ? !isNavigating : undefined}
              minutes={[5, 10, 15]}
              profile="walking"
              ShapeSource={ShapeSource}
              FillLayer={FillLayer}
              LineLayer={LineLayer}
              onLoad={(data: any) => {
                logger.log(
                  "[Map] Isochrone loaded:",
                  data.features.length,
                  "contours",
                );
              }}
              onError={(error: any) => {
                logger.error("[Map] Isochrone error:", error);
              }}
            />
          ) : null}

          {/* Render enhanced walking route with 3D effect */}
          {isMapReady && routeGeoJSON && routeGeoJSON.geometry ? (
            <ShapeSource
              id="routeSource"
              lineMetrics={true}
              shape={{
                type: "FeatureCollection",
                features: [routeGeoJSON],
              }}
            >
              {/* Route outline for high-contrast "casing" (like Google Maps) */}
              <LineLayer
                id="routeOutline"
                style={{
                  lineColor: isNavigating ? "#1565C0" : theme.colors.primary, // Darker blue for contrast
                  lineWidth: isNavigating ? 14 : 10,
                  lineCap: "round",
                  lineJoin: "round",
                  lineOpacity: 0.4,
                }}
              />
              {/* Main vibrant navigation route with gradient */}
              <LineLayer
                id="routeLine"
                style={{
                  lineGradient: [
                    "interpolate",
                    ["linear"],
                    ["line-progress"],
                    0,
                    "#42A5F5", // Start: Lighter blue
                    0.5,
                    "#2196F3", // Middle: Brand blue
                    1,
                    "#1E88E5", // End: Deeper blue (destination)
                  ],
                  lineWidth: isNavigating ? 8 : 5,
                  lineCap: "round",
                  lineJoin: "round",
                  lineOpacity: 1,
                }}
              />
            </ShapeSource>
          ) : null}

          {/* Dotted line to destination marker - like Google Maps */}
          {isMapReady &&
          isNavigating &&
          navigationDestination &&
          routeGeoJSON?.geometry?.coordinates ? (
            <ShapeSource
              id="destinationLineSource"
              shape={{
                type: "Feature",
                properties: {},
                geometry: {
                  type: "LineString",
                  coordinates: [
                    // Last point of the current route
                    routeGeoJSON.geometry.coordinates[
                      routeGeoJSON.geometry.coordinates.length - 1
                    ] || [
                      navigationDestination.longitude,
                      navigationDestination.latitude,
                    ],
                    // Destination point
                    [
                      navigationDestination.longitude,
                      navigationDestination.latitude,
                    ],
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
          ) : null}

          {/* Destination marker - Red pin at the destination */}
          {isMapReady && isNavigating && navigationDestination && MarkerView ? (
            <MarkerView
              id="destinationMarker"
              coordinate={[
                navigationDestination.longitude,
                navigationDestination.latitude,
              ]}
              anchor={{ x: 0.5, y: 1 }}
            >
              <View
                style={styles.destinationMarker}
                accessible={true}
                accessibilityLabel="Navigation destination marker"
                accessibilityRole="image"
              >
                <Ionicons name="location" size={36} color="#E53935" />
              </View>
            </MarkerView>
          ) : null}

          {/* Snapped Location Puck - for navigation stability (Google Maps style) */}
          {isMapReady && isNavigating && snappedLocation && MarkerView ? (
            <MarkerView
              id="snappedLocation"
              coordinate={[
                // Use snapped position if available and close to route (20m threshold)
                snappedLocation.distance < 0.02 // 0.02km = 20m (calculateDistance returns km)
                  ? snappedLocation.longitude
                  : userLocation.longitude,
                snappedLocation.distance < 0.02
                  ? snappedLocation.latitude
                  : userLocation.latitude,
              ]}
              anchor={{ x: 0.5, y: 0.5 }}
              allowOverlap={true}
            >
              <View
                style={[
                  styles.snappedPuckContainer,
                  { transform: [{ rotate: `${userHeading || 0}deg` }] },
                ]}
              >
                {/* Visual pulse for "alive" feel */}
                <View style={styles.puckPulse} />
                <View style={styles.snappedPuckOuter}>
                  <View style={styles.snappedPuckInner} />
                  {/* Direction arrow */}
                  <View style={styles.puckArrow} />
                </View>
              </View>
            </MarkerView>
          ) : null}

          {/* Dropped pin marker - Shows when user long-presses */}
          {isMapReady &&
          longPressLocation &&
          showLongPressPopup &&
          MarkerView ? (
            <MarkerView
              id="droppedPinMarker"
              coordinate={[
                longPressLocation.longitude,
                longPressLocation.latitude,
              ]}
              anchor={{ x: 0.5, y: 1 }}
            >
              <View
                style={styles.droppedPinMarker}
                accessible={true}
                accessibilityLabel="Dropped pin at selected location"
                accessibilityRole="image"
              >
                <Ionicons name="pin" size={32} color={theme.colors.primary} />
              </View>
            </MarkerView>
          ) : null}

          {/* Clustered dining spot markers using Mapbox built-in clustering */}
          {isMapReady && spotsGeoJSON.features.length > 0 && ShapeSource ? (
            <ShapeSource
              ref={diningSpotsSourceRef}
              id="diningSpotsClustered"
              shape={spotsGeoJSON}
              cluster={true}
              clusterRadius={50}
              clusterMaxZoomLevel={17.5}
              onPress={(e: {
                features:
                  | { geometry: unknown; properties: unknown }[]
                  | undefined;
              }) => {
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
                    "rgba(63, 81, 181, 0.25)",
                    "rgba(76, 175, 80, 0.25)",
                  ],
                  circleRadius: 22,
                  circleBlur: 0.4,
                  circlePitchAlignment: "map",
                }}
              />

              {/* Main marker circles - white fill with colored stroke */}
              <CircleLayer
                id="unclusteredPoints"
                filter={["!", ["has", "point_count"]]}
                style={{
                  circleColor: "#FFFFFF",
                  circleRadius: 8,
                  circleStrokeWidth: 2.5,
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
                  iconSize: 0.032,
                  // Allow overlapping so all markers are always visible
                  iconAllowOverlap: true,
                  iconIgnorePlacement: false,
                  iconOptional: false,
                  iconPadding: 2,
                  symbolSortKey: ["-", 5, ["get", "averageRating"]],
                }}
              />
            </ShapeSource>
          ) : null}
        </>
      </MapView>

      {/* Navigation Panel - Google Maps style with turn-by-turn instructions */}
      {isNavigating && routeGeoJSON ? (
        <NavigationPanel
          currentInstruction={
            routeSteps[currentStepIndex]?.maneuver?.instruction
          }
          distanceToNext={routeSteps[currentStepIndex]?.distance}
          distanceToDestination={distanceToDestination || 0}
          estimatedTime={estimatedTimeRemaining}
          onEndNavigation={handleEndNavigation}
          onRecenter={handleRecenter}
          onCompassPress={handleCompassPress}
          maneuverType={routeSteps[currentStepIndex]?.maneuver?.type}
          maneuverModifier={routeSteps[currentStepIndex]?.maneuver?.modifier}
          nextInstruction={
            routeSteps[currentStepIndex + 1]?.maneuver?.instruction
          }
          nextInstructionDistance={routeSteps[currentStepIndex + 1]?.distance}
          isRerouting={isRerouting}
          destinationName={navigationDestination?.name}
        />
      ) : null}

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
            name={gpsAccuracy <= 15 ? "navigate" : "navigate-outline"}
            size={12}
            color="#FFFFFF"
          />
          <Text style={styles.gpsIndicatorText}>±{gpsAccuracy}m</Text>
        </View>
      )}

      {/* Search Bar - Hidden when navigating or viewing restaurant details */}
      {!isNavigating && !selectedSpot && (
        <SearchBar
          budget={budget}
          onBudgetChange={handleBudgetChange}
          allSpots={allSpots}
          onRestaurantSelect={handleMarkerPress}
          userLocation={userLocation}
          maxBudget={maxBudget}
          onFilterPress={() => {
            // Close restaurant bottom sheet when opening filter
            sheetRef.current?.close();
            isFilterSheetOpenRef.current = true;
            setIsFilterSheetOpen(true);
            filterSheetRef.current?.open();
          }}
          onToggleSuggestions={setIsSearchActive}
        />
      )}

      {/* Restaurant Bottom Sheet - Rendered before FilterSheet so filter appears on top */}
      <BottomSheet
        ref={sheetRef}
        index={-1}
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
        {selectedSpot ? (
          <RestaurantBottomSheet
            key={selectedSpot.id}
            spot={selectedSpot}
            onGetDirections={handleGetDirections}
            isLoadingDirections={isLoadingRoute}
            hasRoute={!!routeGeoJSON}
            onSpotUpdate={handleSpotUpdate}
          />
        ) : null}
      </BottomSheet>

      {/* Filter Bottom Sheet - Rendered after restaurant sheet so it appears on top */}
      <FilterSheet
        ref={filterSheetRef}
        onFiltersApplied={(filters) => {
          logger.log("[Map] Filters applied:", filters);
        }}
        onOpenChange={(isOpen) => {
          isFilterSheetOpenRef.current = isOpen;
          setIsFilterSheetOpen(isOpen);
          // Close restaurant sheet when filter opens
          if (isOpen) {
            sheetRef.current?.close();
          }
        }}
      />

      {/* Layer Toggle Controls - Floating switches for Food/Services visibility */}
      {!isNavigating && !selectedSpot && !isSearchActive && (
        <MapLayerToggle disabled={isLoadingRoute} />
      )}

      {/* Compass Button - Resets map bearing to North */}
      {!isNavigating && Math.abs(mapBearing) > 1 && (
        <SimplePressable
          style={[styles.compassButton, { backgroundColor: theme.colors.surface }]}
          onPress={() => {
            haptics.light();
            safeSetCamera({
              heading: 0,
              animationDuration: 300,
            });
          }}
          accessible
          accessibilityLabel="Reset map orientation to North"
          accessibilityHint="Tap to re-orient the map facing North"
        >
          <RNAnimated.View
            style={{
              transform: [
                {
                  rotate: compassRotation.interpolate({
                    inputRange: [-360, 360],
                    outputRange: ["-360deg", "360deg"],
                  }),
                },
              ],
            }}
          >
            <Ionicons name="compass-outline" size={22} color={theme.colors.text} />
          </RNAnimated.View>
        </SimplePressable>
      )}

      {/* Offline Map Settings Modal */}
      <Modal
        visible={showOfflineMapModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowOfflineMapModal(false)}
      >
        <View
          style={[
            styles.modalContainer,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              Offline Maps
            </Text>
            <SimplePressable
              onPress={() => setShowOfflineMapModal(false)}
              style={styles.modalCloseButton}
            >
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </SimplePressable>
          </View>
          <OfflineMapSettings />
        </View>
      </Modal>

      {/* Empty State - When no layers are visible */}
      {!isNavigating && !showFoodSpots && !showCampusServices && (
        <View style={styles.emptyStateOverlay}>
          <View
            style={[
              styles.emptyStateCard,
              { backgroundColor: theme.colors.surface, ...theme.shadows.lg },
            ]}
          >
            <Ionicons
              name="layers-outline"
              size={48}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.emptyStateTitle, { color: theme.colors.text }]}
            >
              No Layers Enabled
            </Text>
            <Text
              style={[
                styles.emptyStateMessage,
                { color: theme.colors.textSecondary },
              ]}
            >
              Enable at least one layer using the toggles above to see spots on
              the map.
            </Text>
          </View>
        </View>
      )}

      {/* Long Press Location Popup - Shows reverse geocoded address */}
      <LongPressLocationPopup
        location={longPressLocation}
        visible={showLongPressPopup}
        onClose={handleCloseLongPressPopup}
        onGetDirections={handleDirectionsToDroppedPin}
      />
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
  // Dropped pin marker (long-press)
  droppedPinMarker: {
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  // Empty state overlay when no layers enabled
  emptyStateOverlay: {
    position: "absolute",
    top: 200,
    left: 16,
    right: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyStateCard: {
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
    maxWidth: 320,
    width: "100%",
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 12,
    marginBottom: 8,
  },
  emptyStateMessage: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  // Map controls container (walk radius, offline maps)
  mapControlsContainer: {
    position: "absolute",
    left: 16,
    top: 180,
    gap: 8,
  },
  mapControlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  // A* pathfinding ready indicator
  astarIndicator: {
    position: "absolute",
    bottom: 100,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  astarIndicatorText: {
    fontSize: 11,
    fontWeight: "600",
  },
  // Modal styles
  modalContainer: {
    flex: 1,
    paddingTop: 20,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "600",
  },
  modalCloseButton: {
    padding: 8,
  },
  // Snapped puck for navigation stability
  snappedPuckContainer: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  snappedPuckOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  snappedPuckInner: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#4285F4", // Google Maps Blue
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  puckArrow: {
    position: "absolute",
    top: -6,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#4285F4",
  },
  puckPulse: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(66, 133, 244, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(66, 133, 244, 0.4)",
  },
  compassButton: {
    position: "absolute",
    top: 170,
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
    zIndex: 9999,
  },
});

export default MapScreen;
