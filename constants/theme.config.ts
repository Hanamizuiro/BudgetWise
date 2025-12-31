// Theme Configuration for Budget Wise
// Comprehensive design system with light/dark mode support

export const Colors = {
  light: {
    // Primary Colors - Green Palette
    primary: '#4CAF50',
    primaryDark: '#388E3C',
    primaryLight: '#81C784',
    primaryPale: '#E8F5E9',
    
    // Accent Colors
    accent: '#FFC107',
    accentDark: '#FFA000',
    accentBackground: '#FFF8E1',
    error: '#FF4444',
    errorBackground: '#FFEBEE',
    success: '#4CAF50',
    successBackground: '#E8F5E9',
    warning: '#FF9800',
    warningBackground: '#FFF3E0',
    info: '#2196F3',
    infoBackground: '#E3F2FD',
    
    // Extended Semantic Colors
    purple: '#9C27B0',
    purpleBackground: '#F3E5F5',
    teal: '#009688',
    tealBackground: '#E0F2F1',
    
    // Background Colors
    background: '#FFFFFF',
    backgroundSecondary: '#F5F5F5',
    backgroundTertiary: '#FAFAFA',
    surface: '#FFFFFF',
    surfaceVariant: '#F8F8F8',
    
    // Text Colors
    text: '#212121',
    textSecondary: '#757575',
    textTertiary: '#9E9E9E',
    textDisabled: '#BDBDBD',
    textInverse: '#FFFFFF',
    
    // Border Colors
    border: '#E0E0E0',
    borderLight: '#EEEEEE',
    divider: '#E0E0E0',
    
    // Special Colors
    overlay: 'rgba(0, 0, 0, 0.5)',
    shadow: '#000000',
    transparent: 'transparent',
  },
  dark: {
    // Primary Colors - Green Palette
    primary: '#66BB6A',
    primaryDark: '#4CAF50',
    primaryLight: '#81C784',
    primaryPale: '#1B5E20',
    
    // Accent Colors
    accent: '#FFD54F',
    accentDark: '#FFC107',
    accentBackground: '#3D2C1A',
    error: '#FF6B6B',
    errorBackground: '#3C1F1F',
    success: '#66BB6A',
    successBackground: '#1B5E20',
    warning: '#FFB74D',
    warningBackground: '#3D2C1A',
    info: '#64B5F6',
    infoBackground: '#1A2D3D',
    
    // Extended Semantic Colors
    purple: '#CE93D8',
    purpleBackground: '#2D1F30',
    teal: '#4DB6AC',
    tealBackground: '#1A2D2D',
    
    // Background Colors
    background: '#121212',
    backgroundSecondary: '#1E1E1E',
    backgroundTertiary: '#2C2C2C',
    surface: '#1E1E1E',
    surfaceVariant: '#2C2C2C',
    
    // Text Colors
    text: '#FFFFFF',
    textSecondary: '#B0B0B0',
    textTertiary: '#808080',
    textDisabled: '#606060',
    textInverse: '#212121',
    
    // Border Colors
    border: '#3A3A3A',
    borderLight: '#2C2C2C',
    divider: '#3A3A3A',
    
    // Special Colors
    overlay: 'rgba(0, 0, 0, 0.7)',
    shadow: '#000000',
    transparent: 'transparent',
  },
};

export const Typography = {
  // Font Families
  fontFamily: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semiBold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
    heading: 'Poppins_600SemiBold',
    headingBold: 'Poppins_700Bold',
  },
  
  // Font Sizes
  fontSize: {
    xs: 11,
    sm: 13,
    base: 15,
    lg: 17,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    '5xl': 48,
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
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
};

export const BorderRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
};

export const Shadows = {
  light: {
    sm: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 1,
    },
    md: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    lg: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 5,
    },
    xl: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 12,
      elevation: 8,
    },
  },
  dark: {
    sm: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.3,
      shadowRadius: 2,
      elevation: 1,
    },
    md: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 4,
      elevation: 3,
    },
    lg: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 8,
      elevation: 5,
    },
    xl: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.6,
      shadowRadius: 12,
      elevation: 8,
    },
  },
};

export const Animation = {
  duration: {
    fast: 150,
    normal: 250,
    slow: 350,
  },
  easing: {
    linear: 'linear',
    easeIn: 'ease-in',
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
  },
};

// Helper function to get theme colors
export const getThemeColors = (isDark: boolean) => {
  return isDark ? Colors.dark : Colors.light;
};

// Helper function to get shadows
export const getThemeShadows = (isDark: boolean) => {
  return isDark ? Shadows.dark : Shadows.light;
};

// Complete theme object
export const createTheme = (isDark: boolean) => ({
  colors: getThemeColors(isDark),
  typography: Typography,
  spacing: Spacing,
  borderRadius: BorderRadius,
  shadows: getThemeShadows(isDark),
  animation: Animation,
  isDark,
});

export type Theme = ReturnType<typeof createTheme>;
