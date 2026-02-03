/**
 * ThemedIcon Component
 * An icon wrapper that automatically applies theme-aware colors
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleProp, TextStyle } from "react-native";

type IconColor =
  | "primary"
  | "secondary"
  | "tertiary"
  | "inverse"
  | "error"
  | "success"
  | "warning"
  | "info"
  | "accent"
  | "brand";

interface ThemedIconProps {
  name: keyof typeof Ionicons.glyphMap;
  size?: number;
  color?: IconColor;
  style?: StyleProp<TextStyle>;
}

export function ThemedIcon({
  name,
  size = 24,
  color = "primary",
  style,
}: ThemedIconProps) {
  const { theme } = useTheme();

  const colorMap: Record<IconColor, string> = {
    primary: theme.colors.text,
    secondary: theme.colors.textSecondary,
    tertiary: theme.colors.textTertiary,
    inverse: theme.colors.textInverse,
    error: theme.colors.error,
    success: theme.colors.success,
    warning: theme.colors.warning,
    info: theme.colors.info,
    accent: theme.colors.accent,
    brand: theme.colors.primary,
  };

  return (
    <Ionicons name={name} size={size} color={colorMap[color]} style={style} />
  );
}

export default ThemedIcon;
