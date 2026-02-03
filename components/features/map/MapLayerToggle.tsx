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

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useMapLayerStore } from "@/stores";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback } from "react";
import { Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

interface MapLayerToggleProps {
  /** Custom container style */
  style?: ViewStyle;
  /** Whether the component is disabled (e.g., during navigation) */
  disabled?: boolean;
  /** Count of food spots for badge display */
  foodSpotsCount?: number;
  /** Count of campus service spots for badge display */
  serviceSpotsCount?: number;
}

interface ToggleSwitchProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  isOn: boolean;
  onToggle: () => void;
  color: string;
  disabled?: boolean;
  /** Optional count to display as badge */
  count?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Individual toggle switch with animated background
 */
const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  icon,
  isOn,
  onToggle,
  color,
  disabled = false,
  count,
}) => {
  const { theme } = useTheme();
  const progress = useSharedValue(isOn ? 1 : 0);

  // Update animation when state changes
  React.useEffect(() => {
    progress.value = withSpring(isOn ? 1 : 0, {
      damping: 15,
      stiffness: 120,
    });
  }, [isOn, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      ["rgba(128, 128, 128, 0.15)", color + "25"],
    );
    const borderColor = interpolateColor(
      progress.value,
      [0, 1],
      ["transparent", color + "60"],
    );
    return {
      backgroundColor,
      borderColor,
    };
  });

  const handlePress = useCallback(() => {
    if (disabled) return;
    haptics.light();
    onToggle();
  }, [disabled, onToggle]);

  return (
    <AnimatedPressable
      onPress={handlePress}
      style={[
        styles.toggleButton,
        animatedStyle,
        disabled && styles.toggleButtonDisabled,
      ]}
      accessible
      accessibilityLabel={`${label} layer`}
      accessibilityHint={`${isOn ? "Hide" : "Show"} ${label.toLowerCase()} on the map`}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn, disabled }}
    >
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor: isOn ? color : theme.colors.textSecondary + "30",
          },
        ]}
      >
        <Ionicons
          name={icon}
          size={14}
          color={isOn ? "#fff" : theme.colors.textSecondary}
        />
      </View>
      <Text
        style={[
          styles.toggleLabel,
          {
            color: isOn ? color : theme.colors.textSecondary,
            fontWeight: isOn ? "600" : "400",
          },
        ]}
        numberOfLines={1}
      >
        {label}
        {count !== undefined && count > 0 && (
          <Text style={styles.countBadge}> ({count})</Text>
        )}
      </Text>
    </AnimatedPressable>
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
  foodSpotsCount,
  serviceSpotsCount,
}) => {
  const { theme } = useTheme();
  const {
    showFoodSpots,
    showCampusServices,
    toggleFoodSpots,
    toggleCampusServices,
  } = useMapLayerStore();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface + "F0", // 94% opacity
          ...theme.shadows.md,
        },
        style,
      ]}
    >
      <ToggleSwitch
        label="Food"
        icon="restaurant"
        isOn={showFoodSpots}
        onToggle={toggleFoodSpots}
        color="#4CAF50" // Green for food
        disabled={disabled}
        count={foodSpotsCount}
      />
      <View
        style={[styles.divider, { backgroundColor: theme.colors.border }]}
      />
      <ToggleSwitch
        label="Services"
        icon="construct"
        isOn={showCampusServices}
        onToggle={toggleCampusServices}
        color="#3F51B5" // Indigo for services
        disabled={disabled}
        count={serviceSpotsCount}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 130, // Below search bar
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    paddingHorizontal: 4,
    paddingVertical: 4,
    zIndex: 10,
  },
  toggleButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    gap: 6,
  },
  toggleButtonDisabled: {
    opacity: 0.5,
  },
  iconContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  toggleLabel: {
    fontSize: 12,
  },
  countBadge: {
    fontSize: 11,
    fontWeight: "500",
    opacity: 0.8,
  },
  divider: {
    width: 1,
    height: 24,
    marginHorizontal: 4,
  },
});

export default MapLayerToggle;
