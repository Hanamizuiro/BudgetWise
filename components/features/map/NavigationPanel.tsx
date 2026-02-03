import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { buttonA11yProps } from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface NavigationPanelProps {
  currentInstruction?: string;
  distanceToNext?: number;
  distanceToDestination?: number;
  estimatedTime?: number;
  onEndNavigation: () => void;
  maneuverType?: string;
  maneuverModifier?: string;
  nextInstruction?: string;
  isRerouting?: boolean;
  destinationName?: string;
}

// Map maneuver types and modifiers to Ionicons
const getManeuverIcon = (
  type?: string,
  modifier?: string
): { name: keyof typeof Ionicons.glyphMap; rotation: number } => {
  // Default is straight/continue
  let iconName: keyof typeof Ionicons.glyphMap = "arrow-up";
  let rotation = 0;

  switch (type) {
    case "turn":
      if (modifier === "left") {
        iconName = "arrow-back";
        rotation = 0;
      } else if (modifier === "right") {
        iconName = "arrow-forward";
        rotation = 0;
      } else if (modifier === "slight left") {
        iconName = "arrow-up";
        rotation = -45;
      } else if (modifier === "slight right") {
        iconName = "arrow-up";
        rotation = 45;
      } else if (modifier === "sharp left") {
        iconName = "return-down-back";
        rotation = 0;
      } else if (modifier === "sharp right") {
        iconName = "return-down-forward";
        rotation = 0;
      } else if (modifier === "uturn") {
        iconName = "return-up-back";
        rotation = 0;
      }
      break;
    case "new name":
    case "continue":
    case "depart":
      iconName = "arrow-up";
      break;
    case "merge":
      iconName = "git-merge";
      break;
    case "on ramp":
    case "off ramp":
      iconName = modifier?.includes("left") ? "arrow-back" : "arrow-forward";
      break;
    case "fork":
      iconName = modifier?.includes("left") ? "arrow-back" : "arrow-forward";
      rotation = modifier?.includes("left") ? -30 : 30;
      break;
    case "end of road":
      iconName = modifier?.includes("left") ? "arrow-back" : "arrow-forward";
      break;
    case "roundabout":
    case "rotary":
      iconName = "sync";
      break;
    case "arrive":
      iconName = "flag";
      break;
    default:
      iconName = "arrow-up";
  }

  return { name: iconName, rotation };
};

// Get next maneuver icon for the "Then" badge
const getNextManeuverIcon = (instruction?: string): keyof typeof Ionicons.glyphMap => {
  if (!instruction) return "arrow-up";
  const lower = instruction.toLowerCase();
  
  if (lower.includes("left")) return "arrow-back";
  if (lower.includes("right")) return "arrow-forward";
  if (lower.includes("u-turn") || lower.includes("uturn")) return "return-up-back";
  if (lower.includes("arrive") || lower.includes("destination")) return "flag";
  
  return "arrow-up";
};

function NavigationPanel({
  currentInstruction,
  distanceToNext = 0,
  distanceToDestination = 0,
  estimatedTime = 0,
  onEndNavigation,
  maneuverType,
  maneuverModifier,
  nextInstruction,
  isRerouting = false,
  destinationName,
}: NavigationPanelProps) {
  const { theme } = useTheme();

  const formatDistance = (meters: number) => {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  };

  const formatTime = (seconds: number) => {
    const mins = Math.round(seconds / 60);
    if (mins < 60) {
      return `${mins} min`;
    }
    const hours = Math.floor(mins / 60);
    const remainingMins = mins % 60;
    if (remainingMins === 0) {
      return `${hours} hr`;
    }
    return `${hours} hr ${remainingMins} min`;
  };

  // Calculate estimated arrival time
  const arrivalTime = useMemo(() => {
    const now = new Date();
    const arrival = new Date(now.getTime() + estimatedTime * 1000);
    return arrival.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [estimatedTime]);

  const maneuverIcon = getManeuverIcon(maneuverType, maneuverModifier);

  // Show rerouting state
  if (isRerouting) {
    return (
      <View style={styles.wrapper}>
        <View style={[styles.reroutingBanner, { backgroundColor: "#FF9800" }]}>
          <Ionicons name="sync" size={24} color="#FFFFFF" style={styles.reroutingIcon} />
          <Text style={styles.reroutingText}>Rerouting...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrapper} accessible={true} accessibilityRole="summary">
      {/* Top Green Banner - Main Instruction */}
      <View 
        style={styles.mainBanner}
        accessible={true}
        accessibilityLabel={`${currentInstruction || "Head to route"}. ${formatDistance(distanceToNext)} until next turn. ${formatTime(estimatedTime)} to destination.`}
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
      >
        {/* Left: Maneuver Icon */}
        <View style={styles.iconContainer}>
          <Ionicons
            name={maneuverIcon.name}
            size={32}
            color="#FFFFFF"
            style={{ transform: [{ rotate: `${maneuverIcon.rotation}deg` }] }}
          />
        </View>

        {/* Center: Instruction Text */}
        <View style={styles.instructionContainer}>
          <Text style={styles.instructionText} numberOfLines={2}>
            {currentInstruction || "Head to route"}
          </Text>
        </View>

        {/* Right: Close Button */}
        <TouchableOpacity
          style={styles.closeButton}
          onPress={onEndNavigation}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          {...buttonA11yProps("End navigation", "Stops the current navigation session")}
        >
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* "Then" Badge - Next Maneuver Preview (only if there's a next instruction) */}
      {nextInstruction && (
        <View style={styles.thenBadge}>
          <Text style={styles.thenText}>Then</Text>
          <Ionicons
            name={getNextManeuverIcon(nextInstruction)}
            size={16}
            color="#FFFFFF"
          />
        </View>
      )}

      {/* Bottom Bar - Time, Distance, Arrival */}
      <View style={[styles.bottomBar, { backgroundColor: theme.colors.surface }]}>
        {/* Time */}
        <View style={styles.bottomSection}>
          <Text style={[styles.timeText, { color: "#1B5E20" }]}>
            {formatTime(estimatedTime)}
          </Text>
          <Text style={[styles.detailLabel, { color: theme.colors.textSecondary }]}>
            {formatDistance(distanceToDestination)} • {arrivalTime}
          </Text>
        </View>

        {/* Destination Name */}
        {destinationName && (
          <View style={styles.destinationSection}>
            <Ionicons name="location" size={16} color={theme.colors.primary} />
            <Text 
              style={[styles.destinationText, { color: theme.colors.text }]}
              numberOfLines={1}
            >
              {destinationName}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default React.memo(NavigationPanel);

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  // Main green banner
  mainBanner: {
    backgroundColor: "#1B5E20", // Dark green like Google Maps
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 50, // Safe area for status bar
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  iconContainer: {
    width: 56,
    height: 56,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  instructionContainer: {
    flex: 1,
    justifyContent: "center",
  },
  instructionText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "600",
    lineHeight: 26,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  // "Then" badge
  thenBadge: {
    position: "absolute",
    top: 120, // Below main banner
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2E7D32", // Slightly lighter green
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  thenText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  // Bottom bar
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 16,
    paddingBottom: 24, // Safe area for bottom
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 8,
  },
  bottomSection: {
    flex: 1,
  },
  timeText: {
    fontSize: 24,
    fontWeight: "700",
  },
  detailLabel: {
    fontSize: 14,
    marginTop: 2,
  },
  destinationSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: "40%",
  },
  destinationText: {
    fontSize: 14,
    fontWeight: "500",
  },
  // Rerouting state
  reroutingBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 16,
  },
  reroutingIcon: {
    marginRight: 12,
  },
  reroutingText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "600",
  },
});
