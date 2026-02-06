/**
 * Verified Badge Component
 *
 * Trust indicator showing verified/claimed status of restaurants.
 * Industry Standard: Used by Google Maps, Yelp, Instagram for verified accounts/businesses
 *
 * Features:
 * - Verified owner badge (blue checkmark)
 * - Official/claimed badge (shield icon)
 * - Multiple sizes for different contexts
 * - Accessibility support
 * - Tooltip/info on press
 */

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
import { SimplePressable } from "@/components/ui/ThemedPressable";

export type BadgeType = "verified" | "claimed" | "popular" | "new";
export type BadgeSize = "small" | "medium" | "large";

interface VerifiedBadgeProps {
  /** Type of badge to display */
  type: BadgeType;
  /** Size variant */
  size?: BadgeSize;
  /** Whether to show label text */
  showLabel?: boolean;
  /** Custom style */
  style?: ViewStyle;
  /** Whether to show info modal on press */
  showInfo?: boolean;
}

interface BadgeConfig {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  backgroundColor: string;
  label: string;
  description: string;
}

const BADGE_CONFIGS: Record<BadgeType, BadgeConfig> = {
  verified: {
    icon: "checkmark-circle",
    color: "#FFFFFF",
    backgroundColor: "#1DA1F2", // Twitter blue
    label: "Verified",
    description:
      "This business has been verified by the owner. Information shown is accurate and up-to-date.",
  },
  claimed: {
    icon: "shield-checkmark",
    color: "#FFFFFF",
    backgroundColor: "#4CAF50", // Green
    label: "Claimed",
    description:
      "This business has been claimed by the owner. They manage their own listing and respond to reviews.",
  },
  popular: {
    icon: "flame",
    color: "#FFFFFF",
    backgroundColor: "#FF6B35", // Orange
    label: "Popular",
    description:
      "This spot is trending! It has received lots of positive reviews and visits recently.",
  },
  new: {
    icon: "sparkles",
    color: "#FFFFFF",
    backgroundColor: "#9C27B0", // Purple
    label: "New",
    description: "Recently added to BudgetWise. Be one of the first to review!",
  },
};

const SIZE_CONFIGS: Record<
  BadgeSize,
  { iconSize: number; fontSize: number; padding: number }
> = {
  small: { iconSize: 12, fontSize: 10, padding: 4 },
  medium: { iconSize: 16, fontSize: 12, padding: 6 },
  large: { iconSize: 20, fontSize: 14, padding: 8 },
};

/**
 * Verified Badge Component
 *
 * Displays a trust indicator badge for restaurants.
 *
 * @example
 * ```tsx
 * // Simple verified badge
 * <VerifiedBadge type="verified" />
 *
 * // With label
 * <VerifiedBadge type="claimed" showLabel />
 *
 * // Large size with info
 * <VerifiedBadge type="verified" size="large" showInfo />
 * ```
 */
export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  type,
  size = "small",
  showLabel = false,
  style,
  showInfo = true,
}) => {
  const { theme } = useTheme();
  const [showInfoModal, setShowInfoModal] = useState(false);

  const config = BADGE_CONFIGS[type];
  const sizeConfig = SIZE_CONFIGS[size];

  const handlePress = () => {
    if (showInfo) {
      setShowInfoModal(true);
    }
  };

  const BadgeContent = (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: config.backgroundColor,
          paddingHorizontal: sizeConfig.padding + 2,
          paddingVertical: sizeConfig.padding - 2,
          borderRadius: sizeConfig.iconSize + sizeConfig.padding,
        },
        style,
      ]}
    >
      <Ionicons
        name={config.icon}
        size={sizeConfig.iconSize}
        color={config.color}
      />
      {showLabel && (
        <Text
          style={[
            styles.label,
            {
              color: config.color,
              fontSize: sizeConfig.fontSize,
              marginLeft: 4,
            },
          ]}
        >
          {config.label}
        </Text>
      )}
    </View>
  );

  return (
    <>
      {showInfo ? (
        <SimplePressable
          onPress={handlePress}
          accessibilityRole="button"
          accessibilityLabel={`${config.label} badge. Tap for more info.`}
        >
          {BadgeContent}
        </SimplePressable>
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
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <View style={styles.modalHeader}>
              <View
                style={[
                  styles.modalBadge,
                  { backgroundColor: config.backgroundColor },
                ]}
              >
                <Ionicons name={config.icon} size={24} color={config.color} />
              </View>
              <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                {config.label}
              </Text>
            </View>
            <Text
              style={[
                styles.modalDescription,
                { color: theme.colors.textSecondary },
              ]}
            >
              {config.description}
            </Text>
            <SimplePressable
              style={[
                styles.modalButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={() => setShowInfoModal(false)}
            >
              <Text style={styles.modalButtonText}>Got it</Text>
            </SimplePressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
};

/**
 * Inline verified checkmark (simpler, no background)
 * Used inline with restaurant names
 */
export const VerifiedCheckmark: React.FC<{
  size?: number;
  style?: ViewStyle;
}> = ({ size = 16, style }) => {
  return (
    <View style={[styles.checkmark, style]}>
      <Ionicons name="checkmark-circle" size={size} color="#1DA1F2" />
    </View>
  );
};

/**
 * Badge Stack - for displaying multiple badges
 */
export const BadgeStack: React.FC<{
  badges: BadgeType[];
  size?: BadgeSize;
  style?: ViewStyle;
}> = ({ badges, size = "small", style }) => {
  return (
    <View style={[styles.badgeStack, style]}>
      {badges.map((type) => (
        <VerifiedBadge key={type} type={type} size={size} />
      ))}
    </View>
  );
};

/**
 * Trust Score Display
 * Shows overall trust level of a business
 */
export const TrustScore: React.FC<{
  isVerified?: boolean;
  isClaimed?: boolean;
  totalReviews?: number;
  averageRating?: number;
  style?: ViewStyle;
}> = ({ isVerified, isClaimed, totalReviews = 0, averageRating, style }) => {
  const { theme } = useTheme();

  // Calculate trust level
  let trustLevel: "high" | "medium" | "low" = "low";
  if (isVerified && totalReviews >= 10 && (averageRating || 0) >= 4.0) {
    trustLevel = "high";
  } else if (isClaimed || totalReviews >= 5) {
    trustLevel = "medium";
  }

  const trustColors = {
    high: "#4CAF50",
    medium: "#FFC107",
    low: theme.colors.textSecondary,
  };

  return (
    <View style={[styles.trustScore, style]}>
      <View style={styles.trustBadges}>
        {isVerified && <VerifiedBadge type="verified" size="small" />}
        {isClaimed && !isVerified && (
          <VerifiedBadge type="claimed" size="small" />
        )}
      </View>
      <View style={styles.trustIndicator}>
        <View
          style={[
            styles.trustDot,
            { backgroundColor: trustColors[trustLevel] },
          ]}
        />
        <Text style={[styles.trustText, { color: theme.colors.textSecondary }]}>
          {trustLevel === "high" && "Highly trusted"}
          {trustLevel === "medium" && "Trusted"}
          {trustLevel === "low" && "New listing"}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  label: {
    fontWeight: "600",
  },
  checkmark: {
    marginLeft: 4,
  },
  badgeStack: {
    flexDirection: "row",
    gap: 6,
    flexWrap: "wrap",
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    borderRadius: 16,
    padding: 24,
    width: "100%",
    maxWidth: 320,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    alignItems: "center",
    marginBottom: 16,
  },
  modalBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  modalDescription: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 20,
  },
  modalButton: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
  },
  modalButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },

  // Trust score styles
  trustScore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  trustBadges: {
    flexDirection: "row",
    gap: 6,
  },
  trustIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  trustDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  trustText: {
    fontSize: 12,
    fontWeight: "500",
  },
});

export default VerifiedBadge;

