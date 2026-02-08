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

// Helper to strip HTML tags from instructions
const stripHtml = (html: string = "") => {
  return html.replace(/<[^>]*>?/gm, "");
};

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
      } else if (modifier === "right") {
        iconName = "arrow-forward";
      } else if (modifier === "slight left") {
        iconName = "arrow-up";
        rotation = -45;
      } else if (modifier === "slight right") {
        iconName = "arrow-up";
        rotation = 45;
      } else if (modifier === "sharp left") {
        iconName = "return-down-back";
      } else if (modifier === "sharp right") {
        iconName = "return-down-forward";
      } else if (modifier === "uturn") {
        iconName = "return-up-back";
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
    <View style={styles.wrapper} pointerEvents="box-none">
      {/* Top Banner - Instructions like Google Maps */}
      <View
        style={[styles.instructionBanner, { backgroundColor: "#1B7D3D" }]}
        accessible={true}
        accessibilityRole="summary"
      >
        <View style={styles.maneuverContainer}>
          <Ionicons
            name={maneuverIcon.name}
            size={42}
            color="#FFFFFF"
            style={{ transform: [{ rotate: `${maneuverIcon.rotation}deg` }] }}
          />
        </View>
        <View style={styles.instructionTextContainer}>
          <Text style={styles.distanceToNextText}>
            {formatDistance(distanceToNext)}
          </Text>
          <Text style={styles.instructionMainText} numberOfLines={2}>
            {stripHtml(currentInstruction)}
          </Text>
        </View>

        {/* Action button in banner (optional, matching Google Maps) */}
        <SimplePressable
          style={styles.bannerActionButton}
          onPress={onMenuPress}
          {...buttonA11yProps("Navigation options", "Open navigation settings")}
        >
          <Ionicons name="settings-outline" size={24} color="#FFFFFF" />
        </SimplePressable>
      </View>

      {/* Next Instruction Badge - Shows upcoming maneuver below the banner */}
      {nextInstruction && (
        <View style={styles.thenBadge}>
          <Text style={styles.thenLabelPrefix}>Then</Text>
          <Ionicons
            name={getNextManeuverIcon(nextInstruction)}
            size={16}
            color="#FFFFFF"
          />
          <Text style={styles.thenLabel} numberOfLines={1}>
            {nextInstructionDistance != null && nextInstructionDistance > 0
              ? `In ${formatDistance(nextInstructionDistance)}`
              : stripHtml(nextInstruction)}
          </Text>
        </View>
      )}

      {/* Bottom Bar - ETA bar like Google Maps */}
      <View style={styles.bottomBar}>
        {/* ETA Info */}
        <View style={styles.etaContainer}>
          <View style={styles.etaHeader}>
            <Text style={styles.etaTime}>{formatTime(estimatedTime)}</Text>
          </View>
          <Text style={styles.etaDetails}>
            {formatDistance(distanceToDestination)} • {arrivalTime}
          </Text>
        </View>

        {/* Exit Button */}
        <SimplePressable
          style={styles.endButton}
          onPress={onEndNavigation}
          {...buttonA11yProps("End navigation", "Stops navigation session")}
        >
          <Text style={styles.endButtonText}>EXIT</Text>
        </SimplePressable>
      </View>
    </View>
  );
}

export default React.memo(NavigationPanel);

const styles = StyleSheet.create({
  wrapper: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  // Dark green instruction banner at top
  instructionBanner: {
    paddingTop: 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  maneuverContainer: {
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
  },
  instructionTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  distanceToNextText: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 28,
    fontWeight: "800",
    lineHeight: 32,
  },
  instructionMainText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "600",
    marginTop: 2,
  },
  bannerActionButton: {
    padding: 10,
  },
  // Floating "Then" badge
  thenBadge: {
    position: "absolute",
    top: 154,
    left: 20,
    backgroundColor: "#344955",
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  thenLabelPrefix: {
    color: "rgba(255, 255, 255, 0.7)",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  thenLabel: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  // Bottom ETA bar - white background
  bottomBar: {
    position: "absolute",
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 10,
  },
  etaContainer: {
    flex: 1,
  },
  etaHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  etaTime: {
    color: "#1B7D3D",
    fontSize: 22,
    fontWeight: "700",
  },
  etaDetails: {
    color: "#5F6368",
    fontSize: 14,
    fontWeight: "500",
    marginTop: 2,
  },
  endButton: {
    backgroundColor: "#F44336",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginLeft: 16,
  },
  endButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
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
