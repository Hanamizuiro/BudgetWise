/**
 * Theme Store (Zustand)
 *
 * Manages app-wide theme state with Zustand.
 * Replaces ThemeContext for better performance and simpler API.
 *
 * Features:
 * - Light/dark/auto theme modes
 * - Persistent theme preference
 * - System color scheme detection
 * - Computed theme values
 */

import { createTheme, Theme } from "@/constants/theme.config";
import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

// ============================================================================
// Types
// ============================================================================

export type ThemeMode = "light" | "dark" | "auto";

interface ThemeState {
  /** Current theme mode setting */
  themeMode: ThemeMode;
  /** System color scheme (light/dark) */
  systemColorScheme: "light" | "dark";
  /** Whether store has been hydrated from storage */
  isHydrated: boolean;
}

interface ThemeActions {
  /** Set the theme mode */
  setThemeMode: (mode: ThemeMode) => void;
  /** Toggle between light and dark modes */
  toggleTheme: () => void;
  /** Update system color scheme (called from listener) */
  updateSystemColorScheme: (scheme: "light" | "dark") => void;
  /** Mark store as hydrated */
  setHydrated: () => void;
}

interface ThemeComputed {
  /** Whether dark mode is currently active */
  isDark: boolean;
  /** Current theme object with colors and spacing */
  theme: Theme;
}

export type ThemeStore = ThemeState & ThemeActions & ThemeComputed;

// ============================================================================
// Storage Key
// ============================================================================

const THEME_STORAGE_KEY = "budgetwise-theme-store";

// ============================================================================
// Store
// ============================================================================

// Helper to safely get color scheme
const getSystemScheme = (): "light" | "dark" => {
  const scheme = Appearance.getColorScheme();
  return scheme === "dark" ? "dark" : "light";
};

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set, get) => ({
      // Initial State
      themeMode: "auto",
      systemColorScheme: getSystemScheme(),
      isHydrated: false,
      isDark: getSystemScheme() === "dark",
      theme: createTheme(getSystemScheme() === "dark"),

      // Actions
      setThemeMode: (mode: ThemeMode) => {
        logger.log("[ThemeStore] Setting theme mode:", mode);
        const { systemColorScheme } = get();
        const isDark =
          mode === "auto" ? systemColorScheme === "dark" : mode === "dark";
        set({
          themeMode: mode,
          isDark,
          theme: createTheme(isDark),
        });
      },

      toggleTheme: () => {
        const { themeMode, systemColorScheme } = get();
        const currentIsDark =
          themeMode === "auto"
            ? systemColorScheme === "dark"
            : themeMode === "dark";
        const newMode = currentIsDark ? "light" : "dark";
        const newIsDark = !currentIsDark;

        logger.log("[ThemeStore] Toggling theme to:", newMode);
        set({
          themeMode: newMode,
          isDark: newIsDark,
          theme: createTheme(newIsDark),
        });
      },

      updateSystemColorScheme: (scheme: "light" | "dark") => {
        logger.log("[ThemeStore] System color scheme changed:", scheme);
        const { themeMode } = get();
        const isDark = themeMode === "auto" ? scheme === "dark" : themeMode === "dark";
        set({
          systemColorScheme: scheme,
          isDark,
          theme: createTheme(isDark),
        });
      },

      setHydrated: () => {
        set({ isHydrated: true });
      },
    }),
    {
      name: THEME_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        themeMode: state.themeMode,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          const { themeMode, systemColorScheme } = state;
          const isDark =
            themeMode === "auto" ? systemColorScheme === "dark" : themeMode === "dark";
          
          state.isDark = isDark;
          state.theme = createTheme(isDark);
          state.setHydrated();
          
          logger.log(
            "[ThemeStore] Hydrated from storage, resolved isDark:",
            isDark,
            "mode:",
            themeMode,
          );
        }
      },
    },
  ),
);

// ============================================================================
// System Color Scheme Listener
// ============================================================================

// Subscribe to system appearance changes
let appearanceSubscription: ReturnType<
  typeof Appearance.addChangeListener
> | null = null;

/**
 * Initialize the theme store and subscribe to system appearance changes
 * Call this once at app startup
 */
export function initializeThemeStore(): () => void {
  // Set initial system color scheme
  const initialScheme = getSystemScheme();
  useThemeStore.getState().updateSystemColorScheme(initialScheme);

  // Subscribe to system changes
  appearanceSubscription = Appearance.addChangeListener(({ colorScheme }) => {
    const scheme = colorScheme === "dark" ? "dark" : "light";
    useThemeStore.getState().updateSystemColorScheme(scheme);
  });

  logger.log("[ThemeStore] Initialized with system scheme:", initialScheme);

  // Return cleanup function
  return () => {
    if (appearanceSubscription) {
      appearanceSubscription.remove();
      appearanceSubscription = null;
      logger.log("[ThemeStore] Cleaned up appearance listener");
    }
  };
}

// ============================================================================
// Selectors (for optimized re-renders)
// ============================================================================

/**
 * Get just the theme colors (minimizes re-renders)
 */
export const useThemeColors = () =>
  useThemeStore((state) => state.theme.colors);

/**
 * Get just the isDark value
 */
export const useIsDark = () => useThemeStore((state) => state.isDark);

/**
 * Get just the theme mode setting
 */
export const useThemeMode = () => useThemeStore((state) => state.themeMode);

/**
 * Get the full theme object
 */
export const useTheme = () => useThemeStore((state) => state.theme);

// ============================================================================
// Backward Compatibility Hook
// ============================================================================

/**
 * Hook providing the same API as the old ThemeContext
 * Use this for easy migration from ThemeContext
 *
 * @deprecated Migrate to using individual selectors for better performance
 */
export function useThemeCompat() {
  const themeMode = useThemeStore((state) => state.themeMode);
  const isDark = useThemeStore((state) => state.isDark);
  const theme = useThemeStore((state) => state.theme);
  const setThemeMode = useThemeStore((state) => state.setThemeMode);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);

  return {
    theme,
    isDark,
    toggleTheme,
    setThemeMode,
    themeMode,
  };
}
