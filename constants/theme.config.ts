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

    // Background Colors (Premium Dark)
    background: "#09090b", // Zinc-950 (Rich Black)
    backgroundSecondary: "#18181b", // Zinc-900 (Card Bg)
    backgroundTertiary: "#27272a", // Zinc-800
    surface: "#18181b",
    surfaceVariant: "#27272a",

    // Text Colors
    text: "#fafafa", // Zinc-50
    textSecondary: "#a1a1aa", // Zinc-400
    textTertiary: "#71717a", // Zinc-500
    textDisabled: "#52525b", // Zinc-600
    textInverse: "#09090b",

    // Border Colors
    border: "#27272a", // Zinc-800
    borderLight: "#3f3f46", // Zinc-700
    divider: "#27272a",

    // Special Colors
    overlay: "rgba(0, 0, 0, 0.8)",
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

export const Typography = {
  // Font Families
  fontFamily: {
    regular: "Inter_400Regular",
    medium: "Inter_500Medium",
    semiBold: "Inter_600SemiBold",
    bold: "Inter_700Bold",
    heading: "PlusJakartaSans_600SemiBold",
    headingBold: "PlusJakartaSans_700Bold",
  },

  // Font Sizes
  fontSize: {
    xs: 11,
    sm: 13,
    base: 15,
    lg: 17,
    xl: 20,
    "2xl": 24,
    "3xl": 30,
    "4xl": 36,
    "5xl": 48,
  },

  // Line Heights
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.75,
  },

  // Letter Spacing
  letterSpacing: {
    tight: -0.5,
    normal: 0,
    wide: 0.5,
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  "2xl": 32,
  "3xl": 40,
  "4xl": 48,
  "5xl": 64,
};

export const BorderRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  full: 9999,
};

export const Shadows = {
  light: {
    sm: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 1,
    },
    md: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    lg: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 5,
    },
    xl: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 12,
      elevation: 8,
    },
  },
  dark: {
    sm: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.5,
      shadowRadius: 2,
      elevation: 1,
    },
    md: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.6,
      shadowRadius: 4,
      elevation: 3,
    },
    lg: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.7,
      shadowRadius: 8,
      elevation: 5,
    },
    xl: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.8,
      shadowRadius: 12,
      elevation: 8,
    },
  },
};

export const Animation = {
  duration: {
    instant: 100,
    fast: 150,
    normal: 200,
    slow: 300,
  },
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

// Navigation Theme Adapter
import { DefaultTheme } from "@react-navigation/native";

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
