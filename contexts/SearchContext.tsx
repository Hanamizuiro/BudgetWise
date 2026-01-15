import { SearchFilters, useSearchStore } from '@/stores';
import React, { createContext, useCallback, useContext } from 'react';

// Re-export SearchFilters from stores for compatibility
export type { SearchFilters };

interface SearchContextType {
    searchHistory: string[];
    addToHistory: (query: string) => Promise<void>;
    clearHistory: () => Promise<void>;
    removeFromHistory: (query: string) => Promise<void>;
    activeFilters: SearchFilters;
    setActiveFilters: (filters: SearchFilters) => void;
    highlightedMenuItemId: string | null;
    setHighlightedMenuItemId: (id: string | null) => void;
}

const SearchContext = createContext<SearchContextType | undefined>(undefined);

/**
 * SearchProvider - Wrapper that bridges the Zustand store to the Context API
 * This maintains backwards compatibility while using the more performant Zustand store
 */
export const SearchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    // Use Zustand store
    const store = useSearchStore();

    // Wrap store actions to match existing async interface
    const addToHistory = useCallback(async (query: string) => {
        store.addToHistory(query);
    }, [store]);

    const clearHistory = useCallback(async () => {
        store.clearHistory();
    }, [store]);

    const removeFromHistory = useCallback(async (query: string) => {
        store.removeFromHistory(query);
    }, [store]);

    return (
        <SearchContext.Provider
            value={{
                searchHistory: store.searchHistory,
                addToHistory,
                clearHistory,
                removeFromHistory,
                activeFilters: store.activeFilters,
                setActiveFilters: store.setActiveFilters,
                highlightedMenuItemId: store.highlightedMenuItemId,
                setHighlightedMenuItemId: store.setHighlightedMenuItemId,
            }}
        >
            {children}
        </SearchContext.Provider>
    );
};

export const useSearch = () => {
    const context = useContext(SearchContext);
    if (!context) {
        throw new Error('useSearch must be used within SearchProvider');
    }
    return context;
};
