import BottomSheet from '@gorhom/bottom-sheet';
import Mapbox from '@rnmapbox/maps';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';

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
    
    // State management with TypeScript types
    const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
    const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
    const [budget, setBudget] = useState<string>('');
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

    // Bottom sheet setup
    const sheetRef = useRef<BottomSheet>(null);
    const cameraRef = useRef<Mapbox.Camera>(null);
    const snapPoints = useMemo(() => ['25%', '50%', '90%'], []);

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

    // Fetch data based on budget and sort changes
    useEffect(() => {
        const fetchSpots = async () => {
            const spots = await getDiningSpots(budget, sortBy, userLocation);
            setDiningSpots(spots);
            setSelectedSpot(null); // Deselect spot when filters change
            sheetRef.current?.close(); // Also ensure sheet is closed
        };
        fetchSpots();
    }, [budget, sortBy, userLocation]);

    // **CHANGE 1: More reliable marker press handler**
    // This function will now be passed to the TouchableOpacity's onPress prop.
    const handleMarkerPress = useCallback((spot: DiningSpot) => {
        setSelectedSpot(spot);
        // Use requestAnimationFrame to ensure the render cycle completes before snapping
        requestAnimationFrame(() => {
            sheetRef.current?.snapToIndex(0);
        });
    }, []);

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
        setIsNavigating(false);
        setRouteGeoJSON(null);
        setRouteSteps([]);
        setCurrentStepIndex(0);
        setDistanceToDestination(null);
        
        // Reset camera to normal view
        if (cameraRef.current) {
            cameraRef.current.setCamera({
                zoomLevel: 15,
                pitch: 0,
                animationDuration: 1000,
            });
        }
        
        Alert.alert('Navigation Ended', 'You have exited navigation mode.');
    }, []);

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

                    {/* Render custom markers */}
                    {diningSpots.map((spot) => (
                        <Mapbox.MarkerView
                            key={spot.dining_spot_id}
                            coordinate={[spot.longitude, spot.latitude]}
                        >
                            {/* Use the new handler here */}
                            <TouchableOpacity onPress={() => handleMarkerPress(spot)} style={styles.markerContainer}>
                                <View style={[
                                    styles.marker,
                                    selectedSpot?.dining_spot_id === spot.dining_spot_id ? styles.markerSelected : null
                                ]}/>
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
                onBudgetChange={setBudget}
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
                onClose={handleSheetClose} // Use the callback to sync state
                backgroundStyle={{ backgroundColor: theme.colors.surface, borderRadius: 24 }}
                handleIndicatorStyle={{ backgroundColor: theme.colors.border }}
            >
                {/* We now conditionally render the *content* inside the sheet. */}
                {/* The `key` prop is crucial: it forces the component to remount with fresh data when the spot changes. */}
                {selectedSpot && (
                    <RestaurantBottomSheet 
                        key={selectedSpot.dining_spot_id} 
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
        height: 30,
        width: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    marker: {
        height: 20,
        width: 20,
        backgroundColor: '#4CAF50', // Primary Green
        borderRadius: 10,
        borderColor: 'white',
        borderWidth: 2,
        elevation: 3,
    },
    markerSelected: {
        backgroundColor: '#FFC107', // Accent Yellow/Orange
        transform: [{ scale: 1.3 }],
    },
    bottomSheetBackground: {
        backgroundColor: '#f8f8f8',
        borderRadius: 24,
    }
});

export default MapScreen;