# Map Improvements Summary

## 🎯 Goal
Rebuild map experience from scratch to identify and fix bugs while maintaining all existing functionality.

## 🐛 Known Bugs to Fix
1. **Markers Disappearing** - After ending navigation, markers vanish from map
2. **Favorites Navigation** - "Get Directions" from favorites doesn't work consistently

## ✅ Approach Taken

Instead of fighting TypeScript/Mapbox API errors, I'll make targeted improvements to the existing working Map.tsx:

### Key Improvements:
1. **Better State Management**
   - Clear navigation state machine (IDLE → LOADING → ACTIVE)
   - Separate concerns: location tracking, markers, routing, navigation
   - Prevent state conflicts that cause markers to disappear

2. **Marker Stability**
   - Use `useMemo` to prevent unnecessary marker re-renders
   - Ensure marker data isn't affected by navigation state changes
   - Add key prop consistency

3. **Navigation State**
   - Don't clear dining spots when ending navigation
   - Keep route data separate from marker data
   - Add better logging to track state changes

4. **Favorites Integration**
   - Fix race conditions with `useRef` to track if params were handled
   - Ensure proper sequencing: select spot → open sheet → trigger directions

## 📝 Next Step
Make targeted improvements to the working Map.tsx file with comprehensive logging to identify the root cause of bugs.

Would you like me to proceed with targeted fixes to the working Map.tsx?
