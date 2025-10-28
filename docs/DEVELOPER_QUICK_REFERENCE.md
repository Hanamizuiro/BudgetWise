# BudgetWise Developer Quick Reference 👨‍💻

**Quick lookup guide for developers**

---

## 🚀 Quick Start

```bash
# Clone
git clone https://github.com/Hanamizuiro/BudgetWise.git
cd BudgetWise

# Install
npm install

# Env setup
cp .env.example .env.local
# Edit .env.local with your credentials

# Start
npx expo start --clear

# iOS
Press i

# Android
Press a
```

---

## 📁 Key Files & Folders

| Path | Purpose |
|------|---------|
| `app/` | Expo Router screens |
| `services/` | Business logic & API calls |
| `components/` | Reusable components |
| `contexts/` | State management |
| `constants/theme.ts` | Design tokens |
| `supabase/migrations/` | Database schema |
| `docs/` | Documentation |

---

## 🎨 Component Template

### Basic Component
```tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

export default function MyComponent() {
    const { theme } = useTheme();

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            <Text style={[styles.text, { color: theme.colors.text }]}>
                Hello World
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 16,
    },
    text: {
        fontSize: 16,
        fontWeight: '600',
    },
});
```

---

## 🔑 Key Services

### Auth Service
```tsx
import { authService } from '@/services/authService';

// Sign up
await authService.signUp(email, password);

// Sign in
await authService.signIn(email, password);

// Sign out
await authService.signOut();

// Get current user
const user = authService.getCurrentUser();
```

### Restaurant Service
```tsx
import { getDiningSpots, getDiningSpotById, searchRestaurants } from '@/services/restaurantService';

// Get all
const spots = await getDiningSpots();

// Get one
const spot = await getDiningSpotById(id);

// Search
const results = await searchRestaurants('query');
```

### Owner Service
```tsx
import { getOwnerProfile, createOwnerProfile, getOwnerSubmissions } from '@/services/ownerService';

// Get profile
const profile = await getOwnerProfile(userId);

// Create profile
const newProfile = await createOwnerProfile(userId, data);

// Get submissions
const submissions = await getOwnerSubmissions(ownerId);
```

### Menu Service
```tsx
import { getMenuSections, getFullMenu, createMenuItem } from '@/services/menuService';

// Get sections
const sections = await getMenuSections(restaurantId);

// Get full menu with items
const menu = await getFullMenu(restaurantId);

// Create item
const item = await createMenuItem(sectionId, restaurantId, data);
```

### Admin Service
```tsx
import { getDashboardStats, getPendingOwners, approveSubmission } from '@/services/adminService';

// Get stats
const stats = await getDashboardStats();

// Get pending
const owners = await getPendingOwners();

// Approve
await approveSubmission(submissionId, adminId);
```

---

## 📡 Database Queries

### Insert
```tsx
const { data, error } = await supabase
    .from('table_name')
    .insert({ field1: value1, field2: value2 })
    .select()
    .single();
```

### Query
```tsx
const { data, error } = await supabase
    .from('table_name')
    .select('*')
    .eq('field', value)
    .order('created_at', { ascending: false })
    .limit(10);
```

### Update
```tsx
const { data, error } = await supabase
    .from('table_name')
    .update({ field: newValue })
    .eq('id', id)
    .select()
    .single();
```

### Delete
```tsx
const { error } = await supabase
    .from('table_name')
    .delete()
    .eq('id', id);
```

---

## 🎨 Theme Usage

```tsx
import { useTheme } from '@/contexts/ThemeContext';

export default function Component() {
    const { theme } = useTheme();

    return (
        <View style={{ backgroundColor: theme.colors.background }}>
            <Text style={{ color: theme.colors.text }}>
                Text
            </Text>
            <View style={[theme.shadows.sm, {
                padding: 16,
                borderRadius: 12,
                backgroundColor: theme.colors.surface,
            }]}>
                Content
            </View>
        </View>
    );
}
```

### Available Colors
```
background      - Screen background
surface         - Card/component background
primary         - Main brand color
error           - Error/destructive actions
success         - Success states
warning         - Warning states
text            - Primary text
textSecondary   - Secondary text
border          - Borders/dividers
```

---

## 🔐 Authentication Context

```tsx
import { useAuth } from '@/contexts/AuthContext';

export default function Component() {
    const { user, loading, error } = useAuth();

    if (loading) return <ActivityIndicator />;
    if (error) return <Text>Error: {error.message}</Text>;

    return (
        <Text>
            Welcome, {user?.email}
        </Text>
    );
}
```

---

## 📍 Navigation Patterns

### Push Screen
```tsx
import { useRouter } from 'expo-router';

const router = useRouter();
router.push('/path');
router.push({
    pathname: '/path',
    params: { id: '123' }
});
```

### Go Back
```tsx
router.back();
```

### Deep Link
```tsx
// In app/_layout.tsx
linking: {
    prefixes: ['budgetwise://', 'https://budgetwise.com'],
    config: {
        screens: {
            '/(auth)/reset-password': 'auth/callback?type=recovery',
            // More routes...
        }
    }
}
```

---

## 🧪 Testing

### Test Query
```tsx
const testQuery = async () => {
    const { data, error } = await supabase
        .from('dining_spots')
        .select('*')
        .limit(1);
    
    if (error) {
        console.error('Error:', error);
    } else {
        console.log('Data:', data);
    }
};
```

### Test Upload
```tsx
const testUpload = async () => {
    const { data, error } = await supabase
        .storage
        .from('bucket-name')
        .upload(`path/file.jpg`, file);
    
    if (error) console.error('Upload error:', error);
    else console.log('Uploaded:', data);
};
```

---

## 🛠️ Development Tips

### Console Logging (Removed in Prod)
```tsx
// Development
console.log('Debug:', variable);

// Production: Removed during optimization pass
```

### Error Handling
```tsx
try {
    const result = await someAsyncFunction();
} catch (error) {
    console.error('Operation failed:', error);
    Alert.alert('Error', 'Something went wrong');
}
```

### Loading States
```tsx
const [isLoading, setIsLoading] = useState(false);

const handleSubmit = async () => {
    setIsLoading(true);
    try {
        await submitData();
        Alert.alert('Success', 'Done!');
    } finally {
        setIsLoading(false);
    }
};

return (
    <TouchableOpacity disabled={isLoading}>
        {isLoading ? (
            <ActivityIndicator />
        ) : (
            <Text>Submit</Text>
        )}
    </TouchableOpacity>
);
```

---

## 📦 Common Dependencies

```json
{
  "expo": "^54.0.0",
  "expo-router": "^3.0.0",
  "@react-native-mapbox-gl/maps": "^8.1.0",
  "@supabase/supabase-js": "^2.38.0",
  "react": "^18.2.0",
  "react-native": "^0.73.0",
  "typescript": "^5.3.0"
}
```

---

## 🔍 Type Definitions

### User Type
```tsx
type User = {
    id: string;
    email: string;
    app_metadata?: any;
    user_metadata?: any;
    created_at: string;
};
```

### Restaurant Type
```tsx
type DiningSpot = {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    price_range: 1 | 2 | 3 | 4;
    food_category: string;
    average_rating: number;
    total_reviews: number;
    created_at: string;
};
```

### Review Type
```tsx
type Review = {
    id: string;
    user_id: string;
    dining_spot_id: string;
    rating: number;
    text: string;
    photos?: string[];
    created_at: string;
};
```

---

## 🚀 Build Commands

```bash
# Android
eas build -p android --profile preview

# iOS (requires Mac)
eas build -p ios --profile preview

# Submit to stores
eas submit -p android
eas submit -p ios
```

---

## 🐛 Common Errors & Fixes

| Error | Solution |
|-------|----------|
| RLS policy violation | Check user permissions, ensure row is owned by user |
| Module not found | Run `npx expo install` |
| Map not rendering | Check Mapbox token in .env |
| Session expired | Refresh auth with `getSession()` |
| Type errors | Check TypeScript strict mode |

---

## 📚 Resources

- **Expo Docs**: https://docs.expo.dev
- **Supabase Docs**: https://supabase.com/docs
- **React Native**: https://reactnative.dev
- **GitHub Repo**: https://github.com/Hanamizuiro/BudgetWise

---

## 🎯 Development Checklist

- [ ] Run `npm install`
- [ ] Setup `.env.local`
- [ ] Run migrations in Supabase
- [ ] Create storage buckets
- [ ] Test auth flow
- [ ] Test map loading
- [ ] Check TypeScript errors
- [ ] Run on iOS/Android

---

**Happy coding! 🚀**
