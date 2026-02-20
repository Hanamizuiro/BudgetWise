/**
 * Location Tuning Component
 * GPS accuracy indicator and manual pin adjustment for spot submission
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import Mapbox, { Camera, MapView, PointAnnotation } from "@rnmapbox/maps";
import * as Location from "expo-location";
import type { Feature, GeoJsonProperties, Geometry, Point } from "geojson";
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

// ============================================================================
// Types
// ============================================================================

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

interface LocationTuningProps {
  initialLocation?: LocationData;
  onLocationChange: (location: LocationData) => void;
  onConfirm?: (location: LocationData) => void;
  isEditable?: boolean;
  showAccuracyIndicator?: boolean;
  mapHeight?: number;
}

// ============================================================================
// Accuracy Level Helpers
// ============================================================================

type AccuracyLevel = "excellent" | "good" | "fair" | "poor";

const getAccuracyLevel = (accuracy?: number): AccuracyLevel => {
  if (!accuracy) return "poor";
  if (accuracy <= 10) return "excellent";
  if (accuracy <= 30) return "good";
  if (accuracy <= 100) return "fair";
  return "poor";
};

const getAccuracyColor = (level: AccuracyLevel): string => {
  switch (level) {
    case "excellent":
      return "#4CAF50"; // Green
    case "good":
      return "#8BC34A"; // Light green
    case "fair":
      return "#FF9800"; // Orange
    case "poor":
      return "#F44336"; // Red
  }
};

const getAccuracyLabel = (level: AccuracyLevel): string => {
  switch (level) {
    case "excellent":
      return "Excellent";
    case "good":
      return "Good";
    case "fair":
      return "Fair";
    case "poor":
      return "Poor";
  }
};

const getAccuracyDescription = (accuracy?: number): string => {
  if (!accuracy) return "GPS accuracy unknown";
  return `±${Math.round(accuracy)}m accuracy`;
};

// ============================================================================
// GPS Accuracy Indicator Component
// ============================================================================

interface AccuracyIndicatorProps {
  accuracy?: number;
  isLoading?: boolean;
  onRefresh?: () => void;
}

export const AccuracyIndicator: React.FC<AccuracyIndicatorProps> = ({
  accuracy,
  isLoading = false,
  onRefresh,
}) => {
  const { theme } = useTheme();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const level = getAccuracyLevel(accuracy);
  const color = getAccuracyColor(level);
  const label = getAccuracyLabel(level);
  const description = getAccuracyDescription(accuracy);

  // Pulse animation for loading state - fast and snappy
  useEffect(() => {
    if (isLoading) {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.5,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
      return () => animation.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isLoading, pulseAnim]);

  return (
    <View
      style={[
        styles.accuracyContainer,
        { backgroundColor: theme.colors.surface },
      ]}
    >
      <Animated.View
        style={[
          styles.accuracyDot,
          { backgroundColor: color, opacity: pulseAnim },
        ]}
      />
      <View style={styles.accuracyTextContainer}>
        <Text style={[styles.accuracyLabel, { color: theme.colors.text }]}>
          GPS: {label}
        </Text>
        <Text
          style={[
            styles.accuracyDescription,
            { color: theme.colors.textSecondary },
          ]}
        >
          {isLoading ? "Getting location..." : description}
        </Text>
      </View>
      {onRefresh && (
        <Pressable
          onPress={onRefresh}
          style={styles.refreshButton}
          accessibilityRole="button"
          accessibilityLabel="Refresh GPS location"
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <Ionicons name="refresh" size={20} color={theme.colors.primary} />
          )}
        </Pressable>
      )}
    </View>
  );
};

// ============================================================================
// Location Tuning Component
// ============================================================================

export const LocationTuning: React.FC<LocationTuningProps> = ({
  initialLocation,
  onLocationChange,
  onConfirm,
  isEditable = true,
  showAccuracyIndicator = true,
  mapHeight = 300,
}) => {
  const { theme } = useTheme();
  const mapRef = useRef<MapView>(null);
  const cameraRef = useRef<Camera>(null);

  const [location, setLocation] = useState<LocationData | null>(
    initialLocation || null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showInstructions, setShowInstructions] = useState(true);

  // Get current GPS location
  const getCurrentLocation = useCallback(async () => {
    setIsLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Location Access Needed",
          "BudgetWise needs access to your location to pinpoint your store's exact position on the map. You can enable this in your device settings."
        );
        setIsLoading(false);
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });

      const newLocation: LocationData = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy || undefined,
      };

      setLocation(newLocation);
      onLocationChange(newLocation);
      haptics.light();

      // Center map on new location
      cameraRef.current?.setCamera({
        centerCoordinate: [newLocation.longitude, newLocation.latitude],
        zoomLevel: 17,
        animationDuration: 500,
      });
    } catch (error) {
      logger.error("[LocationTuning] Error getting location:", error);
      Alert.alert(
        "Couldn't Get Location",
        "We weren't able to find your current location. Make sure GPS is enabled and try again, or drag the pin manually on the map."
      );
    } finally {
      setIsLoading(false);
    }
  }, [onLocationChange]);

  // Initial location fetch if no initial location provided
  useEffect(() => {
    if (!initialLocation) {
      getCurrentLocation();
    }
  }, [initialLocation, getCurrentLocation]);

  // Handle map press for manual pin placement
  const handleMapPress = useCallback(
    (feature: Feature<Geometry, GeoJsonProperties>) => {
      if (!isEditable) return;
      if (!feature.geometry || feature.geometry.type !== "Point") return;

      const pointGeometry = feature.geometry as Point;
      const [longitude, latitude] = pointGeometry.coordinates;
      const newLocation: LocationData = {
        latitude,
        longitude,
        // Clear accuracy since this is manual placement
        accuracy: undefined,
      };

      setLocation(newLocation);
      onLocationChange(newLocation);
      haptics.light();
      setShowInstructions(false);
    },
    [isEditable, onLocationChange]
  );

  // Handle pin drag end
  const handleDragEnd = useCallback(
    (event: { geometry: { coordinates: number[] } }) => {
      const [longitude, latitude] = event.geometry.coordinates;
      const newLocation: LocationData = {
        latitude,
        longitude,
        accuracy: undefined,
      };

      setLocation(newLocation);
      onLocationChange(newLocation);
      setIsDragging(false);
      haptics.success();
    },
    [onLocationChange]
  );

  // Handle confirm button
  const handleConfirm = useCallback(() => {
    if (location && onConfirm) {
      haptics.success();
      onConfirm(location);
    }
  }, [location, onConfirm]);

  // Memoized coordinates for annotation
  const markerCoordinate = useMemo<[number, number] | null>(() => {
    if (!location) return null;
    return [location.longitude, location.latitude];
  }, [location]);

  return (
    <View style={styles.container}>
      {/* Map */}
      <View style={[styles.mapContainer, { height: mapHeight }]}>
        <MapView
          ref={mapRef}
          style={styles.map}
          styleURL={Mapbox.StyleURL.Street}
          onPress={handleMapPress}
          logoEnabled={false}
          attributionEnabled={false}
          compassEnabled
        >
          <Camera
            ref={cameraRef}
            defaultSettings={{
              centerCoordinate: markerCoordinate || [120.9842, 14.5995], // Default to Philippines
              zoomLevel: initialLocation ? 17 : 12,
            }}
          />

          {/* Location marker */}
          {markerCoordinate && (
            <PointAnnotation
              id="location-pin"
              coordinate={markerCoordinate}
              draggable={isEditable}
              onDragStart={() => setIsDragging(true)}
              onDragEnd={handleDragEnd}
            >
              <View style={styles.markerContainer}>
                <View
                  style={[
                    styles.marker,
                    {
                      backgroundColor: isDragging
                        ? theme.colors.primary
                        : "#FF5722",
                    },
                  ]}
                >
                  <Ionicons name="restaurant" size={20} color="white" />
                </View>
                <View style={styles.markerShadow} />
              </View>
            </PointAnnotation>
          )}
        </MapView>

        {/* Instructions overlay */}
        {showInstructions && isEditable && location && (
          <View style={styles.instructionsOverlay}>
            <View
              style={[
                styles.instructionsBadge,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <Ionicons
                name="hand-left"
                size={16}
                color={theme.colors.primary}
              />
              <Text
                style={[styles.instructionsText, { color: theme.colors.text }]}
              >
                Tap map or drag pin to adjust location
              </Text>
            </View>
          </View>
        )}

        {/* Center on location button */}
        {location && (
          <Pressable
            style={[
              styles.centerButton,
              { backgroundColor: theme.colors.surface },
            ]}
            onPress={() => {
              cameraRef.current?.setCamera({
                centerCoordinate: [location.longitude, location.latitude],
                zoomLevel: 17,
                animationDuration: 500,
              });
              haptics.light();
            }}
            accessibilityRole="button"
            accessibilityLabel="Center map on pin"
          >
            <Ionicons name="locate" size={22} color={theme.colors.primary} />
          </Pressable>
        )}
      </View>

      {/* Accuracy Indicator */}
      {showAccuracyIndicator && (
        <AccuracyIndicator
          accuracy={location?.accuracy}
          isLoading={isLoading}
          onRefresh={getCurrentLocation}
        />
      )}

      {/* Location coordinates display */}
      {location && (
        <View
          style={[
            styles.coordinatesContainer,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <Text
            style={[
              styles.coordinatesLabel,
              { color: theme.colors.textSecondary },
            ]}
          >
            Coordinates
          </Text>
          <Text style={[styles.coordinatesText, { color: theme.colors.text }]}>
            {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
          </Text>
        </View>
      )}

      {/* Confirm button */}
      {onConfirm && location && (
        <Pressable
          style={[
            styles.confirmButton,
            { backgroundColor: theme.colors.primary },
          ]}
          onPress={handleConfirm}
          accessibilityRole="button"
          accessibilityLabel="Confirm location"
        >
          <Ionicons
            name="checkmark"
            size={24}
            color={theme.colors.textInverse}
          />
          <Text
            style={[
              styles.confirmButtonText,
              { color: theme.colors.textInverse },
            ]}
          >
            Confirm Location
          </Text>
        </Pressable>
      )}
    </View>
  );
};

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  mapContainer: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
  },
  map: {
    flex: 1,
  },

  // Marker
  markerContainer: {
    alignItems: "center",
  },
  marker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "white",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  markerShadow: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(0,0,0,0.2)",
    marginTop: -5,
  },

  // Instructions
  instructionsOverlay: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
  },
  instructionsBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  instructionsText: {
    marginLeft: 8,
    fontSize: 13,
    fontWeight: "500",
  },

  // Center button
  centerButton: {
    position: "absolute",
    bottom: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },

  // Accuracy Indicator
  accuracyContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    marginTop: 12,
    borderRadius: 8,
  },
  accuracyDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  accuracyTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  accuracyLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  accuracyDescription: {
    fontSize: 12,
    marginTop: 2,
  },
  refreshButton: {
    padding: 8,
  },

  // Coordinates
  coordinatesContainer: {
    padding: 12,
    marginTop: 8,
    borderRadius: 8,
  },
  coordinatesLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  coordinatesText: {
    fontSize: 14,
    fontFamily: "monospace",
  },

  // Confirm button
  confirmButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 12,
    marginTop: 16,
  },
  confirmButtonText: {
    color: "transparent",
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 8,
  },
});
