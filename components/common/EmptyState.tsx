import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens, TextScale } from "@/constants/designTokens";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View } from "react-native";
import { ThemedText } from "@/components/ui/ThemedText";

type StateVariant = "empty" | "error" | "offline";
type ActionVariant = "primary" | "ghost" | "danger";

export interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description?: string;
  variant?: StateVariant;
  action?: {
    label: string;
    onPress: () => void;
    icon?: keyof typeof Ionicons.glyphMap;
    variant?: ActionVariant;
  };
  secondaryAction?: {
    label: string;
    onPress: () => void;
    icon?: keyof typeof Ionicons.glyphMap;
    variant?: ActionVariant;
  };
  iconSize?: number;
  iconColor?: string;
  compact?: boolean;
}

const variantIconMap: Record<StateVariant, keyof typeof Ionicons.glyphMap> = {
  empty: "file-tray-outline",
  error: "alert-circle-outline",
  offline: "cloud-offline-outline",
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  variant = "empty",
  action,
  secondaryAction,
  iconSize = 34,
  iconColor,
  compact = false,
}) => {
  const { theme } = useTheme();

  const selectedIcon = icon ?? variantIconMap[variant];
  const illustrationPrimary =
    variant === "error"
      ? theme.colors.error
      : variant === "offline"
        ? theme.colors.warning
        : theme.colors.primary;
  const illustrationSurface =
    variant === "error"
      ? theme.colors.errorBackground
      : variant === "offline"
        ? theme.colors.warningBackground
        : theme.colors.surfaceVariant;

  const getActionStyle = (actionVariant: ActionVariant = "primary") => {
    if (actionVariant === "danger") {
      return {
        backgroundColor: theme.colors.error,
        borderColor: theme.colors.error,
        textColor: theme.colors.textInverse,
      };
    }

    if (actionVariant === "ghost") {
      return {
        backgroundColor: "transparent",
        borderColor: theme.colors.border,
        textColor: theme.colors.text,
      };
    }

    return {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
      textColor: theme.colors.textInverse,
    };
  };

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      <View style={styles.illustrationWrap}>
        <LinearGradient
          colors={[`${illustrationPrimary}22`, `${illustrationPrimary}08`]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.illustrationOuter,
            {
              borderColor: `${illustrationPrimary}33`,
            },
          ]}
        >
          <View
            style={[
              styles.illustrationInner,
              { backgroundColor: illustrationSurface },
            ]}
          >
            <Ionicons
              name={selectedIcon}
              size={iconSize}
              color={iconColor || illustrationPrimary}
            />
          </View>
        </LinearGradient>
      </View>

      <ThemedText
        variant="h4"
        weight="bold"
        style={[styles.title, TextScale.h4, { color: theme.colors.text }]}
      >
        {title}
      </ThemedText>

      {description ? (
        <ThemedText
          variant="body"
          color="secondary"
          style={[styles.description, { color: theme.colors.textSecondary }]}
        >
          {description}
        </ThemedText>
      ) : null}

      <View style={styles.actionsWrap}>
        {action ? (
          <StateActionButton action={action} getActionStyle={getActionStyle} />
        ) : null}
        {secondaryAction ? (
          <StateActionButton
            action={secondaryAction}
            getActionStyle={getActionStyle}
          />
        ) : null}
      </View>
    </View>
  );
};

type ActionButtonProps = {
  action: NonNullable<EmptyStateProps["action"]>;
  getActionStyle: (variant?: ActionVariant) => {
    backgroundColor: string;
    borderColor: string;
    textColor: string;
  };
};

function StateActionButton({ action, getActionStyle }: ActionButtonProps) {
  const colors = getActionStyle(action.variant);
  return (
    <SimplePressable
      style={[
        styles.actionButton,
        {
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
        },
      ]}
      onPress={action.onPress}
      accessibilityRole="button"
      accessibilityLabel={action.label}
    >
      {action.icon ? (
        <Ionicons name={action.icon} size={18} color={colors.textColor} />
      ) : null}
      <ThemedText
        variant="body"
        weight="semiBold"
        style={{ color: colors.textColor }}
      >
        {action.label}
      </ThemedText>
    </SimplePressable>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: DesignTokens.spacing.xl,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 260,
  },
  compactContainer: {
    minHeight: 190,
    paddingVertical: DesignTokens.spacing.lg,
  },
  illustrationWrap: {
    marginBottom: DesignTokens.spacing.lg,
  },
  illustrationOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  illustrationInner: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    textAlign: "center",
    marginBottom: DesignTokens.spacing.sm,
  },
  description: {
    textAlign: "center",
    maxWidth: 300,
    marginBottom: DesignTokens.spacing.base,
  },
  actionsWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: DesignTokens.spacing.sm,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: DesignTokens.spacing.xs,
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.sm + 2,
    borderRadius: DesignTokens.radius.md,
    borderWidth: 1,
    minHeight: 44,
  },
});

export default EmptyState;
