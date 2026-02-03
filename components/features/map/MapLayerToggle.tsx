/**
 * Map Layer Toggle Component
 *
 * Floating toggle switches for controlling map layer visibility.
 * Allows users to show/hide Food Spots (red/green pins) and Student Services (blue pins).
 *
 * Features:
 * - Floating semi-transparent pill design
 * - Smooth animations
 * - Accessibility support
 * - Persisted preferences via Zustand/MMKV
 */

import { useMapLayerStore } from "@/stores";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback } from "react";
import { Pressable, StyleSheet, View, ViewStyle } from "react-native";

interface MapLayerToggleProps {
  /** Custom container style */
  style?: ViewStyle;
  /** Whether the component is disabled (e.g., during navigation) */
  disabled?: boolean;
}

interface ToggleSwitchProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  isOn: boolean;
  onToggle: () => void;
  color: string;
  disabled?: boolean;
}

/**
 * Individual toggle button (icon only)
 */
const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  icon,
  isOn,
  onToggle,
  color,
  disabled = false,
}) => {
  const { theme } = useTheme();

  const handlePress = useCallback(() => {
    if (disabled) return;
    haptics.light();
    onToggle();
  }, [disabled, onToggle]);

  return (
    <Pressable
      onPress={handlePress}
      style={[
        styles.toggleButton,
        {
          backgroundColor: isOn ? color : theme.colors.surface,
          borderColor: "#FFFFFF",
        },
        disabled && styles.toggleButtonDisabled,
      ]}
      accessible
      accessibilityLabel={`${label} layer`}
      accessibilityHint={`${isOn ? "Hide" : "Show"} ${label.toLowerCase()} on the map`}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn, disabled }}
    >
      <Ionicons
        name={icon}
        size={16}
        color={isOn ? "#fff" : theme.colors.textSecondary}
      />
    </Pressable>
  );
};

/**
 * Map Layer Toggle Container
 *
 * Floating control for toggling visibility of map layers.
 *
 * @example
 * ```tsx
 * <MapLayerToggle style={{ top: 120 }} />
 * ```
 */
export const MapLayerToggle: React.FC<MapLayerToggleProps> = ({
  style,
  disabled = false,
}) => {
  const { theme } = useTheme();
  const {
    showFoodSpots,
    showCampusServices,
    toggleFoodSpots,
    toggleCampusServices,
  } = useMapLayerStore();

  return (
    <View style={[styles.container, style]}>
      <ToggleSwitch
        label="Food"
        icon="restaurant"
        isOn={showFoodSpots}
        onToggle={toggleFoodSpots}
        color="#4CAF50"
        disabled={disabled}
      />
      <ToggleSwitch
        label="Services"
        icon="construct"
        isOn={showCampusServices}
        onToggle={toggleCampusServices}
        color="#3F51B5"
        disabled={disabled}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 125,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    zIndex: 10000,
  },
  toggleButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  toggleButtonDisabled: {
    opacity: 0.5,
  },
});

export default MapLayerToggle;
