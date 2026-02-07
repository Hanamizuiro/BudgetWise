// ThemedButton Component
// Button component with variants, icons, and loading states

import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  PressableProps,
  StyleProp,
  ViewStyle,
} from "react-native";
import { ThemedText } from "./ThemedText";

interface ThemedButtonProps extends Omit<PressableProps, "style"> {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "small" | "medium" | "large";
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ThemedButton({
  children,
  variant = "primary",
  size = "medium",
  loading = false,
  icon,
  leftIcon,
  rightIcon,
  iconPosition = "left",
  fullWidth = false,
  style,
  disabled,
  ...props
}: ThemedButtonProps) {
  const { theme } = useTheme();

  const sizeStyles: Record<string, ViewStyle> = {
    small: {
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.base,
    },
    medium: {
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.lg,
    },
    large: {
      paddingVertical: theme.spacing.base,
      paddingHorizontal: theme.spacing.xl,
    },
  };

  const variantStyles: Record<string, ViewStyle> = {
    primary: {
      backgroundColor: theme.colors.primary,
      ...theme.shadows.md,
    },
    secondary: {
      backgroundColor: theme.colors.backgroundSecondary,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    outline: {
      backgroundColor: theme.colors.transparent,
      borderWidth: 2,
      borderColor: theme.colors.primary,
    },
    ghost: {
      backgroundColor: theme.colors.transparent,
    },
  };

  const textColor =
    variant === "primary"
      ? theme.colors.textInverse
      : variant === "outline" || variant === "ghost"
        ? theme.colors.primary
        : theme.colors.text;

  const renderLeftIcon = () => {
    if (leftIcon) return leftIcon;
    if (icon && iconPosition === "left") {
      return (
        <Ionicons
          name={icon}
          size={20}
          color={textColor}
          style={{ marginRight: theme.spacing.sm }}
        />
      );
    }
    return null;
  };

  const renderRightIcon = () => {
    if (rightIcon) return rightIcon;
    if (icon && iconPosition === "right") {
      return (
        <Ionicons
          name={icon}
          size={20}
          color={textColor}
          style={{ marginLeft: theme.spacing.sm }}
        />
      );
    }
    return null;
  };

  return (
    <SimplePressable
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: theme.borderRadius.md,
          opacity: disabled || loading ? 0.5 : 1,
        },
        sizeStyles[size],
        variantStyles[variant],
        fullWidth && { width: "100%" },
        style,
      ]}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {renderLeftIcon()}
          <ThemedText
            variant="body"
            weight="semiBold"
            style={{ color: textColor }}
          >
            {children}
          </ThemedText>
          {renderRightIcon()}
        </>
      )}
    </SimplePressable>
  );
}

export default ThemedButton;
