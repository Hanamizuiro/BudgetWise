/**
 * ThemedSafeArea Component
 * A SafeAreaView wrapper with theme-aware background colors
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { StyleProp, ViewStyle } from "react-native";
import { Edge, SafeAreaView } from "react-native-safe-area-context";

interface ThemedSafeAreaProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: Edge[];
  variant?: "default" | "surface" | "secondary";
}

export function ThemedSafeArea({
  children,
  style,
  edges = ["top", "bottom"],
  variant = "default",
}: ThemedSafeAreaProps) {
  const { theme } = useTheme();

  const variantStyles: Record<string, ViewStyle> = {
    default: { backgroundColor: theme.colors.background },
    surface: { backgroundColor: theme.colors.surface },
    secondary: { backgroundColor: theme.colors.backgroundSecondary },
  };

  return (
    <SafeAreaView
      style={[{ flex: 1 }, variantStyles[variant], style]}
      edges={edges}
    >
      {children}
    </SafeAreaView>
  );
}

export default ThemedSafeArea;
