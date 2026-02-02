// Export authentication context and hook
export { AuthProvider, useAuth } from "./AuthContext";

// Export favorites context and hook
export { FavoritesProvider, useFavorites } from "./FavoritesContext";

// Export reviews context and hook (with optimistic updates)
export { ReviewsProvider, useReviews } from "./ReviewsContext";

// Export theme context and hook
export { ThemeProvider, useTheme } from "./ThemeContext";

// Export map focus context and hook
export { MapFocusProvider, useMapFocus } from "./MapFocusContext";

// Export search context and hook
export { SearchProvider, useSearch } from "./SearchContext";

// Export network context and hooks
export {
  NetworkProvider,
  useIsOffline,
  useNetwork,
  useSyncStatus,
} from "./NetworkContext";

// Export notification context and hook
export { NotificationProvider, useNotifications } from "./NotificationContext";
