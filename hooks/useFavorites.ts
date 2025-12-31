/**
 * useFavorites Hook
 * 
 * @deprecated This standalone hook is deprecated. Use `useFavorites` from '@/contexts/FavoritesContext' instead.
 * The context-based implementation provides better global state management, pagination, and real-time sync.
 * 
 * This file now re-exports from FavoritesContext for backward compatibility.
 * The clearFavoritesCache utility function is still available for cache management.
 * 
 * Migration:
 * ```typescript
 * // Before:
 * import { useFavorites } from '@/hooks/useFavorites';
 * 
 * // After:
 * import { useFavorites } from '@/contexts/FavoritesContext';
 * ```
 */

import { logger } from '@/utils/logger';

// Re-export useFavorites from the canonical context implementation
export { useFavorites } from '@/contexts/FavoritesContext';

// Keep the cache for the clearFavoritesCache utility
const favoritesCache = new Map<string, { data: string[]; timestamp: number }>();

/**
 * Clear favorites cache (useful for logout or app reset)
 */
export function clearFavoritesCache(): void {
  favoritesCache.clear();
  logger.log('[useFavorites] Cache cleared');
}
