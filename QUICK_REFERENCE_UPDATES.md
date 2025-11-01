# 🎯 Quick Reference: Real-Time Updates & Map Navigation

## 🔄 Real-Time Review Updates

### How It Works:
1. User adds/edits review
2. Database trigger updates `average_rating` and `total_reviews`
3. App waits 500ms for trigger to complete
4. Fetches fresh data from database
5. Updates all affected components automatically

### Components That Auto-Update:
- ✅ Overview tab (rating display)
- ✅ Review tab (review list)
- ✅ Map markers
- ✅ Favorites list
- ✅ Recommendations list
- ✅ Restaurant cards

### Code Pattern:
```typescript
// In RestaurantDetailScreen.tsx & RestaurantBottomSheet.tsx
const handleReviewSuccess = async () => {
    await new Promise(resolve => setTimeout(resolve, 500));
    const updatedSpot = await getDiningSpotById(spot.id);
    if (updatedSpot) {
        const newSpot = { ...spot, ...updatedSpot };
        setSpot(newSpot);
        if (onSpotUpdate) onSpotUpdate(newSpot);
    }
    setRefreshKey(prev => prev + 1);
};
```

---

## 🗺️ Locate on Map Navigation

### Button Locations:
- Restaurant Detail Screen (floating button)
- Restaurant Bottom Sheet (action button)

### Navigation Flow:
```
User clicks "Locate on Map"
    ↓
Modal closes
    ↓
Navigate to Map tab with params
    ↓
Map finds restaurant in list
    ↓
Opens bottom sheet
    ↓
Centers camera on restaurant
```

### Parameters Passed:
- `spotId` - Restaurant ID
- `spotName` - Restaurant name
- `latitude` - Restaurant latitude
- `longitude` - Restaurant longitude

### Implementation:
```typescript
const handleNavigate = () => {
    onClose();
    setTimeout(() => {
        router.push({
            pathname: '/(tabs)',
            params: {
                screen: 'Map',
                spotId: spot.id,
                spotName: spot.name,
                latitude: spot.latitude.toString(),
                longitude: spot.longitude.toString(),
            }
        } as any);
    }, 100);
};
```

---

## 🎨 Parent Component Integration

### Map.tsx:
```typescript
const handleSpotUpdate = useCallback((updatedSpot: DiningSpot) => {
    setDiningSpots(prev => prev.map(s => s.id === updatedSpot.id ? updatedSpot : s));
    setSelectedSpot(prev => prev?.id === updatedSpot.id ? updatedSpot : prev);
}, []);

<RestaurantBottomSheet 
    spot={selectedSpot}
    onSpotUpdate={handleSpotUpdate}
/>
```

### FavoriteScreen.tsx:
```typescript
const handleSpotUpdate = (updatedSpot: DiningSpot) => {
    setSelectedRestaurant(updatedSpot);
    refreshFavorites();
};

<RestaurantDetailScreen
    spot={selectedRestaurant}
    onSpotUpdate={handleSpotUpdate}
/>
```

### RecommendedScreen.tsx:
```typescript
const handleSpotUpdate = (updatedSpot: DiningSpot) => {
    setSelectedRestaurant(updatedSpot);
    setRecommendations(prev => prev.map(r => r.id === updatedSpot.id ? updatedSpot : r));
};

<RestaurantDetailScreen
    spot={selectedRestaurant}
    onSpotUpdate={handleSpotUpdate}
/>
```

---

## 📊 Data Flow Diagram

```
┌─────────────────────────────────────────────────────────┐
│                     User Action                         │
│              (Add/Edit/Delete Review)                   │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│              Database Trigger Fires                     │
│    update_restaurant_rating_stats()                     │
│    - Calculates new average_rating                      │
│    - Updates total_reviews                              │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│         App Waits 500ms (trigger completion)            │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│        Fetch Fresh Data from Database                   │
│        getDiningSpotById(spotId)                        │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│            Update Local Component State                 │
│            setSpot(updatedSpot)                         │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│          Notify Parent Component                        │
│          onSpotUpdate(updatedSpot)                      │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│        Parent Updates Its State/List                    │
│        - Map updates markers                            │
│        - Favorites refreshes list                       │
│        - Recommendations updates cards                  │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│              UI Reflects Changes                        │
│              User sees updated ratings                  │
└─────────────────────────────────────────────────────────┘
```

---

## 🐛 Debugging Tips

### If Reviews Don't Update:
1. Check database trigger is installed: `20241020_add_review_rating_triggers.sql`
2. Check 500ms delay is sufficient
3. Verify `getDiningSpotById` returns updated data
4. Check console logs for errors

### If Map Navigation Fails:
1. Verify params are passed correctly
2. Check `diningSpots` array is populated
3. Ensure `spotId` matches exactly
4. Check console logs: `[Map] Navigated to spot:`

### Console Logging:
```typescript
// Add these for debugging
console.log('[RestaurantDetail] Navigating to map with spot:', {
    id: spot.id,
    name: spot.name,
    lat: spot.latitude,
    lng: spot.longitude
});

console.log('[Map] Navigated to spot:', spot.name);
console.log('[Map] Camera centered on:', { lat, lng });
```

---

## ✅ Testing Checklist

### Real-Time Updates:
- [ ] Add review → Rating updates in Overview tab
- [ ] Add review → Review count increases
- [ ] Edit review → New rating shows immediately
- [ ] Delete review → Rating recalculates
- [ ] Add review from Map → Marker updates
- [ ] Add review from Favorites → Card updates
- [ ] Add review from Recommended → Card updates

### Map Navigation:
- [ ] Click "Locate on Map" from Detail Screen
- [ ] Click navigation from Favorites card
- [ ] Click from Recommended card
- [ ] Bottom sheet opens on correct restaurant
- [ ] Camera centers on correct location
- [ ] Can add review from Map bottom sheet

### Edge Cases:
- [ ] First review on restaurant (rating goes from 0)
- [ ] Last review deleted (rating goes to 0)
- [ ] Quick succession of reviews
- [ ] Navigation while another bottom sheet is open
- [ ] Network errors handled gracefully

---

## 📝 Maintenance Notes

### When Adding New Screens:
1. Import `DiningSpot` type
2. Add `onSpotUpdate` prop to modal/detail components
3. Implement handler to update local state
4. Pass handler to child components

### When Modifying Review Flow:
1. Keep 500ms delay for trigger completion
2. Always fetch fresh data after review changes
3. Update both local and parent state
4. Trigger refresh for review list

### Database Dependencies:
- Trigger: `update_restaurant_rating_stats()`
- Tables: `reviews`, `dining_spots`
- Columns: `average_rating`, `total_reviews`
