// ThemedText Component
// Typography component with consistent styling and dark mode support

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { Text as RNText, StyleProp, TextStyle } from "react-native";

interface ThemedTextProps {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  variant?:
    | "h1"
    | "h2"
    | "h3"
    | "h4"
    | "body"
    | "caption"
    | "small"
    | "title"
    | "subtitle";
  color?:
    | "primary"
    | "secondary"
    | "tertiary"
    | "inverse"
    | "error"
    | "success";
  weight?: "regular" | "medium" | "semiBold" | "bold";
  align?: "left" | "center" | "right";
  numberOfLines?: number;
  allowFontScaling?: boolean;
  maxFontSizeMultiplier?: number;
}

export function ThemedText({
  children,
  style,
  variant = "body",
  color = "primary",
  weight = "regular",
  align = "left",
  numberOfLines,
  allowFontScaling = true,
  maxFontSizeMultiplier = 1.8,
}: ThemedTextProps) {
  const { theme } = useTheme();

  const variantStyles: Record<string, TextStyle> = {
    h1: {
      fontSize: theme.typography.fontSize["4xl"],
      lineHeight: theme.typography.fontSize["4xl"] * 1.2,
      fontFamily: theme.typography.fontFamily.headingBold,
    },
    h2: {
      fontSize: theme.typography.fontSize["3xl"],
      lineHeight: theme.typography.fontSize["3xl"] * 1.2,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h3: {
      fontSize: theme.typography.fontSize["2xl"],
      lineHeight: theme.typography.fontSize["2xl"] * 1.3,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h4: {
      fontSize: theme.typography.fontSize.xl,
      lineHeight: theme.typography.fontSize.xl * 1.4,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    title: {
      fontSize: theme.typography.fontSize["3xl"],
      lineHeight: theme.typography.fontSize["3xl"] * 1.2,
      fontFamily: theme.typography.fontFamily.bold,
    },
    subtitle: {
      fontSize: theme.typography.fontSize.lg,
      lineHeight: theme.typography.fontSize.lg * 1.4,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    body: {
      fontSize: theme.typography.fontSize.base,
      lineHeight: theme.typography.fontSize.base * 1.5,
    },
    caption: {
      fontSize: theme.typography.fontSize.sm,
      lineHeight: theme.typography.fontSize.sm * 1.5,
    },
    small: {
      fontSize: theme.typography.fontSize.xs,
      lineHeight: theme.typography.fontSize.xs * 1.5,
    },
  };

  const colorMap = {
    primary: theme.colors.text,
    secondary: theme.colors.textSecondary,
    tertiary: theme.colors.textTertiary,
    inverse: theme.colors.textInverse,
    error: theme.colors.error,
    success: theme.colors.success,
  };

  const fontFamilyMap = {
    regular: theme.typography.fontFamily.regular,
    medium: theme.typography.fontFamily.medium,
    semiBold: theme.typography.fontFamily.semiBold,
    bold: theme.typography.fontFamily.bold,
  };

  return (
    <RNText
      style={[
        variantStyles[variant],
        {
          color: colorMap[color],
          fontFamily: fontFamilyMap[weight],
          textAlign: align,
        },
        style,
      ]}
      numberOfLines={numberOfLines}
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
    >
      {children}
    </RNText>
  );
}

export default ThemedText;
