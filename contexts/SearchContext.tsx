import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const SEARCH_HISTORY_KEY = '@budgetwise_search_history';
const MAX_HISTORY_ITEMS = 10;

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

export interface SearchFilters {
    dietary?: ('vegetarian' | 'vegan' | 'gluten-free' | 'halal')[];
    maxDistance?: number; // in km
    minRating?: number;
    openNow?: boolean;
    priceRange?: { min: number; max: number };
}

const SearchContext = createContext<SearchContextType | undefined>(undefined);

export const SearchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [searchHistory, setSearchHistory] = useState<string[]>([]);
    const [activeFilters, setActiveFilters] = useState<SearchFilters>({});
    const [highlightedMenuItemId, setHighlightedMenuItemId] = useState<string | null>(null);

    // Load search history on mount
    useEffect(() => {
        loadSearchHistory();
    }, []);

    const loadSearchHistory = async () => {
        try {
            const stored = await AsyncStorage.getItem(SEARCH_HISTORY_KEY);
            if (stored) {
                const history = JSON.parse(stored);
                setSearchHistory(history);
            }
        } catch (error) {
            logger.error('[SearchContext] Error loading search history:', error);
        }
    };

    const addToHistory = useCallback(async (query: string) => {
        if (!query || query.trim().length === 0) return;

        const trimmedQuery = query.trim();
        
        try {
            // Calculate new history first
            const filtered = searchHistory.filter(item => item !== trimmedQuery);
            const newHistory = [trimmedQuery, ...filtered].slice(0, MAX_HISTORY_ITEMS);
            
            // Update state immediately for responsive UI
            setSearchHistory(newHistory);
            
            // Persist to storage (fire and forget with error logging)
            try {
                await AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(newHistory));
            } catch (storageError) {
                logger.error('[SearchContext] Error saving history to storage:', storageError);
                // Note: State is already updated, so UI remains consistent
                // Storage will be synced on next successful save
            }
        } catch (error) {
            logger.error('[SearchContext] Error adding to history:', error);
        }
    }, [searchHistory]);

    const clearHistory = useCallback(async () => {
        try {
            await AsyncStorage.removeItem(SEARCH_HISTORY_KEY);
            setSearchHistory([]);
        } catch (error) {
            logger.error('[SearchContext] Error clearing history:', error);
        }
    }, []);

    const removeFromHistory = useCallback(async (query: string) => {
        try {
            const newHistory = searchHistory.filter(item => item !== query);
            setSearchHistory(newHistory);
            
            try {
                await AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(newHistory));
            } catch (storageError) {
                logger.error('[SearchContext] Error saving history after removal:', storageError);
            }
        } catch (error) {
            logger.error('[SearchContext] Error removing from history:', error);
        }
    }, [searchHistory]);

    return (
        <SearchContext.Provider
            value={{
                searchHistory,
                addToHistory,
                clearHistory,
                removeFromHistory,
                activeFilters,
                setActiveFilters,
                highlightedMenuItemId,
                setHighlightedMenuItemId,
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
