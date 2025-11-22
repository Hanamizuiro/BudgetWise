import BottomSheet from '@gorhom/bottom-sheet';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import NavigationPanel from '@/components/features/map/NavigationPanel';
import SearchBar from '@/components/features/map/SearchBar';
import RestaurantBottomSheet from '@/components/features/restaurant/RestaurantBottomSheet';
import { useCustomAlert } from '@/components/ui/CustomAlert';
import { TIMING } from '@/constants/config';
import { useAuth } from '@/contexts/AuthContext';
import { useMapFocus } from '@/contexts/MapFocusContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useDebounce } from '@/hooks/useDebounce';
import { isOnline } from '@/services/networkDetector';
import { subscribeToDiningSpotsChanges, subscribeToReviewsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import {
    DiningSpot,
    getDiningSpotsOffline
} from '@/services/restaurantService';
import { logger } from '@/utils/logger';
import { haptics } from '@/utils/haptics';
import { RealtimeChannel } from '@supabase/supabase-js';

// Initialize Mapbox with error handling, but guard against module load failures so tabs can still register
const mapboxToken = Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || 'pk.PLACEHOLDER';

let MapView: any = null;
let Camera: any = null;
let LocationPuck: any = null;
let ShapeSource: any = null;
let LineLayer: any = null;
let MarkerView: any = null;
let mapboxInitializationError: Error | null = null;

try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const rawMapboxModule = require('@rnmapbox/maps');
    const MapboxModule = rawMapboxModule?.default ?? rawMapboxModule;

    logger.log('[Map] Attempting to initialize Mapbox module');

    if (!mapboxToken || mapboxToken === 'pk.PLACEHOLDER') {
        logger.error('[Map] CRITICAL: Mapbox access token is missing!');
        logger.error('[Map] Map functionality will be limited. Check EAS Secrets configuration.');
    } else {
        logger.log('[Map] Mapbox token found:', mapboxToken.substring(0, 10) + '...');
    }

    if (typeof MapboxModule?.setAccessToken === 'function') {
        try {
            MapboxModule.setAccessToken(mapboxToken);
            logger.log('[Map] Mapbox.setAccessToken() executed');
        } catch (error) {
            logger.error('[Map] Mapbox.setAccessToken() threw an error:', error);
        }
    } else {
        logger.error('[Map] Mapbox module did not expose setAccessToken');
    }

    MapView = MapboxModule?.MapView ?? null;
    Camera = MapboxModule?.Camera ?? null;
    LocationPuck = MapboxModule?.LocationPuck ?? null;
    ShapeSource = MapboxModule?.ShapeSource ?? null;
    LineLayer = MapboxModule?.LineLayer ?? null;
    MarkerView = MapboxModule?.MarkerView ?? null;

    logger.log('[Map] Mapbox components availability check:', {
        MapView: !!MapView,
        Camera: !!Camera,
        LocationPuck: !!LocationPuck,
        ShapeSource: !!ShapeSource,
        LineLayer: !!LineLayer,
        MarkerView: !!MarkerView,
    });
} catch (error) {
    mapboxInitializationError = error as Error;
    logger.error('[Map] Failed to load Mapbox module:', error);
}

const BSU_COORDINATES = [120.8136, 14.8578]; // [longitude, latitude]

const MapScreen: React.FC = () => {
    const { theme } = useTheme();
    const { user } = useAuth();
    const { request: focusRequest, clearRequest } = useMapFocus();
    const { showAlert, AlertComponent } = useCustomAlert();

    // State management with TypeScript types
    const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
    const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
    const [budget, setBudget] = useState<string>(''); // Budget input string for search bar
    const [maxBudget, setMaxBudget] = useState<number | undefined>(undefined); // Actual peso amount for filtering (e.g., 50, 100, 200)
    
    // Debounce budget input to prevent excessive API calls (Performance Optimization)
    const debouncedBudget = useDebounce(budget, TIMING.DEBOUNCE_DELAY);
    
    const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number }>({
        latitude: BSU_COORDINATES[1],
        longitude: BSU_COORDINATES[0]
    });
    const [routeGeoJSON, setRouteGeoJSON] = useState<any>(null);
    const [fullRouteGeometry, setFullRouteGeometry] = useState<any>(null);
    const [isLoadingRoute, setIsLoadingRoute] = useState(false);
    const [isNavigating, setIsNavigating] = useState(false);
    const [routeSteps, setRouteSteps] = useState<any[]>([]);
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [distanceToDestination, setDistanceToDestination] = useState<number | null>(null);
    const [distanceToNextManeuver, setDistanceToNextManeuver] = useState<number>(0);
    const [currentSpeed, setCurrentSpeed] = useState<number>(0);
    const [isMapReady, setIsMapReady] = useState(false);
    // Track offline mode for potential UI indicators
    const [, setIsOfflineMode] = useState(!isOnline());

    // Real-time sync refs
    const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
    
    // Use ref for userLocation to avoid triggering fetchSpots on every location update
    const userLocationRef = useRef<{ latitude: number; longitude: number }>({
        latitude: BSU_COORDINATES[1],
        longitude: BSU_COORDINATES[0]
    });

    // Bottom sheet setup
    const sheetRef = useRef<BottomSheet>(null);
    const cameraRef = useRef<any>(null);
    const snapPoints = useMemo(() => ['25%', '50%', '90%'], []);

    const safeSetCamera = useCallback((config: Record<string, unknown>) => {
        if (!isMapReady || !cameraRef.current) return;
        cameraRef.current.setCamera(config);
    }, [isMapReady]);

    // Calculate distance between two coordinates (Haversine formula)
    const calculateDistance = useCallback((
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number => {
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
    }, []);

    // Trim route to show only remaining path ahead of user
    const getTrimmedRoute = useCallback((
        fullGeometry: any,
        userLat: number,
        userLng: number
    ): any => {
        if (!fullGeometry || !fullGeometry.coordinates || fullGeometry.coordinates.length === 0) {
            return fullGeometry;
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

        // Return only coordinates from closest point onwards (path ahead)
        // Add a small buffer to avoid cutting too aggressively
        const startIndex = Math.max(0, closestIndex - 2);
        return {
            ...fullGeometry,
            coordinates: coords.slice(startIndex)
        };
    }, [calculateDistance]);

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
        let subscriber: Location.LocationSubscription | null = null;
        let lastUpdateTime = Date.now();

        const startWatching = async () => {
            try {
                const { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') {
                    logger.warn('Location permission not granted');
                    return;
                }

                subscriber = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.Highest,
                        timeInterval: 1000, // Update every second during navigation
                        distanceInterval: 2,
                    },
                    (loc) => {
                        if (loc && loc.coords) {
                            const newLocation = {
                                latitude: loc.coords.latitude,
                                longitude: loc.coords.longitude,
                            };
                            
                            // Calculate speed
                            const now = Date.now();
                            const timeDiff = (now - lastUpdateTime) / 1000; // seconds
                            if (loc.coords.speed !== null && loc.coords.speed !== undefined) {
                                setCurrentSpeed(loc.coords.speed);
                            }
                            lastUpdateTime = now;
                            
                            // Update both state (for display) and ref (for fetchSpots)
                            setUserLocation(newLocation);
                            userLocationRef.current = newLocation;
                            
                            // Update navigation progress if navigating
                            if (isNavigating && routeSteps.length > 0 && currentStepIndex < routeSteps.length) {
                                const currentStep = routeSteps[currentStepIndex];
                                if (currentStep && currentStep.maneuver) {
                                    const stepLocation = currentStep.maneuver.location;
                                    const distanceToManeuver = calculateDistance(
                                        newLocation.latitude,
                                        newLocation.longitude,
                                        stepLocation[1],
                                        stepLocation[0]
                                    );
                                    
                                    setDistanceToNextManeuver(distanceToManeuver);
                                    
                                    // Auto-advance to next step if within 20 meters of maneuver
                                    if (distanceToManeuver < 20 && currentStepIndex < routeSteps.length - 1) {
                                        logger.log('[Map] Advancing to next step:', currentStepIndex + 1);
                                        setCurrentStepIndex(currentStepIndex + 1);
                                    }
                                }
                                
                                // Update remaining distance to destination
                                if (selectedSpot) {
                                    const distToDest = calculateDistance(
                                        newLocation.latitude,
                                        newLocation.longitude,
                                        selectedSpot.latitude,
                                        selectedSpot.longitude
                                    );
                                    setDistanceToDestination(distToDest);
                                }
                                
                                // Trim route to show only path ahead
                                if (fullRouteGeometry) {
                                    const trimmedGeometry = getTrimmedRoute(
                                        fullRouteGeometry,
                                        newLocation.latitude,
                                        newLocation.longitude
                                    );
                                    setRouteGeoJSON({
                                        type: 'Feature',
                                        properties: {},
                                        geometry: trimmedGeometry
                                    });
                                }
                            }
                        }
                    }
                );
            } catch (err) {
                logger.error('Error starting location watch:', err);
            }
        };

        startWatching();

        return () => {
            if (subscriber) {
                subscriber.remove();
            }
        };
    }, [isNavigating, routeSteps, currentStepIndex, selectedSpot, calculateDistance, fullRouteGeometry, getTrimmedRoute]);

    // Handle budget input - convert to actual peso amount for filtering
    const handleBudgetChange = useCallback((value: string) => {
        setBudget(value);
    }, []);

    // Update maxBudget when debounced budget changes (prevents excessive API calls)
    useEffect(() => {
        // If empty or just whitespace, clear the filter
        if (!debouncedBudget || debouncedBudget.trim() === '') {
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
        
        logger.log('[Map] Fetching spots with filters:', { 
            maxBudget, 
            budgetString: budget,
            hasUser: !!userId 
        });
        
        try {
            // Update offline mode indicator
            setIsOfflineMode(!isOnline());
            
            // Use offline-enabled function with ref location
            const spots = await getDiningSpotsOffline(maxBudget, 'none', userLocationRef.current);
            logger.log('[Map] Loaded filtered spots:', { 
                count: spots.length, 
                maxBudget,
                firstFewSpots: spots.slice(0, 3).map(s => ({ id: s.id, name: s.name, min_price: s.min_price }))
            });
            setDiningSpots(spots);
        } catch (error) {
            logger.error('[Map] Error fetching dining spots:', error);
            // On error, try to get cached data without filter
            const spots = await getDiningSpotsOffline(undefined, 'none', userLocationRef.current);
            logger.log('[Map] Fallback spots loaded:', spots.length);
            setDiningSpots(spots);
        }
    }, [maxBudget, budget, user?.id]); // Added budget to see the string value

    useEffect(() => {
        fetchSpots();
    }, [fetchSpots]);

    // Real-time synchronization: Refresh data when admin updates database
    useEffect(() => {
        logger.log('[Map] Setting up real-time subscriptions');

        // Subscribe to dining spots changes
        const diningSpotsChannel = subscribeToDiningSpotsChanges((payload) => {
            logger.log('[Map] Dining spot changed, refreshing data:', payload.eventType);
            fetchSpots();
        });

        // Subscribe to reviews changes (affects ratings)
        const reviewsChannel = subscribeToReviewsChanges((payload) => {
            logger.log('[Map] Review changed, refreshing data:', payload.eventType);
            fetchSpots();
        });

        realtimeChannelsRef.current = [diningSpotsChannel, reviewsChannel];

        // Cleanup subscriptions on unmount
        return () => {
            logger.log('[Map] Cleaning up real-time subscriptions');
            realtimeChannelsRef.current.forEach(channel => {
                unsubscribeChannel(channel);
            });
            realtimeChannelsRef.current = [];
        };
    }, [fetchSpots]);

    // **CHANGE 1: More reliable marker press handler**
    // This function will now be passed to the TouchableOpacity's onPress prop.
    const handleMarkerPress = useCallback((spot: DiningSpot) => {
        logger.log('[Map] Marker pressed:', spot.name);
        
        // Immediate haptic feedback for better responsiveness
        haptics.light();
        
        // Set selected spot first
        setSelectedSpot(spot);
        
        // Open bottom sheet immediately (no delay)
        sheetRef.current?.snapToIndex(0);

        // Animate camera to the spot with shorter duration
        safeSetCamera({
            centerCoordinate: [spot.longitude, spot.latitude],
            zoomLevel: 17,
            animationDuration: 400,
        });
    }, [safeSetCamera]);

    // **CHANGE 2: A handler to sync state when the user manually closes the sheet**
    const handleSheetClose = useCallback(() => {
        setSelectedSpot(null);
        // Don't clear route when sheet closes - keep it visible for reference
    }, []);

    // Handle spot updates from child components (when reviews are added/updated)
    const handleSpotUpdate = useCallback((updatedSpot: DiningSpot) => {
        // Update in the main list
        setDiningSpots(prevSpots => 
            prevSpots.map(spot => 
                spot.id === updatedSpot.id ? updatedSpot : spot
            )
        );
        
        // Update selected spot if it matches
        setSelectedSpot(prevSpot => 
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
            zoomLevel: 17,
            pitch: 60,
            heading: 0,
            animationDuration: 750,
        });
    }, [userLocation, isNavigating, safeSetCamera]);

    // Fetch walking directions from Mapbox Directions API with enhanced navigation
    const handleGetDirections = useCallback(async (targetSpot: DiningSpot) => {
        const destinationSpot = targetSpot;

        if (!destinationSpot) {
            logger.log('[Directions] No destination spot provided');
            return;
        }

        if (!userLocation) {
            logger.log('[Directions] No user location available');
            showAlert({
                title: 'Location Required',
                message: 'Please enable location services to get directions.',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        // Validate destination coordinates
        logger.log('[Directions] Destination spot object:', {
            id: destinationSpot.id,
            name: destinationSpot.name,
            latitude: destinationSpot.latitude,
            longitude: destinationSpot.longitude,
            keys: Object.keys(destinationSpot)
        });

        if (!destinationSpot.latitude || !destinationSpot.longitude) {
            logger.error('[Directions] Missing coordinates in destination spot:', destinationSpot);
            showAlert({
                title: 'Invalid Location',
                message: 'This restaurant does not have valid coordinates. Please select another location.',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        logger.log('[Directions] Starting directions request', {
            destination: destinationSpot.name,
            userLocation: `${userLocation.latitude}, ${userLocation.longitude}`,
            destinationLocation: `${destinationSpot.latitude}, ${destinationSpot.longitude}`
        });

        setIsLoadingRoute(true);
        setRouteGeoJSON(null);
        
        try {
            const origin = `${userLocation.longitude},${userLocation.latitude}`;
            const destination = `${destinationSpot.longitude},${destinationSpot.latitude}`;
            // Use Constants.expoConfig to get token (same as module initialization)
            const accessToken = Constants.expoConfig?.extra?.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || mapboxToken;
            
            logger.log('[Directions] Mapbox token available:', !!accessToken, `(length: ${accessToken?.length})`);
            
            // Enhanced Mapbox Directions API with voice instructions and banner instructions
            const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${origin};${destination}?geometries=geojson&overview=full&steps=true&banner_instructions=true&voice_instructions=true&annotations=distance,duration,speed&alternatives=false&access_token=${accessToken}`;
            
            logger.log('[Directions] API URL:', url.replace(accessToken || '', 'pk.***'));
            
            const response = await fetch(url);
            logger.log('[Directions] Response status:', response.status, response.statusText);
            
            const data = await response.json();
            logger.log('[Directions] API Response:', {
                hasRoutes: !!data.routes,
                routesCount: data.routes?.length || 0,
                code: data.code,
                message: data.message,
                error: data.error
            });
            logger.log('[Directions] API Response:', {
                hasRoutes: !!data.routes,
                routesCount: data.routes?.length || 0,
                code: data.code,
                message: data.message,
                error: data.error
            });
            
            if (data.routes && data.routes.length > 0) {
                const route = data.routes[0];
                logger.log('[Directions] Route found:', {
                    distance: route.distance,
                    duration: route.duration,
                    steps: route.legs[0]?.steps?.length || 0
                });
                
                const routeFeature = {
                    type: 'Feature',
                    properties: {},
                    geometry: route.geometry
                };
                
                // Store route steps for turn-by-turn navigation
                // Instructions are now generated in NavigationPanel based on maneuver type/modifier
                setRouteSteps(route.legs[0].steps || []);
                setCurrentStepIndex(0);
                setDistanceToDestination(route.distance);
                
                // Store both full route and initial display route
                setFullRouteGeometry(route.geometry);
                setRouteGeoJSON(routeFeature);
                setIsNavigating(true);
                
                // Smoothly transition to navigation view with consistent two-step animation
                if (isMapReady) {
                    // Step 1: Reset camera to a neutral overview position (fast, 300ms)
                    // This ensures we always start from the same state for consistency
                    safeSetCamera({
                        centerCoordinate: [userLocation.longitude, userLocation.latitude],
                        zoomLevel: 13, // Overview level
                        pitch: 0,
                        heading: 0,
                        animationDuration: 300, // Quick reset
                    });
                    
                    // Step 2: Smoothly zoom into navigation view (after reset completes)
                    setTimeout(() => {
                        safeSetCamera({
                            centerCoordinate: [userLocation.longitude, userLocation.latitude],
                            zoomLevel: 17,
                            pitch: 60,
                            heading: 0,
                            animationDuration: 1200, // Smooth zoom in
                        });
                    }, 350); // Start after reset animation completes
                }
            } else {
                logger.error('[Directions] No routes returned by API', {
                    fullResponse: JSON.stringify(data, null, 2),
                    origin,
                    destination
                });
                showAlert({
                    title: 'No Route Found',
                    message: data.message || data.error || 'Could not find a walking route to this location. This might be due to:\n\n• Location too far away\n• No pedestrian paths available\n• Invalid coordinates\n\nPlease try a closer location.',
                    buttons: [{ text: 'OK' }],
                });
            }
        } catch (error) {
            logger.error('[Directions] Error fetching directions:', error);
            showAlert({
                title: 'Connection Error',
                message: `Failed to fetch directions: ${error instanceof Error ? error.message : 'Unknown error'}. Please check your internet connection and try again.`,
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsLoadingRoute(false);
        }
    }, [userLocation, safeSetCamera, isMapReady, showAlert]);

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
            logger.log('[Map] Focus request received, waiting for dining spots to load...');
            return;
        }

        const spot = diningSpots.find((item) => item.id === focusRequest.spotId);

        if (!spot) {
            logger.warn('[Map] Focus request spot not found:', focusRequest.spotId);
            processedRequestRef.current = focusRequest.id;
            clearRequest();
            return;
        }

        processedRequestRef.current = focusRequest.id;

        logger.log('[Map] Focusing map on requested spot:', spot.name);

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
    }, [focusRequest, diningSpots, handleMarkerPress, handleGetDirections, clearRequest, safeSetCamera, isMapReady]);

    // End navigation mode
    const handleEndNavigation = useCallback(() => {
        // Clear route and navigation UI first
        setRouteGeoJSON(null);
        setFullRouteGeometry(null);
        setRouteSteps([]);
        setCurrentStepIndex(0);
        setDistanceToDestination(null);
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

    const isMapboxReady = !!MapView && !!Camera && !!ShapeSource && !!LineLayer && !!LocationPuck && !!MarkerView;

    useEffect(() => {
        if (!isMapboxReady) {
            logger.error('[Map] Mapbox components unavailable; showing fallback UI', {
                hasToken: !!mapboxToken && mapboxToken !== 'pk.PLACEHOLDER',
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
                        ? 'We could not load the map components on this device. Please restart the app or contact support.'
                        : 'Map configuration appears to be missing. Please verify the Mapbox token in EAS Secrets and rebuild the app.'}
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
                                type: 'FeatureCollection',
                                features: [routeGeoJSON]
                            }}
                        >
                            {/* Route outline for better visibility */}
                            <LineLayer
                                id="routeOutline"
                                style={{
                                    lineColor: isNavigating ? '#1976D2' : theme.colors.primary,
                                    lineWidth: isNavigating ? 12 : 8,
                                    lineCap: 'round',
                                    lineJoin: 'round',
                                    lineOpacity: 0.6,
                                }}
                            />
                            {/* Main route line */}
                            <LineLayer
                                id="routeLine"
                                style={{
                                    lineColor: isNavigating ? '#2196F3' : theme.colors.primary,
                                    lineWidth: isNavigating ? 8 : 5,
                                    lineCap: 'round',
                                    lineJoin: 'round',
                                    lineOpacity: 1,
                                }}
                            />
                        </ShapeSource>
                    )}

                    {/* Render custom markers with logo images */}
                    {isMapReady && diningSpots.map((spot) => {
                        const isSelected = selectedSpot?.id === spot.id;
                        
                        return (
                            <MarkerView
                                key={spot.id}  // Updated from dining_spot_id
                                coordinate={[spot.longitude, spot.latitude]}
                            >
                                <TouchableOpacity 
                                    onPress={() => handleMarkerPress(spot)} 
                                    style={[
                                        styles.markerContainer,
                                        isSelected && styles.markerContainerSelected
                                    ]}
                                    activeOpacity={0.6}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                >
                                    {spot.logo_image ? (
                                        // Logo image marker with shadow and border
                                        <View style={[
                                            styles.imageMarkerWrapper,
                                            isSelected && styles.markerSelected
                                        ]}>
                                            <Image 
                                                source={{ uri: spot.logo_image }}
                                                style={styles.markerImage}
                                                defaultSource={require('@/assets/images/markers.png')}
                                            />
                                        </View>
                                    ) : (
                                        // Fallback to BudgetWise logo when no restaurant logo is set
                                        <View style={[
                                            styles.imageMarkerWrapper,
                                            isSelected && styles.markerSelected
                                        ]}>
                                            <Image 
                                                source={require('@/assets/images/markers.png')}
                                                style={styles.markerImage}
                                            />
                                        </View>
                                    )}
                                </TouchableOpacity>
                            </MarkerView>
                        );
                    })}
                </>
            </MapView>

            {/* Navigation Panel */}
            {isNavigating && routeGeoJSON && (
                <NavigationPanel
                    currentInstruction={routeSteps[currentStepIndex]?.maneuver?.instruction || 'Follow the route'}
                    distanceToNext={distanceToNextManeuver || routeSteps[currentStepIndex]?.distance || 0}
                    distanceToDestination={distanceToDestination || 0}
                    estimatedTime={routeSteps.slice(currentStepIndex).reduce((sum, step) => sum + (step.duration || 0), 0)}
                    onEndNavigation={handleEndNavigation}
                    maneuverType={routeSteps[currentStepIndex]?.maneuver?.type}
                    maneuverModifier={routeSteps[currentStepIndex]?.maneuver?.modifier}
                    nextInstruction={routeSteps[currentStepIndex + 1]?.maneuver?.instruction}
                    currentSpeed={currentSpeed}
                />
            )}

            {/* Search Bar - Always visible unless navigating */}
            {!isNavigating && (
                <SearchBar 
                    budget={budget}
                    onBudgetChange={handleBudgetChange}
                    allSpots={diningSpots}
                    onRestaurantSelect={handleMarkerPress}
                />
            )}

            {/* **CHANGE 3: Render BottomSheet UNCONDITIONALLY** */}
            {/* The sheet is now always present in the component tree, but starts closed (index={-1}). */}
            {/* This ensures the ref is always stable and ready. */}
            <BottomSheet
                ref={sheetRef}
                index={-1} // Start closed
                snapPoints={snapPoints}
                enablePanDownToClose={true}
                enableDynamicSizing={false}
                onClose={handleSheetClose} // Use the callback to sync state
                backgroundStyle={{ backgroundColor: theme.colors.surface, borderRadius: 24 }}
                handleIndicatorStyle={{ backgroundColor: theme.colors.border }}
            >
                {/* We now conditionally render the *content* inside the sheet. */}
                {/* The `key` prop is crucial: it forces the component to remount with fresh data when the spot changes. */}
                {selectedSpot && (
                    <RestaurantBottomSheet 
                        key={selectedSpot.id}  // Updated from dining_spot_id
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
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    map: { flex: 1 },
    mapUnavailableContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        padding: 24,
    },
    mapUnavailableTitle: {
        fontSize: 20,
        fontWeight: '600',
        marginBottom: 12,
        color: '#1A1A1A',
        textAlign: 'center',
    },
    mapUnavailableMessage: {
        fontSize: 14,
        color: '#555555',
        textAlign: 'center',
        lineHeight: 20,
    },
    markerContainer: {
        height: 36,
        width: 36,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        overflow: 'visible',
    },
    markerContainerSelected: {
        transform: [{ scale: 1.15 }],
    },
    imageMarkerWrapper: {
        height: 32,
        width: 32,
        borderRadius: 16,
        overflow: 'hidden',
        borderColor: '#4CAF50',
        borderWidth: 2,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        // Android shadow
        elevation: 6,
        // iOS shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
    },
    markerImage: {
        height: 26,
        width: 26,
        borderRadius: 13,
        resizeMode: 'cover',
    },
    marker: {
        height: 24,
        width: 24,
        backgroundColor: '#4CAF50',
        borderRadius: 12,
        borderColor: 'white',
        borderWidth: 3,
        elevation: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
    },
    markerSelected: {
        borderColor: '#2196F3',
        borderWidth: 3,
        // Enhanced shadow for selected state
        elevation: 10,
        shadowOpacity: 0.5,
        shadowRadius: 5,
    },
    bottomSheetBackground: {
        backgroundColor: '#f8f8f8',
        borderRadius: 24,
    }
});

export default MapScreen;