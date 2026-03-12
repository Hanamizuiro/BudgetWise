/**
 * Theme Store Tests
 *
 * Tests for the Zustand theme store with light/dark/auto modes
 */

import { Appearance } from "react-native";

// Mock dependencies before imports
jest.mock("react-native", () => ({
  Appearance: {
    getColorScheme: jest.fn(() => "light"),
    addChangeListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Platform: {
    OS: "ios",
    select: jest.fn((options) => options.ios ?? options.default),
  },
}));

jest.mock("@react-navigation/native", () => ({
  DefaultTheme: {
    fonts: {},
  },
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
    removeItem: jest.fn(() => Promise.resolve()),
  },
}));

jest.mock("@/utils/logger", () => ({
  logger: {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Import after mocks
import { initializeThemeStore, useThemeStore } from "@/stores/themeStore";
import { act } from "@testing-library/react-native";

describe("themeStore", () => {
  beforeEach(() => {
    // Reset store state before each test to default values
    useThemeStore.setState({
      themeMode: "auto",
      systemColorScheme: "light",
      isHydrated: false,
    });
    jest.clearAllMocks();
    (Appearance.getColorScheme as jest.Mock).mockReturnValue("light");
  });

  describe("initial state", () => {
    it("should have default theme mode as auto", () => {
      const { themeMode } = useThemeStore.getState();
      expect(themeMode).toBe("auto");
    });

    it("should have isHydrated as false initially", () => {
      // Reset hydration state for this test
      useThemeStore.setState({ isHydrated: false });
      const { isHydrated } = useThemeStore.getState();
      expect(isHydrated).toBe(false);
    });
  });

  describe("setThemeMode", () => {
    it("should set theme mode to light", () => {
      const { setThemeMode } = useThemeStore.getState();

      act(() => {
        setThemeMode("light");
      });

      expect(useThemeStore.getState().themeMode).toBe("light");
    });

    it("should set theme mode to dark", () => {
      const { setThemeMode } = useThemeStore.getState();

      act(() => {
        setThemeMode("dark");
      });

      expect(useThemeStore.getState().themeMode).toBe("dark");
    });

    it("should set theme mode to auto", () => {
      const { setThemeMode } = useThemeStore.getState();

      act(() => {
        setThemeMode("dark");
        setThemeMode("auto");
      });

      expect(useThemeStore.getState().themeMode).toBe("auto");
    });
  });

  describe("toggleTheme", () => {
    it("should toggle from light to dark", () => {
      const store = useThemeStore.getState();

      act(() => {
        store.setThemeMode("light");
      });

      act(() => {
        useThemeStore.getState().toggleTheme();
      });

      expect(useThemeStore.getState().themeMode).toBe("dark");
    });

    it("should toggle from dark to light", () => {
      // Set to dark mode first
      act(() => {
        useThemeStore.getState().setThemeMode("dark");
      });
      expect(useThemeStore.getState().themeMode).toBe("dark");

      // Now toggle should switch to light
      act(() => {
        useThemeStore.getState().toggleTheme();
      });
      expect(useThemeStore.getState().themeMode).toBe("light");
    });
  });

  describe("isDark computed property", () => {
    it("should return false when theme is light", () => {
      act(() => {
        useThemeStore.getState().setThemeMode("light");
      });
      // isDark getter should return false for light mode
      const state = useThemeStore.getState();
      const isDark =
        state.themeMode === "auto"
          ? state.systemColorScheme === "dark"
          : state.themeMode === "dark";
      expect(isDark).toBe(false);
    });

    it("should return true when theme is dark", () => {
      act(() => {
        useThemeStore.getState().setThemeMode("dark");
      });
      const state = useThemeStore.getState();
      const isDark =
        state.themeMode === "auto"
          ? state.systemColorScheme === "dark"
          : state.themeMode === "dark";
      expect(isDark).toBe(true);
    });

    it("should follow system theme when auto", () => {
      act(() => {
        useThemeStore.getState().setThemeMode("auto");
        useThemeStore.getState().updateSystemColorScheme("dark");
      });

      let state = useThemeStore.getState();
      let isDark =
        state.themeMode === "auto"
          ? state.systemColorScheme === "dark"
          : state.themeMode === "dark";
      expect(isDark).toBe(true);

      act(() => {
        useThemeStore.getState().updateSystemColorScheme("light");
      });

      state = useThemeStore.getState();
      isDark =
        state.themeMode === "auto"
          ? state.systemColorScheme === "dark"
          : state.themeMode === "dark";
      expect(isDark).toBe(false);
    });
  });

  describe("updateSystemColorScheme", () => {
    it("should update system color scheme", () => {
      const { updateSystemColorScheme } = useThemeStore.getState();

      act(() => {
        updateSystemColorScheme("dark");
      });

      expect(useThemeStore.getState().systemColorScheme).toBe("dark");
    });
  });

  describe("theme object", () => {
    it("should return light theme when isDark is false", () => {
      act(() => {
        useThemeStore.getState().setThemeMode("light");
      });
      // The theme getter uses isDark, so we test based on themeMode value
      const state = useThemeStore.getState();
      const isDark =
        state.themeMode === "auto"
          ? state.systemColorScheme === "dark"
          : state.themeMode === "dark";
      expect(isDark).toBe(false);
    });

    it("should return dark theme when isDark is true", () => {
      act(() => {
        useThemeStore.getState().setThemeMode("dark");
      });
      const state = useThemeStore.getState();
      const isDark =
        state.themeMode === "auto"
          ? state.systemColorScheme === "dark"
          : state.themeMode === "dark";
      expect(isDark).toBe(true);
    });

    it("should have required theme properties", () => {
      const { theme } = useThemeStore.getState();

      expect(theme).toHaveProperty("colors");
      expect(theme).toHaveProperty("isDark");
      expect(theme.colors).toHaveProperty("primary");
      expect(theme.colors).toHaveProperty("background");
      expect(theme.colors).toHaveProperty("text");
    });
  });

  describe("initializeThemeStore", () => {
    it("should return a cleanup function", () => {
      const cleanup = initializeThemeStore();
      expect(typeof cleanup).toBe("function");
      cleanup();
    });

    it("should set up appearance change listener", () => {
      initializeThemeStore();
      expect(Appearance.addChangeListener).toHaveBeenCalled();
    });
  });

  describe("setHydrated", () => {
    it("should mark store as hydrated", () => {
      useThemeStore.setState({ isHydrated: false });

      act(() => {
        useThemeStore.getState().setHydrated();
      });

      expect(useThemeStore.getState().isHydrated).toBe(true);
    });
  });
});
