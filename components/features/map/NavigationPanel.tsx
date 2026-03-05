import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { buttonA11yProps } from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  compassBearing?: number;
  followMode?: "follow" | "free";
  snapConfidenceLabel?: string;
  rerouteThresholdMeters?: number;
  routeModeLabel?: string;
}

const stripHtml = (text?: string) => {
  if (!text) return "";
  return text.replace(/<[^>]*>/g, "");
};

const getManeuverIcon = (
  type?: string,
  modifier?: string,
): { name: keyof typeof Ionicons.glyphMap; rotation: number } => {
  let name: keyof typeof Ionicons.glyphMap = "navigate";
  let rotation = 0;

  if (type === "arrive") {
    return { name: "location", rotation: 0 };
  }

  if (modifier) {
    const normalized = modifier.toLowerCase();
    if (normalized.includes("uturn")) {
      rotation = 180;
    } else if (normalized.includes("sharp left")) {
      rotation = -120;
    } else if (normalized.includes("sharp right")) {
      rotation = 120;
    } else if (normalized.includes("slight left")) {
      rotation = -45;
    } else if (normalized.includes("slight right")) {
      rotation = 45;
    } else if (normalized.includes("left")) {
      rotation = -90;
    } else if (normalized.includes("right")) {
      rotation = 90;
    } else if (normalized.includes("straight")) {
      rotation = 0;
    }
  }

  if (type === "roundabout") {
    name = "refresh";
    rotation = modifier?.toLowerCase().includes("left") ? -90 : 90;
  }

  return { name, rotation };
};

const getNextManeuverIcon = (
  instruction?: string,
): keyof typeof Ionicons.glyphMap => {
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
  compassBearing = 0,
  followMode = "follow",
  snapConfidenceLabel,
  rerouteThresholdMeters,
  routeModeLabel,
}: NavigationPanelProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const bannerColor =
    theme?.semantic?.navigation?.bannerBackground || "#0F6A3A";
  const palette = {
    surface: theme.colors.surface,
    border: theme.colors.border,
    text: theme.colors.text,
    textSecondary: theme.colors.textSecondary,
    primary: theme.colors.primary,
    shadow: theme.colors.shadow || "#000",
    subtle: theme.isDark ? theme.colors.surfaceVariant : "#F1F3F4",
    successSoft: theme.isDark ? theme.colors.success + "26" : "#E8F5E9",
    warningSoft: theme.isDark ? theme.colors.warning + "26" : "#FFF3E0",
  };

  const formatDistance = (meters: number) => {
    const kilometers = Math.max(meters, 0) / 1000;
    return `${kilometers < 1 ? kilometers.toFixed(2) : kilometers.toFixed(1)} km`;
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
      hour12: true,
    });
  }, [estimatedTime]);

  const maneuverIcon = getManeuverIcon(maneuverType, maneuverModifier);
  const cleanedCurrentInstruction = stripHtml(currentInstruction) || "Continue";
  const cleanedNextInstruction = stripHtml(nextInstruction);
  const hasMenuButton = Boolean(onMenuPress);
  const hasDestination = Boolean(destinationName);
  const hasCompassControl = Boolean(onCompassPress);
  const hasRecenterControl = Boolean(onRecenter);
  const compassRotation = `${-compassBearing}deg`;

  // Show rerouting state
  if (isRerouting) {
    return (
      <View style={styles.wrapper} pointerEvents="box-none">
        <View
          style={[
            styles.reroutingBanner,
            {
              backgroundColor: theme.colors.warning,
              marginTop: Math.max(40, insets.top + 8),
              shadowColor: palette.shadow,
              shadowOpacity: theme.isDark ? 0.24 : 0.16,
            },
          ]}
        >
          <Ionicons
            name="sync"
            size={22}
            color="#FFFFFF"
            style={styles.reroutingIcon}
          />
          <Text style={[styles.reroutingText, { color: "#FFFFFF" }]}>
            {rerouteThresholdMeters
              ? `Rerouting... (>${Math.round(rerouteThresholdMeters)}m off route)`
              : "Rerouting..."}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View
        style={[
          styles.instructionBanner,
          {
            backgroundColor: bannerColor,
            paddingTop: Math.max(46, insets.top + 8),
          },
        ]}
        accessible={true}
        accessibilityRole="summary"
      >
        <View style={styles.instructionTopRow}>
          <View style={styles.maneuverContainer}>
            <Ionicons
              name={maneuverIcon.name}
              size={40}
              color="#FFFFFF"
              style={{ transform: [{ rotate: `${maneuverIcon.rotation}deg` }] }}
            />
          </View>

          <View style={styles.instructionTextContainer}>
            <Text
              style={[styles.instructionMainText, { color: "#FFFFFF" }]}
              numberOfLines={2}
            >
              {cleanedCurrentInstruction}
            </Text>
            <Text
              style={[styles.instructionSubText, { color: "#FFFFFF" }]}
              numberOfLines={1}
            >
              {distanceToNext > 0
                ? `In ${formatDistance(distanceToNext)}`
                : "Keep moving"}
            </Text>
          </View>
        </View>
      </View>

      {cleanedNextInstruction ? (
        <View
          style={[
            styles.thenBadge,
            {
              top: Math.max(142, insets.top + 104),
              backgroundColor: palette.surface,
              borderColor: palette.border,
              shadowColor: palette.shadow,
              shadowOpacity: theme.isDark ? 0.24 : 0.16,
            },
          ]}
        >
          <Ionicons
            name={getNextManeuverIcon(cleanedNextInstruction)}
            size={16}
            color={palette.text}
          />
          <Text
            style={[styles.thenLabel, { color: palette.text }]}
            numberOfLines={1}
          >
            {nextInstructionDistance != null && nextInstructionDistance > 0
              ? `Then in ${formatDistance(nextInstructionDistance)}`
              : "Then"}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.controlsContainer,
          { bottom: 150 + Math.max(insets.bottom, 0) },
        ]}
        pointerEvents="box-none"
      >
        {hasCompassControl ? (
          <SimplePressable
            style={[
              styles.controlButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                shadowColor: palette.shadow,
                shadowOpacity: theme.isDark ? 0.28 : 0.2,
              },
            ]}
            onPress={onCompassPress}
            {...buttonA11yProps(
              "Compass",
              "Align map with your travel direction",
            )}
          >
            <Ionicons
              name="compass-outline"
              size={24}
              color={palette.text}
              style={{ transform: [{ rotate: compassRotation }] }}
            />
          </SimplePressable>
        ) : null}
        {hasRecenterControl ? (
          <SimplePressable
            style={[
              styles.controlButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                shadowColor: palette.shadow,
                shadowOpacity: theme.isDark ? 0.28 : 0.2,
              },
            ]}
            onPress={onRecenter}
            {...buttonA11yProps("Recenter", "Center map on your location")}
          >
            <Ionicons name="locate" size={24} color={palette.primary} />
          </SimplePressable>
        ) : null}
      </View>

      <View
        style={[
          styles.bottomBar,
          {
            bottom: 24 + Math.max(insets.bottom, 0),
            backgroundColor: palette.surface,
            borderColor: palette.border,
            shadowColor: palette.shadow,
            shadowOpacity: theme.isDark ? 0.24 : 0.12,
          },
        ]}
      >
        <View style={styles.etaContainer}>
          <View style={styles.etaTopRow}>
            {hasMenuButton ? (
              <SimplePressable
                style={[styles.menuButton, { backgroundColor: palette.subtle }]}
                onPress={onMenuPress}
                {...buttonA11yProps(
                  "Navigation options",
                  "Show more navigation settings",
                )}
              >
                <Ionicons name="menu" size={24} color={palette.textSecondary} />
              </SimplePressable>
            ) : null}
            <Text style={[styles.etaTime, { color: theme.colors.success }]}>
              {formatTime(estimatedTime)}
            </Text>
          </View>
          <Text style={[styles.etaDetails, { color: palette.textSecondary }]}>
            {formatDistance(distanceToDestination)} • {arrivalTime}
          </Text>
          <View style={styles.metaRow}>
            <View
              style={[
                styles.followBadge,
                followMode === "follow"
                  ? styles.followBadgeOn
                  : styles.followBadgeOff,
                {
                  backgroundColor:
                    followMode === "follow"
                      ? palette.successSoft
                      : palette.warningSoft,
                },
              ]}
            >
              <Text style={[styles.followBadgeText, { color: palette.text }]}>
                {followMode === "follow" ? "Following" : "Free browse"}
              </Text>
            </View>
            {routeModeLabel ? (
              <View
                style={[
                  styles.routeModeBadge,
                  { backgroundColor: palette.subtle },
                ]}
              >
                <Text
                  style={[
                    styles.routeModeBadgeText,
                    { color: palette.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {routeModeLabel}
                </Text>
              </View>
            ) : null}
            {snapConfidenceLabel ? (
              <Text
                style={[
                  styles.snapConfidenceText,
                  { color: palette.textSecondary },
                ]}
                numberOfLines={1}
              >
                {snapConfidenceLabel}
              </Text>
            ) : null}
          </View>
          {hasDestination ? (
            <Text
              style={[styles.destinationText, { color: palette.textSecondary }]}
              numberOfLines={1}
            >
              to {destinationName}
            </Text>
          ) : null}
        </View>

        <SimplePressable
          style={[styles.endButton, { backgroundColor: theme.colors.error }]}
          onPress={onEndNavigation}
          {...buttonA11yProps("End navigation", "Stops navigation session")}
        >
          <Text style={[styles.endButtonText, { color: "#FFFFFF" }]}>EXIT</Text>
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
  instructionBanner: {
    paddingTop: 46,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 8,
    minHeight: 132,
  },
  instructionTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  maneuverContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  instructionTextContainer: {
    flex: 1,
    marginLeft: 14,
    justifyContent: "center",
  },
  instructionMainText: {
    color: "transparent",
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  instructionSubText: {
    marginTop: 4,
    color: "transparent",
    fontSize: 16,
    fontWeight: "700",
  },
  thenBadge: {
    position: "absolute",
    top: 142,
    left: 16,
    backgroundColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 6,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 4,
  },
  thenLabel: {
    color: "transparent",
    fontSize: 14,
    fontWeight: "700",
  },
  controlsContainer: {
    position: "absolute",
    right: 16,
    bottom: 150,
    gap: 12,
    alignItems: "center",
  },
  controlButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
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
    paddingHorizontal: 16,
    borderRadius: 22,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 10,
  },
  etaContainer: {
    flex: 1,
  },
  etaTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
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
    color: "#137333",
    fontSize: 22,
    fontWeight: "800",
  },
  etaDetails: {
    color: "#5F6368",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 2,
  },
  metaRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  followBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  followBadgeOn: {
    backgroundColor: "#E8F5E9",
  },
  followBadgeOff: {
    backgroundColor: "#FFF3E0",
  },
  followBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#202124",
  },
  routeModeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    maxWidth: 172,
  },
  routeModeBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  snapConfidenceText: {
    fontSize: 11,
    color: "#5F6368",
    fontWeight: "600",
    flexShrink: 1,
  },
  destinationText: {
    marginTop: 2,
    color: "#80868B",
    fontSize: 12,
    fontWeight: "600",
  },
  endButton: {
    backgroundColor: "#D93025",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
    minWidth: 112,
    alignItems: "center",
    marginLeft: 14,
  },
  endButtonText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  reroutingBanner: {
    marginTop: 40,
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: "#F57C00",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 5,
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
