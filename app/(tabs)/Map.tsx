import BottomSheet from '@gorhom/bottom-sheet';
import Mapbox, { Camera, LocationPuck, MapView, MarkerView } from '@rnmapbox/maps';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

// Import services and components
import BudgetInput from '@/components/BudgetInput'; // Adjust path
import RestaurantBottomSheet from '@/components/RestaurantBottomSheet'; // Adjust path
import { DiningSpot, getDiningSpots } from '@/services/restaurantService'; // Adjust path

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || '');

const BSU_COORDINATES = [120.8136, 14.8578]; // [longitude, latitude]

const MapScreen: React.FC = () => {
    // State management with TypeScript types
    const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);
    const [selectedSpot, setSelectedSpot] = useState<DiningSpot | null>(null);
    const [budget, setBudget] = useState<string>('');

    // Bottom sheet setup
    const sheetRef = useRef<BottomSheet>(null);
    const snapPoints = useMemo(() => ['40%', '85%'], []);

    // Fetch data based on budget changes
    useEffect(() => {
        const fetchSpots = async () => {
            const spots = await getDiningSpots(budget);
            setDiningSpots(spots);
            setSelectedSpot(null); // Deselect spot when filters change
            sheetRef.current?.close(); // Also ensure sheet is closed
        };
        fetchSpots();
    }, [budget]);

    // **CHANGE 1: More reliable marker press handler**
    // This function will now be passed to the TouchableOpacity's onPress prop.
    const handleMarkerPress = useCallback((spot: DiningSpot) => {
        setSelectedSpot(spot);
        sheetRef.current?.snapToIndex(0); // Imperatively open the sheet
    }, []);

    // **CHANGE 2: A handler to sync state when the user manually closes the sheet**
    const handleSheetClose = useCallback(() => {
        setSelectedSpot(null);
    }, []);

    return (
        <View style={styles.container}>
            <MapView style={styles.map} styleURL="mapbox://styles/mapbox/satellite-v9">
                <Camera zoomLevel={15} centerCoordinate={BSU_COORDINATES} />
                <LocationPuck pulsing={{ isEnabled: true }} />

                {/* Render custom markers */}
                {diningSpots.map((spot) => (
                    <MarkerView
                        key={spot.dining_spot_id}
                        id={spot.dining_spot_id}
                        coordinate={[spot.longitude, spot.latitude]}
                    >
                        {/* Use the new handler here */}
                        <TouchableOpacity onPress={() => handleMarkerPress(spot)} style={styles.markerContainer}>
                            <View style={[
                                styles.marker,
                                selectedSpot?.dining_spot_id === spot.dining_spot_id ? styles.markerSelected : null
                            ]}/>
                        </TouchableOpacity>
                    </MarkerView>
                ))}
            </MapView>

            <BudgetInput budget={budget} onBudgetChange={setBudget} />

            {/* **CHANGE 3: Render BottomSheet UNCONDITIONALLY** */}
            {/* The sheet is now always present in the component tree, but starts closed (index={-1}). */}
            {/* This ensures the ref is always stable and ready. */}
            <BottomSheet
                ref={sheetRef}
                index={-1} // Start closed
                snapPoints={snapPoints}
                enablePanDownToClose={true}
                onClose={handleSheetClose} // Use the callback to sync state
                backgroundStyle={styles.bottomSheetBackground}
            >
                {/* We now conditionally render the *content* inside the sheet. */}
                {/* The `key` prop is crucial: it forces the component to remount with fresh data when the spot changes. */}
                {selectedSpot && (
                    <RestaurantBottomSheet key={selectedSpot.dining_spot_id} spot={selectedSpot} />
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