import { Platform, type TextStyle, type ViewStyle } from "react-native";

type ElevationLevel = "sm" | "md" | "lg" | "xl";

export const DesignTokens = {
  spacing: {
    "2xs": 2,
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
  },
  radius: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    "2xl": 24,
    full: 9999,
  },
  typography: {
    fontFamily: {
      regular: "Inter_400Regular",
      medium: "Inter_500Medium",
      semiBold: "Inter_600SemiBold",
      bold: "Inter_700Bold",
      heading: "PlusJakartaSans_600SemiBold",
      headingBold: "PlusJakartaSans_700Bold",
    },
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
    lineHeight: {
      tight: 1.2,
      normal: 1.45,
      relaxed: 1.7,
    },
    letterSpacing: {
      tight: -0.5,
      normal: 0,
      wide: 0.4,
    },
  },
  density: {
    compactWidth: 360,
    cozyWidth: 410,
    compactCardMinHeight: 96,
    comfyCardMinHeight: 112,
  },
} as const;

export const MotionTokens = {
  duration: {
    instant: 90,
    fast: 140,
    normal: 190,
    slow: 260,
  },
  spring: {
    damping: 18,
    stiffness: 220,
    mass: 0.9,
  },
} as const;

export const createElevationShadows = (
  isDark: boolean,
  color = "#000000",
): Record<ElevationLevel, ViewStyle> => {
  const opacityBase = isDark ? 0.24 : 0.08;
  return {
    sm: {
      shadowColor: color,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: opacityBase * 0.7,
      shadowRadius: 2,
      elevation: Platform.OS === "android" ? 1 : 0,
    },
    md: {
      shadowColor: color,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: opacityBase,
      shadowRadius: 6,
      elevation: Platform.OS === "android" ? 3 : 0,
    },
    lg: {
      shadowColor: color,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: opacityBase * 1.15,
      shadowRadius: 10,
      elevation: Platform.OS === "android" ? 5 : 0,
    },
    xl: {
      shadowColor: color,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: opacityBase * 1.35,
      shadowRadius: 14,
      elevation: Platform.OS === "android" ? 8 : 0,
    },
  };
};

export type TextVariant =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "title"
  | "subtitle"
  | "body"
  | "caption"
  | "small";

export const TextScale: Record<TextVariant, Pick<TextStyle, "fontSize" | "lineHeight" | "letterSpacing">> =
  {
    h1: { fontSize: 36, lineHeight: 42, letterSpacing: -0.8 },
    h2: { fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
    h3: { fontSize: 24, lineHeight: 30, letterSpacing: -0.45 },
    h4: { fontSize: 20, lineHeight: 26, letterSpacing: -0.25 },
    title: { fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
    subtitle: { fontSize: 16, lineHeight: 22, letterSpacing: -0.15 },
    body: { fontSize: 15, lineHeight: 22, letterSpacing: 0 },
    caption: { fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
    small: { fontSize: 11, lineHeight: 16, letterSpacing: 0.2 },
  };
