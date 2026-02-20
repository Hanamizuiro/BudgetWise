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
import React, { useCallback, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";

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
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    if (disabled) return;
    Animated.spring(scaleAnim, {
      toValue: 0.9,
      useNativeDriver: true,
    }).start();
  }, [disabled, scaleAnim]);

  const handlePressOut = useCallback(() => {
    if (disabled) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 3,
      tension: 40,
      useNativeDriver: true,
    }).start();
  }, [disabled, scaleAnim]);

  const handlePress = useCallback(() => {
    if (disabled) return;
    haptics.light();
    onToggle();
  }, [disabled, onToggle]);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        style={[
          styles.toggleButton,
          {
            backgroundColor: isOn ? color : theme.colors.surface,
            borderColor: theme.colors.border,
            shadowColor: theme.colors.shadow || "#000",
            shadowOpacity: theme.isDark ? 0.3 : 0.25,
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
          size={14}
          color={isOn ? theme.colors.textInverse : theme.colors.textSecondary}
        />
        <Text
          style={[
            styles.toggleLabel,
            {
              color: isOn
                ? theme.colors.textInverse
                : theme.colors.textSecondary,
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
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
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    zIndex: 10000,
  },
  toggleButton: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderWidth: 2,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  toggleLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  toggleButtonDisabled: {
    opacity: 0.5,
  },
});

export default MapLayerToggle;
