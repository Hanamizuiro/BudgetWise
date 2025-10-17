# BudgetWise - Technical Documentation

## Project Overview

BudgetWise is a React Native application built with Expo that helps users discover and manage dining spots within their budget, featuring advanced navigation, reviews, and community features.

## Tech Stack

- **Framework**: React Native + Expo SDK 54
- **Router**: Expo Router (file-based routing)
- **Database**: Supabase (PostgreSQL + Authentication)
- **Maps**: Mapbox (@rnmapbox/maps v10.x)
- **State Management**: React Context API
- **Styling**: StyleSheet API with custom theming
- **UI Components**: Custom ThemedComponents library
- **Location**: expo-location with real-time GPS tracking
- **Image Picker**: expo-image-picker for avatar uploads

## Architecture

### File Structure

```
app/
├── (auth)/              # Authentication screens (login, register, forgot-password)
├── (tabs)/              # Main tab navigation
│   ├── Map.tsx          # Main map with restaurant markers
│   ├── FavoriteScreen.tsx
│   ├── DiscussionScreen.tsx
│   └── ProfileScreen.tsx
├── _layout.tsx          # Root layout with providers
└── modal.tsx            # Example modal screen

components/
├── common/              # Shared components
├── features/            # Feature-specific components
│   ├── map/
│   ├── restaurant/
│   └── reviews/
└── ui/                  # Reusable UI components

contexts/
├── AuthContext.tsx      # Authentication state
├── ThemeContext.tsx     # Theme management (light/dark)
├── FavoritesContext.tsx # Favorites management
└── index.ts

services/
├── supabase.ts          # Supabase client configuration
├── authService.ts       # Authentication operations
├── restaurantService.ts # Restaurant data fetching
├── reviewService.ts     # Review CRUD operations
├── favoritesService.ts  # Favorites management
└── profileService.ts    # User profile operations

constants/
└── theme.config.ts      # Theme colors, typography, spacing
```

### Key Features

#### 1. **Advanced Map Navigation**
- Google Maps-like 3D navigation (60° pitch)
- Turn-by-turn directions with NavigationPanel
- Real-time GPS tracking with heading
- Dual-layer route rendering (outline + main line)
- Dynamic map styles (navigation-day-v1 vs streets-v12)
- Banner and voice instructions from Mapbox Directions API

#### 2. **Restaurant Discovery**
- Interactive map with restaurant markers
- Search and filter by budget
- Sort by: Default, Closest, Highest Rated
- Restaurant details in BottomSheet (Overview, Reviews, Discussion)
- Favorites management

#### 3. **Dark Mode Support**
- Complete theme system with light/dark modes
- AsyncStorage persistence
- Theme toggle in ProfileScreen
- 40+ color definitions per theme
- Automatic system theme detection

#### 4. **Authentication**
- Email/password authentication via Supabase
- OAuth support (Google sign-in ready)
- Protected routes with AuthContext
- Profile management with avatar upload

#### 5. **Reviews & Community**
- Write and manage reviews
- Rate restaurants
- Mark reviews as helpful
- Community discussions (coming soon)

## Database Schema

### Profiles Table
```sql
- id (uuid, primary key)
- user_id (uuid, foreign key to auth.users)
- email (text)
- full_name (text)
- avatar_url (text)
- budget (numeric)
- created_at (timestamp)
- updated_at (timestamp)
```

### Reviews Table
```sql
- id (uuid, primary key)
- user_id (uuid, foreign key)
- restaurant_id (text)
- rating (integer, 1-5)
- comment (text)
- helpful_count (integer)
- created_at (timestamp)
- updated_at (timestamp)
```

### Favorites Table
```sql
- id (uuid, primary key)
- user_id (uuid, foreign key)
- restaurant_id (text)
- created_at (timestamp)
```

## Environment Variables

Required in `.env` file:

```bash
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your_mapbox_token
```

## Development Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment**:
   - Copy `.env.example` to `.env`
   - Add your Supabase and Mapbox credentials

3. **Run development server**:
   ```bash
   npx expo start
   ```

4. **Run on device**:
   - iOS: Press `i` or use Expo Go app
   - Android: Press `a` or use Expo Go app

## Building for Production

### EAS Build (Recommended)

1. **Install EAS CLI**:
   ```bash
   npm install -g eas-cli
   ```

2. **Configure EAS**:
   ```bash
   eas build:configure
   ```

3. **Build Android APK**:
   ```bash
   eas build -p android --profile preview
   ```

4. **Build for Production**:
   ```bash
   eas build -p android --profile production
   ```

## Theming System

### Theme Configuration

Defined in `constants/theme.config.ts`:

```typescript
{
  colors: {
    primary, secondary, background, surface, text, textSecondary,
    border, error, success, warning, info, ...
  },
  typography: {
    h1, h2, h3, h4, body, caption, small
  },
  spacing: {
    xs, sm, md, lg, xl, xxl
  },
  shadows: {
    sm, md, lg
  }
}
```

### Using Themed Components

```typescript
import { ThemedText, ThemedButton, ThemedInput } from '@/components/ui/ThemedComponents';

<ThemedText variant="h1">Hello World</ThemedText>
<ThemedButton variant="primary" onPress={handlePress}>
  Click Me
</ThemedButton>
```

## Performance Optimizations

1. **Mapbox**: Uses requestAnimationFrame for smooth BottomSheet transitions
2. **Location**: Throttled updates (2-second intervals, 2-meter threshold)
3. **Images**: Optimized with expo-image-picker (0.8 quality, 1:1 aspect)
4. **Route Rendering**: Dual-layer optimization with outline and main line
5. **Component Memoization**: Strategic use of React.memo and useCallback

## Known Issues & Limitations

1. **EAS Build on Windows**: Git clone issues with certain drive paths
   - **Workaround**: Use Expo Dashboard (expo.dev) or WSL
   
2. **Mapbox TypeScript Definitions**: Pre-existing type warnings (don't affect runtime)

3. **Avatar Upload**: Supabase Storage integration pending (TODO in ProfileScreen)

## Future Enhancements

- [ ] Supabase Storage integration for avatar uploads
- [ ] Voice navigation announcements
- [ ] Route recalculation when user deviates
- [ ] Multi-stop routing with waypoints
- [ ] Offline map caching
- [ ] Route preferences (avoid tolls, bike paths, etc.)
- [ ] Community discussions full implementation
- [ ] Social features (follow users, share reviews)
- [ ] Push notifications for favorites updates

## Contributing

1. Create a feature branch from `main`
2. Follow the existing code structure and naming conventions
3. Use TypeScript with proper type definitions
4. Ensure all components use the theme system
5. Test on both iOS and Android
6. Update documentation for significant changes

## Support & Resources

- **Expo Docs**: https://docs.expo.dev
- **Mapbox React Native**: https://github.com/rnmapbox/maps
- **Supabase Docs**: https://supabase.com/docs
- **React Navigation**: https://reactnavigation.org

---

Last Updated: October 17, 2025
