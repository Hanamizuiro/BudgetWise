import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type MapFocusPayload = {
    spotId: string;
    latitude?: number;
    longitude?: number;
    spotName?: string;
    autoNavigate?: boolean;
};

export type MapFocusRequest = MapFocusPayload & {
    id: string;
    requestedAt: number;
};

type MapFocusContextValue = {
    request: MapFocusRequest | null;
    focusOnSpot: (payload: MapFocusPayload) => void;
    clearRequest: () => void;
};

const MapFocusContext = createContext<MapFocusContextValue | undefined>(undefined);

export const MapFocusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [request, setRequest] = useState<MapFocusRequest | null>(null);

    const focusOnSpot = useCallback((payload: MapFocusPayload) => {
        setRequest({
            ...payload,
            id: `${payload.spotId}-${Date.now()}`,
            requestedAt: Date.now(),
        });
    }, []);

    const clearRequest = useCallback(() => {
        setRequest(null);
    }, []);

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
