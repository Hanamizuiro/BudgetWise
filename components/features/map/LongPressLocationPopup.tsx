/**
 * Long Press Location Popup Component
 *
 * Shows reverse geocoded address when user long-presses on the map.
 * Displays a floating card near the bottom with address info and actions.
 */

import { reverseGeocode } from "@/services/mapboxGeocoding";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import Animated, {
  Easing,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";

export interface LongPressLocation {
  latitude: number;
  longitude: number;
}

interface LongPressLocationPopupProps {
  /** The location that was long-pressed */
  location: LongPressLocation | null;
  /** Whether the popup is visible */
  visible: boolean;
  /** Callback to close the popup */
  onClose: () => void;
  /** Optional callback when user wants to get directions to this location */
  onGetDirections?: (location: LongPressLocation) => void;
  /** Optional callback when user wants to share this location */
  onShare?: (location: LongPressLocation, address: string) => void;
}

/**
 * LongPressLocationPopup Component
 */
const LongPressLocationPopup: React.FC<LongPressLocationPopupProps> = ({
  location,
  visible,
  onClose,
  onGetDirections,
  onShare,
}) => {
  const { theme } = useTheme();
  const [address, setAddress] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch address when location changes
  useEffect(() => {
    const fetchAddress = async () => {
      if (!location) {
        setAddress("");
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const result = await reverseGeocode({
          latitude: location.latitude,
          longitude: location.longitude,
        });
        if (result && result.address) {
          setAddress(result.address);
        } else {
          // Fallback to coordinates if no address found
          setAddress(
            `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
          );
        }
      } catch (err) {
        logger.error("[LongPressLocationPopup] Reverse geocoding error:", err);
        setError("Could not fetch address");
        // Fallback to coordinates
        setAddress(
          `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`,
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchAddress();
  }, [location]);

  // Copy coordinates to clipboard
  const handleCopyCoordinates = useCallback(async () => {
    if (!location) return;

    haptics.light();
    const coords = `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`;
    await Clipboard.setStringAsync(coords);
    // Provide feedback - you could use toast here
  }, [location]);

  // Handle get directions
  const handleGetDirections = useCallback(() => {
    if (!location || !onGetDirections) return;
    haptics.light();
    onGetDirections(location);
    onClose();
  }, [location, onGetDirections, onClose]);

  // Handle share
  const handleShare = useCallback(() => {
    if (!location || !onShare) return;
    haptics.light();
    onShare(location, address);
  }, [location, address, onShare]);

  if (!visible || !location) return null;

  return (
    <Animated.View
      entering={SlideInDown.duration(250).easing(Easing.out(Easing.cubic))}
      exiting={SlideOutDown.duration(200)}
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          ...theme.shadows.lg,
        },
      ]}
    >
      {/* Header with close button */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.pinIconContainer,
              { backgroundColor: theme.colors.primary + "20" },
            ]}
          >
            <Ionicons name="location" size={20} color={theme.colors.primary} />
          </View>
          <Text style={[styles.title, { color: theme.colors.text }]}>
            Dropped Pin
          </Text>
        </View>
        <SimplePressable
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
        </SimplePressable>
      </View>

      {/* Address section */}
      <View style={styles.addressSection}>
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text
              style={[
                styles.loadingText,
                { color: theme.colors.textSecondary },
              ]}
            >
              Fetching address...
            </Text>
          </View>
        ) : error ? (
          <Text style={[styles.errorText, { color: theme.colors.error }]}>
            {error}
          </Text>
        ) : (
          <Text
            style={[styles.addressText, { color: theme.colors.text }]}
            numberOfLines={3}
          >
            {address}
          </Text>
        )}

        {/* Coordinates */}
        <SimplePressable
          onPress={handleCopyCoordinates}
          style={styles.coordsContainer}
        >
          <Text
            style={[styles.coordsText, { color: theme.colors.textSecondary }]}
          >
            {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
          </Text>
          <Ionicons
            name="copy-outline"
            size={14}
            color={theme.colors.textSecondary}
          />
        </SimplePressable>
      </View>

      {/* Action buttons */}
      <View style={styles.actions}>
        {onGetDirections && (
          <SimplePressable
            style={[
              styles.actionButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleGetDirections}
          >
            <Ionicons
              name="navigate"
              size={18}
              color={theme.colors.textInverse}
            />
            <Text
              style={[
                styles.actionButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Directions
            </Text>
          </SimplePressable>
        )}

        {onShare && (
          <SimplePressable
            style={[
              styles.actionButton,
              styles.secondaryButton,
              { borderColor: theme.colors.border },
            ]}
            onPress={handleShare}
          >
            <Ionicons
              name="share-outline"
              size={18}
              color={theme.colors.text}
            />
            <Text
              style={[styles.actionButtonText, { color: theme.colors.text }]}
            >
              Share
            </Text>
          </SimplePressable>
        )}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 100,
    left: 16,
    right: 16,
    borderRadius: 16,
    padding: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pinIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  addressSection: {
    marginBottom: 16,
  },
  loadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
  },
  errorText: {
    fontSize: 14,
  },
  addressText: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 8,
  },
  coordsContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  coordsText: {
    fontSize: 12,
    fontFamily: "monospace",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  actionButtonText: {
    color: "transparent",
    fontSize: 14,
    fontWeight: "600",
  },
  secondaryButton: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
  },
});

export default LongPressLocationPopup;

