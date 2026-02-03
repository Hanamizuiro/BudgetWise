/**
 * Travel Mode Selector Component
 *
 * Allows users to select between walking, driving, and cycling modes
 * Shows ETA and distance for the current route
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { TravelMode } from "@/hooks/useMapRouting";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface TravelModeSelectorProps {
  selectedMode: TravelMode;
  onModeChange: (mode: TravelMode) => void;
  duration?: string;
  distance?: string;
  isLoading?: boolean;
}

interface ModeOption {
  mode: TravelMode;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}

const MODE_OPTIONS: ModeOption[] = [
  { mode: "walking", icon: "walk-outline", label: "Walk" },
  { mode: "cycling", icon: "bicycle-outline", label: "Bike" },
  { mode: "driving", icon: "car-outline", label: "Drive" },
];

function TravelModeSelector({
  selectedMode,
  onModeChange,
  duration,
  distance,
  isLoading,
}: TravelModeSelectorProps) {
  const { theme } = useTheme();

  const handleModePress = (mode: TravelMode) => {
    if (mode !== selectedMode) {
      haptics.selection();
      onModeChange(mode);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {/* Travel Mode Buttons */}
      <View style={styles.modeButtonsRow}>
        {MODE_OPTIONS.map((option) => {
          const isSelected = selectedMode === option.mode;
          return (
            <TouchableOpacity
              key={option.mode}
              style={[
                styles.modeButton,
                isSelected && { backgroundColor: theme.colors.primary + "20" },
              ]}
              onPress={() => handleModePress(option.mode)}
              activeOpacity={0.7}
              disabled={isLoading}
            >
              <Ionicons
                name={option.icon}
                size={20}
                color={
                  isSelected ? theme.colors.primary : theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.modeLabel,
                  {
                    color: isSelected
                      ? theme.colors.primary
                      : theme.colors.textSecondary,
                  },
                  isSelected && { fontWeight: "600" },
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ETA and Distance Display */}
      {(duration || distance) && !isLoading && (
        <View style={[styles.infoRow, { borderTopColor: theme.colors.border }]}>
          {duration && (
            <View style={styles.infoItem}>
              <Ionicons
                name="time-outline"
                size={16}
                color={theme.colors.primary}
              />
              <Text style={[styles.infoValue, { color: theme.colors.text }]}>
                {duration}
              </Text>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                ETA
              </Text>
            </View>
          )}

          {duration && distance && (
            <View
              style={[styles.divider, { backgroundColor: theme.colors.border }]}
            />
          )}

          {distance && (
            <View style={styles.infoItem}>
              <Ionicons
                name="navigate-outline"
                size={16}
                color={theme.colors.primary}
              />
              <Text style={[styles.infoValue, { color: theme.colors.text }]}>
                {distance}
              </Text>
              <Text
                style={[
                  styles.infoLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Distance
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Loading indicator */}
      {isLoading && (
        <View style={styles.loadingRow}>
          <Text
            style={[styles.loadingText, { color: theme.colors.textSecondary }]}
          >
            Calculating route...
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  modeButtonsRow: {
    flexDirection: "row",
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 4,
  },
  modeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 6,
  },
  modeLabel: {
    fontSize: 13,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    gap: 24,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  infoLabel: {
    fontSize: 12,
  },
  divider: {
    width: 1,
    height: 24,
  },
  loadingRow: {
    paddingVertical: 12,
    alignItems: "center",
  },
  loadingText: {
    fontSize: 13,
  },
});

export default memo(TravelModeSelector);
