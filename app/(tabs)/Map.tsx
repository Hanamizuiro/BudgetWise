import BottomSheet from '@gorhom/bottom-sheet';
import Mapbox from '@rnmapbox/maps';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, StyleSheet, TouchableOpacity, View } from 'react-native';

// Import services and components
import NavigationPanel from '@/components/features/map/NavigationPanel';
import SearchBar from '@/components/features/map/SearchBar';
import RestaurantBottomSheet from '@/components/features/restaurant/RestaurantBottomSheet';
import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot, getDiningSpots, SortOption } from '@/services/restaurantService';

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || '');

const BSU_COORDINATES = [120.8136, 14.8578]; // [longitude, latitude]

const MapScreen: React.FC = () => {
    const { theme } = useTheme();
    const params = useLocalSearchParams();
    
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
    const [hasInitialLocation, setHasInitialLocation] = useState(false); // Track if we got first location
    const [routeGeoJSON, setRouteGeoJSON] = useState<any>(null);
    const [isLoadingRoute, setIsLoadingRoute] = useState(false);
    const [isNavigating, setIsNavigating] = useState(false);
    const [routeSteps, setRouteSteps] = useState<any[]>([]);
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [distanceToDestination, setDistanceToDestination] = useState<number | null>(null);

    // Bottom sheet setup
    const sheetRef = useRef<BottomSheet>(null);
    const cameraRef = useRef<Mapbox.Camera>(null);
    const snapPoints = useMemo(() => ['25%', '50%', '90%'], []);

    // Focus camera on BSU on initial mount
    useEffect(() => {
        const focusOnBSU = () => {
            if (cameraRef.current) {
                cameraRef.current.setCamera({
                    centerCoordinate: BSU_COORDINATES,
                    zoomLevel: 15,
                    pitch: 0,
                    animationDuration: 1000,
                });
            }
        };

        // Focus after a short delay to ensure map is ready
        const timer = setTimeout(focusOnBSU, 500);
        return () => clearTimeout(timer);
    }, []);

    // Subscribe to real-time location updates
    useEffect(() => {
        let subscriber: Location.LocationSubscription | null = null;

        const startWatching = async () => {
            try {
                const { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') {
                    console.warn('Location permission not granted');
                    setHasInitialLocation(true); // Mark as initialized even without permission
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
                            setHasInitialLocation(true);
                        }
                    }
                );
            } catch (err) {
                console.error('Error starting location watch:', err);
                setHasInitialLocation(true); // Mark as initialized even on error
            }
        };

        startWatching();

        return () => {
            if (subscriber) {
                subscriber.remove();
            }
        };
    }, []);

    // Convert budget string to price range (1-4)
    const handleBudgetChange = useCallback((value: string) => {
        setBudget(value);
        
        // Convert budget to price range based on actual price ranges
        // Price Range 1: ₱100-200 (Budget)
        // Price Range 2: ₱200-400 (Moderate)
        // Price Range 3: ₱500-1000 (Upscale)
        // Price Range 4: ₱1000-2000 (Fine Dining)
        const budgetNum = parseInt(value) || 0;
        
        if (budgetNum === 0 || value === '') {
            setPriceRange(undefined); // No filter
        } else if (budgetNum <= 200) {
            setPriceRange(1); // Budget: ₱100-200
        } else if (budgetNum <= 400) {
            setPriceRange(2); // Moderate: ₱200-400
        } else if (budgetNum <= 1000) {
            setPriceRange(3); // Upscale: ₱500-1000
        } else {
            setPriceRange(4); // Fine Dining: ₱1000-2000
        }
    }, []);

    // Fetch data based on price range and sort changes
    useEffect(() => {
        const fetchSpots = async () => {
            const spots = await getDiningSpots(priceRange, sortBy, userLocation);
            setDiningSpots(spots);
            setSelectedSpot(null); // Deselect spot when filters change
            sheetRef.current?.close(); // Also ensure sheet is closed
        };
        fetchSpots();
    }, [priceRange, sortBy, userLocation]);

    // **CHANGE 1: More reliable marker press handler**
    // This function will now be passed to the TouchableOpacity's onPress prop.
    const handleMarkerPress = useCallback((spot: DiningSpot) => {
        setSelectedSpot(spot);
        // Ensure bottom sheet opens even on first click
        setTimeout(() => {
            sheetRef.current?.snapToIndex(0);
        }, 100);
    }, []);

    // Handle navigation from favorites screen
    useEffect(() => {
        if (params.spotId && diningSpots.length > 0) {
            const spot = diningSpots.find(s => s.id === params.spotId);
            if (spot) {
                handleMarkerPress(spot);
                // Optionally center the map on the selected restaurant
                if (params.latitude && params.longitude) {
                    cameraRef.current?.setCamera({
                        centerCoordinate: [Number(params.longitude), Number(params.latitude)],
                        zoomLevel: 16,
                        animationDuration: 1000,
                    });
                }
            }
        }
    }, [params.spotId, diningSpots, params.latitude, params.longitude, handleMarkerPress]);

    // **CHANGE 2: A handler to sync state when the user manually closes the sheet**
    const handleSheetClose = useCallback(() => {
        setSelectedSpot(null);
        // Don't clear route when sheet closes - keep it visible for reference
    }, []);

    // Fetch walking directions from Mapbox Directions API with enhanced navigation
    const handleGetDirections = useCallback(async () => {
        if (!selectedSpot) return;

        setIsLoadingRoute(true);
        setRouteGeoJSON(null);
        
        try {
            const origin = `${userLocation.longitude},${userLocation.latitude}`;
            const destination = `${selectedSpot.longitude},${selectedSpot.latitude}`;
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
                
                // Animate camera to show full route
                if (cameraRef.current) {
                    const coordinates = route.geometry.coordinates;
                    const bounds = {
                        ne: [Math.max(...coordinates.map((c: number[]) => c[0])), Math.max(...coordinates.map((c: number[]) => c[1]))],
                        sw: [Math.min(...coordinates.map((c: number[]) => c[0])), Math.min(...coordinates.map((c: number[]) => c[1]))]
                    };
                    
                    cameraRef.current.fitBounds(bounds.ne, bounds.sw, [50, 50, 50, 50], 1000);
                }
                
                setTimeout(() => {
                    setRouteGeoJSON(routeFeature);
                    setIsNavigating(true);
                }, 100);
                
                const distanceKm = (route.distance / 1000).toFixed(2);
                const durationMin = Math.round(route.duration / 60);
                Alert.alert(
                    'Navigation Started', 
                    `Distance: ${distanceKm} km\nEstimated time: ${durationMin} min\n\nFollow the blue route on the map.`,
                    [{ text: 'Start', onPress: () => startNavigation() }]
                );
            } else {
                Alert.alert('Error', 'No route found');
            }
        } catch (error) {
            console.error('Error fetching directions:', error);
            Alert.alert('Error', 'Failed to fetch directions. Please try again.');
        } finally {
            setIsLoadingRoute(false);
        }
    }, [selectedSpot, userLocation]);

    // Auto-trigger directions when coming from favorites with autoNavigate param
    useEffect(() => {
        if (params.autoNavigate === 'true' && selectedSpot) {
            // Small delay to ensure bottom sheet is open
            setTimeout(() => {
                handleGetDirections();
            }, 500);
        }
    }, [params.autoNavigate, selectedSpot, handleGetDirections]);

    // Start real-time navigation
    const startNavigation = useCallback(() => {
        if (cameraRef.current && userLocation) {
            // Enable 3D buildings and smooth camera following
            cameraRef.current.setCamera({
                centerCoordinate: [userLocation.longitude, userLocation.latitude],
                zoomLevel: 17,
                pitch: 60,
                heading: 0,
                animationDuration: 1000,
            });
        }
    }, [userLocation]);

    // End navigation mode
    const handleEndNavigation = useCallback(() => {
        console.log('handleEndNavigation - Before clear:', { 
            diningSpots: diningSpots.length,
            selectedSpot: selectedSpot?.id 
        });
        
        setIsNavigating(false);
        setRouteGeoJSON(null);
        setRouteSteps([]);
        setCurrentStepIndex(0);
        setDistanceToDestination(null);
        setSelectedSpot(null);
        sheetRef.current?.close();

        if (cameraRef.current) {
            cameraRef.current.setCamera({
                zoomLevel: 15,
                pitch: 0,
                animationDuration: 1000,
            });
        }

        console.log('handleEndNavigation - After clear:', { diningSpots: diningSpots.length });

        Alert.alert('Navigation Ended', 'Route has been cleared from the map.');
    }, [diningSpots, selectedSpot]);

    return (
        <View style={styles.container}>
            <Mapbox.MapView 
                style={styles.map} 
                styleURL={isNavigating ? "mapbox://styles/mapbox/navigation-day-v1" : "mapbox://styles/mapbox/streets-v12"}
            >
                <>
                    <Mapbox.Camera 
                        ref={cameraRef}
                        zoomLevel={15} 
                        centerCoordinate={BSU_COORDINATES}
                        pitch={isNavigating ? 60 : 0}
                        animationDuration={2000}
                    />
                    <Mapbox.LocationPuck 
                        pulsing={{ isEnabled: true }}
                        puckBearingEnabled={true}
                        puckBearing="heading"
                    />

                    {/* Render enhanced walking route with 3D effect */}
                    {routeGeoJSON && routeGeoJSON.geometry && (
                        <Mapbox.ShapeSource 
                            id="routeSource" 
                            shape={{
                                type: 'FeatureCollection',
                                features: [routeGeoJSON]
                            }}
                        >
                            {/* Route outline for better visibility */}
                            <Mapbox.LineLayer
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
                            <Mapbox.LineLayer
                                id="routeLine"
                                style={{
                                    lineColor: isNavigating ? '#2196F3' : theme.colors.primary,
                                    lineWidth: isNavigating ? 8 : 5,
                                    lineCap: 'round',
                                    lineJoin: 'round',
                                    lineOpacity: 1,
                                }}
                            />
                        </Mapbox.ShapeSource>
                    )}

                    {/* Render custom markers with logo images */}
                    {diningSpots.map((spot) => (
                        <Mapbox.MarkerView
                            key={spot.id}  // Updated from dining_spot_id
                            coordinate={[spot.longitude, spot.latitude]}
                        >
                            <TouchableOpacity onPress={() => handleMarkerPress(spot)} style={styles.markerContainer}>
                                {spot.logo_image ? (
                                    // Logo image marker with shadow and border
                                    <View style={[
                                        styles.imageMarkerWrapper,
                                        selectedSpot?.id === spot.id ? styles.markerSelected : null
                                    ]}>
                                        <Image 
                                            source={{ uri: spot.logo_image }}
                                            style={styles.markerImage}
                                            defaultSource={require('@/assets/images/restaurant-placeholder.png')}
                                        />
                                    </View>
                                ) : (
                                    // Fallback to colored dot when no logo is set
                                    <View style={[
                                        styles.marker,
                                        selectedSpot?.id === spot.id ? styles.markerSelected : null
                                    ]}/>
                                )}
                            </TouchableOpacity>
                        </Mapbox.MarkerView>
                    ))}
                </>
            </Mapbox.MapView>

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

            <SearchBar 
                budget={budget}
                onBudgetChange={handleBudgetChange}
                currentSort={sortBy}
                onSortChange={setSortBy}
            />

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
        height: 44,
        width: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    imageMarkerWrapper: {
        height: 44,
        width: 44,
        borderRadius: 22,
        overflow: 'hidden',
        borderColor: '#4CAF50',
        borderWidth: 3,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 6,
        backgroundColor: '#fff',
    },
    markerImage: {
        height: '100%',
        width: '100%',
        resizeMode: 'cover',
    },
    marker: {
        height: 24,
        width: 24,
        backgroundColor: '#4CAF50', // Primary Green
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
        transform: [{ scale: 1.25 }],
        borderColor: '#2196F3', // Blue for selected
        borderWidth: 4,
        elevation: 12,
        shadowOpacity: 0.6,
        shadowRadius: 8,
    },
    bottomSheetBackground: {
        backgroundColor: '#f8f8f8',
        borderRadius: 24,
    }
});

export default MapScreen;