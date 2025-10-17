# Components Structure

This directory contains all React components organized by feature and purpose.

## Directory Structure

```
components/
├── common/              # Shared components used across features
│   └── LoadingScreen.tsx
│
├── features/            # Feature-specific components
│   ├── map/            # Map and navigation related
│   │   ├── NavigationPanel.tsx
│   │   └── SearchBar.tsx
│   │
│   ├── restaurant/     # Restaurant details and management
│   │   ├── RestaurantBottomSheet.tsx
│   │   └── tabs/
│   │       ├── DiscussionTab.tsx
│   │       ├── OverviewTab.tsx
│   │       └── ReviewsTab.tsx
│   │
│   └── reviews/        # Review related components
│       └── ReviewForm.tsx
│
└── ui/                 # Reusable UI components
    └── ThemedComponents.tsx

```

## Import Examples

```typescript
// Common components
import LoadingScreen from '@/components/common/LoadingScreen';

// Feature components
import NavigationPanel from '@/components/features/map/NavigationPanel';
import SearchBar from '@/components/features/map/SearchBar';
import RestaurantBottomSheet from '@/components/features/restaurant/RestaurantBottomSheet';
import ReviewForm from '@/components/features/reviews/ReviewForm';

// UI components
import { ThemedText, ThemedButton, ThemedInput } from '@/components/ui/ThemedComponents';
```

## Component Guidelines

1. **Common Components**: Shared across multiple features, no feature-specific logic
2. **Feature Components**: Domain-specific, may include feature-related business logic
3. **UI Components**: Pure presentational components with theme support
4. **Naming**: Use PascalCase for component files and match the export name

## Adding New Components

1. Determine the appropriate category (common/features/ui)
2. Place in the correct directory
3. Use TypeScript with proper type definitions
4. Follow the existing theme integration pattern
5. Export from component file directly (no index.ts needed)
