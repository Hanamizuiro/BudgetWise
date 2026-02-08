import { ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import LottieView from "lottie-react-native";

export interface EmptyStateProps {
  /** Icon name from Ionicons (used as fallback or primary) */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Lottie animation source (if provided, replaces icon) */
  lottieSource?: string | { uri: string } | any;
  /** Main title text */
  title: string;
  /** Description/subtitle text */
  description?: string;
  /** Optional action button */
  action?: {
    label: string;
    onPress: () => void;
    icon?: keyof typeof Ionicons.glyphMap;
  };
  /** Custom icon size */
  iconSize?: number;
  /** Custom icon color (defaults to theme textSecondary) */
  iconColor?: string;
  /** Lottie animation style */
  lottieStyle?: any;
}

/**
 * Reusable EmptyState component for consistent empty state displays
 * Supports both static icons and premium Lottie animations.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = "file-tray-outline",
  lottieSource,
  title,
  description,
  action,
  iconSize = 80,
  iconColor,
  lottieStyle,
}) => {
  const { theme } = useTheme();
  const colors = theme.colors;

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.iconContainer,
          { backgroundColor: colors.surfaceVariant },
        ]}
      >
        {lottieSource ? (
          <LottieView
            source={lottieSource}
            autoPlay
            loop
            style={[styles.lottie, lottieStyle]}
          />
        ) : (
          <Ionicons
            name={icon}
            size={iconSize}
            color={iconColor || colors.textSecondary}
          />
        )}
      </View>

      <ThemedText variant="h4" weight="bold" style={styles.title}>
        {title}
      </ThemedText>

      {description && (
        <ThemedText variant="body" color="secondary" style={styles.description}>
          {description}
        </ThemedText>
      )}

      {action && (
        <SimplePressable
          style={[styles.actionButton, { backgroundColor: colors.primary }]}
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          {action.icon && (
            <Ionicons name={action.icon} size={20} color={colors.textInverse} />
          )}
          <ThemedText
            variant="body"
            weight="semiBold"
            style={{ color: colors.textInverse }}
          >
            {action.label}
          </ThemedText>
        </SimplePressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 300,
  },
  iconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  lottie: {
    width: 140,
    height: 140,
  },
  title: {
    textAlign: "center",
    marginBottom: 8,
  },
  description: {
    textAlign: "center",
    maxWidth: 280,
    marginBottom: 24,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
});

export default EmptyState;
