import { ThemedText } from "@/components/ui/ThemedComponents";
import { useTheme } from "@/contexts/ThemeContext";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface LocationPickerButtonProps {
  onLocationPicked: (latitude: string, longitude: string) => void;
  currentLatitude?: string;
  currentLongitude?: string;
  disabled?: boolean;
}

// Maximum acceptable accuracy in meters
const MAX_ACCEPTABLE_ACCURACY = 30;
// Maximum retry attempts
const MAX_RETRIES = 3;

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

  const getCurrentLocation = async () => {
    setLocationError(null);
    setLocationAccuracy(null);
    setIsGettingLocation(true);
    haptics.light();

    try {
      // Request location permissions
      logger.log("[LocationPicker] Requesting location permissions...");
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        logger.warn("[LocationPicker] Location permission denied");
        setLocationError(
          "Location permission denied. Please enable location access in settings."
        );
        haptics.error();
        return;
      }

      // Try to get accurate location with retries
      let bestLocation: Location.LocationObject | null = null;
      let attempts = 0;

      while (attempts < MAX_RETRIES) {
        attempts++;
        logger.log(
          `[LocationPicker] Getting location attempt ${attempts}/${MAX_RETRIES}...`
        );

        try {
          // Use BestForNavigation on iOS for highest accuracy
          const accuracyLevel =
            Platform.OS === "ios"
              ? Location.Accuracy.BestForNavigation
              : Location.Accuracy.Highest;

          const location = await Location.getCurrentPositionAsync({
            accuracy: accuracyLevel,
            mayShowUserSettingsDialog: true,
          });

          const accuracy = location.coords.accuracy || 999;
          logger.log(
            `[LocationPicker] Got location with accuracy: ${accuracy}m`
          );

          // Keep track of best location so far
          if (
            !bestLocation ||
            (location.coords.accuracy &&
              location.coords.accuracy < (bestLocation.coords.accuracy || 999))
          ) {
            bestLocation = location;
          }

          // If accuracy is acceptable, use it immediately
          if (accuracy <= MAX_ACCEPTABLE_ACCURACY) {
            logger.log("[LocationPicker] Accuracy acceptable, using location");
            break;
          }

          // If not acceptable and we have more retries, wait briefly before retrying
          if (attempts < MAX_RETRIES) {
            logger.log("[LocationPicker] Accuracy not optimal, retrying...");
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        } catch (attemptError) {
          logger.error(
            `[LocationPicker] Attempt ${attempts} failed:`,
            attemptError
          );
          if (attempts === MAX_RETRIES && !bestLocation) {
            throw attemptError;
          }
        }
      }

      if (!bestLocation) {
        throw new Error("Could not get location after multiple attempts");
      }

      const accuracy = bestLocation.coords.accuracy;
      setLocationAccuracy(accuracy || null);

      // Warn user if accuracy is low but still use the location
      if (accuracy && accuracy > MAX_ACCEPTABLE_ACCURACY) {
        logger.warn(
          `[LocationPicker] Using location with low accuracy: ${accuracy}m`
        );
        setLocationError(
          `Location accuracy is ${Math.round(accuracy)}m. Consider moving to an open area for better GPS signal.`
        );
      }

      const lat = bestLocation.coords.latitude.toFixed(6);
      const lng = bestLocation.coords.longitude.toFixed(6);

      logger.log("[LocationPicker] Location obtained:", { lat, lng, accuracy });

      // Success haptic feedback
      haptics.success();

      // Pass coordinates to parent
      onLocationPicked(lat, lng);
    } catch (error) {
      logger.error("[LocationPicker] Error getting location:", error);
      setLocationError(
        "Failed to get location. Please try again or enter manually."
      );
      haptics.error();
    } finally {
      setIsGettingLocation(false);
    }
  };

  const hasCoordinates = currentLatitude && currentLongitude;

  return (
    <View style={styles.container}>
      <TouchableOpacity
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
        activeOpacity={0.7}
      >
        {isGettingLocation ? (
          <>
            <ActivityIndicator color={theme.colors.textInverse} size="small" />
            <Text
              style={[styles.buttonText, { color: theme.colors.textInverse }]}
            >
              Getting Location...
            </Text>
          </>
        ) : (
          <>
            <Ionicons
              name="location"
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
      </TouchableOpacity>

      {/* Display picked coordinates */}
      {hasCoordinates && (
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
              Location Set{" "}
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
      {!hasCoordinates && !locationError && (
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
            Tap the button to automatically get your current location, or enter
            coordinates manually below.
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
  },
  buttonText: {
    color: "white",
    fontSize: 16,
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
