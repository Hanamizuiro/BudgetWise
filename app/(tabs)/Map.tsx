import BottomSheet from '@gorhom/bottom-sheet';
import Mapbox from '@rnmapbox/maps';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, StyleSheet, TouchableOpacity, View } from 'react-native';

// Import services and components
import NavigationPanel from '@/components/features/map/NavigationPanel';
import SearchBar from '@/components/features/map/SearchBar';
import RestaurantBottomSheet from '@/components/features/restaurant/RestaurantBottomSheet';
import { useAuth } from '@/contexts/AuthContext';
import { useMapFocus } from '@/contexts/MapFocusContext';
import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot, getDiningSpots, getPersonalizedRecommendations, SortOption } from '@/services/restaurantService';

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || '');

// The Mapbox module attaches its UI components as properties on the default export.
// Cast to any so TypeScript stays out of the way while we selectively pull them in.
const { MapView, Camera, LocationPuck, ShapeSource, LineLayer, MarkerView } = Mapbox as any;

const BSU_COORDINATES = [120.8136, 14.8578]; // [longitude, latitude]

const MapScreen: React.FC = () => {
    const { theme } = useTheme();
    const { user } = useAuth();
    const { request: focusRequest, clearRequest } = useMapFocus();
    
    // State management with TypeScript types
    const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
    const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
    const [budget, setBudget] = useState<string>(''); // Budget input string
    const [priceRange, setPriceRange] = useState<number | undefined>(undefined); // Changed from budget string to number
    const [sortBy, setSortBy] = useState<SortOption>('none');
    const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number }>({
        latitude: BSU_COORDINATES[1],
        longitude: BSU_COORDINATES[0]
    });
    const [routeGeoJSON, setRouteGeoJSON] = useState<any>(null);
    const [isLoadingRoute, setIsLoadingRoute] = useState(false);
    const [isNavigating, setIsNavigating] = useState(false);
    const [routeSteps, setRouteSteps] = useState<any[]>([]);
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [distanceToDestination, setDistanceToDestination] = useState<number | null>(null);
    const [isMapReady, setIsMapReady] = useState(false);

    // Bottom sheet setup
    const sheetRef = useRef<BottomSheet>(null);
    const cameraRef = useRef<any>(null);
    const snapPoints = useMemo(() => ['25%', '50%', '90%'], []);

    const safeSetCamera = useCallback((config: Record<string, unknown>) => {
        if (!isMapReady || !cameraRef.current) return;
        cameraRef.current.setCamera(config);
    }, [isMapReady]);

    const safeFitBounds = useCallback((
        ne: [number, number],
        sw: [number, number],
        padding: number | number[],
        duration?: number
    ) => {
        if (!isMapReady || !cameraRef.current || typeof cameraRef.current.fitBounds !== 'function') {
            return;
        }
        cameraRef.current.fitBounds(ne, sw, padding, duration);
    }, [isMapReady]);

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

        const startWatching = async () => {
            try {
                const { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') {
                    console.warn('Location permission not granted');
                    return;
                }

                subscriber = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.Highest,
                        timeInterval: 2000,
                        distanceInterval: 2,
                    },
                    (loc) => {
                        if (loc && loc.coords) {
                            setUserLocation({
                                latitude: loc.coords.latitude,
                                longitude: loc.coords.longitude,
                            });
                        }
                    }
                );
            } catch (err) {
                console.error('Error starting location watch:', err);
            }
        };

        startWatching();

        return () => {
            if (subscriber) {
                subscriber.remove();
            }
        };
    }, []);

    // Handle budget input - now uses actual peso amount for filtering
    const handleBudgetChange = useCallback((value: string) => {
        setBudget(value);
        
        // Parse budget as actual peso amount
        const budgetNum = parseInt(value) || 0;
        
        // Set undefined to show all, or the actual amount to filter
        if (budgetNum === 0 || value === '') {
            setPriceRange(undefined); // No filter - show all restaurants
        } else {
            setPriceRange(budgetNum); // Filter by actual budget amount (e.g., 10, 50, 100 pesos)
        }
    }, []);

    // Fetch data based on price range and sort changes
    // Note: userLocation is NOT in dependencies to avoid refetching on every location update
    useEffect(() => {
        const userId = user?.id;
        const fetchSpots = async () => {
            try {
                // Handle personalized recommendations
                if (sortBy === 'recommended' && userId) {
                    const recommendedSpots = await getPersonalizedRecommendations(userId);
                    if (recommendedSpots && recommendedSpots.length > 0) {
                        setDiningSpots(recommendedSpots);
                    }
                } else {
                    const spots = await getDiningSpots(priceRange, sortBy, userLocation);
                    setDiningSpots(spots);
                }
            } catch (error) {
                console.error('[Map] Error fetching dining spots:', error);
                // On error, fetch all spots without filters
                const spots = await getDiningSpots(undefined, 'none', userLocation);
                setDiningSpots(spots);
            }
        };
        fetchSpots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [priceRange, sortBy, user?.id]);

    // **CHANGE 1: More reliable marker press handler**
    // This function will now be passed to the TouchableOpacity's onPress prop.
    const handleMarkerPress = useCallback((spot: DiningSpot) => {
        setSelectedSpot((prev) => (prev?.id === spot.id ? { ...spot } : spot));
        sheetRef.current?.snapToIndex(0);

        safeSetCamera({
            centerCoordinate: [spot.longitude, spot.latitude],
            zoomLevel: 17,
            animationDuration: 750,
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

    // Start real-time navigation
    const startNavigation = useCallback(() => {
        if (!userLocation) {
            return;
        }

        safeSetCamera({
            centerCoordinate: [userLocation.longitude, userLocation.latitude],
            zoomLevel: 17,
            pitch: 60,
            heading: 0,
            animationDuration: 1000,
        });
    }, [userLocation, safeSetCamera]);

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
    const handleGetDirections = useCallback(async (targetSpot?: DiningSpot) => {
        const destinationSpot = targetSpot ?? selectedSpot;

        if (!destinationSpot) return;

        setIsLoadingRoute(true);
        setRouteGeoJSON(null);
        
        try {
            const origin = `${userLocation.longitude},${userLocation.latitude}`;
            const destination = `${destinationSpot.longitude},${destinationSpot.latitude}`;
            const accessToken = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
            
            // Enhanced Mapbox Directions API with voice instructions and banner instructions
            const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${origin};${destination}?geometries=geojson&overview=full&steps=true&banner_instructions=true&voice_instructions=true&annotations=distance,duration,speed&alternatives=false&access_token=${accessToken}`;
            
            const response = await fetch(url);
            const data = await response.json();
            
            if (data.routes && data.routes.length > 0) {
                const route = data.routes[0];
                const routeFeature = {
                    type: 'Feature',
                    properties: {},
                    geometry: route.geometry
                };
                
                // Store route steps for turn-by-turn navigation
                setRouteSteps(route.legs[0].steps || []);
                setCurrentStepIndex(0);
                setDistanceToDestination(route.distance);
                
                // Set route data first
                setRouteGeoJSON(routeFeature);
                setIsNavigating(true);
                
                // Animate camera to show full route briefly, then zoom to user
                if (isMapReady) {
                    const coordinates = route.geometry.coordinates;
                    const bounds = {
                        ne: [Math.max(...coordinates.map((c: number[]) => c[0])), Math.max(...coordinates.map((c: number[]) => c[1]))],
                        sw: [Math.min(...coordinates.map((c: number[]) => c[0])), Math.min(...coordinates.map((c: number[]) => c[1]))]
                    };
                    
                    // Show full route for 1.5 seconds, then zoom to user location
                    safeFitBounds(bounds.ne as [number, number], bounds.sw as [number, number], [50, 50, 50, 50], 1000);
                    
                    // Wait for fitBounds animation to complete, then start navigation view
                    setTimeout(() => {
                        startNavigation();
                    }, 1500);
                }
            } else {
                Alert.alert('Error', 'No route found');
            }
        } catch (error) {
            console.error('Error fetching directions:', error);
            Alert.alert('Error', 'Failed to fetch directions. Please try again.');
        } finally {
            setIsLoadingRoute(false);
        }
    }, [selectedSpot, userLocation, startNavigation, safeFitBounds, isMapReady]);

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
            console.log('[Map] Focus request received, waiting for dining spots to load...');
            return;
        }

        const spot = diningSpots.find((item) => item.id === focusRequest.spotId);

        if (!spot) {
            console.warn('[Map] Focus request spot not found:', focusRequest.spotId);
            processedRequestRef.current = focusRequest.id;
            clearRequest();
            return;
        }

        processedRequestRef.current = focusRequest.id;

        console.log('[Map] Focusing map on requested spot:', spot.name);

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

    const mapStyle = "mapbox://styles/mapbox/streets-v12";

    return (
        <View style={styles.container}>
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
                                        isSelected ? styles.markerContainerSelected : null
                                    ]}
                                    activeOpacity={0.7}
                                    hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
                                >
                                    {spot.logo_image ? (
                                        // Logo image marker with shadow and border
                                        <View style={[
                                            styles.imageMarkerWrapper,
                                            isSelected ? styles.markerSelected : null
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
                                            isSelected ? styles.markerSelected : null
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
                    distanceToNext={routeSteps[currentStepIndex]?.distance || 0}
                    distanceToDestination={distanceToDestination || 0}
                    estimatedTime={routeSteps.reduce((sum, step) => sum + (step.duration || 0), 0)}
                    onEndNavigation={handleEndNavigation}
                />
            )}

            {/* Search Bar - Always visible unless navigating */}
            {!isNavigating && (
                <SearchBar 
                    budget={budget}
                    onBudgetChange={handleBudgetChange}
                    currentSort={sortBy}
                    onSortChange={setSortBy}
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