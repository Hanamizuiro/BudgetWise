import { ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface LocationPickerButtonProps {
  onLocationPicked: (latitude: string, longitude: string) => void;
  currentLatitude?: string;
  currentLongitude?: string;
  disabled?: boolean;
}

// Target accuracy in meters (very precise)
const TARGET_ACCURACY = 10;
// Maximum acceptable accuracy before warning
const MAX_ACCEPTABLE_ACCURACY = 20;
// Maximum time to wait for accurate location (ms)
const MAX_LOCATION_TIMEOUT = 15000;
// Minimum readings to collect before deciding
const MIN_READINGS = 5;
// Maximum readings to collect
const MAX_READINGS = 10;

export const LocationPickerButton: React.FC<LocationPickerButtonProps> = ({
  onLocationPicked,
  currentLatitude,
  currentLongitude,
  disabled = false,
}) => {
  const { theme } = useTheme();
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const watchSubscription = useRef<Location.LocationSubscription | null>(null);

  const stopWatching = () => {
    if (watchSubscription.current) {
      watchSubscription.current.remove();
      watchSubscription.current = null;
    }
  };

  const getCurrentLocation = async () => {
    setLocationError(null);
    setLocationAccuracy(null);
    setStatusMessage("Requesting permission...");
    setIsGettingLocation(true);
    haptics.light();

    try {
      // Request location permissions
      logger.log("[LocationPicker] Requesting location permissions...");
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        logger.warn("[LocationPicker] Location permission denied");
        setLocationError(
          "Location permission denied. Please enable location access in settings.",
        );
        haptics.error();
        return;
      }

      // Check if location services are enabled
      const isEnabled = await Location.hasServicesEnabledAsync();
      if (!isEnabled) {
        setLocationError(
          "Location services are disabled. Please enable GPS in your device settings.",
        );
        haptics.error();
        return;
      }

      setStatusMessage("Acquiring GPS signal...");

      // Collect multiple readings and pick the best one
      let bestLocation: Location.LocationObject | null = null;
      let readingCount = 0;
      let startTime = Date.now();

      await new Promise<void>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          stopWatching();
          if (bestLocation) {
            resolve();
          } else {
            reject(new Error("Timeout: Could not get accurate location"));
          }
        }, MAX_LOCATION_TIMEOUT);

        // Use watchPositionAsync for continuous updates
        Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 500, // Update every 500ms
            distanceInterval: 0, // Update on any movement
            mayShowUserSettingsDialog: true,
          },
          (location) => {
            readingCount++;
            const accuracy = location.coords.accuracy || 999;
            const elapsed = Math.round((Date.now() - startTime) / 1000);

            logger.log(
              `[LocationPicker] Reading #${readingCount}: accuracy=${accuracy.toFixed(1)}m`,
            );
            setStatusMessage(
              `Getting precise location... (±${Math.round(accuracy)}m)`,
            );

            // Update best location if this one is more accurate
            if (
              !bestLocation ||
              accuracy < (bestLocation.coords.accuracy || 999)
            ) {
              bestLocation = location;
              logger.log(
                `[LocationPicker] New best accuracy: ${accuracy.toFixed(1)}m`,
              );
            }

            // If we hit target accuracy, stop immediately
            if (accuracy <= TARGET_ACCURACY) {
              logger.log("[LocationPicker] Target accuracy achieved!");
              clearTimeout(timeoutId);
              stopWatching();
              resolve();
              return;
            }

            // After collecting enough readings, check if we have acceptable accuracy
            if (readingCount >= MIN_READINGS && bestLocation) {
              const bestAccuracy = bestLocation.coords.accuracy || 999;
              if (bestAccuracy <= MAX_ACCEPTABLE_ACCURACY) {
                logger.log(
                  `[LocationPicker] Acceptable accuracy after ${readingCount} readings`,
                );
                clearTimeout(timeoutId);
                stopWatching();
                resolve();
                return;
              }
            }

            // Stop after max readings
            if (readingCount >= MAX_READINGS) {
              logger.log("[LocationPicker] Max readings reached");
              clearTimeout(timeoutId);
              stopWatching();
              resolve();
            }
          },
        )
          .then((subscription) => {
            watchSubscription.current = subscription;
          })
          .catch((error) => {
            clearTimeout(timeoutId);
            reject(error);
          });
      });

      if (!bestLocation) {
        throw new Error("Could not get location");
      }

      // TypeScript narrowing helper - bestLocation is now definitely not null
      const location = bestLocation as Location.LocationObject;

      const accuracy = location.coords.accuracy;
      setLocationAccuracy(accuracy || null);

      // Warn user if accuracy is still not great
      if (accuracy && accuracy > MAX_ACCEPTABLE_ACCURACY) {
        logger.warn(
          `[LocationPicker] Using location with accuracy: ${accuracy}m`,
        );
        setLocationError(
          `Location accuracy is ±${Math.round(accuracy)}m. For better precision, move to an open area with clear sky view.`,
        );
      }

      // Use 7 decimal places for ~1cm precision
      const lat = location.coords.latitude.toFixed(7);
      const lng = location.coords.longitude.toFixed(7);

      logger.log("[LocationPicker] Final location:", { lat, lng, accuracy });

      // Success haptic feedback
      haptics.success();

      // Pass coordinates to parent
      onLocationPicked(lat, lng);
    } catch (error) {
      logger.error("[LocationPicker] Error getting location:", error);
      setLocationError(
        "Failed to get accurate location. Make sure GPS is enabled and you're in an open area.",
      );
      haptics.error();
    } finally {
      stopWatching();
      setStatusMessage("");
      setIsGettingLocation(false);
    }
  };

  const hasCoordinates = currentLatitude && currentLongitude;

  return (
    <View style={styles.container}>
      <SimplePressable
        style={[
          styles.button,
          {
            backgroundColor: disabled
              ? theme.colors.border
              : theme.colors.primary,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
        onPress={getCurrentLocation}
        disabled={disabled || isGettingLocation}
        >
        {isGettingLocation ? (
          <>
            <ActivityIndicator color={theme.colors.textInverse} size="small" />
            <View style={styles.loadingTextContainer}>
              <Text
                style={[styles.buttonText, { color: theme.colors.textInverse }]}
              >
                {statusMessage || "Getting Location..."}
              </Text>
            </View>
          </>
        ) : (
          <>
            <Ionicons
              name="locate"
              size={20}
              color={theme.colors.textInverse}
            />
            <Text
              style={[styles.buttonText, { color: theme.colors.textInverse }]}
            >
              Use Current Location
            </Text>
          </>
        )}
      </SimplePressable>

      {/* Display picked coordinates */}
      {hasCoordinates && !isGettingLocation && (
        <View
          style={[
            styles.coordinatesDisplay,
            {
              backgroundColor: theme.colors.surface,
              borderColor:
                locationAccuracy && locationAccuracy > MAX_ACCEPTABLE_ACCURACY
                  ? theme.colors.warning || "#F59E0B"
                  : theme.colors.success,
            },
          ]}
        >
          <Ionicons
            name={
              locationAccuracy && locationAccuracy > MAX_ACCEPTABLE_ACCURACY
                ? "warning"
                : "checkmark-circle"
            }
            size={20}
            color={
              locationAccuracy && locationAccuracy > MAX_ACCEPTABLE_ACCURACY
                ? theme.colors.warning || "#F59E0B"
                : theme.colors.success
            }
          />
          <View style={styles.coordinatesText}>
            <ThemedText variant="small" weight="medium">
              {locationAccuracy && locationAccuracy <= TARGET_ACCURACY
                ? "Precise Location Set"
                : "Location Set"}{" "}
              {locationAccuracy ? `(±${Math.round(locationAccuracy)}m)` : ""}
            </ThemedText>
            <ThemedText variant="small" color="secondary">
              {currentLatitude}, {currentLongitude}
            </ThemedText>
          </View>
        </View>
      )}

      {/* Error message */}
      {locationError && (
        <View style={[styles.errorContainer, { backgroundColor: "#FFEBEE" }]}>
          <Ionicons name="alert-circle" size={16} color="#D32F2F" />
          <Text style={styles.errorText}>{locationError}</Text>
        </View>
      )}

      {/* Helper text */}
      {!hasCoordinates && !locationError && !isGettingLocation && (
        <View style={styles.helperContainer}>
          <Ionicons
            name="information-circle-outline"
            size={16}
            color={theme.colors.textSecondary}
          />
          <ThemedText
            variant="small"
            color="secondary"
            style={styles.helperText}
          >
            Tap the button to get your precise GPS location. For best accuracy,
            stand in an open area with clear sky view.
          </ThemedText>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    minHeight: 52,
  },
  loadingTextContainer: {
    flex: 1,
  },
  buttonText: {
    color: "transparent",
    fontSize: 15,
    fontWeight: "600",
  },
  coordinatesDisplay: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    gap: 10,
    borderWidth: 1,
    // borderColor set dynamically
  },
  coordinatesText: {
    flex: 1,
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
    // borderColor and color set dynamically
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    // color set dynamically
    lineHeight: 18,
  },
  helperContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 8,
    gap: 6,
  },
  helperText: {
    flex: 1,
    lineHeight: 18,
  },
});

