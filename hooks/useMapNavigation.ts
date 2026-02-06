/**
 * useMapNavigation Hook
 *
 * Handles navigation state, GPS location tracking with smoothing,
 * route following, and automatic rerouting for the map screen.
 */

import { NAVIGATION } from "@/constants/config";
import type { DiningSpot, LineStringGeometry, RouteStep } from "@/types";
import { logger } from "@/utils/logger";
import * as Location from "expo-location";
import { getDistance } from "geolib";
import { useCallback, useEffect, useRef, useState } from "react";

// Constants for navigation behavior
const REROUTE_COOLDOWN = 5000; // 5 seconds between reroutes
const REROUTE_THRESHOLD = 50; // 50 meters deviation triggers reroute
const MIN_MOVEMENT_THRESHOLD = 3; // meters - ignore micro-movements (GPS noise)

interface UseMapNavigationOptions {
  initialLatitude: number;
  initialLongitude: number;
}

interface NavigationState {
  isNavigating: boolean;
  routeSteps: RouteStep[];
  currentStepIndex: number;
  distanceToDestination: number | null;
  estimatedTimeRemaining: number;
  totalRouteDuration: number;
  totalRouteDistance: number;
  isRerouting: boolean;
  navigationDestination: DiningSpot | null;
  distanceFromRoute: number;
  gpsAccuracy: number | null;
  userHeading: number | null;
}

interface UseMapNavigationReturn extends NavigationState {
  userLocation: { latitude: number; longitude: number };
  userLocationRef: React.RefObject<{ latitude: number; longitude: number }>;
  startNavigation: (
    steps: RouteStep[],
    distance: number,
    duration: number,
    geometry: LineStringGeometry,
    destination: DiningSpot
  ) => void;
  endNavigation: () => void;
  updateRouteProgress: (
    fullGeometry: LineStringGeometry | null,
    trimmedGeometry: LineStringGeometry | null,
    remainingDistance: number,
    routeDeviation: number
  ) => void;
  setCurrentStepIndex: React.Dispatch<React.SetStateAction<number>>;
  setIsRerouting: React.Dispatch<React.SetStateAction<boolean>>;
  fullRouteGeometry: LineStringGeometry | null;
}

/**
 * Hook that manages map navigation state and GPS location tracking
 */
export function useMapNavigation(
  options: UseMapNavigationOptions
): UseMapNavigationReturn {
  const { initialLatitude, initialLongitude } = options;

  // User location state
  const [userLocation, setUserLocation] = useState({
    latitude: initialLatitude,
    longitude: initialLongitude,
  });
  const userLocationRef = useRef({
    latitude: initialLatitude,
    longitude: initialLongitude,
  });

  // Navigation state
  const [isNavigating, setIsNavigating] = useState(false);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [distanceToDestination, setDistanceToDestination] = useState<number | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState(0);
  const [totalRouteDuration, setTotalRouteDuration] = useState(0);
  const [totalRouteDistance, setTotalRouteDistance] = useState(0);
  const [fullRouteGeometry, setFullRouteGeometry] = useState<LineStringGeometry | null>(null);
  const [isRerouting, setIsRerouting] = useState(false);
  const [navigationDestination, setNavigationDestination] = useState<DiningSpot | null>(null);
  const [distanceFromRoute, setDistanceFromRoute] = useState(0);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [userHeading, setUserHeading] = useState<number | null>(null);

  // Refs for GPS smoothing
  const isMountedRef = useRef(true);
  const smoothedLocationRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const lastRawLocationRef = useRef<{ latitude: number; longitude: number; timestamp: number } | null>(null);
  const lastSpeedRef = useRef(0);
  const lastRerouteTimeRef = useRef(0);

  // Refs to store navigation state for use in location callback (prevents useEffect dependency issues)
  const isNavigatingRef = useRef(isNavigating);
  const routeStepsRef = useRef(routeSteps);
  const currentStepIndexRef = useRef(currentStepIndex);
  const fullRouteGeometryRef = useRef(fullRouteGeometry);
  const navigationDestinationRef = useRef(navigationDestination);
  const isReroutingRef = useRef(isRerouting);

  // Keep refs in sync with state
  useEffect(() => {
    isNavigatingRef.current = isNavigating;
  }, [isNavigating]);

  useEffect(() => {
    routeStepsRef.current = routeSteps;
  }, [routeSteps]);

  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

  useEffect(() => {
    fullRouteGeometryRef.current = fullRouteGeometry;
  }, [fullRouteGeometry]);

  useEffect(() => {
    navigationDestinationRef.current = navigationDestination;
  }, [navigationDestination]);

  useEffect(() => {
    isReroutingRef.current = isRerouting;
  }, [isRerouting]);

  /**
   * Calculate distance between two coordinates using geolib
   */
  const calculateDistance = useCallback(
    (lat1: number, lon1: number, lat2: number, lon2: number): number => {
      return getDistance(
        { latitude: lat1, longitude: lon1 },
        { latitude: lat2, longitude: lon2 },
        0.01 // Accuracy in meters
      );
    },
    []
  );

  /**
   * GPS Location Smoothing - Exponential Moving Average (like Google Maps)
   * Filters out GPS jitter when user is stationary or moving slowly
   */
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

      const timeDelta = (now - lastRawLocationRef.current.timestamp) / 1000;
      const distanceMoved = calculateDistance(
        lastRawLocationRef.current.latitude,
        lastRawLocationRef.current.longitude,
        rawLat,
        rawLng
      );

      const actualSpeed = speed ?? (timeDelta > 0 ? distanceMoved / timeDelta : 0);
      lastSpeedRef.current = actualSpeed;

      // Adaptive smoothing factor based on movement and accuracy
      let alpha = 0.3;

      if (actualSpeed > 2) {
        alpha = 0.6;
      } else if (actualSpeed > 1) {
        alpha = 0.45;
      }

      if (accuracy && accuracy > 20) {
        alpha *= 0.5;
      } else if (accuracy && accuracy > 10) {
        alpha *= 0.75;
      }

      // Ignore micro-movements (GPS noise)
      if (distanceMoved < MIN_MOVEMENT_THRESHOLD && actualSpeed < 0.5) {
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

  /**
   * Trim route to show only remaining path ahead of user
   */
  const getTrimmedRoute = useCallback(
    (
      geometry: LineStringGeometry | null,
      userLat: number,
      userLng: number
    ): { geometry: LineStringGeometry | null; remainingDistance: number; distanceFromRoute: number } => {
      if (!geometry?.coordinates || geometry.coordinates.length === 0) {
        return { geometry, remainingDistance: 0, distanceFromRoute: 0 };
      }

      const coords = geometry.coordinates;
      let closestIndex = 0;
      let minDistance = Infinity;

      for (let i = 0; i < coords.length; i++) {
        const [lng, lat] = coords[i];
        const dist = calculateDistance(userLat, userLng, lat, lng);
        if (dist < minDistance) {
          minDistance = dist;
          closestIndex = i;
        }
      }

      let remainingDistance = 0;
      for (let i = closestIndex; i < coords.length - 1; i++) {
        const [lng1, lat1] = coords[i];
        const [lng2, lat2] = coords[i + 1];
        remainingDistance += calculateDistance(lat1, lng1, lat2, lng2);
      }
      remainingDistance += minDistance;

      return {
        geometry: {
          ...geometry,
          coordinates: coords.slice(closestIndex),
        },
        remainingDistance,
        distanceFromRoute: minDistance,
      };
    },
    [calculateDistance]
  );

  /**
   * Start navigation mode with a new route
   */
  const startNavigation = useCallback(
    (
      steps: RouteStep[],
      distance: number,
      duration: number,
      geometry: LineStringGeometry,
      destination: DiningSpot
    ) => {
      setRouteSteps(steps);
      setCurrentStepIndex(0);
      setTotalRouteDistance(distance);
      setTotalRouteDuration(duration);
      setDistanceToDestination(distance);
      setEstimatedTimeRemaining(duration);
      setFullRouteGeometry(geometry);
      setNavigationDestination(destination);
      setDistanceFromRoute(0);
      setIsNavigating(true);
    },
    []
  );

  /**
   * End navigation mode and reset all state
   */
  const endNavigation = useCallback(() => {
    setRouteSteps([]);
    setCurrentStepIndex(0);
    setDistanceToDestination(null);
    setEstimatedTimeRemaining(0);
    setTotalRouteDistance(0);
    setTotalRouteDuration(0);
    setFullRouteGeometry(null);
    setNavigationDestination(null);
    setDistanceFromRoute(0);
    setIsRerouting(false);
    setIsNavigating(false);
  }, []);

  /**
   * Update route progress during navigation
   */
  const updateRouteProgress = useCallback(
    (
      _fullGeometry: LineStringGeometry | null,
      _trimmedGeometry: LineStringGeometry | null,
      remainingDistance: number,
      routeDeviation: number
    ) => {
      setDistanceFromRoute(routeDeviation);
      setDistanceToDestination(remainingDistance);

      // Calculate ETA based on current speed or progress
      const actualSpeed = lastSpeedRef.current;
      if (actualSpeed > 0.5) {
        setEstimatedTimeRemaining(Math.round(remainingDistance / actualSpeed));
      } else if (totalRouteDistance > 0 && totalRouteDuration > 0) {
        const progressRatio = remainingDistance / totalRouteDistance;
        setEstimatedTimeRemaining(Math.round(totalRouteDuration * progressRatio));
      } else {
        const walkingSpeedMps = 5000 / 3600; // ~1.39 m/s
        setEstimatedTimeRemaining(Math.round(remainingDistance / walkingSpeedMps));
      }
    },
    [totalRouteDistance, totalRouteDuration]
  );

  // Subscribe to real-time location updates
  useEffect(() => {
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
            timeInterval: 1000,
            distanceInterval: 2,
          },
          (loc) => {
            if (!isMountedRef.current || !loc?.coords) return;

            // Update GPS accuracy
            if (loc.coords.accuracy != null) {
              setGpsAccuracy(Math.round(loc.coords.accuracy));
            }

            // Update heading
            if (loc.coords.heading != null && loc.coords.heading >= 0) {
              setUserHeading(loc.coords.heading);
            }

            // Apply GPS smoothing
            const smoothedLocation = smoothLocation(
              loc.coords.latitude,
              loc.coords.longitude,
              loc.coords.accuracy ?? undefined,
              loc.coords.speed ?? undefined
            );

            setUserLocation(smoothedLocation);
            userLocationRef.current = smoothedLocation;

            // Check navigation step advancement using refs
            if (isNavigatingRef.current && routeStepsRef.current.length > 0 && currentStepIndexRef.current < routeStepsRef.current.length) {
              const currentStep = routeStepsRef.current[currentStepIndexRef.current];
              const stepLocation = currentStep?.maneuver?.location;

              if (stepLocation) {
                const distanceToManeuver = calculateDistance(
                  smoothedLocation.latitude,
                  smoothedLocation.longitude,
                  stepLocation[1],
                  stepLocation[0]
                );

                if (
                  distanceToManeuver < NAVIGATION.STEP_ADVANCE_THRESHOLD &&
                  currentStepIndexRef.current < routeStepsRef.current.length - 1
                ) {
                  logger.log("[Navigation] Advancing to next step:", currentStepIndexRef.current + 1);
                  setCurrentStepIndex((prev) => prev + 1);
                }
              }

              // Check for route deviation and trigger reroute
              if (fullRouteGeometryRef.current) {
                const { remainingDistance, distanceFromRoute: deviation } = getTrimmedRoute(
                  fullRouteGeometryRef.current,
                  smoothedLocation.latitude,
                  smoothedLocation.longitude
                );

                setDistanceFromRoute(deviation);

                const now = Date.now();
                if (
                  deviation > REROUTE_THRESHOLD &&
                  now - lastRerouteTimeRef.current > REROUTE_COOLDOWN &&
                  navigationDestinationRef.current &&
                  !isReroutingRef.current
                ) {
                  logger.log(`[Navigation] User deviated ${deviation.toFixed(0)}m, triggering reroute`);
                  lastRerouteTimeRef.current = now;
                  setIsRerouting(true);
                }

                updateRouteProgress(fullRouteGeometryRef.current, null, remainingDistance, deviation);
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
      isMountedRef.current = false;
      smoothedLocationRef.current = null;
      lastRawLocationRef.current = null;
      subscriber?.remove();
    };
  }, [
    smoothLocation,
    calculateDistance,
    getTrimmedRoute,
    updateRouteProgress,
  ]);

  return {
    // Location
    userLocation,
    userLocationRef,

    // Navigation state
    isNavigating,
    routeSteps,
    currentStepIndex,
    distanceToDestination,
    estimatedTimeRemaining,
    totalRouteDuration,
    totalRouteDistance,
    fullRouteGeometry,
    isRerouting,
    navigationDestination,
    distanceFromRoute,
    gpsAccuracy,
    userHeading,

    // Actions
    startNavigation,
    endNavigation,
    updateRouteProgress,
    setCurrentStepIndex,
    setIsRerouting,
  };
}

export default useMapNavigation;
