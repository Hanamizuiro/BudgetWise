# BudgetWise 💰

A comprehensive React Native + Expo app that helps users discover, explore, and manage dining spots within their budget. Features include advanced map navigation, community reviews, restaurant management system, owner dashboards, and admin moderation tools.

## 📋 Table of Contents

- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Getting Started](#-getting-started)
- [Project Structure](#-project-structure)
- [Development](#-development)
- [Testing](#-testing)
- [Contributing](#-contributing)

## ✨ Features

### For Users
- 🗺️ **Interactive Map** - Discover nearby dining spots with real-time navigation
- 💰 **Budget Filtering** - Find restaurants that match your budget
- ⭐ **Reviews & Ratings** - Read and write community reviews
- ❤️ **Favorites** - Save your favorite spots for quick access
- 🔍 **Smart Search** - Search restaurants, menu items, and services
- 📴 **Offline Support** - Access cached data without internet

### For Restaurant Owners
- 📊 **Dashboard** - Track sales, reviews, and analytics
- 📝 **Menu Management** - Add and update menu items with pricing
- 💹 **Sales Logger** - Track daily sales and revenue
- 👥 **Team Collaboration** - Invite collaborators to manage your spot

### For Admins
- 🛡️ **Content Moderation** - Review and moderate user submissions
- 📈 **Platform Analytics** - Monitor platform-wide statistics
- 👤 **User Management** - Manage users, owners, and admin roles

## 🛠 Tech Stack

### Core Framework
- **React Native** with **Expo SDK 52**
- **Expo Router** - File-based routing
- **TypeScript** - Type-safe development

### State Management
- **React Query (TanStack Query)** - Server state & caching
- **Zustand** - Client state management
- **React Context** - Auth, theme, and app-wide state

### Backend & Database
- **Supabase** - PostgreSQL database, authentication, real-time subscriptions
- **PostGIS** - Geospatial queries for nearby restaurants

### UI & Components
- **React Native Paper** - Material Design components
- **@gorhom/bottom-sheet** - Smooth bottom sheets
- **@rnmapbox/maps** - Mapbox GL for maps and navigation
- **FlashList** - High-performance lists

### Forms & Validation
- **React Hook Form** - Performant forms
- **Zod** - Schema validation

### Storage
- **MMKV** - Fast key-value storage
- **AsyncStorage** - Async persistence (fallback)

## 🏗 Architecture

### Offline-First Design
```
┌─────────────────────────────────────────────────────────┐
│                     User Interface                       │
├─────────────────────────────────────────────────────────┤
│           React Query Cache (Memory)                     │
├─────────────────────────────────────────────────────────┤
│                  MMKV / AsyncStorage                     │
│              (Offline Persistent Cache)                  │
├─────────────────────────────────────────────────────────┤
│                Network Sync Manager                      │
│         (Background sync queue, conflict resolution)     │
├─────────────────────────────────────────────────────────┤
│                      Supabase                            │
│            (PostgreSQL + Real-time + Auth)               │
└─────────────────────────────────────────────────────────┘
```

### Key Design Patterns

1. **Cache-First Pattern**: Check cache → Return if valid → Fetch in background
2. **Optimistic Updates**: Update UI immediately, sync to server later
3. **Sync Queue**: Queue offline operations for later execution
4. **Real-time Sync**: Subscribe to database changes for live updates

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator (Mac) or Android Emulator
- Supabase account

### Environment Setup

1. Clone the repository:
```bash
git clone https://github.com/yourusername/BudgetWise.git
cd BudgetWise
```

2. Install dependencies:
```bash
npm install
```

3. Create environment variables:
```bash
# Create .env file with:
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your_mapbox_token
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your_google_client_id
```

4. Start the development server:
```bash
# Start Expo dev server
npm start

# Run on iOS
npm run ios

# Run on Android
npm run android
```

### EAS Build Setup

For production builds with EAS:

```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Configure EAS
eas build:configure

# Build for development
eas build --platform ios --profile development
eas build --platform android --profile development
```

## 📁 Project Structure

```
BudgetWise/
├── app/                    # Expo Router screens
│   ├── (auth)/            # Authentication screens
│   ├── (onboarding)/      # Onboarding flow
│   ├── (owner)/           # Restaurant owner screens
│   ├── (tabs)/            # Main tab navigator
│   └── admin/             # Admin dashboard
├── components/
│   ├── common/            # Reusable UI components
│   ├── features/          # Feature-specific components
│   └── ui/                # Base UI primitives
├── contexts/              # React Context providers
├── hooks/                 # Custom React hooks
├── services/              # API & business logic
│   ├── authService.ts     # Authentication
│   ├── restaurantService.ts # Restaurant CRUD
│   ├── favoritesService.ts # Favorites management
│   ├── offlineCache.ts    # Offline data caching
│   └── realtimeSync.ts    # Real-time subscriptions
├── types/                 # TypeScript definitions
│   ├── index.ts           # Main app types
│   ├── database.ts        # Supabase schema types
│   └── mapbox.ts          # Mapbox component types
├── utils/                 # Utility functions
│   ├── router.ts          # Type-safe routing
│   ├── validation.ts      # Input validation
│   └── logger.ts          # Logging utility
└── __tests__/             # Test files
```

## 💻 Development

### Code Style

- ESLint + Prettier for code formatting
- TypeScript strict mode enabled
- Functional components with hooks
- Named exports preferred

### Adding New Routes

1. Create screen file in `app/` directory
2. Add route type to `utils/router.ts`
3. Use `safePush()` or `safeReplace()` for navigation

```typescript
import { safePush } from '@/utils/router';

// Navigate to a typed route
safePush('/(tabs)/favorites');

// With parameters
safePush({
  pathname: '/(tabs)/preferences',
  params: { firstTime: 'true' }
});
```

### Working with Supabase

```typescript
// Use typed database operations
import { supabase } from '@/services/supabase';
import type { Tables } from '@/types/database';

// Fetch with types
const { data } = await supabase
  .from('dining_spots')
  .select('*')
  .returns<Tables<'dining_spots'>[]>();
```

### State Management

```typescript
// Server state with React Query
const { data, isLoading } = useQuery({
  queryKey: ['restaurants', userId],
  queryFn: () => getRestaurants(userId),
});

// Client state with Zustand
const useStore = create<AppState>((set) => ({
  theme: 'light',
  setTheme: (theme) => set({ theme }),
}));
```

## 🧪 Testing

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

### Test Structure

```
__tests__/
├── services/
│   ├── authService.test.ts
│   ├── restaurantService.test.ts
│   ├── favoritesService.test.ts
│   └── salesService.test.ts
└── utils/
    └── validation.test.ts
```

### Writing Tests

```typescript
// Example test pattern
describe('Service Name', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should do something', async () => {
    // Arrange
    mockFunction.mockResolvedValue({ data: [] });

    // Act
    const result = await serviceFunction();

    // Assert
    expect(result).toBeDefined();
  });
});
```

## 🤝 Contributing

### Contribution Guidelines

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes with proper types
4. Add/update tests for new functionality
5. Run linting: `npm run lint`
6. Run tests: `npm test`
7. Commit with conventional commits: `feat: add new feature`
8. Push and create a Pull Request

### Commit Convention

- `feat:` New features
- `fix:` Bug fixes
- `docs:` Documentation changes
- `style:` Code style changes (formatting)
- `refactor:` Code refactoring
- `test:` Adding/updating tests
- `chore:` Maintenance tasks

### Code Review Checklist

- [ ] Types are properly defined
- [ ] No `any` types without justification
- [ ] Tests pass and coverage maintained
- [ ] Documentation updated if needed
- [ ] Accessibility considerations addressed
- [ ] Offline functionality works

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Expo](https://expo.dev/) - Amazing React Native tooling
- [Supabase](https://supabase.com/) - Open source Firebase alternative
- [Mapbox](https://www.mapbox.com/) - Beautiful maps and navigation
- [TanStack Query](https://tanstack.com/query) - Powerful data fetching