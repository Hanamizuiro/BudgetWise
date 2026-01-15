import { MapFocusPayload, MapFocusRequest, useMapFocusStore } from '@/stores';
import React, { createContext, useContext, useMemo } from 'react';

// Re-export types from stores for compatibility
export type { MapFocusPayload, MapFocusRequest };

type MapFocusContextValue = {
    request: MapFocusRequest | null;
    focusOnSpot: (payload: MapFocusPayload) => void;
    clearRequest: () => void;
};

const MapFocusContext = createContext<MapFocusContextValue | undefined>(undefined);

/**
 * MapFocusProvider - Wrapper that bridges the Zustand store to the Context API
 * This maintains backwards compatibility while using the more performant Zustand store
 */
export const MapFocusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { request, focusOnSpot, clearRequest } = useMapFocusStore();

    const value = useMemo(() => ({ request, focusOnSpot, clearRequest }), [request, focusOnSpot, clearRequest]);

    return (
        <MapFocusContext.Provider value={value}>
            {children}
        </MapFocusContext.Provider>
    );
};

export const useMapFocus = (): MapFocusContextValue => {
    const context = useContext(MapFocusContext);
    if (!context) {
        throw new Error('useMapFocus must be used within a MapFocusProvider');
    }
    return context;
};
