# State Management Architecture

This document describes the state management architecture used in BudgetWise, which combines several modern libraries for optimal performance and developer experience.

## Overview

| Library | Purpose | Key Benefits |
|---------|---------|--------------|
| **TanStack Query** | Server state (data fetching) | Automatic caching, background refetching, loading states |
| **Zustand** | Client state (UI state) | Lightweight (1.4KB), no providers needed, DevTools |
| **React Hook Form** | Form state | Performance, minimal re-renders, easy validation |
| **Zod** | Schema validation | Type-safe, composable, great error messages |
| **MMKV** | Persistent storage | 30x faster than AsyncStorage |

## Directory Structure

```
├── hooks/
│   └── useQueries.ts      # TanStack Query hooks for data fetching
├── stores/
│   └── index.ts           # Zustand stores for client state
├── lib/
│   ├── queryClient.ts     # TanStack Query configuration
│   └── validations.ts     # Zod validation schemas
└── services/
    └── mmkvStorage.ts     # MMKV storage utilities
```

---

## TanStack Query (Server State)

Use TanStack Query for any data that comes from a server or API.

### Basic Usage

```tsx
import { useRestaurants, useRestaurant } from '@/hooks/useQueries';

function RestaurantList() {
  const { data: restaurants, isLoading, error } = useRestaurants();
  
  if (isLoading) return <LoadingSpinner />;
  if (error) return <ErrorMessage error={error} />;
  
  return (
    <FlatList
      data={restaurants}
      renderItem={({ item }) => <RestaurantCard restaurant={item} />}
    />
  );
}
```

### With Parameters

```tsx
function RestaurantDetail({ id }: { id: string }) {
  const { data: restaurant, isLoading } = useRestaurant(id);
  
  if (isLoading) return <LoadingSpinner />;
  
  return <RestaurantInfo restaurant={restaurant} />;
}
```

### Mutations

```tsx
import { useCreateReview } from '@/hooks/useQueries';

function ReviewForm({ restaurantId }: { restaurantId: string }) {
  const createReview = useCreateReview(restaurantId);
  
  const handleSubmit = async (data: ReviewData) => {
    await createReview.mutateAsync(data);
    // Cache is automatically invalidated
  };
  
  return (
    <Form onSubmit={handleSubmit}>
      {createReview.isPending && <LoadingOverlay />}
      {/* form fields */}
    </Form>
  );
}
```

### Available Hooks

| Hook | Purpose |
|------|---------|
| `useRestaurants()` | Fetch all restaurants |
| `useRestaurant(id)` | Fetch single restaurant |
| `useSearchRestaurants(query)` | Search restaurants |
| `useMenu(restaurantId)` | Fetch restaurant menu |
| `useReviews(restaurantId)` | Fetch restaurant reviews |
| `useFavoritesQuery()` | Fetch user favorites |
| `useToggleFavorite()` | Add/remove favorite |
| `useRecommendations()` | Fetch personalized recommendations |

---

## Zustand (Client State)

Use Zustand for UI state that doesn't come from a server.

### Direct Store Usage

```tsx
import { useSearchStore } from '@/stores';

function SearchBar() {
  // Only subscribe to what you need
  const searchQuery = useSearchStore((state) => state.searchQuery);
  const setSearchQuery = useSearchStore((state) => state.setSearchQuery);
  
  return (
    <TextInput
      value={searchQuery}
      onChangeText={setSearchQuery}
    />
  );
}
```

### With Context Wrapper (for backwards compatibility)

```tsx
import { useSearch } from '@/contexts/SearchContext';

function SearchHistory() {
  const { searchHistory, addToHistory, clearHistory } = useSearch();
  
  return (
    <View>
      {searchHistory.map((query) => (
        <Text key={query}>{query}</Text>
      ))}
      <Button onPress={clearHistory} title="Clear" />
    </View>
  );
}
```

### Available Stores

| Store | Purpose |
|-------|---------|
| `useSearchStore` | Search query, history, filters |
| `useMapFocusStore` | Map focus/navigation state |
| `useUIStore` | UI state (offline, toasts, sheets) |
| `usePreferencesStore` | User preferences (persisted) |

---

## React Hook Form + Zod (Forms)

Use for all forms with validation.

### Basic Form

```tsx
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginFormData } from '@/lib/validations';

function LoginForm() {
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginFormData) => {
    // data is fully typed and validated
    await signIn(data.email, data.password);
  };

  return (
    <View>
      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, onBlur, value } }) => (
          <ThemedInput
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.email?.message}
          />
        )}
      />
      <Button onPress={handleSubmit(onSubmit)} title="Login" />
    </View>
  );
}
```

### Available Schemas

| Schema | Fields |
|--------|--------|
| `loginSchema` | email, password |
| `registerSchema` | fullName, email, password, confirmPassword |
| `forgotPasswordSchema` | email |
| `resetPasswordSchema` | password, confirmPassword |
| `changePasswordSchema` | currentPassword, newPassword, confirmPassword |
| `submitSpotSchema` | name, address, latitude, longitude, etc. |
| `reviewSchema` | rating, title, content |
| `profileSchema` | fullName, email, phone |

---

## MMKV Storage

Use for fast persistent storage.

### Basic Usage

```tsx
import { storage, STORAGE_KEYS } from '@/services/mmkvStorage';

// Store a value
storage.set(STORAGE_KEYS.THEME, 'dark');

// Get a value
const theme = storage.getString(STORAGE_KEYS.THEME);

// Store an object (automatically serialized)
import { setItem, getItem } from '@/services/mmkvStorage';
setItem('user-preferences', { theme: 'dark', language: 'en' });
const prefs = getItem('user-preferences');
```

### Caching with Expiration

```tsx
import { cacheData, getCachedData } from '@/services/mmkvStorage';

// Cache with 5 minute expiration
cacheData('restaurants', data, 5 * 60 * 1000);

// Get cached data (returns null if expired)
const cached = getCachedData('restaurants');
```

### Typed Storage Helpers

```tsx
import { searchStorage, themeStorage, locationStorage } from '@/services/mmkvStorage';

// Search history
searchStorage.setHistory(['pizza', 'burger']);
const history = searchStorage.getHistory(); // string[]

// Theme preference
themeStorage.setTheme('dark');
const theme = themeStorage.getTheme(); // 'dark' | 'light' | 'system'

// User location
locationStorage.setLastLocation({ lat: 14.5, lng: 121.0 });
```

---

## Best Practices

### 1. Choose the Right Tool

| Scenario | Tool |
|----------|------|
| Data from API | TanStack Query |
| Search input value | Zustand |
| Form with validation | React Hook Form |
| Theme preference | MMKV (via Zustand persist) |

### 2. Minimize Re-renders

```tsx
// ❌ Bad - subscribes to entire store
const store = useSearchStore();

// ✅ Good - only subscribes to what you need
const searchQuery = useSearchStore((s) => s.searchQuery);
```

### 3. Use Query Keys Consistently

```tsx
import { queryKeys } from '@/lib/queryClient';

// Use predefined keys for consistency
useQuery({
  queryKey: queryKeys.restaurant(id),
  queryFn: () => fetchRestaurant(id),
});
```

### 4. Invalidate After Mutations

```tsx
import { invalidateRestaurant } from '@/lib/queryClient';

const mutation = useMutation({
  mutationFn: updateRestaurant,
  onSuccess: (data, variables) => {
    invalidateRestaurant(queryClient, variables.id);
  },
});
```

---

## Migration Guide

### From useState to Zustand

```tsx
// Before
const [searchQuery, setSearchQuery] = useState('');

// After
const searchQuery = useSearchStore((s) => s.searchQuery);
const setSearchQuery = useSearchStore((s) => s.setSearchQuery);
```

### From useEffect data fetching to TanStack Query

```tsx
// Before
const [data, setData] = useState(null);
const [loading, setLoading] = useState(true);

useEffect(() => {
  fetchData().then(setData).finally(() => setLoading(false));
}, []);

// After
const { data, isLoading } = useQuery({
  queryKey: ['data'],
  queryFn: fetchData,
});
```

### From manual form validation to Zod

```tsx
// Before
if (!email || !emailRegex.test(email)) {
  setError('Invalid email');
  return;
}

// After
const schema = z.object({
  email: z.string().email('Invalid email'),
});
// Validation happens automatically with zodResolver
```
