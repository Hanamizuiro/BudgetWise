// Export authentication context and hook
export { AuthProvider, useAuth } from "./AuthContext";

// Export favorites context and hook
export { FavoritesProvider, useFavorites } from "./FavoritesContext";

// Export reviews context and hook (with optimistic updates)
export { ReviewsProvider, useReviews } from "./ReviewsContext";

// Export theme from Zustand store (ThemeContext is deprecated)
export {
  useThemeCompat as useTheme,
  useThemeStore,
  useIsDark,
  useThemeColors,
} from "@/stores/themeStore";

// Export map focus context and hook
export { MapFocusProvider, useMapFocus } from "./MapFocusContext";

// Export search context and hook
export { SearchProvider, useSearch } from "./SearchContext";

// Export network from Zustand store (NetworkContext is deprecated)
export {
  useIsOffline,
  useIsOnline,
  useNetworkCompat as useNetwork,
  useNetworkStore,
  useSyncStatus,
} from "@/stores/networkStore";

// Export notification context and hook
export { NotificationProvider, useNotifications } from "./NotificationContext";
