import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { buttonA11yProps } from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

interface NavigationPanelProps {
  currentInstruction?: string;
  distanceToNext?: number;
  distanceToDestination?: number;
  estimatedTime?: number;
  onEndNavigation: () => void;
  onMenuPress?: () => void;
  maneuverType?: string;
  maneuverModifier?: string;
  nextInstruction?: string;
  nextInstructionDistance?: number;
  isRerouting?: boolean;
  destinationName?: string;
}

// Map maneuver types and modifiers to Ionicons
const getManeuverIcon = (
  type?: string,
  modifier?: string,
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
const getNextManeuverIcon = (
  instruction?: string,
): keyof typeof Ionicons.glyphMap => {
  if (!instruction) return "arrow-up";
  const lower = instruction.toLowerCase();

  if (lower.includes("left")) return "arrow-back";
  if (lower.includes("right")) return "arrow-forward";
  if (lower.includes("u-turn") || lower.includes("uturn"))
    return "return-up-back";
  if (lower.includes("arrive") || lower.includes("destination")) return "flag";

  return "arrow-up";
};

function NavigationPanel({
  currentInstruction,
  distanceToNext = 0,
  distanceToDestination = 0,
  estimatedTime = 0,
  onEndNavigation,
  onMenuPress,
  maneuverType,
  maneuverModifier,
  nextInstruction,
  nextInstructionDistance,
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
        <View style={styles.reroutingBanner}>
          <Ionicons
            name="sync"
            size={22}
            color="#FFFFFF"
            style={styles.reroutingIcon}
          />
          <Text style={styles.reroutingText}>Rerouting...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrapper} accessible={true} accessibilityRole="summary">
      {/* Top Header - ETA bar like Google Maps */}
      <View style={styles.topBar}>
        {/* Close Button */}
        <SimplePressable
          style={styles.closeButton}
          onPress={onEndNavigation}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          {...buttonA11yProps(
            "End navigation",
            "Stops the current navigation session",
          )}
        >
          <Ionicons name="close" size={24} color="#424242" />
        </SimplePressable>

        {/* ETA Info */}
        <View style={styles.etaContainer}>
          <View style={styles.etaHeader}>
            <Ionicons name="compass" size={18} color="#1B7D3D" />
            <Text style={styles.etaTime}>{formatTime(estimatedTime)}</Text>
            <Ionicons name="navigate" size={18} color="#1B7D3D" />
          </View>
          <Text style={styles.etaDetails}>
            {formatDistance(distanceToDestination)} • {arrivalTime}
          </Text>
        </View>

        {/* Menu Button */}
        <SimplePressable
          style={styles.menuButton}
          onPress={onMenuPress}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          {...buttonA11yProps(
            "Navigation options",
            "Open menu for navigation settings and options",
          )}
        >
          <Ionicons name="ellipsis-horizontal" size={24} color="#424242" />
        </SimplePressable>
      </View>

      {/* Next Instruction Badge - Shows upcoming maneuver */}
      {nextInstruction && (
        <View style={styles.thenBadge}>
          <Ionicons
            name={getNextManeuverIcon(nextInstruction)}
            size={18}
            color="#FFFFFF"
          />
          <Text style={styles.thenLabel} numberOfLines={1}>
            {nextInstructionDistance != null && nextInstructionDistance > 0
              ? `In ${nextInstructionDistance < 1000 ? `${Math.round(nextInstructionDistance)}m` : `${(nextInstructionDistance / 1000).toFixed(1)}km`}`
              : `Next: ${nextInstruction}`}
          </Text>
        </View>
      )}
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
  // Top bar - white background like Google Maps
  topBar: {
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  // Close button - circular
  closeButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F5F5",
    borderRadius: 22,
  },
  // Menu button - circular (right side)
  menuButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F5F5",
    borderRadius: 22,
  },
  etaContainer: {
    flex: 1,
    alignItems: "center",
  },
  etaHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  etaTime: {
    color: "#1B7D3D",
    fontSize: 24,
    fontWeight: "700",
  },
  etaDetails: {
    color: "#5F6368",
    fontSize: 13,
    fontWeight: "500",
    marginTop: 2,
  },
  // Then badge for next maneuver
  thenBadge: {
    position: "absolute",
    top: 120,
    left: 16,
    backgroundColor: "#5D7363",
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  thenLabel: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  // Rerouting state
  reroutingBanner: {
    backgroundColor: "#F57C00",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  reroutingIcon: {
    marginRight: 10,
  },
  reroutingText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "600",
  },
});
