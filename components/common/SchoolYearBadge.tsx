/**
 * School Year Verification Badge Component
 *
 * Displays a badge showing the current academic year verification status.
 * Builds user trust by indicating that menu prices are valid for the current school year.
 *
 * Features:
 * - Multiple sizes for different contexts (inline, header, etc.)
 * - Configurable appearance (compact, full)
 * - Info tooltip explaining the verification
 * - Accessibility support
 */

import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SCHOOL_YEAR } from "@/constants/config";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
    ViewStyle,
} from "react-native";

export type SchoolYearBadgeSize = "small" | "medium" | "large";
export type SchoolYearBadgeVariant = "compact" | "full" | "icon-only";

interface SchoolYearBadgeProps {
  /** Size variant */
  size?: SchoolYearBadgeSize;
  /** Display variant */
  variant?: SchoolYearBadgeVariant;
  /** Custom style */
  style?: ViewStyle;
  /** Whether to show info modal on press */
  showInfo?: boolean;
}

const SIZE_CONFIGS: Record<
  SchoolYearBadgeSize,
  { iconSize: number; fontSize: number; padding: number }
> = {
  small: { iconSize: 11, fontSize: 9, padding: 3 },
  medium: { iconSize: 14, fontSize: 11, padding: 6 },
  large: { iconSize: 18, fontSize: 13, padding: 8 },
};

/**
 * School Year Verification Badge
 *
 * Displays a verification badge showing prices are confirmed for the current academic year.
 *
 * @example
 * ```tsx
 * // Compact badge for headers
 * <SchoolYearBadge variant="compact" size="small" />
 *
 * // Full badge with year display
 * <SchoolYearBadge variant="full" size="medium" showInfo />
 *
 * // Icon only for tight spaces
 * <SchoolYearBadge variant="icon-only" size="small" />
 * ```
 */
export const SchoolYearBadge: React.FC<SchoolYearBadgeProps> = ({
  size = "small",
  variant = "compact",
  style,
  showInfo = true,
}) => {
  const { theme, isDark } = useTheme();
  const [showInfoModal, setShowInfoModal] = useState(false);

  const sizeConfig = SIZE_CONFIGS[size];

  // Badge colors - using a distinct verification green
  const badgeColor = isDark ? theme.colors.success : "#2E7D32"; // Darker green for trust
  const badgeBgColor = isDark ? theme.colors.surface : "#E8F5E9"; // Light green background

  const handlePress = () => {
    if (showInfo) {
      setShowInfoModal(true);
    }
  };

  const getDisplayText = () => {
    switch (variant) {
      case "compact":
        return SCHOOL_YEAR.SHORT_TEXT;
      case "full":
        return SCHOOL_YEAR.DISPLAY_TEXT;
      case "icon-only":
        return null;
    }
  };

  const displayText = getDisplayText();

  const BadgeContent = (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: badgeBgColor,
          paddingHorizontal: sizeConfig.padding + 4,
          paddingVertical: sizeConfig.padding,
          borderRadius: sizeConfig.iconSize + sizeConfig.padding,
          borderWidth: 1,
          borderColor: badgeColor + "40",
        },
        style,
      ]}
    >
      <Ionicons
        name="calendar"
        size={sizeConfig.iconSize}
        color={badgeColor}
      />
      {displayText && (
        <Text
          style={[
            styles.label,
            {
              color: badgeColor,
              fontSize: sizeConfig.fontSize,
              marginLeft: 4,
            },
          ]}
        >
          {displayText}
        </Text>
      )}
    </View>
  );

  return (
    <>
      {showInfo ? (
        <Pressable
          onPress={handlePress}
          accessible
          accessibilityLabel={`Prices verified for School Year ${SCHOOL_YEAR.CURRENT}`}
          accessibilityHint="Tap for more information about price verification"
          accessibilityRole="button"
        >
          {BadgeContent}
        </Pressable>
      ) : (
        BadgeContent
      )}

      {/* Info Modal */}
      <Modal
        visible={showInfoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInfoModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowInfoModal(false)}
        >
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: theme.colors.surface,
                ...theme.shadows.lg,
              },
            ]}
          >
            {/* Header */}
            <View style={styles.modalHeader}>
              <View
                style={[
                  styles.modalIconContainer,
                  { backgroundColor: badgeBgColor },
                ]}
              >
                <Ionicons
                  name="calendar"
                  size={32}
                  color={badgeColor}
                />
              </View>
              <SimplePressable
                onPress={() => setShowInfoModal(false)}
                style={styles.closeButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name="close"
                  size={24}
                  color={theme.colors.textSecondary}
                />
              </SimplePressable>
            </View>

            {/* Content */}
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              {SCHOOL_YEAR.DISPLAY_TEXT}
            </Text>
            <Text
              style={[
                styles.modalDescription,
                { color: theme.colors.textSecondary },
              ]}
            >
              Menu prices displayed have been verified for the current academic
              year ({SCHOOL_YEAR.CURRENT}). Prices are typically updated at the
              start of each school year.
            </Text>

            {/* Info points */}
            <View style={styles.infoPoints}>
              <View style={styles.infoPoint}>
                <Ionicons
                  name="calendar-outline"
                  size={18}
                  color={theme.colors.primary}
                />
                <Text
                  style={[styles.infoPointText, { color: theme.colors.text }]}
                >
                  Prices valid until end of {SCHOOL_YEAR.CURRENT.split("-")[1]}
                </Text>
              </View>
              <View style={styles.infoPoint}>
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={theme.colors.primary}
                />
                <Text
                  style={[styles.infoPointText, { color: theme.colors.text }]}
                >
                  Verified by campus food service office
                </Text>
              </View>
              <View style={styles.infoPoint}>
                <Ionicons
                  name="flag-outline"
                  size={18}
                  color={theme.colors.primary}
                />
                <Text
                  style={[styles.infoPointText, { color: theme.colors.text }]}
                >
                  Report outdated prices anytime
                </Text>
              </View>
            </View>

            {/* Close button */}
            <SimplePressable
              style={[
                styles.modalButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={() => setShowInfoModal(false)}
            >
              <Text
                style={[
                  styles.modalButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Got it
              </Text>
            </SimplePressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
  },
  label: {
    fontWeight: "500",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalContent: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 20,
    padding: 24,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  modalIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  closeButton: {
    padding: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  modalDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  infoPoints: {
    gap: 12,
    marginBottom: 24,
  },
  infoPoint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoPointText: {
    fontSize: 13,
    flex: 1,
  },
  modalButton: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  modalButtonText: {
    color: "transparent",
    fontSize: 15,
    fontWeight: "600",
  },
});

export default SchoolYearBadge;
