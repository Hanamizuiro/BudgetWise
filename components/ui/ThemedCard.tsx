// ThemedCard Component
// Card container with variants and optional press handling

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { View, ViewStyle } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface ThemedCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  variant?: "default" | "outlined" | "elevated";
}

export function ThemedCard({
  children,
  style,
  onPress,
  variant = "default",
}: ThemedCardProps) {
  const { theme } = useTheme();
  const isDark = theme.isDark;

  const variantStyles: Record<string, ViewStyle> = {
    default: {
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    outlined: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    elevated: {
      backgroundColor: theme.colors.surface,
      borderWidth: isDark ? 1 : 0,
      borderColor: isDark ? theme.colors.borderLight : "transparent",
      ...theme.shadows.lg,
    },
  };

  const CardContent = (
    <View
      style={[
        {
          borderRadius: theme.borderRadius.lg,
          padding: theme.spacing.base,
        },
        variantStyles[variant],
        variant === "default" && !isDark ? theme.shadows.sm : null,
        style,
      ]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <SimplePressable onPress={onPress} >
        {CardContent}
      </SimplePressable>
    );
  }

  return CardContent;
}

export default ThemedCard;

