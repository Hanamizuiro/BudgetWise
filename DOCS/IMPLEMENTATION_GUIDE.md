# Implementation Guide - Code Review Recommendations

**Quick Links**: [Critical Issues](#critical-fixes) | [Major Issues](#major-fixes) | [Minor Improvements](#minor-fixes)

---

## 🔴 Critical Fixes

### Fix #1: Conditional Development Logging

**File**: `app/_layout.tsx`

**Current Code** (lines 114-117):
```tsx
console.log('[Deep Link] Token info:', {
  hasAccessToken: !!accessToken,
  hasRefreshToken: !!refreshToken,
  type,
});
```

**Fix**:
```tsx
if (__DEV__) {
  console.log('[Deep Link] Token info:', {
    hasAccessToken: !!accessToken,
    hasRefreshToken: !!refreshToken,
    type,
  });
}
```

**Explanation**: `__DEV__` is automatically available in React Native and Expo. This ensures logging is stripped from production builds.

---

### Fix #2: Remove Polling Interval (Performance Critical)

**File**: `app/_layout.tsx` (lines 180-191)

**Current Code**:
```tsx
useEffect(() => {
  const interval = setInterval(async () => {
    try {
      const completed = await AsyncStorage.getItem('hasCompletedOnboarding');
      setHasCompletedOnboarding(completed === 'true');
    } catch (error) {
      console.error('Error checking onboarding status:', error);
    }
  }, 500);

  return () => clearInterval(interval);
}, []);
```

**Fix**: Delete this entire useEffect block.

**Explanation**: 
- Already handled by the first `checkOnboarding` useEffect (lines 173-188)
- Polling 2x/second is wasteful
- Event-driven model in NavigationLogic handles state changes

**Impact**: Saves ~43,200 AsyncStorage reads per hour.

---

### Fix #3: CSRF Protection for OAuth

**File**: `services/authService.ts`

**Create new helper**:
```tsx
// Add at top of authService.ts
const OAUTH_STATE_KEY = 'oauth_state_token';

export const generateOAuthState = (): string => {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
};

export const storeOAuthState = async (state: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(OAUTH_STATE_KEY, state);
  } catch (error) {
    console.error('Failed to store OAuth state:', error);
    throw error;
  }
};

export const validateOAuthState = async (returnedState: string): Promise<boolean> => {
  try {
    const storedState = await AsyncStorage.getItem(OAUTH_STATE_KEY);
    const isValid = storedState === returnedState && !!storedState;
    
    // Clear state after validation (one-time use)
    if (isValid) {
      await AsyncStorage.removeItem(OAUTH_STATE_KEY);
    }
    
    return isValid;
  } catch (error) {
    console.error('OAuth state validation failed:', error);
    return false;
  }
};
```

**Update OAuth Flow**:
```tsx
// In signInWithGoogle() - before opening browser
const state = generateOAuthState();
await storeOAuthState(state);

// Then in OAuth URL:
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    skipBrowserRedirect: false,
    queryParams: {
      state: state,  // ✅ Include state parameter
    },
  },
});

// On callback:
if (result.type === 'success' && 'url' in result) {
  const url = new URL(result.url);
  const returnedState = url.searchParams.get('state');
  
  const isValidState = await validateOAuthState(returnedState || '');
  if (!isValidState) {
    return {
      user: null,
      session: null,
      error: new Error('CSRF validation failed'),
    };
  }
  
  // Safe to proceed with authentication
  // ...existing code
}
```

**Explanation**: Prevents OAuth redirection attacks by validating state parameter.

---

## 🟠 Major Fixes

### Fix #4: Type-Safe Router Utility

**Create**: `utils/navigation.ts`
```tsx
// ✅ New file: utils/navigation.ts
export const Routes = {
  // Auth routes
  LOGIN: '/(auth)/login' as const,
  REGISTER: '/(auth)/register' as const,
  RESET_PASSWORD: '/(auth)/reset-password' as const,
  
  // Onboarding routes
  ONBOARDING: '/(onboarding)' as const,
  PREFERENCES: '/(onboarding)/preferences' as const,
  
  // Tab routes
  TABS: '/(tabs)' as const,
  FOR_YOU: '/(tabs)/ForYou' as const,
  MAP: '/(tabs)/Map' as const,
  FAVORITES: '/(tabs)/Favorites' as const,
  PROFILE: '/(tabs)/Profile' as const,
  
  // Other routes
  SETTINGS: '/settings' as const,
  ADMIN: '/admin' as const,
} as const;

export type AppRoute = typeof Routes[keyof typeof Routes];

/**
 * Type-safe router hook
 */
export const useAppRouter = () => {
  const router = useRouter();
  
  return {
    push: (route: AppRoute) => router.push(route as any),
    replace: (route: AppRoute) => router.replace(route as any),
    back: () => router.back(),
  };
};
```

**Update Preferences Screen**:
```tsx
// In app/(onboarding)/preferences.tsx
import { Routes, useAppRouter } from '@/utils/navigation';

export default function PreferencesScreen() {
  // Replace router with:
  const { replace } = useAppRouter();
  
  // Then use:
  replace(Routes.FOR_YOU);  // ✅ Type-safe, no casting needed
}
```

**Update For You Screen**:
```tsx
// In app/(tabs)/RecommendedScreen.tsx
import { Routes, useAppRouter } from '@/utils/navigation';

const router = useAppRouter();
// Usage:
router.push(Routes.MAP);
router.replace(Routes.FOR_YOU);
```

---

### Fix #5: Standardize DiningSpot Type Handling

**Update favoritesService.ts**:
```tsx
// Change the return type from dining_spots to dining_spot (singular)
export type Favorite = {
  id: string;
  user_id: string;
  restaurant_id: string;
  created_at: string;
  dining_spot: DiningSpot | null;  // ✅ Singular, always single object or null
};

// Update query to ensure single object:
export const getFavorites = async (
  userId: string
): Promise<{ data: Favorite[]; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('user_favorites')
      .select(`
        id,
        user_id,
        restaurant_id,
        created_at,
        dining_spots!user_favorites_restaurant_id_fkey (
          id,
          name,
          description,
          latitude,
          longitude,
          price_range,
          min_price,
          max_price,
          price_range_text,
          average_rating,
          total_reviews,
          image_url,
          logo_image,
          food_category,
          address,
          phone,
          foodpanda_url,
          website,
          hours
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching favorites:', error);
      return { data: [], error: new Error(error.message) };
    }

    // ✅ Normalize to singular dining_spot
    const normalizedData = (data || []).map(fav => ({
      ...fav,
      dining_spot: Array.isArray(fav.dining_spots) 
        ? fav.dining_spots[0] || null 
        : fav.dining_spots || null,
      // Remove the dining_spots key to avoid confusion
    })) as Favorite[];

    return { data: normalizedData, error: null };
  } catch (error) {
    console.error('Unexpected error fetching favorites:', error);
    return {
      data: [],
      error: error instanceof Error ? error : new Error('Failed to fetch favorites'),
    };
  }
};
```

**Update FavoriteScreen.tsx**:
```tsx
// Simplified rendering
const renderFavoriteCard = ({ item }: { item: Favorite }) => {
  // ✅ No type confusion - always a single object or null
  if (!item.dining_spot) {
    return null;
  }
  
  const restaurant = item.dining_spot;
  
  return (
    <TouchableOpacity 
      style={[styles.card, { 
        backgroundColor: theme.colors.surface, 
        borderColor: theme.colors.border,
        ...theme.shadows.md 
      }]}
      onPress={() => handleCardPress(restaurant)}
      activeOpacity={0.8}
    >
      {/* Content using restaurant directly */}
    </TouchableOpacity>
  );
};
```

---

### Fix #6: Remove Debug Console Logs

**Create**: `utils/logger.ts`
```tsx
/**
 * Centralized logging utility for development
 * All logs are stripped from production builds
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  level: LogLevel;
  tag: string;
  message: string;
  data?: any;
  timestamp: string;
}

class Logger {
  private logs: LogEntry[] = [];
  private readonly MAX_LOGS = 100;

  private log(level: LogLevel, tag: string, message: string, data?: any) {
    if (!__DEV__) return;

    const entry: LogEntry = {
      level,
      tag,
      message,
      data,
      timestamp: new Date().toISOString(),
    };

    this.logs.push(entry);
    if (this.logs.length > this.MAX_LOGS) {
      this.logs.shift();
    }

    const consoleMethod = level === 'error' ? console.error : console.log;
    const prefix = `[${tag}]`;
    
    if (data !== undefined) {
      consoleMethod(`${prefix} ${message}`, data);
    } else {
      consoleMethod(`${prefix} ${message}`);
    }
  }

  debug(tag: string, message: string, data?: any) {
    this.log('debug', tag, message, data);
  }

  info(tag: string, message: string, data?: any) {
    this.log('info', tag, message, data);
  }

  warn(tag: string, message: string, data?: any) {
    this.log('warn', tag, message, data);
  }

  error(tag: string, message: string, error?: Error | any) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    this.log('error', tag, message, { error: errorMessage });
  }

  getLogs(): LogEntry[] {
    return this.logs;
  }

  clearLogs() {
    this.logs = [];
  }
}

export const logger = new Logger();
```

**Update FavoritesContext.tsx** - Remove all console.logs:
```tsx
// ❌ REMOVE all lines like:
console.log('[Favorites] Adding favorite for restaurant:', restaurantId);
console.log('[Favorites] Current favorites count:', favorites.length);
console.log('[Favorites] Optimistic update - adding temp favorite');

// ✅ REPLACE with (if really needed for debugging):
logger.debug('Favorites', 'Adding favorite', { restaurantId });
logger.debug('Favorites', 'Current count', { count: favorites.length });
```

**Same for other services**:
- `restaurantService.ts` - 15+ console.logs to remove
- `authService.ts` - 25+ console.logs to remove
- `Map.tsx` - 30+ console.logs to remove

---

## 🟡 Minor Improvements

### Fix #7: Clean Dead Code

**File**: `tsconfig.json`

**Current**:
```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": [
    "**/*.ts",
    "**/*.tsx",
    ".expo/types/**/*.ts",
    "expo-env.d.ts",
    "components/BudgetInput.tsx",  // ❌ Dead file?
    "app/(tabs)/Map.tsx.backup"    // ❌ Dead file?
  ]
}
```

**Fix**:
```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": [
    "**/*.ts",
    "**/*.tsx",
    ".expo/types/**/*.ts",
    "expo-env.d.ts"
  ]
}
```

**Action**: 
- Verify `components/BudgetInput.tsx` is not imported anywhere
- Verify `app/(tabs)/Map.tsx.backup` is not needed
- Delete the files or explain why they're kept

---

### Fix #8: Improve Error Boundary

**File**: `app/_layout.tsx` (ErrorBoundary class)

**Current**:
```tsx
class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  // ...
  render() {
    if (this.state.hasError) {
      return (
        <View style={errorStyles.container}>
          <Text style={errorStyles.title}>Something went wrong</Text>
          <Text style={errorStyles.message}>
            {this.state.error?.message || 'An unexpected error occurred'}
          </Text>
          <Text style={errorStyles.detail}>Please restart the app</Text>
        </View>
      );
    }
    return this.props.children;
  }
}
```

**Improved**:
```tsx
class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    logger.error('ErrorBoundary', 'Caught error', error);
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    // Send to error tracking service (Sentry, etc.)
    logger.error('ErrorBoundary', 'Component stack', errorInfo);
  }

  private getRecoveryAction = () => {
    const msg = this.state.error?.message || '';
    
    if (msg.includes('Network') || msg.includes('fetch')) {
      return 'Check your internet connection';
    }
    if (msg.includes('Auth') || msg.includes('Session')) {
      return 'Please sign in again';
    }
    return 'Try restarting the app';
  };

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={[errorStyles.container, { backgroundColor: '#fff' }]}>
          <Ionicons name="alert-circle-outline" size={60} color="#ff6b6b" />
          <Text style={errorStyles.title}>Oops!</Text>
          <Text style={errorStyles.message}>
            {this.state.error?.message || 'An unexpected error occurred'}
          </Text>
          <Text style={errorStyles.detail}>
            {this.getRecoveryAction()}
          </Text>
          <TouchableOpacity 
            style={errorStyles.button}
            onPress={this.handleReset}
          >
            <Text style={errorStyles.buttonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

// Add to errorStyles:
button: {
  marginTop: 20,
  paddingHorizontal: 24,
  paddingVertical: 12,
  backgroundColor: '#0a7ea4',
  borderRadius: 8,
},
buttonText: {
  color: '#fff',
  fontSize: 16,
  fontWeight: '600',
},
```

---

### Fix #9: Add Preference Retry Logic

**File**: `app/(onboarding)/preferences.tsx`

```tsx
const [retryCount, setRetryCount] = useState(0);
const MAX_RETRIES = 3;

const completeSurvey = async (categories: string[]) => {
  if (!user) {
    router.replace(Routes.FOR_YOU);
    return;
  }

  setIsSaving(true);
  try {
    await persistPreferences(user.id, categories);
    await markPreferencesCompleted(user.id);
    setRetryCount(0); // Reset on success
    router.replace(Routes.FOR_YOU);
  } catch (error) {
    logger.error('PreferencesScreen', 'Survey completion failed', error);
    
    if (retryCount < MAX_RETRIES) {
      // Offer retry option
      Alert.alert(
        'Save Failed',
        'We couldn\'t save your preferences. Try again?',
        [
          {
            text: 'Skip',
            onPress: () => {
              setRetryCount(0);
              router.replace(Routes.FOR_YOU);
            },
          },
          {
            text: 'Retry',
            onPress: () => {
              setRetryCount(prev => prev + 1);
              completeSurvey(categories); // Retry
            },
          },
        ]
      );
    } else {
      // Too many retries
      Alert.alert(
        'Error',
        'Failed to save preferences after multiple attempts. Please try again later.'
      );
    }
  } finally {
    setIsSaving(false);
  }
};
```

---

### Fix #10: Add Comment to Map Effect Dependencies

**File**: `app/(tabs)/Map.tsx` (lines 115-131)

```tsx
// Fetch data based on price range and sort changes
// NOTE: userLocation is NOT in dependencies to avoid refetching on every location update
// NOTE: user object is NOT in dependencies - only user?.id to avoid refresh on metadata changes
useEffect(() => {
  const userId = user?.id;
  const fetchSpots = async () => {
    try {
      if (sortBy === 'recommended' && userId) {
        const recommendedSpots = await getPersonalizedRecommendations(userId);
        if (recommendedSpots && recommendedSpots.length > 0) {
          setDiningSpots(recommendedSpots);
        }
      } else {
        const spots = await getDiningSpots(priceRange, sortBy, userLocation);
        setDiningSpots(spots);
      }
    } catch (error) {
      console.error('[Map] Error fetching dining spots:', error);
      const spots = await getDiningSpots(undefined, 'none', userLocation);
      setDiningSpots(spots);
    }
  };
  fetchSpots();
  
  // IMPORTANT: Dependencies are intentionally specific:
  // - user?.id: Changes when user logs in/out (need re-fetch)
  // - priceRange: User changed budget filter
  // - sortBy: User changed sort option
  // 
  // NOT included:
  // - userLocation: Changes every 2 seconds, would cause constant re-fetches
  // - user (full object): Changes on metadata updates, would refresh map
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [priceRange, sortBy, user?.id]);
```

---

## ✅ Validation Checklist

After implementing all fixes, verify:

- [ ] App builds without warnings: `npm run lint`
- [ ] No console errors on startup
- [ ] Preferences flow completes without refresh loop
- [ ] "Locate on Map" button is visible and works
- [ ] Dark mode works on all screens
- [ ] No memory leaks (check React DevTools)
- [ ] Routing is type-safe (no more `as any`)
- [ ] No dead code in codebase
- [ ] OAuth flow validates CSRF state
- [ ] Development logs don't appear in production

---

## 📊 Implementation Timeline

| Phase | Tasks | Time | Priority |
|-------|-------|------|----------|
| **Phase 1** | CSRF, Dev Logging, Remove Polling | 1 hour | 🔴 Critical |
| **Phase 2** | Type-safe router, RLS audit | 1.5 hours | 🟠 High |
| **Phase 3** | Fix type handling, Error boundary | 1 hour | 🟠 Medium |
| **Phase 4** | Logger utility, Remove console.logs | 2 hours | 🟡 Low |
| **Phase 5** | Test & QA | 2 hours | ✅ Required |

**Total Estimated Time**: 7.5 hours

---

## 🧪 Testing After Each Fix

```bash
# After CSRF fix:
npm run lint
npx expo run:android  # Test OAuth flow

# After removing polling:
# Check battery drain - should be lower

# After type-safe router:
npm run lint  # Should have no errors

# After logger implementation:
# Verify no console logs in production build

# Final validation:
npm run lint
npm run ios
npm run android
```

---

*Implementation Guide Created: November 1, 2025*
