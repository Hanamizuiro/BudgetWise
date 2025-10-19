# 🔍 MAP BUG ANALYSIS

## Bug #1: Markers Disappearing After Navigation Ends

### Root Cause Investigation

Looking at the current code at lines 267-293:

```typescript
const handleEndNavigation = useCallback(() => {
    console.log('handleEndNavigation - Before clear:', { 
        diningSpots: diningSpots.length,
        selectedSpot: selectedSpot?.id 
    });
    
    setIsNavigating(false);
    setRouteGeoJSON(null);
    setRouteSteps([]);
    setCurrentStepIndex(0);
    setDistanceToDestination(null);
    setSelectedSpot(null);  // ← This clears selection
    sheetRef.current?.close();

    if (cameraRef.current) {
        cameraRef.current.setCamera({
            zoomLevel: 15,
            pitch: 0,
            animationDuration: 1000,
        });
    }

    console.log('handleEndNavigation - After clear:', { diningSpots: diningSpots.length });

    Alert.alert('Navigation Ended', 'Route has been cleared from the map.');
}, [diningSpots, selectedSpot]);
```

### Hypothesis

The `diningSpots` array is NOT being cleared (logs show same length before/after).

**Possible causes:**
1. **MapView re-render issue**: Changing `styleURL` from navigation-day-v1 to streets-v12 might cause MarkerView components to unmount
2. **Camera animation interference**: The camera setCamera() call might interfere with marker rendering
3. **Conditional rendering bug**: Check if markers are wrapped in conditional that depends on navigation state

### Testing Strategy

1. Add console.log INSIDE the marker map() function to see if it's being called
2. Check if MapView styleURL change causes re-mount
3. Verify markers array is stable across renders
4. Test if removing styleURL change fixes markers

## Bug #2: Favorites "Get Directions" Not Working

### Current Implementation

Lines 158-170:
```typescript
useEffect(() => {
    if (params.spotId && diningSpots.length > 0) {
        const spot = diningSpots.find(s => s.id === params.spotId);
        if (spot) {
            handleMarkerPress(spot);
            // Optionally center the map on the selected restaurant
            if (params.latitude && params.longitude) {
                cameraRef.current?.setCamera({
                    centerCoordinate: [Number(params.longitude), Number(params.latitude)],
                    zoomLevel: 16,
                    animationDuration: 1000,
                });
            }
        }
    }
}, [params.spotId, diningSpots, params.latitude, params.longitude, handleMarkerPress]);
```

Lines 237-246:
```typescript
useEffect(() => {
    if (params.autoNavigate === 'true' && selectedSpot) {
        // Small delay to ensure bottom sheet is open
        setTimeout(() => {
            handleGetDirections();
        }, 500);
    }
}, [params.autoNavigate, selectedSpot, handleGetDirections]);
```

### Issues

1. **Race condition**: autoNavigate effect might fire before selectedSpot is set
2. **No debouncing**: params effects might fire multiple times
3. **Missing cleanup**: No way to track if params were already handled

### Fix Strategy

Use `useRef` to track if params were handled:
```typescript
const hasHandledParamsRef = useRef(false);

useEffect(() => {
    if (hasHandledParamsRef.current) return;
    
    if (params.spotId && diningSpots.length > 0) {
        const spot = diningSpots.find(s => s.id === params.spotId);
        if (spot) {
            hasHandledParamsRef.current = true;
            // ... handle navigation
        }
    }
}, [params.spotId, diningSpots]);

// Reset when params change
useEffect(() => {
    hasHandledParamsRef.current = false;
}, [params.spotId]);
```

## Next Actions

1. ✅ Add comprehensive logging to marker rendering
2. ✅ Test styleURL change theory
3. ✅ Add ref-based param handling
4. ✅ Test fixes on device
