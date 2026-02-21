// ThemedText Component
// Typography component with consistent styling and dark mode support

import { TextScale } from "@/constants/designTokens";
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
      ...TextScale.h1,
      fontFamily: theme.typography.fontFamily.headingBold,
    },
    h2: {
      ...TextScale.h2,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h3: {
      ...TextScale.h3,
      fontFamily: theme.typography.fontFamily.heading,
    },
    h4: {
      ...TextScale.h4,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    title: {
      ...TextScale.title,
      fontFamily: theme.typography.fontFamily.bold,
    },
    subtitle: {
      ...TextScale.subtitle,
      fontFamily: theme.typography.fontFamily.semiBold,
    },
    body: {
      ...TextScale.body,
    },
    caption: {
      ...TextScale.caption,
    },
    small: {
      ...TextScale.small,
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
