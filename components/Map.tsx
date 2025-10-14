import Mapbox, { Camera, LocationPuck, MapView, PointAnnotation } from '@rnmapbox/maps';
import { useEffect, useState } from 'react';

// --- Assuming your service file is correctly located ---
import { getDiningSpots } from '@/services/restaurantService'; // Adjust this path if needed

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN || '');

// Bulacan State University coordinates
const BULACAN_STATE_UNIVERSITY = {
    latitude: 14.8578,
    longitude: 120.8136
};

// --- Define a type for your dining spot data for better code quality ---
type DiningSpot = {
    dining_spot_id: string;
    name: string;
    longitude: number;
    latitude: number;
};

export default function Map() {
    // 1. State to store the restaurant data from Supabase
    const [diningSpots, setDiningSpots] = useState<DiningSpot[]>([]);

    // 2. Fetch data from Supabase when the component mounts
    useEffect(() => {
        const fetchSpots = async () => {
            try {
                const spots = await getDiningSpots(); // Your function from restaurantService.ts
                if (spots) {
                    setDiningSpots(spots);
                }
            } catch (error) {
                console.error("Failed to fetch dining spots:", error);
            }
        };

        fetchSpots();
    }, []); // The empty array [] means this effect runs only once

    return (
        <MapView style={{ flex: 1 }} styleURL='mapbox://styles/mapbox/satellite-v9'>
            <>
                <Camera 
                    zoomLevel={16} 
                    centerCoordinate={[BULACAN_STATE_UNIVERSITY.longitude, BULACAN_STATE_UNIVERSITY.latitude]}
                />
                <LocationPuck 
                    puckBearingEnabled 
                    puckBearing="heading" 
                    pulsing={{ isEnabled: true }}
                />

                {/* 3. Map over the diningSpots state and render a marker for each one */}
                {diningSpots.map((spot) => (
                    <PointAnnotation
                        key={spot.dining_spot_id}
                        id={spot.dining_spot_id}
                        coordinate={[spot.longitude, spot.latitude]}
                        title={spot.name} // Optional: shows the name on a default callout
                    />
                ))}
            </>
        </MapView>
    );
}