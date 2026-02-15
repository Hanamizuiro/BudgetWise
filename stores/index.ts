/**
 * Zustand Stores
 *
 * Lightweight global state management replacing multiple React Contexts
 * Each store is independent and can be used anywhere without providers
 *
 * Benefits:
 * - No provider nesting
 * - Automatic re-render optimization
 * - DevTools support
 * - Persist to storage easily
 */

import { storage } from "@/services/mmkvStorage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

// Re-export stores from separate files
export * from "./appSettingsStore";
export * from "./favoritesStore";
export * from "./networkStore";
export * from "./realtimeStore";
export * from "./reviewsStore";
export * from "./themeStore";

// ============================================================================
// MMKV Storage Adapter for Zustand Persist
// ============================================================================

const mmkvStorage = {
  getItem: (name: string): string | null => {
    const value = storage.getString(name);
    return value ?? null;
  },
  setItem: (name: string, value: string): void => {
    storage.set(name, value);
  },
  removeItem: (name: string): void => {
    storage.remove(name);
  },
};

// ============================================================================
// Search Store (replaces SearchContext)
// ============================================================================

export interface SearchFilters {
  dietary?: ("vegetarian" | "vegan" | "gluten-free" | "halal")[];
  categories?: string[];
  maxDistance?: number; // in km
  minRating?: number;
  openNow?: boolean;
  priceRange?: { min: number; max: number };
}

interface SearchState {
  // State
  searchQuery: string;
  searchHistory: string[];
  activeFilters: SearchFilters;
  highlightedMenuItemId: string | null;
  isSearching: boolean;

  // Actions
  setSearchQuery: (query: string) => void;
  addToHistory: (query: string) => void;
  removeFromHistory: (query: string) => void;
  clearHistory: () => void;
  setActiveFilters: (filters: SearchFilters) => void;
  clearFilters: () => void;
  setHighlightedMenuItemId: (id: string | null) => void;
  setIsSearching: (isSearching: boolean) => void;
}

export const useSearchStore = create<SearchState>()(
  persist(
    (set, get) => ({
      // Initial state
      searchQuery: "",
      searchHistory: [],
      activeFilters: {},
      highlightedMenuItemId: null,
      isSearching: false,

      // Actions
      setSearchQuery: (query) => set({ searchQuery: query }),

      addToHistory: (query) => {
        if (!query.trim()) return;
        const trimmed = query.trim();
        const history = get().searchHistory;
        const filtered = history.filter((item) => item !== trimmed);
        const newHistory = [trimmed, ...filtered].slice(0, 10);
        set({ searchHistory: newHistory });
      },

      removeFromHistory: (query) => {
        set((state) => ({
          searchHistory: state.searchHistory.filter((item) => item !== query),
        }));
      },

      clearHistory: () => set({ searchHistory: [] }),

      setActiveFilters: (filters) => set({ activeFilters: filters }),

      clearFilters: () => set({ activeFilters: {} }),

      setHighlightedMenuItemId: (id) => set({ highlightedMenuItemId: id }),

      setIsSearching: (isSearching) => set({ isSearching }),
    }),
    {
      name: "search-store",
      storage: createJSONStorage(() => mmkvStorage),
      partialize: (state) => ({
        searchHistory: state.searchHistory,
        activeFilters: state.activeFilters,
      }),
    },
  ),
);

// ============================================================================
// Map Focus Store (replaces MapFocusContext)
// ============================================================================

export interface MapFocusPayload {
  spotId: string;
  latitude?: number;
  longitude?: number;
  spotName?: string;
  autoNavigate?: boolean;
}

export interface MapFocusRequest extends MapFocusPayload {
  id: string;
  requestedAt: number;
}

interface MapFocusState {
  // State
  request: MapFocusRequest | null;
  isNavigating: boolean;
  currentDestination: MapFocusPayload | null;

  // Actions
  focusOnSpot: (payload: MapFocusPayload) => void;
  clearRequest: () => void;
  setIsNavigating: (isNavigating: boolean) => void;
  setCurrentDestination: (destination: MapFocusPayload | null) => void;
}

export const useMapFocusStore = create<MapFocusState>()((set) => ({
  // Initial state
  request: null,
  isNavigating: false,
  currentDestination: null,

  // Actions
  focusOnSpot: (payload) =>
    set({
      request: {
        ...payload,
        id: `${payload.spotId}-${Date.now()}`,
        requestedAt: Date.now(),
      },
    }),

  clearRequest: () => set({ request: null }),

  setIsNavigating: (isNavigating) => set({ isNavigating }),

  setCurrentDestination: (destination) =>
    set({ currentDestination: destination }),
}));

// ============================================================================
// Map Layer Store (layer visibility toggles)
// ============================================================================

export type MapLayerMode = "food" | "services" | "both";

interface MapLayerState {
  // State
  activeLayerMode: MapLayerMode;
  showFoodSpots: boolean;
  showCampusServices: boolean;
  show3DBuildings: boolean;

  // Actions
  setActiveLayerMode: (mode: MapLayerMode) => void;
  toggleFoodSpots: () => void;
  toggleCampusServices: () => void;
  toggle3DBuildings: () => void;
}

export const useMapLayerStore = create<MapLayerState>()(
  persist(
    (set, get) => ({
      // Initial state - show both by default
      activeLayerMode: "both",
      showFoodSpots: true,
      showCampusServices: true,
      show3DBuildings: false,

      // Actions
      setActiveLayerMode: (mode) => {
        set({
          activeLayerMode: mode,
          showFoodSpots: mode === "food" || mode === "both",
          showCampusServices: mode === "services" || mode === "both",
        });
      },

      toggleFoodSpots: () => {
        const current = get();
        const newShowFood = !current.showFoodSpots;
        // Determine new mode based on toggle states
        let newMode: MapLayerMode;
        if (newShowFood && current.showCampusServices) {
          newMode = "both";
        } else if (newShowFood) {
          newMode = "food";
        } else if (current.showCampusServices) {
          newMode = "services";
        } else {
          // Can't disable both - keep food on
          newMode = "food";
          return set({ activeLayerMode: "food", showFoodSpots: true });
        }
        set({ activeLayerMode: newMode, showFoodSpots: newShowFood });
      },

      toggleCampusServices: () => {
        const current = get();
        const newShowServices = !current.showCampusServices;
        // Determine new mode based on toggle states
        let newMode: MapLayerMode;
        if (current.showFoodSpots && newShowServices) {
          newMode = "both";
        } else if (newShowServices) {
          newMode = "services";
        } else if (current.showFoodSpots) {
          newMode = "food";
        } else {
          // Can't disable both - keep services on
          newMode = "services";
          return set({ activeLayerMode: "services", showCampusServices: true });
        }
        set({ activeLayerMode: newMode, showCampusServices: newShowServices });
      },

      toggle3DBuildings: () => {
        set({ show3DBuildings: !get().show3DBuildings });
      },
    }),
    {
      name: "map-layer-store",
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);

// ============================================================================
// UI Store (global UI state)
// ============================================================================

interface UIState {
  // State
  isOffline: boolean;
  bottomSheetOpen: boolean;
  selectedRestaurantId: string | null;
  toastQueue: {
    id: string;
    message: string;
    type: "success" | "error" | "info" | "warning";
  }[];

  // Actions
  setIsOffline: (isOffline: boolean) => void;
  setBottomSheetOpen: (open: boolean) => void;
  setSelectedRestaurantId: (id: string | null) => void;
  addToast: (
    message: string,
    type?: "success" | "error" | "info" | "warning",
  ) => void;
  removeToast: (id: string) => void;
}

export const useUIStore = create<UIState>()((set) => ({
  // Initial state
  isOffline: false,
  bottomSheetOpen: false,
  selectedRestaurantId: null,
  toastQueue: [],

  // Actions
  setIsOffline: (isOffline) => set({ isOffline }),

  setBottomSheetOpen: (open) => set({ bottomSheetOpen: open }),

  setSelectedRestaurantId: (id) => set({ selectedRestaurantId: id }),

  addToast: (message, type = "info") =>
    set((state) => ({
      toastQueue: [
        ...state.toastQueue,
        { id: Date.now().toString(), message, type },
      ],
    })),

  removeToast: (id) =>
    set((state) => ({
      toastQueue: state.toastQueue.filter((t) => t.id !== id),
    })),
}));

// ============================================================================
// Preferences Store (user preferences)
// ============================================================================

interface PreferencesState {
  // State
  dietaryPreferences: string[];
  cuisinePreferences: string[];
  pricePreferences: { min: number; max: number };
  hasCompletedOnboarding: boolean;

  // Actions
  setDietaryPreferences: (preferences: string[]) => void;
  setCuisinePreferences: (preferences: string[]) => void;
  setPricePreferences: (preferences: { min: number; max: number }) => void;
  setHasCompletedOnboarding: (completed: boolean) => void;
  resetPreferences: () => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      // Initial state
      dietaryPreferences: [],
      cuisinePreferences: [],
      pricePreferences: { min: 0, max: 500 },
      hasCompletedOnboarding: false,

      // Actions
      setDietaryPreferences: (preferences) =>
        set({ dietaryPreferences: preferences }),

      setCuisinePreferences: (preferences) =>
        set({ cuisinePreferences: preferences }),

      setPricePreferences: (preferences) =>
        set({ pricePreferences: preferences }),

      setHasCompletedOnboarding: (completed) =>
        set({ hasCompletedOnboarding: completed }),

      resetPreferences: () =>
        set({
          dietaryPreferences: [],
          cuisinePreferences: [],
          pricePreferences: { min: 0, max: 500 },
        }),
    }),
    {
      name: "preferences-store",
      storage: createJSONStorage(() => mmkvStorage),
    },
  ),
);

// ============================================================================
// Selector Hooks (for optimized re-renders)
// ============================================================================

// Search selectors
export const useSearchQuery = () => useSearchStore((s) => s.searchQuery);
export const useSearchHistory = () => useSearchStore((s) => s.searchHistory);
export const useActiveFilters = () => useSearchStore((s) => s.activeFilters);

// Map selectors
export const useMapFocusRequest = () => useMapFocusStore((s) => s.request);
export const useIsNavigating = () => useMapFocusStore((s) => s.isNavigating);

// Map layer selectors
export const useActiveLayerMode = () =>
  useMapLayerStore((s) => s.activeLayerMode);
export const useShowFoodSpots = () => useMapLayerStore((s) => s.showFoodSpots);
export const useShowCampusServices = () =>
  useMapLayerStore((s) => s.showCampusServices);

// UI selectors
// Note: useIsOffline is exported from networkStore.ts via the barrel export above.
// Use that version (backed by real network detection) instead of duplicating here.
