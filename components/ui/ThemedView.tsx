/**
 * ThemedView Component
 * A View wrapper that automatically applies theme-aware background colors
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { StyleProp, View, ViewStyle } from "react-native";

interface ThemedViewProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: "default" | "surface" | "secondary" | "tertiary" | "transparent";
}

export function ThemedView({
  children,
  style,
  variant = "default",
}: ThemedViewProps) {
  const { theme } = useTheme();

  const variantStyles: Record<string, ViewStyle> = {
    default: { backgroundColor: theme.colors.background },
    surface: { backgroundColor: theme.colors.surface },
    secondary: { backgroundColor: theme.colors.backgroundSecondary },
    tertiary: { backgroundColor: theme.colors.backgroundTertiary },
    transparent: { backgroundColor: "transparent" },
  };

  return <View style={[variantStyles[variant], style]}>{children}</View>;
}

export default ThemedView;
