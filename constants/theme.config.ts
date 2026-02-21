import { DefaultTheme } from "@react-navigation/native";
import { DesignTokens, MotionTokens, createElevationShadows } from "./designTokens";

// Theme Configuration for Budget Wise
// Comprehensive design system with light/dark mode support

export const Colors = {
  light: {
    // Primary Colors - Green Palette
    primary: "#4CAF50",
    primaryDark: "#388E3C",
    primaryLight: "#81C784",
    primaryPale: "#E8F5E9",

    // Accent Colors
    accent: "#FFC107",
    accentDark: "#FFA000",
    accentBackground: "#FFF8E1",
    error: "#FF4444",
    errorBackground: "#FFEBEE",
    success: "#4CAF50",
    successBackground: "#E8F5E9",
    warning: "#FF9800",
    warningBackground: "#FFF3E0",
    info: "#2196F3",
    infoBackground: "#E3F2FD",

    // Extended Semantic Colors
    purple: "#9C27B0",
    purpleBackground: "#F3E5F5",
    teal: "#009688",
    tealBackground: "#E0F2F1",

    // Background Colors
    background: "#FFFFFF",
    backgroundSecondary: "#F5F5F5",
    backgroundTertiary: "#FAFAFA",
    surface: "#F5F5F5",
    surfaceVariant: "#F8F8F8",

    // Text Colors
    text: "#212121",
    textSecondary: "#3A3A3A",
    textTertiary: "#9E9E9E",
    textDisabled: "#BDBDBD",
    textInverse: "#FFFFFF",

    // Border Colors
    border: "#E0E0E0",
    borderLight: "#EEEEEE",
    divider: "#E0E0E0",

    // Special Colors
    overlay: "rgba(0, 0, 0, 0.5)",
    shadow: "#000000",
    transparent: "transparent",
  },
  dark: {
    // Primary Colors - Vibrant Green Palette
    primary: "#22c55e", // More vibrant green (Tailwind green-500)
    primaryDark: "#16a34a",
    primaryLight: "#4ade80",
    primaryPale: "#14532d", // Deep green background

    // Accent Colors
    accent: "#fbbf24", // Amber-400
    accentDark: "#f59e0b",
    accentBackground: "#451a03",
    error: "#f87171", // Red-400
    errorBackground: "#450a0a", // Red-950
    success: "#4ade80", // Green-400
    successBackground: "#052e16", // Green-950
    warning: "#fbbf24", // Amber-400
    warningBackground: "#451a03", // Amber-950
    info: "#38bdf8", // Sky-400
    infoBackground: "#082f49", // Sky-950

    // Extended Semantic Colors
    purple: "#c084fc", // Purple-400
    purpleBackground: "#3b0764",
    teal: "#2dd4bf", // Teal-400
    tealBackground: "#042f2e",

    // Background Colors (Balanced Dark / IG-like)
    background: "#0F1115",
    backgroundSecondary: "#141820",
    backgroundTertiary: "#1B2029",
    surface: "#171B22",
    surfaceVariant: "#1F2530",

    // Text Colors
    text: "#F4F6FA",
    textSecondary: "#B8C0CC",
    textTertiary: "#8D96A3",
    textDisabled: "#6B7482",
    textInverse: "#0B0F14",

    // Border Colors
    border: "#242B35",
    borderLight: "#313A47",
    divider: "#242B35",

    // Special Colors
    overlay: "rgba(6, 8, 12, 0.72)",
    shadow: "#000000",
    transparent: "transparent",
  },
};

export const SemanticColors = {
  light: {
    chart: {
      primary: Colors.light.primary,
      secondary: Colors.light.info,
      tertiary: Colors.light.accent,
      quaternary: Colors.light.textTertiary,
    },
    navigation: {
      bannerBackground: "#1B7D3D", // Instruction banner green
      bannerText: "#FFFFFF",
    },
  },
  dark: {
    chart: {
      primary: Colors.dark.primary,
      secondary: Colors.dark.info,
      tertiary: Colors.dark.accent,
      quaternary: Colors.dark.textTertiary,
    },
    navigation: {
      bannerBackground: "#14532d", // Darker green for banner
      bannerText: "#fafafa",
    },
  },
};

export const Typography = DesignTokens.typography;

export const Spacing = DesignTokens.spacing;

export const BorderRadius = DesignTokens.radius;

export const Shadows = {
  light: createElevationShadows(false),
  dark: createElevationShadows(true),
};

export const Animation = {
  duration: MotionTokens.duration,
  easing: {
    linear: "linear",
    easeIn: "ease-in",
    easeOut: "ease-out",
    easeInOut: "ease-in-out",
  },
};

// Helper function to get theme colors
export const getThemeColors = (isDark: boolean) => {
  return isDark ? Colors.dark : Colors.light;
};

// Helper function to get semantic colors
export const getSemanticColors = (isDark: boolean) => {
  return isDark ? SemanticColors.dark : SemanticColors.light;
};

// Helper function to get shadows
export const getThemeShadows = (isDark: boolean) => {
  return isDark ? Shadows.dark : Shadows.light;
};

// Complete theme object
export const createTheme = (isDark: boolean) => ({
  colors: getThemeColors(isDark),
  semantic: getSemanticColors(isDark),
  typography: Typography,
  spacing: Spacing,
  borderRadius: BorderRadius,
  shadows: getThemeShadows(isDark),
  animation: Animation,
  isDark,
});

export type Theme = ReturnType<typeof createTheme>;

export const getNavigationTheme = (isDark: boolean) => {
  const themeColors = getThemeColors(isDark);
  return {
    dark: isDark,
    colors: {
      primary: themeColors.primary,
      background: themeColors.background,
      card: themeColors.surface,
      text: themeColors.text,
      border: themeColors.border,
      notification: themeColors.error,
    },
    fonts: DefaultTheme.fonts,
  };
};
