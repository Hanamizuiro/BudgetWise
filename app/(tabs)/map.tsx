import FilterSheetComponent, {
  FilterSheetRef,
} from "@/components/features/map/FilterSheet";
import LongPressLocationPopup, {
  LongPressLocation,
} from "@/components/features/map/LongPressLocationPopup";
import MapLayerToggleComponent from "@/components/features/map/MapLayerToggle";
import NavigationPanel from "@/components/features/map/NavigationPanel";
import OfflineMapSettings from "@/components/features/map/OfflineMapSettings";
import SearchBar from "@/components/features/map/SearchBar";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import RestaurantBottomSheet from "@/components/features/restaurant/RestaurantBottomSheet";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { LOCATION, NAVIGATION, TIMING } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useMapFocus } from "@/contexts/MapFocusContext";
import { useDebounce } from "@/hooks/useDebounce";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useJsThreadStallProfiler } from "@/hooks/useJsThreadStallProfiler";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useRenderProfiler } from "@/hooks/useRenderProfiler";
import { trackFirstValueEvent } from "@/services/activationService";
import { getDirections as getMapboxDirections } from "@/services/mapboxDirections";
import { getItem, removeItem, setItem } from "@/services/mmkvStorage";
import {
  isOnline,
  subscribeToNetworkChanges,
} from "@/services/networkDetector";
import { trackQualitySignal } from "@/services/qualityTelemetryService";
import { type RealtimePayload } from "@/services/realtimeSync";
import {
  CampusService,
  DiningSpot,
  getCampusServicesForMap,
  getDiningSpotDietaryProfiles,
  getDiningSpots,
  getDiningSpotsOffline,
} from "@/services/restaurantService";
import { cacheRoute, getCachedRoute } from "@/services/routeCache";
import { useMapLayerStore, useMapStyleURL, useSearchStore } from "@/stores";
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
import {
  AppState,
  Keyboard,
  Modal,
  Animated as RNAnimated,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useShallow } from "zustand/react/shallow";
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
let hasAttemptedMapboxInitialization = false;

const initializeMapboxModule = () => {
  if (hasAttemptedMapboxInitialization) return;
  hasAttemptedMapboxInitialization = true;

  try {
    logger.log("[Map] Attempting to initialize Mapbox module");

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mapboxImport = require("@rnmapbox/maps");
    const mapboxModule = mapboxImport?.default ?? mapboxImport;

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

    if (typeof mapboxModule?.setAccessToken === "function") {
      try {
        mapboxModule.setAccessToken(mapboxToken);
        logger.log("[Map] Mapbox.setAccessToken() executed");
      } catch (error) {
        logger.error("[Map] Mapbox.setAccessToken() threw an error:", error);
      }
    } else {
      logger.error("[Map] Mapbox module did not expose setAccessToken");
    }

    MapView = mapboxModule?.MapView ?? null;
    Camera = mapboxModule?.Camera ?? null;
    LocationPuck = mapboxModule?.LocationPuck ?? null;
    ShapeSource = mapboxModule?.ShapeSource ?? null;
    LineLayer = mapboxModule?.LineLayer ?? null;
    CircleLayer = mapboxModule?.CircleLayer ?? null;
    SymbolLayer = mapboxModule?.SymbolLayer ?? null;
    FillLayer = mapboxModule?.FillLayer ?? null;
    Images = mapboxModule?.Images ?? null;
    MarkerView = mapboxModule?.MarkerView ?? null;
    FillExtrusionLayer = mapboxModule?.FillExtrusionLayer ?? null;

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
};

const BSU_COORDINATES = [
  LOCATION.BSU_COORDINATES.longitude,
  LOCATION.BSU_COORDINATES.latitude,
];

const NAVIGATION_SESSION_STORAGE_KEY = "map_active_navigation_session_v1";
const NAVIGATION_SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 6; // 6 hours
const REROUTE_MAX_GPS_ACCURACY_METERS = 35;
const REROUTE_REQUIRED_DEVIATION_HITS = 2;
const NAVIGATION_OVERVIEW_PREVIEW_MS = 520;
const MAX_DIRECT_ESTIMATE_FALLBACK_DISTANCE_METERS = 60; // Allow direct fallback only for ultra-short hops
const LIVE_ROUTE_RECOVERY_RETRY_MS = 10000; // Retry live route every 10s when currently on fallback
const DIRECT_ESTIMATE_MIN_DISTANCE_METERS = 8;
const CAMPUS_CENTER_COORDINATES = {
  latitude: LOCATION.BSU_COORDINATES.latitude,
  longitude: LOCATION.BSU_COORDINATES.longitude,
};
const MAX_DISTANCE_FROM_CAMPUS_METERS = 50000; // 50km
const MAX_DESTINATION_DISTANCE_FROM_CAMPUS_METERS = 20000; // 20km

type DirectionsRequestOptions = {
  isReroute?: boolean;
  previewOverview?: boolean;
  preferLiveRoute?: boolean;
  silentFailure?: boolean;
};

type PersistedNavigationSession = {
  version: 1;
  savedAt: number;
  destination: UnifiedSpot;
  fullRouteGeometry: LineStringGeometry;
  routeSteps: RouteStep[];
  currentStepIndex: number;
  totalRouteDistance: number;
  totalRouteDuration: number;
  estimatedTimeRemaining: number;
  distanceToDestination: number;
  routeModeLabel: string;
};

const MapScreen: React.FC = () => {
  initializeMapboxModule();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { request: focusRequest, clearRequest } = useMapFocus();
  const { showAlert, AlertComponent } = useCustomAlert();

  // A* Pathfinding for offline navigation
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
  const [distanceToNextTurn, setDistanceToNextTurn] = useState<number | null>(
    null,
  );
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
  const [dietaryTagsByDiningSpot, setDietaryTagsByDiningSpot] = useState<
    Record<string, Set<string>>
  >({});
  const mapStyleURL = useMapStyleURL();
  const navigationStyleURL = "mapbox://styles/mapbox/navigation-day-v1";
  const activeMapStyleURL = isNavigating ? navigationStyleURL : mapStyleURL;
  // Layer visibility from store - persisted via MMKV
  const {
    showFoodSpots,
    showCampusServices,
    show3DBuildings,
    setActiveLayerMode,
  } = useMapLayerStore();
  const { activeFilters, setActiveFilters } = useSearchStore(
    useShallow((s) => ({
      activeFilters: s.activeFilters,
      setActiveFilters: s.setActiveFilters,
    })),
  );
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null); // GPS accuracy in meters
  const [userHeading, setUserHeading] = useState<number | null>(null); // Compass heading
  const [isRerouting, setIsRerouting] = useState(false); // Show rerouting state
  const [isNavigationCameraFollowEnabled, setIsNavigationCameraFollowEnabled] =
    useState(true);
  const [rerouteThresholdMeters, setRerouteThresholdMeters] =
    useState<number>(30);
  const [snapConfidenceLabel, setSnapConfidenceLabel] = useState<string>("");
  const [routeModeLabel, setRouteModeLabel] = useState<string>("");
  const [gpsQualityLabel, setGpsQualityLabel] = useState<string>("");
  const [isGpsWeak, setIsGpsWeak] = useState(false);
  const [navigationDestination, setNavigationDestination] =
    useState<UnifiedSpot | null>(null); // Current navigation target
  const [distanceFromRoute, setDistanceFromRoute] = useState<number>(0); // Distance from closest point on route
  const [longPressLocation, setLongPressLocation] =
    useState<LongPressLocation | null>(null); // Long-press dropped pin
  const [showLongPressPopup, setShowLongPressPopup] = useState(false); // Show dropped pin popup
  const [mapBearing, setMapBearing] = useState(0); // Current map bearing/heading for compass
  const navCameraPadding = useMemo(
    () => ({
      paddingTop: 150 + Math.max(insets.top, 0),
      paddingBottom: 220 + Math.max(insets.bottom, 0),
      paddingLeft: 24,
      paddingRight: 24,
    }),
    [insets.bottom, insets.top],
  );

  // Walk radius (isochrone) visibility toggle
  const [showWalkRadius, _setShowWalkRadius] = useState(false);
  // Offline map settings modal
  const [showOfflineMapModal, setShowOfflineMapModal] = useState(false);
  // Track if filter sheet is open to prevent overlapping with restaurant sheet
  const [_isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isSearchActive, setIsSearchActive] = useState(false); // Track if search overlay is visible
  const [searchDismissSignal, setSearchDismissSignal] = useState(0); // Increment to force-close SearchBar overlays
  const isFilterSheetOpenRef = useRef(false); // Ref for immediate access in callbacks

  const isMountedRef = useRef(true);
  const fetchSpotsRef = useRef<(forceFresh?: boolean) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const fetchSpotsRequestIdRef = useRef(0);
  const isFetchSpotsInProgressRef = useRef(false);
  const hasPendingFetchSpotsRef = useRef(false);
  const pendingForceFreshRef = useRef(false);
  const maxBudgetRef = useRef<number | undefined>(undefined);
  const lastRealtimeRefreshAtRef = useRef(0);
  const lastMapBearingRef = useRef(0);
  const userLocationRef = useRef<{ latitude: number; longitude: number }>({
    latitude: BSU_COORDINATES[1],
    longitude: BSU_COORDINATES[0],
  });
  const isNavigatingRef = useRef(isNavigating);
  const routeStepsRef = useRef(routeSteps);
  const currentStepIndexRef = useRef(currentStepIndex);
  const fullRouteGeometryRef = useRef(fullRouteGeometry);
  const navigationDestinationRef = useRef(navigationDestination);
  const isReroutingRef = useRef(isRerouting);
  const totalRouteDurationRef = useRef(totalRouteDuration);
  const totalRouteDistanceRef = useRef(totalRouteDistance);
  const estimatedTimeRemainingRef = useRef(estimatedTimeRemaining);
  const distanceToDestinationRef = useRef(distanceToDestination);
  const routeModeLabelRef = useRef(routeModeLabel);
  const navigationTransitionTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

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
  const etaSmoothingRef = useRef<number | null>(null);
  const lastRerouteTimeRef = useRef<number>(0); // Timestamp of last reroute to prevent spam
  const arrivalAlertSuppressedRef = useRef(false); // Prevent repeated "arrived" alerts while still near destination
  const lastArrivalDestinationIdRef = useRef<string | null>(null);
  const arrivalHitCountRef = useRef(0); // Require consecutive near-destination hits to avoid premature alerts
  const smoothedHeadingRef = useRef<number | null>(null); // Smoothed heading for camera rotation
  const filterSheetRef = useRef<FilterSheetRef>(null); // Filter bottom sheet ref
  const compassRotation = useRef(new RNAnimated.Value(0)).current; // Compass icon rotation
  const selectedMarkerPulse = useRef(new RNAnimated.Value(0)).current;
  const selectedMarkerGlow = useRef(new RNAnimated.Value(0)).current;
  const markerEntranceTimeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const previousVisibleMarkerCountRef = useRef(0);
  const REROUTE_COOLDOWN = 5000; // 5 seconds between reroutes
  const REROUTE_THRESHOLD = 30; // 30 meters deviation triggers reroute (tighter than before)
  const ARRIVAL_THRESHOLD = 9; // Remaining route distance threshold (meters)
  const ARRIVAL_STRAIGHT_THRESHOLD = 7; // Straight-line threshold to destination (meters)
  const ARRIVAL_REARM_DISTANCE = 20; // Must move this far from destination before alert can show again
  const ARRIVAL_ACCURACY_MAX = 18; // Ignore arrival trigger when GPS accuracy is too poor
  const ARRIVAL_REQUIRED_HITS = 2; // Consecutive GPS updates inside strict threshold before showing alert
  const HEADING_SMOOTHING_ALPHA = 0.3; // Heading smoothing factor (lower = smoother)
  const headingReliableStreakRef = useRef(0);
  const rerouteDeviationHitCountRef = useRef(0);
  const hasAttemptedNavigationRestoreRef = useRef(false);
  const lastLiveRouteRecoveryAtRef = useRef(0);

  const sheetRef = useRef<BottomSheet>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cameraRef = useRef<any>(null);
  const snapPoints = useMemo(() => ["25%", "50%", "90%"], []);
  const bottomSheetBackgroundStyle = useMemo(
    () => ({
      backgroundColor: theme.colors.surface,
      borderRadius: 24,
    }),
    [theme.colors.surface],
  );
  const bottomSheetHandleIndicatorStyle = useMemo(
    () => ({ backgroundColor: theme.colors.border }),
    [theme.colors.border],
  );
  const [markerEntranceScale, setMarkerEntranceScale] = useState(1);

  const clearMarkerEntranceAnimation = useCallback(() => {
    markerEntranceTimeoutsRef.current.forEach(clearTimeout);
    markerEntranceTimeoutsRef.current = [];
  }, []);

  useEffect(() => {
    if (!selectedSpot || isNavigating) {
      selectedMarkerPulse.stopAnimation();
      selectedMarkerGlow.stopAnimation();
      selectedMarkerPulse.setValue(0);
      selectedMarkerGlow.setValue(0);
      return;
    }

    const pulseLoop = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(selectedMarkerPulse, {
          toValue: 1,
          duration: 760,
          useNativeDriver: true,
        }),
        RNAnimated.timing(selectedMarkerPulse, {
          toValue: 0,
          duration: 760,
          useNativeDriver: true,
        }),
      ]),
    );

    const glowLoop = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(selectedMarkerGlow, {
          toValue: 1,
          duration: 480,
          useNativeDriver: true,
        }),
        RNAnimated.timing(selectedMarkerGlow, {
          toValue: 0,
          duration: 480,
          useNativeDriver: true,
        }),
      ]),
    );

    pulseLoop.start();
    glowLoop.start();

    return () => {
      pulseLoop.stop();
      glowLoop.stop();
    };
  }, [isNavigating, selectedMarkerGlow, selectedMarkerPulse, selectedSpot]);

  useEffect(() => {
    return () => {
      clearMarkerEntranceAnimation();
    };
  }, [clearMarkerEntranceAnimation]);

  const searchUserLocation = useMemo(
    () => ({
      latitude: Number(userLocation.latitude.toFixed(4)),
      longitude: Number(userLocation.longitude.toFixed(4)),
    }),
    [userLocation.latitude, userLocation.longitude],
  );

  useEffect(() => {
    isNavigatingRef.current = isNavigating;
    routeStepsRef.current = routeSteps;
    currentStepIndexRef.current = currentStepIndex;
    fullRouteGeometryRef.current = fullRouteGeometry;
    navigationDestinationRef.current = navigationDestination;
    isReroutingRef.current = isRerouting;
    totalRouteDurationRef.current = totalRouteDuration;
    totalRouteDistanceRef.current = totalRouteDistance;
    estimatedTimeRemainingRef.current = estimatedTimeRemaining;
    distanceToDestinationRef.current = distanceToDestination;
    routeModeLabelRef.current = routeModeLabel;
  }, [
    isNavigating,
    routeSteps,
    currentStepIndex,
    fullRouteGeometry,
    navigationDestination,
    isRerouting,
    totalRouteDuration,
    totalRouteDistance,
    estimatedTimeRemaining,
    distanceToDestination,
    routeModeLabel,
  ]);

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

  const isSpotOpenNow = useCallback((hours: string | null | undefined) => {
    if (!hours) return true;
    const match = hours.match(
      /(\d+):(\d+)\s*(AM|PM)?\s*-\s*(\d+):(\d+)\s*(AM|PM)?/i,
    );
    if (!match) return true;

    let openHour = parseInt(match[1], 10);
    const openMinute = parseInt(match[2], 10);
    let closeHour = parseInt(match[4], 10);
    const closeMinute = parseInt(match[5], 10);
    const openPeriod = match[3]?.toUpperCase();
    const closePeriod = match[6]?.toUpperCase();

    if (openPeriod === "PM" && openHour !== 12) openHour += 12;
    if (openPeriod === "AM" && openHour === 12) openHour = 0;
    if (closePeriod === "PM" && closeHour !== 12) closeHour += 12;
    if (closePeriod === "AM" && closeHour === 12) closeHour = 0;

    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    const openTime = openHour * 60 + openMinute;
    const closeTime = closeHour * 60 + closeMinute;

    if (closeTime < openTime) {
      return currentTime >= openTime || currentTime <= closeTime;
    }
    return currentTime >= openTime && currentTime <= closeTime;
  }, []);

  const normalizeDietaryFilterTag = useCallback((tag: string): string => {
    const normalized = tag
      .trim()
      .toLowerCase()
      .replace(/[_\s]+/g, "-");
    if (normalized === "glutenfree") return "gluten-free";
    return normalized;
  }, []);

  const availableFoodCategories = useMemo(() => {
    const categories = new Set<string>();
    diningSpots.forEach((spot) => {
      const raw = spot.food_category?.trim();
      if (!raw) return;
      raw
        .split(/[,&/]+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((category) => categories.add(category));
    });
    return Array.from(categories).sort((a, b) => a.localeCompare(b));
  }, [diningSpots]);

  useEffect(() => {
    let isCancelled = false;

    const loadDietaryProfiles = async () => {
      const diningIds = diningSpots.map((spot) => spot.id).filter(Boolean);
      if (diningIds.length === 0) {
        setDietaryTagsByDiningSpot({});
        return;
      }

      const profiles = await getDiningSpotDietaryProfiles(diningIds);
      if (isCancelled) return;

      const mapped: Record<string, Set<string>> = {};
      Object.entries(profiles).forEach(([spotId, tags]) => {
        mapped[spotId] = new Set(tags.map(normalizeDietaryFilterTag));
      });
      setDietaryTagsByDiningSpot(mapped);
    };

    loadDietaryProfiles();

    return () => {
      isCancelled = true;
    };
  }, [diningSpots, normalizeDietaryFilterTag]);

  const selectedCategoryFilters = useMemo(
    () =>
      (activeFilters.categories || []).map((category) =>
        category.toLowerCase(),
      ),
    [activeFilters.categories],
  );
  const selectedDietaryFilters = useMemo(
    () => (activeFilters.dietary || []).map(normalizeDietaryFilterTag),
    [activeFilters.dietary, normalizeDietaryFilterTag],
  );

  // Filter spots based on layer toggles + active search filters
  const filteredSpots = useMemo(() => {
    return allSpots.filter((spot) => {
      // Layer-level visibility
      if (spot.spot_type === "dining" && !showFoodSpots) return false;
      if (spot.spot_type === "campus_service" && !showCampusServices)
        return false;

      // Dietary filters are based on nutrition/menu dietary_tags in the database.
      if (selectedDietaryFilters.length > 0) {
        if (spot.spot_type !== "dining") return false;
        const spotDietaryTags = dietaryTagsByDiningSpot[spot.id];
        if (!spotDietaryTags || spotDietaryTags.size === 0) return false;
        const matchesDietary = selectedDietaryFilters.every((tag) =>
          spotDietaryTags.has(tag),
        );
        if (!matchesDietary) return false;
      }

      // Dining-only filters
      if (spot.spot_type === "dining") {
        if (
          activeFilters.minRating &&
          (spot.average_rating || 0) < activeFilters.minRating
        ) {
          return false;
        }

        if (activeFilters.openNow && !isSpotOpenNow(spot.hours)) {
          return false;
        }

        if (selectedCategoryFilters.length > 0) {
          const category = spot.food_category?.toLowerCase() || "";
          const categoryMatches = selectedCategoryFilters.some((selected) =>
            category.includes(selected),
          );
          if (!categoryMatches) return false;
        }
      }

      return true;
    });
  }, [
    allSpots,
    showFoodSpots,
    showCampusServices,
    activeFilters.minRating,
    activeFilters.openNow,
    isSpotOpenNow,
    selectedCategoryFilters,
    selectedDietaryFilters,
    dietaryTagsByDiningSpot,
  ]);

  useEffect(() => {
    const visibleMarkerCount = filteredSpots.length;
    const shouldAnimateEntrance =
      isMapReady &&
      visibleMarkerCount > 0 &&
      previousVisibleMarkerCountRef.current === 0;

    previousVisibleMarkerCountRef.current = visibleMarkerCount;

    if (!shouldAnimateEntrance) {
      if (visibleMarkerCount === 0) {
        clearMarkerEntranceAnimation();
        setMarkerEntranceScale(1);
      }
      return;
    }

    clearMarkerEntranceAnimation();
    setMarkerEntranceScale(0.84);

    markerEntranceTimeoutsRef.current = [
      setTimeout(() => setMarkerEntranceScale(1.1), 80),
      setTimeout(() => setMarkerEntranceScale(0.96), 170),
      setTimeout(() => setMarkerEntranceScale(1), 250),
    ];
  }, [clearMarkerEntranceAnimation, filteredSpots.length, isMapReady]);

  const hasActiveMapFilters = useMemo(
    () =>
      Boolean(activeFilters.openNow) ||
      Boolean(activeFilters.minRating) ||
      selectedCategoryFilters.length > 0 ||
      selectedDietaryFilters.length > 0,
    [
      activeFilters.openNow,
      activeFilters.minRating,
      selectedCategoryFilters.length,
      selectedDietaryFilters.length,
    ],
  );

  useRenderProfiler("MapScreen", 10, {
    allSpots: allSpots.length,
    filteredSpots: filteredSpots.length,
    hasSelectedSpot: !!selectedSpot,
    isNavigating,
    isSearchActive,
  });
  useJsThreadStallProfiler("MapScreen");

  const handleOpenFilterSheet = useCallback(() => {
    // Close restaurant bottom sheet when opening filter
    sheetRef.current?.close();
    isFilterSheetOpenRef.current = true;
    setIsFilterSheetOpen(true);
    filterSheetRef.current?.open();
  }, []);

  // Keep persisted category filters in sync with live category options.
  // When admins rename/remove categories, stale selected filters can hide all spots.
  useEffect(() => {
    const selectedCategories = activeFilters.categories;
    if (!selectedCategories || selectedCategories.length === 0) return;

    const availableCategorySet = new Set(
      availableFoodCategories.map((category) => category.toLowerCase()),
    );
    const nextSelectedCategories = selectedCategories.filter((category) =>
      availableCategorySet.has(category.toLowerCase()),
    );

    if (nextSelectedCategories.length === selectedCategories.length) return;

    logger.log(
      "[Map] Reconciling stale category filters after realtime update",
      {
        previous: selectedCategories,
        next: nextSelectedCategories,
      },
    );

    setActiveFilters({
      ...activeFilters,
      categories:
        nextSelectedCategories.length > 0 ? nextSelectedCategories : undefined,
    });
  }, [activeFilters, availableFoodCategories, setActiveFilters]);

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

  const clearPendingNavigationTransition = useCallback(() => {
    if (navigationTransitionTimeoutRef.current) {
      clearTimeout(navigationTransitionTimeoutRef.current);
      navigationTransitionTimeoutRef.current = null;
    }
  }, []);

  const focusCameraOnRouteOverview = useCallback(
    (geometry: LineStringGeometry) => {
      if (!isMapReady || geometry.coordinates.length < 2) return;

      const longitudes = geometry.coordinates.map((coord) => coord[0]);
      const latitudes = geometry.coordinates.map((coord) => coord[1]);
      const minLng = Math.min(...longitudes);
      const maxLng = Math.max(...longitudes);
      const minLat = Math.min(...latitudes);
      const maxLat = Math.max(...latitudes);
      const isDegenerateBounds =
        Math.abs(maxLng - minLng) < 0.00005 ||
        Math.abs(maxLat - minLat) < 0.00005;

      if (isDegenerateBounds) {
        const midpointIndex = Math.floor(geometry.coordinates.length / 2);
        const midpoint = geometry.coordinates[midpointIndex];
        safeSetCamera({
          centerCoordinate: midpoint,
          zoomLevel: 17,
          pitch: 0,
          heading: 0,
          animationDuration: 420,
        });
        return;
      }

      safeSetCamera({
        bounds: {
          ne: [maxLng, maxLat],
          sw: [minLng, minLat],
          paddingTop: 180,
          paddingBottom: 260,
          paddingLeft: 44,
          paddingRight: 44,
        },
        pitch: 0,
        heading: 0,
        animationDuration: 520,
      });
    },
    [isMapReady, safeSetCamera],
  );

  const focusCameraOnNavigation = useCallback(
    (
      currentLocation: { latitude: number; longitude: number },
      animationDuration: number,
    ) => {
      safeSetCamera({
        centerCoordinate: [currentLocation.longitude, currentLocation.latitude],
        zoomLevel: 18.5,
        pitch: 60,
        heading: 0,
        padding: navCameraPadding,
        animationDuration,
      });
    },
    [navCameraPadding, safeSetCamera],
  );

  const transitionToNavigationCamera = useCallback(
    (
      currentLocation: { latitude: number; longitude: number },
      routeGeometry: LineStringGeometry,
      options: { previewOverview: boolean; fast: boolean },
    ) => {
      if (!isMapReady) return;
      clearPendingNavigationTransition();

      if (options.previewOverview) {
        focusCameraOnRouteOverview(routeGeometry);
        navigationTransitionTimeoutRef.current = setTimeout(() => {
          focusCameraOnNavigation(currentLocation, options.fast ? 450 : 900);
        }, NAVIGATION_OVERVIEW_PREVIEW_MS);
        return;
      }

      focusCameraOnNavigation(currentLocation, options.fast ? 420 : 760);
    },
    [
      clearPendingNavigationTransition,
      focusCameraOnNavigation,
      focusCameraOnRouteOverview,
      isMapReady,
    ],
  );

  const clearPersistedNavigationSession = useCallback(() => {
    removeItem(NAVIGATION_SESSION_STORAGE_KEY);
  }, []);

  const buildNavigationSessionSnapshot = useCallback((): Omit<
    PersistedNavigationSession,
    "version" | "savedAt"
  > | null => {
    if (!isNavigatingRef.current) return null;
    const destination = navigationDestinationRef.current;
    const geometry = fullRouteGeometryRef.current;
    const steps = routeStepsRef.current;
    if (!destination || !geometry || geometry.coordinates.length < 2)
      return null;
    if (!steps || steps.length === 0) return null;

    const safeStepIndex = Math.max(
      0,
      Math.min(currentStepIndexRef.current, steps.length - 1),
    );

    return {
      destination,
      fullRouteGeometry: geometry,
      routeSteps: steps,
      currentStepIndex: safeStepIndex,
      totalRouteDistance: totalRouteDistanceRef.current,
      totalRouteDuration: totalRouteDurationRef.current,
      estimatedTimeRemaining:
        estimatedTimeRemainingRef.current ?? totalRouteDurationRef.current,
      distanceToDestination:
        distanceToDestinationRef.current ?? totalRouteDistanceRef.current,
      routeModeLabel: routeModeLabelRef.current,
    };
  }, []);

  const persistNavigationSession = useCallback(() => {
    const snapshot = buildNavigationSessionSnapshot();
    if (!snapshot) return;
    const payload: PersistedNavigationSession = {
      version: 1,
      savedAt: Date.now(),
      ...snapshot,
    };
    setItem<PersistedNavigationSession>(
      NAVIGATION_SESSION_STORAGE_KEY,
      payload,
    );
  }, [buildNavigationSessionSnapshot]);

  useEffect(() => {
    if (!isNavigating) {
      clearPersistedNavigationSession();
      return;
    }
    persistNavigationSession();
  }, [
    isNavigating,
    navigationDestination,
    fullRouteGeometry,
    routeSteps,
    currentStepIndex,
    totalRouteDistance,
    totalRouteDuration,
    routeModeLabel,
    persistNavigationSession,
    clearPersistedNavigationSession,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        persistNavigationSession();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [persistNavigationSession]);

  useEffect(() => {
    return () => {
      clearPendingNavigationTransition();
    };
  }, [clearPendingNavigationTransition]);

  useEffect(() => {
    if (hasAttemptedNavigationRestoreRef.current) return;
    hasAttemptedNavigationRestoreRef.current = true;

    const persisted = getItem<PersistedNavigationSession>(
      NAVIGATION_SESSION_STORAGE_KEY,
    );
    if (!persisted) return;

    const isStale =
      Date.now() - persisted.savedAt > NAVIGATION_SESSION_MAX_AGE_MS;
    const hasRoute =
      persisted.fullRouteGeometry?.type === "LineString" &&
      Array.isArray(persisted.fullRouteGeometry.coordinates) &&
      persisted.fullRouteGeometry.coordinates.length >= 2;
    const hasSteps =
      Array.isArray(persisted.routeSteps) && persisted.routeSteps.length > 0;
    const hasDestination = Boolean(persisted.destination?.id);
    const hasReasonableDistance =
      typeof persisted.totalRouteDistance === "number" &&
      persisted.totalRouteDistance > 0;

    if (
      persisted.version !== 1 ||
      isStale ||
      !hasRoute ||
      !hasSteps ||
      !hasDestination ||
      !hasReasonableDistance
    ) {
      clearPersistedNavigationSession();
      return;
    }

    const latestDestination =
      allSpots.find(
        (spot) =>
          spot.id === persisted.destination.id &&
          spot.spot_type === persisted.destination.spot_type,
      ) ?? persisted.destination;
    const safeStepIndex = Math.max(
      0,
      Math.min(persisted.currentStepIndex, persisted.routeSteps.length - 1),
    );

    setFullRouteGeometry(persisted.fullRouteGeometry);
    setRouteGeoJSON({
      type: "Feature",
      properties: {},
      geometry: persisted.fullRouteGeometry,
    });
    setRouteSteps(persisted.routeSteps);
    setCurrentStepIndex(safeStepIndex);
    setDistanceToNextTurn(
      persisted.routeSteps[safeStepIndex]?.distance ??
        persisted.distanceToDestination,
    );
    setTotalRouteDistance(persisted.totalRouteDistance);
    setTotalRouteDuration(persisted.totalRouteDuration);
    setDistanceToDestination(persisted.distanceToDestination);
    setEstimatedTimeRemaining(
      persisted.estimatedTimeRemaining || persisted.totalRouteDuration,
    );
    etaSmoothingRef.current =
      persisted.estimatedTimeRemaining || persisted.totalRouteDuration;
    setNavigationDestination(latestDestination);
    navigationDestinationRef.current = latestDestination;
    setDistanceFromRoute(0);
    setRerouteThresholdMeters(REROUTE_THRESHOLD);
    rerouteDeviationHitCountRef.current = 0;
    setIsRerouting(false);
    setIsNavigationCameraFollowEnabled(true);
    setRouteModeLabel(persisted.routeModeLabel || "");
    setIsNavigating(true);
    isNavigatingRef.current = true;

    logger.log("[Map] Restored active navigation session", {
      destination: latestDestination.name,
      savedAt: persisted.savedAt,
    });
  }, [allSpots, clearPersistedNavigationSession]);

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
      const measuredSpeed =
        timeDelta > 0 ? distanceMoved / timeDelta : actualSpeed;

      // Ignore unrealistic jumps when confidence is poor.
      if (
        accuracy &&
        ((accuracy > 20 && measuredSpeed > 6.5) ||
          (accuracy > 35 && measuredSpeed > 4.5))
      ) {
        lastRawLocationRef.current = { ...rawLocation, timestamp: now };
        return smoothedLocationRef.current;
      }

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

      // Stationary lock: ignore GPS drift when user is effectively still.
      // Use an accuracy-aware threshold instead of a fixed number so noisy GPS
      // doesn't move the puck around while stationary.
      const baseThreshold = 3.5; // meters
      const accuracyAdjustedThreshold = accuracy
        ? Math.max(baseThreshold, Math.min(accuracy * 0.45, 12))
        : baseThreshold;
      const isLikelyStationary = actualSpeed < 0.45;
      const distanceFromSmoothed = calculateDistance(
        smoothedLocationRef.current.latitude,
        smoothedLocationRef.current.longitude,
        rawLat,
        rawLng,
      );

      // Ignore noisy low-confidence fixes while stationary.
      if (isLikelyStationary && accuracy && accuracy > 35) {
        lastRawLocationRef.current = { ...rawLocation, timestamp: now };
        return smoothedLocationRef.current;
      }

      if (isLikelyStationary && distanceMoved < accuracyAdjustedThreshold) {
        // Keep the current rendered position and refresh raw reference so
        // noise doesn't accumulate into artificial movement.
        lastRawLocationRef.current = { ...rawLocation, timestamp: now };
        return smoothedLocationRef.current;
      }

      // Deadband against drift around the current rendered puck location.
      if (
        isLikelyStationary &&
        distanceFromSmoothed < accuracyAdjustedThreshold * 1.25
      ) {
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
      progressAlongRoute: number;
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
          progressAlongRoute: 0,
        };
      }

      const coords = fullGeometry.coordinates;

      // Use segment-aware projection for accurate route snapping (like Google Maps)
      const { closestPoint, segmentIndex, t, distanceFromRoute } =
        findClosestPointOnRoute(coords, userLat, userLng);

      // Build trimmed route starting from the projected point on the current segment
      const trimmedCoords: [number, number][] = [];

      // Add connector from real user position when off-route so the visible route
      // follows the user instead of appearing "stuck" at the old start point.
      if (distanceFromRoute > 8) {
        trimmedCoords.push([userLng, userLat]);
      }

      // Then continue on the route from the projected point.
      trimmedCoords.push([closestPoint.lng, closestPoint.lat]);

      // If we're not at the end of the current segment, add the segment endpoint
      if (t < 1 && segmentIndex < coords.length - 1) {
        trimmedCoords.push(coords[segmentIndex + 1]);
      }

      // Add all remaining coordinates after the current segment
      for (let i = segmentIndex + 2; i < coords.length; i++) {
        trimmedCoords.push(coords[i]);
      }

      // Compute full route distance and progress using snapped segment + t.
      let totalDistance = 0;
      let distanceBeforeSegment = 0;
      let currentSegmentDistance = 0;
      for (let i = 0; i < coords.length - 1; i++) {
        const [segStartLng, segStartLat] = coords[i];
        const [segEndLng, segEndLat] = coords[i + 1];
        const segmentDistance = calculateDistance(
          segStartLat,
          segStartLng,
          segEndLat,
          segEndLng,
        );
        if (i < segmentIndex) {
          distanceBeforeSegment += segmentDistance;
        } else if (i === segmentIndex) {
          currentSegmentDistance = segmentDistance;
        }
        totalDistance += segmentDistance;
      }

      const distanceAlongRoute =
        distanceBeforeSegment + currentSegmentDistance * t;
      const remainingOnRoute = Math.max(totalDistance - distanceAlongRoute, 0);
      const remainingDistance =
        remainingOnRoute +
        (distanceFromRoute > 8
          ? calculateDistance(
              userLat,
              userLng,
              closestPoint.lat,
              closestPoint.lng,
            )
          : 0);

      return {
        geometry: {
          ...fullGeometry,
          coordinates: trimmedCoords,
        },
        remainingDistance,
        distanceFromRoute,
        snappedPosition: closestPoint,
        progressAlongRoute:
          totalDistance > 0 ? distanceAlongRoute / totalDistance : 0,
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
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 1000, // Faster updates for tighter turn-by-turn accuracy
            distanceInterval: 1,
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
                const speedForHeading =
                  loc.coords.speed ?? lastSpeedRef.current ?? 0;
                const headingAccuracyOk = (loc.coords.accuracy ?? 999) <= 20;
                const canUseHeading =
                  speedForHeading >= 0.8 && headingAccuracyOk;

                if (canUseHeading) {
                  headingReliableStreakRef.current += 1;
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

                  if (headingReliableStreakRef.current >= 2) {
                    setUserHeading(smoothedHeadingRef.current);
                  }
                } else {
                  headingReliableStreakRef.current = 0;
                }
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
                isNavigatingRef.current &&
                routeStepsRef.current.length > 0 &&
                currentStepIndexRef.current < routeStepsRef.current.length
              ) {
                let stepDistanceToManeuver: number | null = null;
                const currentStep =
                  routeStepsRef.current[currentStepIndexRef.current];
                if (currentStep && currentStep.maneuver) {
                  const stepLocation = currentStep.maneuver.location;
                  if (stepLocation) {
                    const distanceToManeuver = calculateDistance(
                      smoothedLocation.latitude,
                      smoothedLocation.longitude,
                      stepLocation[1],
                      stepLocation[0],
                    );
                    stepDistanceToManeuver = distanceToManeuver;

                    // Auto-advance to next step if within threshold of maneuver
                    if (
                      distanceToManeuver < NAVIGATION.STEP_ADVANCE_THRESHOLD &&
                      currentStepIndexRef.current <
                        routeStepsRef.current.length - 1
                    ) {
                      logger.log(
                        "[Map] Advancing to next step:",
                        currentStepIndexRef.current + 1,
                      );
                      setCurrentStepIndex((prev) => prev + 1);
                    }
                  }
                }

                // Trim route to show only path ahead and get accurate remaining distance
                if (fullRouteGeometryRef.current) {
                  const {
                    geometry: trimmedGeometry,
                    remainingDistance,
                    distanceFromRoute: routeDeviation,
                    snappedPosition: _snappedPosition,
                    progressAlongRoute: _progressAlongRoute,
                  } = getTrimmedRoute(
                    fullRouteGeometryRef.current,
                    smoothedLocation.latitude,
                    smoothedLocation.longitude,
                  );

                  // Update distance from route for UI/rerouting
                  setDistanceFromRoute(routeDeviation);
                  const dynamicRerouteThreshold = Math.max(
                    REROUTE_THRESHOLD,
                    Math.min((loc.coords.accuracy ?? 20) * 1.8, 80),
                  );
                  setRerouteThresholdMeters(dynamicRerouteThreshold);
                  const gpsAccuracyMeters =
                    loc.coords.accuracy ?? Number.POSITIVE_INFINITY;
                  const gpsWeak =
                    gpsAccuracyMeters > REROUTE_MAX_GPS_ACCURACY_METERS;
                  setIsGpsWeak(gpsWeak);
                  if (Number.isFinite(gpsAccuracyMeters)) {
                    setGpsQualityLabel(
                      gpsWeak
                        ? `GPS weak (±${Math.round(gpsAccuracyMeters)}m)`
                        : gpsAccuracyMeters <= 15
                          ? `GPS strong (±${Math.round(gpsAccuracyMeters)}m)`
                          : `GPS fair (±${Math.round(gpsAccuracyMeters)}m)`,
                    );
                  } else {
                    setGpsQualityLabel("GPS acquiring...");
                  }
                  if (
                    routeDeviation <= 6 &&
                    (loc.coords.accuracy ?? 99) <= 10
                  ) {
                    setSnapConfidenceLabel("Snap: High confidence");
                  } else if (
                    routeDeviation <= 14 &&
                    (loc.coords.accuracy ?? 99) <= 20
                  ) {
                    setSnapConfidenceLabel("Snap: Moderate confidence");
                  } else {
                    setSnapConfidenceLabel(
                      `Snap: Low confidence (${Math.round(routeDeviation)}m off route)`,
                    );
                  }

                  const currentDestination = navigationDestinationRef.current;
                  const straightLineToDestination = currentDestination
                    ? calculateDistance(
                        smoothedLocation.latitude,
                        smoothedLocation.longitude,
                        currentDestination.latitude,
                        currentDestination.longitude,
                      )
                    : null;
                  const isWithinStrictArrivalZone = Boolean(
                    currentDestination &&
                    straightLineToDestination !== null &&
                    remainingDistance < ARRIVAL_THRESHOLD &&
                    straightLineToDestination < ARRIVAL_STRAIGHT_THRESHOLD &&
                    gpsAccuracyMeters <= ARRIVAL_ACCURACY_MAX,
                  );

                  // Re-arm arrival prompt only after user moves away from destination.
                  if (
                    currentDestination &&
                    lastArrivalDestinationIdRef.current ===
                      currentDestination.id &&
                    (remainingDistance > ARRIVAL_REARM_DISTANCE ||
                      (straightLineToDestination !== null &&
                        straightLineToDestination > ARRIVAL_REARM_DISTANCE))
                  ) {
                    arrivalAlertSuppressedRef.current = false;
                    arrivalHitCountRef.current = 0;
                  }

                  if (!isWithinStrictArrivalZone) {
                    arrivalHitCountRef.current = 0;
                  }

                  // Check for arrival at destination (like Google Maps)
                  if (
                    currentDestination &&
                    isWithinStrictArrivalZone &&
                    (!arrivalAlertSuppressedRef.current ||
                      lastArrivalDestinationIdRef.current !==
                        currentDestination.id)
                  ) {
                    arrivalHitCountRef.current += 1;
                    if (arrivalHitCountRef.current < ARRIVAL_REQUIRED_HITS) {
                      return;
                    }

                    arrivalHitCountRef.current = 0;
                    arrivalAlertSuppressedRef.current = true;
                    lastArrivalDestinationIdRef.current = currentDestination.id;
                    logger.log(
                      "[Map] Arrived at destination:",
                      currentDestination.name,
                    );
                    haptics.success();
                    showAlert({
                      title: "You've Arrived!",
                      message: `You have arrived at ${currentDestination.name}`,
                      buttons: [
                        {
                          text: "End Navigation",
                          onPress: () => {
                            isNavigatingRef.current = false;
                            navigationDestinationRef.current = null;
                            rerouteDeviationHitCountRef.current = 0;
                            arrivalAlertSuppressedRef.current = false;
                            lastArrivalDestinationIdRef.current = null;
                            arrivalHitCountRef.current = 0;
                            clearPersistedNavigationSession();
                            setIsNavigating(false);
                            setRouteGeoJSON(null);
                            setFullRouteGeometry(null);
                            setNavigationDestination(null);
                            setRouteSteps([]);
                            setCurrentStepIndex(0);
                            setDistanceToNextTurn(null);
                            setDistanceToDestination(null);
                            setEstimatedTimeRemaining(0);
                            setSnapConfidenceLabel("");
                            setRouteModeLabel("");
                            setGpsQualityLabel("");
                            setIsGpsWeak(false);
                            clearPendingNavigationTransition();
                            etaSmoothingRef.current = null;
                            // Reset camera to normal view
                            safeSetCamera({
                              zoomLevel: 16,
                              pitch: 0,
                              heading: 0,
                              animationDuration: 800,
                            });
                          },
                        },
                        {
                          text: "Continue",
                          style: "cancel",
                          onPress: () => {
                            arrivalAlertSuppressedRef.current = true;
                            lastArrivalDestinationIdRef.current =
                              currentDestination.id;
                            arrivalHitCountRef.current = 0;
                          },
                        },
                      ],
                    });
                    return; // Stop processing this update
                  }

                  // Check if user has deviated too far from route - set flag for reroute
                  const now = Date.now();
                  const hasExceededRerouteThreshold =
                    routeDeviation > dynamicRerouteThreshold;
                  if (hasExceededRerouteThreshold && !gpsWeak) {
                    rerouteDeviationHitCountRef.current += 1;
                  } else if (!hasExceededRerouteThreshold) {
                    rerouteDeviationHitCountRef.current = 0;
                  } else {
                    // Poor GPS accuracy can cause false deviations; wait for cleaner signal.
                    rerouteDeviationHitCountRef.current = 0;
                  }
                  if (
                    hasExceededRerouteThreshold &&
                    !gpsWeak &&
                    rerouteDeviationHitCountRef.current >=
                      REROUTE_REQUIRED_DEVIATION_HITS &&
                    now - lastRerouteTimeRef.current > REROUTE_COOLDOWN &&
                    navigationDestinationRef.current &&
                    !isReroutingRef.current
                  ) {
                    logger.log(
                      `[Map] User deviated ${routeDeviation.toFixed(0)}m from route (threshold ${dynamicRerouteThreshold.toFixed(0)}m), triggering reroute`,
                    );
                    lastRerouteTimeRef.current = now;
                    rerouteDeviationHitCountRef.current = 0;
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
                    const nextTurnDistance =
                      stepDistanceToManeuver === null
                        ? remainingDistance
                        : Math.min(stepDistanceToManeuver, remainingDistance);
                    setDistanceToNextTurn(nextTurnDistance);

                    // Blend route profile speed with observed speed for more stable ETA.
                    const routeProfileSpeed =
                      totalRouteDistanceRef.current > 0 &&
                      totalRouteDurationRef.current > 0
                        ? totalRouteDistanceRef.current /
                          totalRouteDurationRef.current
                        : 1.35;
                    const clampedObservedSpeed =
                      lastSpeedRef.current > 0.4
                        ? Math.min(Math.max(lastSpeedRef.current, 0.85), 2.2)
                        : routeProfileSpeed;
                    const accuracyMeters = loc.coords.accuracy ?? 20;
                    const observedWeight =
                      accuracyMeters <= 8
                        ? 0.75
                        : accuracyMeters <= 15
                          ? 0.6
                          : accuracyMeters <= 30
                            ? 0.45
                            : 0.3;
                    const blendedSpeed =
                      clampedObservedSpeed * observedWeight +
                      routeProfileSpeed * (1 - observedWeight);
                    const rawEtaSeconds = Math.max(
                      0,
                      Math.round(
                        remainingDistance / Math.max(blendedSpeed, 0.8),
                      ),
                    );
                    const previousEta =
                      etaSmoothingRef.current ?? rawEtaSeconds;
                    const smoothedEta = Math.round(
                      previousEta * 0.7 + rawEtaSeconds * 0.3,
                    );
                    etaSmoothingRef.current = smoothedEta;
                    setEstimatedTimeRemaining(smoothedEta);
                  }
                }
              } else {
                setDistanceToNextTurn(null);
                setSnapConfidenceLabel("");
                setGpsQualityLabel("");
                setIsGpsWeak(false);
                rerouteDeviationHitCountRef.current = 0;
                etaSmoothingRef.current = null;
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
    calculateDistance,
    clearPendingNavigationTransition,
    clearPersistedNavigationSession,
    getTrimmedRoute,
    smoothLocation,
    safeSetCamera,
    showAlert,
  ]);

  // Camera follow mode during navigation - rotates to match user heading (like Google Maps)
  useEffect(() => {
    if (
      !isNavigating ||
      !isMapReady ||
      !isNavigationCameraFollowEnabled ||
      smoothedHeadingRef.current === null
    ) {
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
        padding: navCameraPadding,
        animationDuration: 500, // Smooth transition
      });
    }
  }, [
    isNavigating,
    isMapReady,
    isNavigationCameraFollowEnabled,
    userHeading,
    userLocation,
    safeSetCamera,
    navCameraPadding,
  ]);

  // Handle budget input - convert to actual peso amount for filtering
  const handleBudgetChange = useCallback((value: string) => {
    setBudget(value);
  }, []);

  // Close search overlay when user taps empty map area.
  const handleMapPress = useCallback(
    (event?: { features?: unknown[] }) => {
      const hasPressedFeature =
        Array.isArray(event?.features) && event.features.length > 0;

      // Marker/cluster taps should not dismiss search; those have their own handlers.
      if (hasPressedFeature) return;

      setSearchDismissSignal((prev) => prev + 1);

      if (isSearchActive || budget.trim().length > 0) {
        Keyboard.dismiss();
        setBudget("");
        setIsSearchActive(false);
      }
    },
    [isSearchActive, budget],
  );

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
    const budgetNum = isNumeric
      ? parseInt(debouncedBudget.replace(/[^\d]/g, ""))
      : NaN;

    // If not a valid number or 0, clear filter
    if (isNaN(budgetNum) || budgetNum === 0) {
      setMaxBudget(undefined); // No filter - show all restaurants
    } else {
      setMaxBudget(budgetNum); // Filter by actual budget amount (e.g., 10, 50, 100 pesos)
    }
  }, [debouncedBudget]);

  useEffect(() => {
    maxBudgetRef.current = maxBudget;
  }, [maxBudget]);

  useEffect(() => {
    const unsubscribe = subscribeToNetworkChanges((status) => {
      setIsOfflineMode(status === "offline");
    });

    return unsubscribe;
  }, []);

  // Fetch data based on budget changes
  // Note: Using userLocationRef instead of userLocation state to avoid refetching on every location update
  const fetchSpots = useCallback(
    async (forceFresh: boolean = false) => {
      const userId = user?.id;
      const requestId = ++fetchSpotsRequestIdRef.current;
      const currentLocation = userLocationRef.current;
      const applyDiningSpots = (spots: DiningSpot[]) => {
        if (
          !isMountedRef.current ||
          requestId !== fetchSpotsRequestIdRef.current
        ) {
          return;
        }

        React.startTransition(() => {
          setDiningSpots(spots);
        });
      };
      const applyCampusServices = (services: CampusService[]) => {
        if (
          !isMountedRef.current ||
          requestId !== fetchSpotsRequestIdRef.current
        ) {
          return;
        }

        React.startTransition(() => {
          setCampusServices(services);
        });
      };

      logger.log("[Map] Fetching spots with filters:", {
        maxBudget,
        hasUser: !!userId,
        forceFresh,
      });

      try {
        // Update offline mode indicator
        setIsOfflineMode(!isOnline());

        const diningPromise =
          forceFresh && isOnline()
            ? getDiningSpots(maxBudget, "none", currentLocation, {
                bypassCache: true,
              })
            : getDiningSpotsOffline(maxBudget, "none", currentLocation);
        const servicesPromise = getCampusServicesForMap();

        diningPromise
          .then((diningData) => {
            logger.log("[Map] Dining spots ready:", {
              count: diningData.length,
              maxBudget,
              source: forceFresh && isOnline() ? "fresh" : "cache/offline",
            });
            applyDiningSpots(diningData);
          })
          .catch((error) => {
            logger.error("[Map] Dining spots load failed:", error);
          });

        servicesPromise
          .then((servicesData) => {
            logger.log("[Map] Campus services ready:", {
              count: servicesData.length,
            });
            applyCampusServices(servicesData);
          })
          .catch((error) => {
            logger.error("[Map] Campus services load failed:", error);
          });

        await Promise.allSettled([diningPromise, servicesPromise]);

        if (!forceFresh && isOnline()) {
          void getDiningSpots(maxBudget, "none", currentLocation, {
            bypassCache: true,
          })
            .then((freshDiningData) => {
              logger.log("[Map] Fresh dining refresh complete:", {
                count: freshDiningData.length,
                maxBudget,
              });
              applyDiningSpots(freshDiningData);
            })
            .catch((error) => {
              logger.warn("[Map] Fresh dining refresh failed:", error);
            });
        }
      } catch (error) {
        logger.error("[Map] Error fetching spots:", error);
        // On error, try to get cached data without filter
        try {
          const spots = await getDiningSpotsOffline(
            undefined,
            "none",
            currentLocation,
          );
          logger.log("[Map] Fallback spots loaded:", spots.length);
          applyDiningSpots(spots);
        } catch (fallbackError) {
          logger.error("[Map] Fallback also failed:", fallbackError);
        }
      }
    },
    [maxBudget, user?.id],
  ); // Removed budget to prevent refreshing on every keystroke

  const runFetchSpots = useCallback(
    async (forceFresh: boolean = false) => {
      if (isFetchSpotsInProgressRef.current) {
        hasPendingFetchSpotsRef.current = true;
        pendingForceFreshRef.current =
          pendingForceFreshRef.current || forceFresh;
        return;
      }

      let nextForceFresh = forceFresh;
      do {
        hasPendingFetchSpotsRef.current = false;
        pendingForceFreshRef.current = false;
        isFetchSpotsInProgressRef.current = true;
        try {
          await fetchSpots(nextForceFresh);
        } finally {
          isFetchSpotsInProgressRef.current = false;
        }

        nextForceFresh = pendingForceFreshRef.current;
      } while (hasPendingFetchSpotsRef.current);
    },
    [fetchSpots],
  );

  // Keep ref updated with latest fetchSpots
  useEffect(() => {
    fetchSpotsRef.current = runFetchSpots;
  }, [runFetchSpots]);

  useEffect(() => {
    void runFetchSpots();
  }, [runFetchSpots]);

  const shouldIncludeDiningSpot = useCallback((spot: DiningSpot) => {
    if (spot.is_visible === false) return false;
    const currentMaxBudget = maxBudgetRef.current;
    if (currentMaxBudget && currentMaxBudget > 0) {
      return (
        spot.min_price !== null &&
        spot.min_price !== undefined &&
        spot.min_price <= currentMaxBudget
      );
    }
    return true;
  }, []);

  const applyDiningSpotRealtimeChange = useCallback(
    (payload: {
      eventType: "INSERT" | "UPDATE" | "DELETE";
      new: DiningSpot | null;
      old: DiningSpot | null;
    }) => {
      const targetId = payload.new?.id || payload.old?.id;
      if (!targetId) return;

      setDiningSpots((prevSpots) => {
        const existingIndex = prevSpots.findIndex(
          (spot) => spot.id === targetId,
        );

        if (payload.eventType === "DELETE") {
          setDietaryTagsByDiningSpot((prev) => {
            const next = { ...prev };
            delete next[targetId];
            return next;
          });
          if (existingIndex === -1) return prevSpots;
          return prevSpots.filter((spot) => spot.id !== targetId);
        }

        if (!payload.new) return prevSpots;

        const existingSpot =
          existingIndex >= 0 ? prevSpots[existingIndex] : undefined;
        const mergedSpot = {
          ...existingSpot,
          ...payload.new,
        } as DiningSpot;

        if (!shouldIncludeDiningSpot(mergedSpot)) {
          if (existingIndex === -1) return prevSpots;
          return prevSpots.filter((spot) => spot.id !== targetId);
        }

        if (existingIndex === -1) {
          return [mergedSpot, ...prevSpots];
        }

        const nextSpots = [...prevSpots];
        nextSpots[existingIndex] = mergedSpot;
        return nextSpots;
      });

      setSelectedSpot((prevSpot) => {
        if (
          !prevSpot ||
          prevSpot.id !== targetId ||
          prevSpot.spot_type !== "dining"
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
          spot_type: "dining" as const,
        };

        if (!shouldIncludeDiningSpot(mergedSelectedSpot as DiningSpot)) {
          return null;
        }

        return mergedSelectedSpot;
      });
    },
    [shouldIncludeDiningSpot],
  );

  const shouldIncludeCampusService = useCallback((service: CampusService) => {
    return service.is_visible !== false;
  }, []);

  const applyCampusServiceRealtimeChange = useCallback(
    (payload: {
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
    },
    [shouldIncludeCampusService],
  );

  const refreshDietaryProfileForSpot = useCallback(
    async (spotId?: string | null) => {
      if (!spotId) return;
      const profile = await getDiningSpotDietaryProfiles([spotId]);
      setDietaryTagsByDiningSpot((prev) => {
        const next = { ...prev };
        const tags = profile[spotId];
        if (!tags || tags.length === 0) {
          delete next[spotId];
        } else {
          next[spotId] = new Set(tags.map(normalizeDietaryFilterTag));
        }
        return next;
      });
    },
    [normalizeDietaryFilterTag],
  );

  const handleMapRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      if (payload.table === "dining_spots") {
        logger.log(
          "[Map] Food spot changed, refreshing data:",
          payload.eventType,
        );
        applyDiningSpotRealtimeChange({
          eventType: payload.eventType,
          new: payload.new as DiningSpot | null,
          old: payload.old as DiningSpot | null,
        });
        return;
      }

      if (payload.table === "reviews") {
        logger.log("[Map] Review changed, refreshing data:", payload.eventType);
        return;
      }

      if (
        payload.table === "menu_items" ||
        payload.table === "menu_sections" ||
        payload.table === "menu_item_variants"
      ) {
        logger.log("[Map] Menu changed, refreshing data:", payload.eventType);
        const maybePayload = payload as {
          new?: { dining_spot_id?: string | null };
          old?: { dining_spot_id?: string | null };
        };
        const changedDiningSpotId =
          maybePayload.new?.dining_spot_id || maybePayload.old?.dining_spot_id;
        void refreshDietaryProfileForSpot(changedDiningSpotId);
        return;
      }

      if (payload.table === "campus_services") {
        logger.log(
          "[Map] Campus service changed, refreshing data:",
          payload.eventType,
        );
        applyCampusServiceRealtimeChange({
          eventType: payload.eventType,
          new: payload.new as CampusService | null,
          old: payload.old as CampusService | null,
        });
      }
    },
    [
      applyCampusServiceRealtimeChange,
      applyDiningSpotRealtimeChange,
      refreshDietaryProfileForSpot,
    ],
  );

  const shouldRefreshMapFromRealtime = useCallback((_: RealtimePayload) => {
    const now = Date.now();
    if (now - lastRealtimeRefreshAtRef.current < 1200) {
      return false;
    }
    lastRealtimeRefreshAtRef.current = now;
    return true;
  }, []);

  useRealtimeRefresh({
    tables: [],
    enabled: true,
    debounceMs: 300,
    subscriptions: [
      { table: "dining_spots" },
      { table: "reviews" },
      { table: "campus_services" },
    ],
    onEvent: handleMapRealtimeEvent,
    shouldRefresh: shouldRefreshMapFromRealtime,
    onRefresh: () => {
      void fetchSpotsRef.current(true);
    },
  });

  useDomainRealtime({
    domain: "menu",
    enabled: true,
    bufferMs: 300,
    subscriptions: [
      { table: "menu_items" },
      { table: "menu_sections" },
      { table: "menu_item_variants" },
    ],
    onEvent: handleMapRealtimeEvent,
    shouldRefresh: shouldRefreshMapFromRealtime,
    onRefresh: () => {
      void fetchSpotsRef.current(true);
    },
  });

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
          const highlightedServiceItemId =
            "_highlightedServiceItemId" in spot &&
            typeof (spot as { _highlightedServiceItemId?: unknown })
              ._highlightedServiceItemId === "string"
              ? (spot as { _highlightedServiceItemId?: string })
                  ._highlightedServiceItemId
              : undefined;
          const isHighlighting = Boolean(
            menuItemId || highlightedServiceItemId,
          );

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
    if (!selectedSpot || allSpots.length === 0 || budget.trim().length > 0)
      return;

    const spotExists = allSpots.some((spot) => spot.id === selectedSpot.id);

    if (!spotExists) {
      logger.log(
        "[Map] Selected spot no longer in filtered list, closing sheet:",
        selectedSpot.name,
      );
      sheetRef.current?.close();
      setSelectedSpot(null);
    }
  }, [selectedSpot, allSpots, budget]);
  // Fetch directions using Mapbox SDK
  const handleGetDirections = useCallback(
    async (
      targetSpot: UnifiedSpot,
      requestOptions: DirectionsRequestOptions = {},
    ) => {
      const destinationSpot = targetSpot;
      const isRerouteRequest = requestOptions.isReroute === true;
      const shouldPreviewOverview =
        requestOptions.previewOverview ?? !isRerouteRequest;
      const preferLiveRoute = requestOptions.preferLiveRoute === true;
      const silentFailure = requestOptions.silentFailure === true;

      if (!destinationSpot) {
        logger.log("[Directions] No destination spot provided");
        return;
      }

      const destinationLatitude = Number(destinationSpot.latitude);
      const destinationLongitude = Number(destinationSpot.longitude);
      const hasValidDestinationCoordinates =
        Number.isFinite(destinationLatitude) &&
        Number.isFinite(destinationLongitude) &&
        Math.abs(destinationLatitude) <= 90 &&
        Math.abs(destinationLongitude) <= 180;

      if (!hasValidDestinationCoordinates) {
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

      // Pre-check: Validate that user location is within reasonable distance of campus.
      const distanceFromCampus = getDistance(
        currentLocation,
        CAMPUS_CENTER_COORDINATES,
      );

      if (distanceFromCampus > MAX_DISTANCE_FROM_CAMPUS_METERS) {
        logger.warn("[Directions] User location too far from campus:", {
          userLocation: currentLocation,
          distanceFromCampus: distanceFromCampus,
          campusCenter: CAMPUS_CENTER_COORDINATES,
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

      // Prevent obviously bad destination coordinates from starting navigation.
      const destinationDistanceFromCampus = getDistance(
        {
          latitude: destinationLatitude,
          longitude: destinationLongitude,
        },
        CAMPUS_CENTER_COORDINATES,
      );
      if (
        destinationDistanceFromCampus >
        MAX_DESTINATION_DISTANCE_FROM_CAMPUS_METERS
      ) {
        logger.warn("[Directions] Destination is too far from campus:", {
          destination: destinationSpot.name,
          destinationDistanceFromCampus,
          destinationCoordinates: {
            latitude: destinationLatitude,
            longitude: destinationLongitude,
          },
        });
        showAlert({
          title: "Destination Not Supported",
          message:
            "This destination appears outside the campus navigation area. Please pick a nearby stall.",
          buttons: [{ text: "OK" }],
        });
        setIsLoadingRoute(false);
        return;
      }

      setIsLoadingRoute(true);
      if (!isRerouteRequest) {
        setRouteGeoJSON(null);
      }

      // Online → Mapbox API → cached route → error
      // Offline → Mapbox API (best-effort) → cached route → direct estimate
      const online = isOnline();
      let routeFeature: RouteFeature | null = null;
      let steps: RouteStep[] = [];
      let totalDistance = 0;
      let totalDuration = 0;
      let routeGeometry: LineStringGeometry | null = null;
      let nextRouteModeLabel = "Live route";
      const straightLineDistance = getDistance(currentLocation, {
        latitude: destinationLatitude,
        longitude: destinationLongitude,
      });
      const minimumDirectDistance = Math.max(
        straightLineDistance,
        DIRECT_ESTIMATE_MIN_DISTANCE_METERS,
      );

      const applyDirectEstimate = (modeLabel: string): boolean => {
        if (
          minimumDirectDistance > MAX_DIRECT_ESTIMATE_FALLBACK_DISTANCE_METERS
        ) {
          logger.warn("[Map] Direct estimate blocked for long distance", {
            destination: destinationSpot.name,
            minimumDirectDistance,
            maxAllowed: MAX_DIRECT_ESTIMATE_FALLBACK_DISTANCE_METERS,
          });
          return false;
        }
        nextRouteModeLabel = modeLabel;
        totalDistance = minimumDirectDistance;
        totalDuration = totalDistance / 1.4; // ~1.4 m/s walking pace
        routeGeometry = {
          type: "LineString",
          coordinates: [
            [currentLocation.longitude, currentLocation.latitude],
            [destinationSpot.longitude, destinationSpot.latitude],
          ],
        };
        routeFeature = {
          type: "Feature",
          properties: {},
          geometry: routeGeometry,
        };
        steps = [
          {
            distance: totalDistance,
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
        return true;
      };

      if (online) {
        // Use the Mapbox SDK service when online
        const result = await getMapboxDirections(currentLocation, {
          latitude: destinationLatitude,
          longitude: destinationLongitude,
        });

        if (!result.success || !result.route) {
          if (preferLiveRoute) {
            logger.warn(
              "[Map] Live-route recovery failed; preserving current route",
              {
                destination: destinationSpot.name,
                mapboxError: result.error,
              },
            );
            setIsLoadingRoute(false);
            return;
          }

          // -----------------------------------------------------------------
          // Online but Mapbox failed — try cached road-snapped route.
          // A* is NEVER used while online (it doesn't follow real roads).
          // -----------------------------------------------------------------
          logger.warn("[Map] Mapbox failed while online, trying cached route", {
            mapboxError: result.error,
            destination: destinationSpot.name,
          });

          const cached = getCachedRoute(currentLocation, destinationSpot.id);
          if (cached) {
            logger.log("[Map] Using cached Mapbox route as online fallback", {
              destination: destinationSpot.name,
              cachedDistance: cached.distance,
            });
            nextRouteModeLabel = "Cached route";
            routeFeature = {
              type: "Feature" as const,
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: cached.coordinates,
              },
            };
            steps = cached.steps.map((s) => ({
              distance: s.distance,
              duration: s.duration,
              maneuver: s.maneuver,
              name: s.name,
            })) as RouteStep[];
            totalDistance = cached.distance;
            totalDuration = cached.duration;
            routeGeometry = {
              type: "LineString" as const,
              coordinates: cached.coordinates,
            };
          } else {
            // No cache either — inform the user, do NOT use A*.
            setIsLoadingRoute(false);
            if (!silentFailure) {
              showAlert({
                title: "Route Unavailable",
                message:
                  result.error ||
                  "Could not get directions. Please check your internet connection and try again.",
                buttons: [{ text: "OK" }],
              });
            }
            return;
          }
        } else {
          // Use Mapbox result
          nextRouteModeLabel = "Live route";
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

          // Cache the Mapbox result for offline reuse
          try {
            cacheRoute(
              currentLocation,
              destinationSpot.id,
              result.route.geometry.coordinates as [number, number][],
              result.route.distance,
              result.route.duration,
              result.route.steps.map((s) => ({
                distance: s.distance,
                duration: s.duration,
                maneuver: {
                  type: s.maneuver.type,
                  modifier: s.maneuver.modifier,
                  instruction: s.maneuver.instruction,
                  bearing_before: s.maneuver.bearing_before,
                  bearing_after: s.maneuver.bearing_after,
                  location: s.maneuver.location,
                },
                name: s.name,
              })),
            );
          } catch (cacheErr) {
            logger.warn("[Map] Failed to cache route:", cacheErr);
          }
        }
      } else {
        // Offline mode — still attempt Mapbox API first (network detector
        // can be wrong on flaky connections), then fall back to cache.
        logger.log(
          "[Map] Offline mode - attempting Mapbox API anyway, then cache fallback",
        );

        let offlineMapboxResult: Awaited<
          ReturnType<typeof getMapboxDirections>
        > | null = null;
        try {
          offlineMapboxResult = await getMapboxDirections(currentLocation, {
            latitude: destinationLatitude,
            longitude: destinationLongitude,
          });
        } catch (e) {
          logger.warn(
            "[Map] Mapbox request failed while offline (expected):",
            e,
          );
        }

        if (offlineMapboxResult?.success && offlineMapboxResult.route) {
          // Surprisingly got a live route even though we thought we were offline
          logger.log("[Map] Got live Mapbox route despite offline status", {
            destination: destinationSpot.name,
            distance: offlineMapboxResult.route.distance,
          });
          nextRouteModeLabel = "Live route";
          routeFeature = {
            type: "Feature" as const,
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: offlineMapboxResult.route.geometry.coordinates as [
                number,
                number,
              ][],
            },
          };
          steps = offlineMapboxResult.route.steps.map((step) => ({
            distance: step.distance,
            duration: step.duration,
            maneuver: step.maneuver,
            name: step.name,
            geometry: step.geometry,
          })) as RouteStep[];
          totalDistance = offlineMapboxResult.route.distance;
          totalDuration = offlineMapboxResult.route.duration;
          routeGeometry = offlineMapboxResult.route
            .geometry as LineStringGeometry;

          // Cache for future offline use
          try {
            cacheRoute(
              currentLocation,
              destinationSpot.id,
              offlineMapboxResult.route.geometry.coordinates as [
                number,
                number,
              ][],
              offlineMapboxResult.route.distance,
              offlineMapboxResult.route.duration,
              offlineMapboxResult.route.steps.map((s) => ({
                distance: s.distance,
                duration: s.duration,
                maneuver: {
                  type: s.maneuver.type,
                  modifier: s.maneuver.modifier,
                  instruction: s.maneuver.instruction,
                  bearing_before: s.maneuver.bearing_before,
                  bearing_after: s.maneuver.bearing_after,
                  location: s.maneuver.location,
                },
                name: s.name,
              })),
            );
          } catch (cacheErr) {
            logger.warn("[Map] Failed to cache route:", cacheErr);
          }
        } else {
          // Mapbox truly unavailable — use cached route
          const cached = getCachedRoute(currentLocation, destinationSpot.id);
          if (cached) {
            logger.log(
              "[Map] Using cached Mapbox route for offline navigation",
              {
                destination: destinationSpot.name,
                cachedDistance: cached.distance,
              },
            );
            nextRouteModeLabel = "Cached route";
            routeFeature = {
              type: "Feature" as const,
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: cached.coordinates,
              },
            };
            steps = cached.steps.map((s) => ({
              distance: s.distance,
              duration: s.duration,
              maneuver: s.maneuver,
              name: s.name,
            })) as RouteStep[];
            totalDistance = cached.distance;
            totalDuration = cached.duration;
            routeGeometry = {
              type: "LineString" as const,
              coordinates: cached.coordinates,
            };
          } else {
            logger.log("[Map] No cache hit, using direct offline estimate");
            const didApplyDirectEstimate = applyDirectEstimate(
              "Offline direct estimate",
            );
            if (!didApplyDirectEstimate) {
              setIsLoadingRoute(false);
              if (!silentFailure) {
                showAlert({
                  title: "Offline Route Unavailable",
                  message:
                    "No cached route available. Please reconnect for live directions.",
                  buttons: [{ text: "OK" }],
                });
              }
              return;
            }
          }
        }
      }

      if (!routeGeometry) {
        setIsLoadingRoute(false);
        if (!silentFailure) {
          showAlert({
            title: "Route Not Available",
            message:
              "No safe route is available right now. Please retry in a few seconds.",
            buttons: [{ text: "OK" }],
          });
        }
        return;
      }

      // Validate route is reasonable (campus app - routes over 5km are suspicious)
      // Apply the route - defined before use in alert callback
      const applyRoute = () => {
        if (!routeGeometry) {
          logger.error(
            "[Directions] Missing route geometry; cannot start navigation",
          );
          setIsLoadingRoute(false);
          return;
        }

        arrivalAlertSuppressedRef.current = false;
        lastArrivalDestinationIdRef.current = null;
        arrivalHitCountRef.current = 0;
        setRouteSteps(steps);
        setCurrentStepIndex(0);
        setTotalRouteDistance(totalDistance);
        setTotalRouteDuration(totalDuration);
        setDistanceToDestination(totalDistance);
        setDistanceToNextTurn(steps[0]?.distance ?? totalDistance);
        setEstimatedTimeRemaining(totalDuration);
        etaSmoothingRef.current = totalDuration;
        setFullRouteGeometry(routeGeometry);
        setRouteGeoJSON(routeFeature);
        setRouteModeLabel(nextRouteModeLabel);
        setNavigationDestination(destinationSpot);
        setIsNavigating(true);
        if (!isRerouteRequest) {
          void trackFirstValueEvent(user?.id, "first_route", {
            destinationId: destinationSpot.id,
            destinationType: destinationSpot.spot_type,
          });
        }
        setIsNavigationCameraFollowEnabled(true);
        setDistanceFromRoute(0);
        rerouteDeviationHitCountRef.current = 0;
        setSnapConfidenceLabel("");
        setGpsQualityLabel("");
        setIsGpsWeak(false);
        setItem<PersistedNavigationSession>(NAVIGATION_SESSION_STORAGE_KEY, {
          version: 1,
          savedAt: Date.now(),
          destination: destinationSpot,
          fullRouteGeometry: routeGeometry,
          routeSteps: steps,
          currentStepIndex: 0,
          totalRouteDistance: totalDistance,
          totalRouteDuration: totalDuration,
          estimatedTimeRemaining: totalDuration,
          distanceToDestination: totalDistance,
          routeModeLabel: nextRouteModeLabel,
        });

        if (!isRerouteRequest) {
          sheetRef.current?.close();
        }
        transitionToNavigationCamera(currentLocation, routeGeometry, {
          previewOverview: shouldPreviewOverview && !isRerouteRequest,
          fast: isRerouteRequest,
        });

        setIsLoadingRoute(false);
      };

      // Only apply strict detour validation for non-live (cached/estimated) routes.
      // Live Mapbox routes follow real roads and can legitimately be longer than straight-line.
      if (nextRouteModeLabel !== "Live route") {
        const CACHED_ROUTE_DETOUR_RATIO = 4.5;
        const maxAllowedRouteDistanceFromDirect = Math.max(
          minimumDirectDistance * CACHED_ROUTE_DETOUR_RATIO,
          minimumDirectDistance + 600,
        );
        if (totalDistance > maxAllowedRouteDistanceFromDirect) {
          logger.warn("[Directions] Rejecting unrealistic detour route:", {
            destination: destinationSpot.name,
            totalDistance,
            minimumDirectDistance,
            maxAllowedRouteDistanceFromDirect,
            routeMode: nextRouteModeLabel,
          });
          void trackQualitySignal({
            type: "navigation_distance_mismatch",
            userId: user?.id,
            metricValue: totalDistance,
            metadata: {
              destinationId: destinationSpot.id,
              destinationName: destinationSpot.name,
              routeMode: nextRouteModeLabel,
              directDistance: minimumDirectDistance,
              maxAllowedRouteDistanceFromDirect,
            },
            dedupeKey: `${destinationSpot.id}:detour-reject`,
            throttleMs: 120_000,
          });
          setIsLoadingRoute(false);
          showAlert({
            title: "Route Not Reliable",
            message:
              "We couldn't compute a reliable route right now. Please retry in a few seconds.",
            buttons: [{ text: "OK" }],
          });
          return;
        }
      }

      if (
        nextRouteModeLabel !== "Live route" &&
        totalDistance > minimumDirectDistance * 1.8
      ) {
        void trackQualitySignal({
          type: "navigation_distance_mismatch",
          userId: user?.id,
          metricValue: totalDistance,
          metadata: {
            destinationId: destinationSpot.id,
            destinationName: destinationSpot.name,
            routeMode: nextRouteModeLabel,
            directDistance: minimumDirectDistance,
          },
          dedupeKey: `${destinationSpot.id}:fallback-distance-anomaly`,
          throttleMs: 120_000,
        });
      }

      applyRoute();
    },
    [showAlert, userLocation, transitionToNavigationCamera, user?.id],
  );

  const attemptLiveRouteRecovery = useCallback(
    (source: "network-online" | "app-resume" | "manual") => {
      if (!isNavigatingRef.current) return;
      if (!navigationDestinationRef.current) return;
      if (isReroutingRef.current) return;
      if (routeModeLabelRef.current === "Live route") return;
      if (!isOnline()) return;

      const now = Date.now();
      if (
        now - lastLiveRouteRecoveryAtRef.current <
        LIVE_ROUTE_RECOVERY_RETRY_MS
      ) {
        return;
      }

      lastLiveRouteRecoveryAtRef.current = now;
      logger.log("[Map] Attempting live-route recovery", {
        source,
        destination: navigationDestinationRef.current.name,
        currentRouteMode: routeModeLabelRef.current,
      });

      void handleGetDirections(navigationDestinationRef.current, {
        isReroute: true,
        previewOverview: false,
        preferLiveRoute: true,
        silentFailure: true,
      });
    },
    [handleGetDirections],
  );

  useEffect(() => {
    const unsubscribe = subscribeToNetworkChanges((status) => {
      if (status === "online") {
        attemptLiveRouteRecovery("network-online");
      }
    });

    return unsubscribe;
  }, [attemptLiveRouteRecovery]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        attemptLiveRouteRecovery("app-resume");
      }
    });

    return () => {
      subscription.remove();
    };
  }, [attemptLiveRouteRecovery]);

  useEffect(() => {
    if (!isNavigating || routeModeLabel === "Live route") {
      return;
    }

    const interval = setInterval(() => {
      attemptLiveRouteRecovery("manual");
    }, LIVE_ROUTE_RECOVERY_RETRY_MS);

    return () => {
      clearInterval(interval);
    };
  }, [attemptLiveRouteRecovery, isNavigating, routeModeLabel]);

  // Handle rerouting when user deviates from route
  useEffect(() => {
    if (isRerouting && navigationDestination) {
      logger.log("[Map] Rerouting to:", navigationDestination.name);
      handleGetDirections(navigationDestination, {
        isReroute: true,
        previewOverview: false,
      }).finally(() => {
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
        handleGetDirections(spot, { previewOverview: true });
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
    arrivalAlertSuppressedRef.current = false;
    lastArrivalDestinationIdRef.current = null;
    arrivalHitCountRef.current = 0;
    rerouteDeviationHitCountRef.current = 0;
    isNavigatingRef.current = false;
    navigationDestinationRef.current = null;
    clearPersistedNavigationSession();
    setRouteGeoJSON(null);
    setFullRouteGeometry(null);
    setRouteSteps([]);
    setCurrentStepIndex(0);
    setDistanceToDestination(null);
    setDistanceToNextTurn(null);
    setEstimatedTimeRemaining(0);
    setSnapConfidenceLabel("");
    setRouteModeLabel("");
    setGpsQualityLabel("");
    setIsGpsWeak(false);
    clearPendingNavigationTransition();
    etaSmoothingRef.current = null;
    setTotalRouteDistance(0);
    setTotalRouteDuration(0);
    setSelectedSpot(null);
    setNavigationDestination(null); // Clear navigation destination
    setDistanceFromRoute(0);
    setRerouteThresholdMeters(REROUTE_THRESHOLD);
    setIsRerouting(false);
    setIsNavigationCameraFollowEnabled(true);
    sheetRef.current?.close();

    safeSetCamera({
      zoomLevel: 15,
      pitch: 0,
      animationDuration: 1000,
    });

    setTimeout(() => {
      setIsNavigating(false);
    }, 100);
  }, [
    clearPendingNavigationTransition,
    clearPersistedNavigationSession,
    safeSetCamera,
  ]);

  // Recenter map on user location during navigation
  const handleRecenter = useCallback(() => {
    haptics.light();
    setIsNavigationCameraFollowEnabled(true);
    safeSetCamera({
      centerCoordinate: [userLocation.longitude, userLocation.latitude],
      zoomLevel: 19,
      pitch: 60,
      padding: navCameraPadding,
      animationDuration: 500,
    });
  }, [userLocation, safeSetCamera, navCameraPadding]);

  // Align map heading with user travel direction during navigation
  const handleCompassPress = useCallback(() => {
    haptics.light();
    if (isNavigating) {
      setIsNavigationCameraFollowEnabled(true);
    }
    const cameraConfig: Record<string, unknown> = {
      heading: isNavigating && userHeading !== null ? userHeading : 0,
      animationDuration: 350,
    };

    if (isNavigating) {
      cameraConfig.centerCoordinate = [
        userLocation.longitude,
        userLocation.latitude,
      ];
      cameraConfig.zoomLevel = 19;
      cameraConfig.pitch = 60;
      cameraConfig.padding = navCameraPadding;
    }

    safeSetCamera(cameraConfig);
  }, [
    safeSetCamera,
    isNavigating,
    userHeading,
    userLocation,
    navCameraPadding,
  ]);

  const navigationSignalLabel = useMemo(() => {
    if (isGpsWeak && gpsQualityLabel) return gpsQualityLabel;
    if (snapConfidenceLabel && gpsQualityLabel) {
      return `${snapConfidenceLabel} • ${gpsQualityLabel}`;
    }
    if (snapConfidenceLabel) return snapConfidenceLabel;
    if (gpsQualityLabel) return gpsQualityLabel;
    if (distanceFromRoute > 0) {
      return `Snap: ${Math.round(distanceFromRoute)}m from route`;
    }
    return undefined;
  }, [distanceFromRoute, gpsQualityLabel, isGpsWeak, snapConfidenceLabel]);

  const showFilterEmptyState =
    !isNavigating &&
    (showFoodSpots || showCampusServices) &&
    hasActiveMapFilters &&
    filteredSpots.length === 0;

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
        styleURL={activeMapStyleURL}
        scrollEnabled={!isSearchActive}
        zoomEnabled={!isSearchActive}
        rotateEnabled={!isSearchActive}
        pitchEnabled={!isSearchActive}
        onDidFinishLoadingMap={() => setIsMapReady(true)}
        onDidFinishRenderingFrameFully={() => setIsMapReady(true)}
        onPress={handleMapPress}
        onLongPress={handleMapLongPress}
        onCameraChanged={(event: {
          properties: {
            center: number[];
            heading: number;
            pitch: number;
          };
        }) => {
          if (event?.properties?.heading !== undefined) {
            const bearing = event.properties.heading;
            const prevBearing = lastMapBearingRef.current;
            const normalizedDiff = Math.abs(
              ((bearing - prevBearing + 540) % 360) - 180,
            );
            if (normalizedDiff >= 1) {
              lastMapBearingRef.current = bearing;
              setMapBearing(bearing);
            }
            // Animate compass rotation (negative to counter-rotate)
            RNAnimated.timing(compassRotation, {
              toValue: -bearing,
              duration: 150,
              useNativeDriver: true,
            }).start();
          }

          if (
            isNavigating &&
            event &&
            "gestures" in event &&
            (event as { gestures?: { isGestureActive?: boolean } }).gestures
              ?.isGestureActive
          ) {
            setIsNavigationCameraFollowEnabled(false);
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
            pulsing={{ isEnabled: false }}
            puckBearingEnabled={true}
            puckBearing="heading"
            visible={true}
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
              onLoad={(data: { features?: unknown[] }) => {
                const contourCount = Array.isArray(data.features)
                  ? data.features.length
                  : 0;
                logger.log("[Map] Isochrone loaded:", contourCount, "contours");
              }}
              onError={(error: unknown) => {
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
              {/* Route shadow for depth and contrast */}
              <LineLayer
                id="routeShadow"
                style={{
                  lineColor: "rgba(30,136,229,0.28)",
                  lineWidth: isNavigating ? 18 : 12,
                  lineCap: "round",
                  lineJoin: "round",
                  lineBlur: 1.2,
                }}
              />
              {/* White casing to mimic Google-style route */}
              <LineLayer
                id="routeOutline"
                style={{
                  lineColor: "#FFFFFF",
                  lineWidth: isNavigating ? 12 : 8,
                  lineCap: "round",
                  lineJoin: "round",
                  lineOpacity: 0.92,
                }}
              />
              {/* Main navigation line */}
              <LineLayer
                id="routeLine"
                style={{
                  lineColor: "#4285F4",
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
          {isMapReady && isNavigating && MarkerView ? (
            <MarkerView
              id="snappedLocation"
              coordinate={[
                // Use snapped position if available and close to route (20m threshold)
                snappedLocation && snappedLocation.distance < 20
                  ? snappedLocation.longitude
                  : userLocation.longitude,
                snappedLocation && snappedLocation.distance < 20
                  ? snappedLocation.latitude
                  : userLocation.latitude,
              ]}
              anchor={{ x: 0.5, y: 0.5 }}
              allowOverlap={true}
            >
              <View style={styles.snappedPuckContainer}>
                <View style={styles.snappedPuckHalo} />
                <View style={styles.snappedPuckInner}>
                  <Ionicons
                    name="navigate"
                    size={20}
                    color="#FFFFFF"
                    style={{
                      transform: [{ rotate: `${userHeading || 0}deg` }],
                    }}
                  />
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

          {isMapReady && selectedSpot && !isNavigating && MarkerView ? (
            <MarkerView
              id="selectedSpotPulse"
              coordinate={[selectedSpot.longitude, selectedSpot.latitude]}
              anchor={{ x: 0.5, y: 0.5 }}
              allowOverlap={true}
            >
              <View
                pointerEvents="none"
                style={styles.selectedMarkerPulseContainer}
              >
                <RNAnimated.View
                  style={[
                    styles.selectedMarkerPulseHalo,
                    {
                      backgroundColor:
                        selectedSpot.spot_type === "campus_service"
                          ? "rgba(66, 165, 245, 0.16)"
                          : "rgba(76, 175, 80, 0.18)",
                      borderColor:
                        selectedSpot.spot_type === "campus_service"
                          ? "rgba(66, 165, 245, 0.32)"
                          : "rgba(76, 175, 80, 0.34)",
                      opacity: selectedMarkerPulse.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.28, 0],
                      }),
                      transform: [
                        {
                          scale: selectedMarkerPulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.9, 1.75],
                          }),
                        },
                      ],
                    },
                  ]}
                />
                <RNAnimated.View
                  style={[
                    styles.selectedMarkerCore,
                    {
                      borderColor:
                        selectedSpot.spot_type === "campus_service"
                          ? "#42A5F5"
                          : "#4CAF50",
                      transform: [
                        {
                          scale: selectedMarkerGlow.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.08],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <RNAnimated.Image
                    source={
                      selectedSpot.spot_type === "campus_service"
                        ? require("@/assets/images/mapIcons/utilitySpot.png")
                        : require("@/assets/images/mapIcons/foodSpot.png")
                    }
                    style={[
                      styles.selectedMarkerIcon,
                      {
                        transform: [
                          {
                            scale: selectedMarkerGlow.interpolate({
                              inputRange: [0, 1],
                              outputRange: [1, 1.1],
                            }),
                          },
                        ],
                      },
                    ]}
                    resizeMode="contain"
                  />
                </RNAnimated.View>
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
                  circleRadius: ["*", markerEntranceScale, clusterCircleRadius],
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
                  textSize: 14 * markerEntranceScale,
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
                  circleRadius: 24,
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
                  circleRadius: [
                    "*",
                    markerEntranceScale,
                    [
                      "case",
                      ["==", ["get", "id"], selectedSpot?.id || ""],
                      10,
                      8,
                    ],
                  ],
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
                  iconSize: [
                    "*",
                    markerEntranceScale,
                    [
                      "case",
                      ["==", ["get", "id"], selectedSpot?.id || ""],
                      0.04,
                      0.032,
                    ],
                  ],
                  // Allow overlapping so all markers are always visible
                  iconAllowOverlap: true,
                  iconIgnorePlacement: false,
                  iconOptional: false,
                  iconPadding: 2,
                  symbolSortKey: [
                    "case",
                    ["==", ["get", "id"], selectedSpot?.id || ""],
                    1000,
                    ["-", 5, ["get", "averageRating"]],
                  ],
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
          distanceToNext={
            distanceToNextTurn ?? routeSteps[currentStepIndex]?.distance
          }
          distanceToDestination={distanceToDestination || 0}
          estimatedTime={estimatedTimeRemaining}
          onEndNavigation={handleEndNavigation}
          onRecenter={handleRecenter}
          onCompassPress={handleCompassPress}
          compassBearing={mapBearing}
          maneuverType={routeSteps[currentStepIndex]?.maneuver?.type}
          maneuverModifier={routeSteps[currentStepIndex]?.maneuver?.modifier}
          nextInstruction={
            routeSteps[currentStepIndex + 1]?.maneuver?.instruction
          }
          nextInstructionDistance={routeSteps[currentStepIndex + 1]?.distance}
          isRerouting={isRerouting}
          rerouteThresholdMeters={rerouteThresholdMeters}
          followMode={isNavigationCameraFollowEnabled ? "follow" : "free"}
          snapConfidenceLabel={navigationSignalLabel}
          routeModeLabel={routeModeLabel}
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

      {/* Sync status badge for menu/domain updates */}
      {!isNavigating && !selectedSpot && !isSearchActive && (
        <View style={styles.searchSyncStatusRow}>
          <DomainSyncStatus domain="menu" />
        </View>
      )}

      {/* Search Bar - Hidden when navigating or viewing restaurant details */}
      {!isNavigating && !selectedSpot && (
        <SearchBar
          budget={budget}
          onBudgetChange={handleBudgetChange}
          allSpots={allSpots}
          onRestaurantSelect={handleMarkerPress}
          userLocation={searchUserLocation}
          maxBudget={maxBudget}
          onFilterPress={handleOpenFilterSheet}
          onToggleSuggestions={setIsSearchActive}
          dismissOverlaySignal={searchDismissSignal}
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
        backgroundStyle={bottomSheetBackgroundStyle}
        handleIndicatorStyle={bottomSheetHandleIndicatorStyle}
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
      <FilterSheetComponent
        ref={filterSheetRef}
        categoryOptions={availableFoodCategories}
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
        <MapLayerToggleComponent disabled={isLoadingRoute} />
      )}

      {/* Compass Button - Resets map bearing to North */}
      {!isNavigating && !isSearchActive && Math.abs(mapBearing) > 1 && (
        <SimplePressable
          style={[
            styles.compassButton,
            { backgroundColor: theme.colors.surface },
          ]}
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
            <Ionicons
              name="compass-outline"
              size={22}
              color={theme.colors.text}
            />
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
            <SimplePressable
              onPress={() => setActiveLayerMode("both")}
              style={[
                styles.emptyStateActionButton,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Ionicons
                name="layers"
                size={16}
                color={theme.colors.textInverse}
              />
              <Text
                style={[
                  styles.emptyStateActionLabel,
                  { color: theme.colors.textInverse },
                ]}
              >
                Show All Layers
              </Text>
            </SimplePressable>
          </View>
        </View>
      )}

      {showFilterEmptyState ? (
        <View style={styles.emptyStateOverlay}>
          <View
            style={[
              styles.emptyStateCard,
              { backgroundColor: theme.colors.surface, ...theme.shadows.lg },
            ]}
          >
            <Ionicons
              name="funnel-outline"
              size={42}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.emptyStateTitle, { color: theme.colors.text }]}
            >
              No Matches For Filters
            </Text>
            <Text
              style={[
                styles.emptyStateMessage,
                { color: theme.colors.textSecondary },
              ]}
            >
              Try widening your filters to see more spots nearby.
            </Text>
            <SimplePressable
              onPress={() => setActiveFilters({})}
              style={[
                styles.emptyStateActionButton,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Ionicons
                name="refresh-outline"
                size={16}
                color={theme.colors.textInverse}
              />
              <Text
                style={[
                  styles.emptyStateActionLabel,
                  { color: theme.colors.textInverse },
                ]}
              >
                Clear Filters
              </Text>
            </SimplePressable>
          </View>
        </View>
      ) : null}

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
  searchSyncStatusRow: {
    position: "absolute",
    top: 112,
    left: 16,
    zIndex: 9999,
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
  selectedMarkerPulseContainer: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedMarkerPulseHalo: {
    position: "absolute",
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
  },
  selectedMarkerCore: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 6,
  },
  selectedMarkerIcon: {
    width: 13,
    height: 13,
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
  emptyStateActionButton: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptyStateActionLabel: {
    fontSize: 13,
    fontWeight: "700",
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
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(30, 136, 229, 0.18)",
    borderWidth: 1,
    borderColor: "rgba(30, 136, 229, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  snappedPuckHalo: {
    position: "absolute",
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 7,
  },
  snappedPuckInner: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#1E88E5",
    alignItems: "center",
    justifyContent: "center",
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
