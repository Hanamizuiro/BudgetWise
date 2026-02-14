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
  onRecenter?: () => void;
  onCompassPress?: () => void;
}

const stripHtml = (text?: string) => {
  if (!text) return "";
  return text.replace(/<[^>]*>/g, "");
};

const getManeuverIcon = (type?: string, modifier?: string) => {
  let name: keyof typeof Ionicons.glyphMap = "navigate";
  let rotation = 0;

  if (type === "arrive") {
    return { name: "location", rotation: 0 };
  }

  if (modifier) {
    if (modifier.includes("left")) {
      name = "arrow-back";
    } else if (modifier.includes("right")) {
      name = "arrow-forward";
    } else if (modifier.includes("uturn")) {
      name = "refresh";
    } else if (modifier.includes("straight")) {
      name = "arrow-up";
    }
  }

  if (type === "turn") {
    if (modifier === "slight left") {
      name = "arrow-up";
      rotation = -45;
    } else if (modifier === "slight right") {
      name = "arrow-up";
      rotation = 45;
    }
  }

  return { name, rotation };
};

const getNextManeuverIcon = (instruction?: string): keyof typeof Ionicons.glyphMap => {
  if (!instruction) return "arrow-up";
  const str = instruction.toLowerCase();
  if (str.includes("left")) return "arrow-back";
  if (str.includes("right")) return "arrow-forward";
  if (str.includes("u-turn")) return "refresh";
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
  onRecenter,
  onCompassPress,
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
        <View
          style={styles.reroutingBanner}
        >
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
        style={[
          styles.instructionBanner,
          { backgroundColor: theme.semantic.navigation.bannerBackground },
        ]}
        accessible={true}
        accessibilityRole="summary"
      >
        <View style={styles.maneuverContainer}>
          <Ionicons
            name={maneuverIcon.name as any}
            size={48}
            color="#FFFFFF"
            style={{ transform: [{ rotate: `${maneuverIcon.rotation}deg` }] }}
          />
        </View>
        <View style={styles.instructionTextContainer}>
          <Text
            style={styles.instructionMainText}
            numberOfLines={2}
          >
            {stripHtml(currentInstruction)}
          </Text>
        </View>
      </View>

      {/* Next Instruction Badge - Shows upcoming maneuver below the banner */}
      {nextInstruction && (
        <View style={styles.thenBadge}>

          <Ionicons
            name={getNextManeuverIcon(nextInstruction)}
            size={20}
            color="#FFFFFF"
          />
          <Text style={styles.thenLabel} numberOfLines={1}>
            {nextInstructionDistance != null && nextInstructionDistance > 0 && nextInstructionDistance < 1000
              ? `In ${Math.round(nextInstructionDistance)} m`
               : stripHtml(nextInstruction)}
          </Text>
        </View>
      )}

      {/* Controls: Compass and Recenter */}
      <View style={styles.controlsContainer} pointerEvents="box-none">
        {onCompassPress && (
            <SimplePressable
                style={styles.controlButton}
                onPress={onCompassPress}
                {...buttonA11yProps("Compass", "Reset map orientation to North")}
            >
                <Ionicons name={"compass-outline" as any} size={28} color="#000000" />
            </SimplePressable>
        )}
        {onRecenter && (
            <SimplePressable
                style={styles.controlButton}
                onPress={onRecenter}
                {...buttonA11yProps("Recenter", "Center map on your location")}
            >
                <Ionicons name={"locate" as any} size={28} color="#1E88E5" />
            </SimplePressable>
        )}
      </View>

      {/* Bottom Bar - ETA bar like Google Maps */}
      <View style={styles.bottomBar}>
        {/* ETA Info */}
        <View style={styles.etaContainer}>
          <View style={styles.etaHeader}>
            {onMenuPress && (
              <SimplePressable
                style={styles.menuButton}
                onPress={onMenuPress}
                {...buttonA11yProps("Navigation options", "Show more navigation settings")}
              >
                <Ionicons name="menu" size={24} color="#5F6368" />
              </SimplePressable>
            )}
            <Text style={styles.etaTime}>
              {formatTime(estimatedTime)}
            </Text>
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
  // Dark green instruction banner at top - Google Maps style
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
    minHeight: 120, // Ensure enough height for the large text
  },
  maneuverContainer: {
    width: 50,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
  },
  instructionTextContainer: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "center",
  },
  instructionMainText: {
    // Large, prominent text
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  // Floating "Then" small box
  thenBadge: {
    position: "absolute",
    top: 130, // Positioned below the main banner
    left: 20,
    backgroundColor: "#263238", // Dark grey/blue
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  thenLabel: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  // Controls Container (Compass + Recenter)
  controlsContainer: {
    position: "absolute",
    right: 16,
    bottom: 110, // Above the bottom bar
    gap: 12,
    alignItems: "center",
  },
  controlButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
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
    paddingVertical: 16,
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
    gap: 12,
  },
  menuButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F3F4",
    alignItems: "center",
    justifyContent: "center",
  },
  etaTime: {
    color: "#1B7D3D", // Google Maps Green
    fontSize: 24,
    fontWeight: "700",
  },
  etaDetails: {
    color: "#5F6368",
    fontSize: 15,
    fontWeight: "500",
    marginTop: 2,
  },
  endButton: {
    backgroundColor: "#D32F2F", // Red
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    marginLeft: 16,
  },
  endButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.5,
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
