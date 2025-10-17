# Community Features & Advanced Sorting Implementation Guide

## Overview
This document covers two major feature sets implemented for Budget Wise:
1. **Advanced Map Sorting** - Sort restaurants by distance (Closest) and rating (Highest Rated)
2. **Community Features** - Complete review system with tabbed bottom sheet and discussion screen foundation

## Table of Contents
- [Part 1: Advanced Map Sorting](#part-1-advanced-map-sorting)
- [Part 2: Review System](#part-2-review-system)
- [Part 3: Tabbed Bottom Sheet](#part-3-tabbed-bottom-sheet)
- [Part 4: Discussion Screen](#part-4-discussion-screen)
- [Database Setup](#database-setup)
- [Testing Guide](#testing-guide)

---

## Part 1: Advanced Map Sorting

### Overview
Users can now sort restaurants on the map using three options:
- **Default**: Original database order
- **Closest**: Sort by distance from user's location (Haversine formula)
- **Highest Rated**: Sort by average rating (descending)

### Files Created/Modified

#### 1. `services/restaurantService.ts` - Enhanced
**Added:**
- `average_rating` and `total_reviews` fields to `DiningSpot` type
- `SortOption` type: `'none' | 'closest' | 'highest-rated'`
- `calculateDistance()` function using Haversine formula
- Enhanced `getDiningSpots()` with sorting parameters

**Key Code:**
```typescript
export const calculateDistance = (
    lat1: number, lon1: number,
    lat2: number, lon2: number
): number => {
    // Haversine formula implementation
    // Returns distance in kilometers
}

export const getDiningSpots = async (
    budget?: string,
    sortBy: SortOption = 'none',
    userLocation?: { latitude: number; longitude: number }
): Promise<DiningSpot[]> => {
    // Fetch spots
    // Apply budget filter
    // Apply sorting (closest or highest-rated)
}
```

#### 2. `components/SortButton.tsx` - New Component
**Features:**
- Floating button on map (top-right)
- Modal with 3 sorting options
- Icons for each option
- Active state indication
- Smooth animations

**Props:**
- `currentSort`: Current sort selection
- `onSortChange`: Callback when sort changes

**Styling:**
- Floating button with shadow
- Modal overlay with glassmorphism
- Option items with active states
- Checkmark for selected option

#### 3. `app/(tabs)/Map.tsx` - Enhanced
**Changes:**
- Added `sortBy` state
- Added `userLocation` state (defaults to BSU coordinates)
- Integrated `SortButton` component
- Updated `getDiningSpots()` call with sort parameters
- Added `sortBy` and `userLocation` to useEffect dependencies

---

## Part 2: Review System

### Database Schema

#### reviews Table
```sql
CREATE TABLE reviews (
    review_id UUID PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    dining_spot_id UUID REFERENCES dining_spots(dining_spot_id),
    rating INTEGER CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    photos JSONB DEFAULT '[]',
    helpful_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, dining_spot_id)
);
```

**Key Features:**
- One review per user per restaurant
- Rating 1-5 stars (validated)
- Optional comment (500 chars max)
- Photos stored as JSONB array
- Helpful count for voting
- Automatic timestamps

#### review_helpful Table
```sql
CREATE TABLE review_helpful (
    user_id UUID REFERENCES auth.users(id),
    review_id UUID REFERENCES reviews(review_id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, review_id)
);
```

**Purpose:** Track which users marked which reviews as helpful

#### Dining Spots Enhancement
```sql
ALTER TABLE dining_spots
ADD COLUMN average_rating NUMERIC(3,2) DEFAULT 0.00,
ADD COLUMN total_reviews INTEGER DEFAULT 0;
```

**Triggers:** Automatically update stats when reviews are added/updated/deleted

### Service Layer

#### `services/reviewService.ts` - Complete Review Management

**Types Defined:**
```typescript
interface Review {
    review_id: string;
    user_id: string;
    dining_spot_id: string;
    rating: number;
    comment?: string;
    photos?: string[];
    helpful_count: number;
    created_at: string;
    updated_at: string;
    user_full_name?: string;
    user_avatar_url?: string;
}

interface CreateReviewData {
    dining_spot_id: string;
    rating: number;
    comment?: string;
    photos?: string[];
}
```

**Core Functions:**

1. **submitReview(userId, reviewData)**
   - Submit new review
   - Validates rating
   - Returns created review

2. **getReviewsForRestaurant(diningSpotId, limit, offset)**
   - Fetch all reviews for a restaurant
   - Includes user profile info (via view)
   - Supports pagination
   - Sorted by newest first

3. **getUserReview(userId, diningSpotId)**
   - Get user's review for specific restaurant
   - Returns null if no review exists

4. **updateReview(reviewId, updates)**
   - Update existing review
   - Can update rating, comment, photos

5. **deleteReview(reviewId)**
   - Delete a review
   - Cascades to remove helpful marks
   - Updates restaurant stats

6. **markReviewHelpful(userId, reviewId)**
   - Mark review as helpful
   - Increments helpful_count
   - Prevents duplicate marks

7. **unmarkReviewHelpful(userId, reviewId)**
   - Remove helpful mark
   - Decrements helpful_count

8. **hasMarkedHelpful(userId, reviewId)**
   - Check if user marked review helpful
   - Returns boolean

9. **getRatingDistribution(diningSpotId)**
   - Get count of each rating (1-5 stars)
   - Used for rating breakdown charts

10. **uploadReviewPhoto(userId, reviewId, imageUri)**
    - Upload photo to Supabase Storage
    - Generates unique filename
    - Returns public URL

11. **deleteReviewPhoto(photoUrl)**
    - Remove photo from storage
    - Extracts path from URL

12. **subscribeToReviews(diningSpotId, callback)**
    - Real-time review updates
    - Returns subscription object

13. **unsubscribeFromReviews(subscription)**
    - Clean up subscription

---

## Part 3: Tabbed Bottom Sheet

### Overview
Restaurant bottom sheet now has 3 tabs:
1. **Overview** - Restaurant info, photos, price, location
2. **Reviews** - User reviews, ratings, write review button
3. **Discussion** - Community discussions (placeholder)

### Components Created

#### 1. `components/tabs/OverviewTab.tsx`
**Displays:**
- Restaurant main photo
- Average price with icon
- Average rating and review count
- Description/about section
- GPS coordinates

**Styling:**
- Section headers with icons
- Large rating display (gold color)
- Clean spacing and typography

#### 2. `components/tabs/ReviewsTab.tsx`
**Features:**
- Write Review button (if user hasn't reviewed)
- Edit banner (if user has reviewed)
- Review cards with:
  - User avatar and name
  - Star rating display
  - Comment text
  - Photo gallery (up to 3 shown)
  - Helpful button with count
  - Delete button (own reviews only)
- Pull-to-refresh
- Empty state
- Loading state

**Interactions:**
- Toggle helpful mark
- Delete own review (with confirmation)
- Open review form modal
- Real-time helpful count updates

**Props:**
- `diningSpotId`: Restaurant ID
- `onWriteReview`: Callback to open review form

#### 3. `components/tabs/DiscussionTab.tsx`
**Current State:** Placeholder with coming soon message

**Design:**
- Icon with message
- "View All Discussions" button
- Future: Link to main Discussion screen

#### 4. `components/ReviewForm.tsx` - Review Submission Modal
**Features:**
- Full-screen modal (pageSheet style)
- 5-star rating selector
- Rating labels (Poor to Excellent)
- Multi-line comment input (500 char limit)
- Character counter
- Photo upload placeholder
- Submit/Update button
- Loading state during submission

**Props:**
- `visible`: Modal visibility
- `diningSpotId`: Restaurant ID
- `diningSpotName`: Restaurant name
- `existingReview`: For editing (optional)
- `onClose`: Close callback
- `onSuccess`: Success callback

**Validation:**
- Rating required
- Comment optional
- Shows alerts for errors/success

#### 5. `components/RestaurantBottomSheet.tsx` - Complete Rewrite
**Structure:**
- Header with restaurant name and favorite button
- Tab bar with 3 tabs (icons + labels)
- Tab content area (conditional rendering)
- Review form modal integration

**State Management:**
- `activeTab`: Current tab selection
- `reviewFormVisible`: Review modal state
- `refreshKey`: Force re-render after review submission
- `isTogglingFavorite`: Favorite button loading state

**Styling:**
- Tab bar with bottom border
- Active tab indicator (green underline)
- Icon color changes
- Smooth tab transitions

---

## Part 4: Discussion Screen

### `app/(tabs)/DiscussionScreen.tsx`

**Purpose:** Main community discussion hub (foundation)

**Current Implementation:**
- Mock data for demonstration
- Coming soon overlay
- Full UI structure ready

**Features:**
- Header with title and new post button
- Search bar for filtering discussions
- Category chips (All, Recommendations, Reviews, Tips, News, Questions)
- Post cards with:
  - Author info and avatar
  - Category badge
  - Post title and preview
  - Reply and like counts
- Pull-to-refresh
- Empty state
- Coming soon overlay (removable when ready)

**Mock Post Structure:**
```typescript
interface DiscussionPost {
    id: string;
    title: string;
    content: string;
    author: { name: string; avatar?: string };
    category: string;
    replies: number;
    likes: number;
    timestamp: string;
}
```

**Navigation:**
- Added as 4th tab in main navigation
- Label: "Community"
- Icon: `chatbubbles-outline`

### `app/(tabs)/_layout.tsx` - Enhanced
**Changes:**
- Imported `DiscussionScreen`
- Added Discussion tab between Favorites and Profile
- Uses Ionicons `chatbubbles-outline`

---

## Database Setup

### Step-by-Step Migration

#### Step 1: Create Reviews Table
```sql
-- See docs/REVIEWS_SCHEMA.md for complete SQL
CREATE TABLE reviews (...);
CREATE INDEX idx_reviews_user_id ON reviews(user_id);
CREATE INDEX idx_reviews_dining_spot_id ON reviews(dining_spot_id);
-- ... more indexes
```

#### Step 2: Create Review Helpful Table
```sql
CREATE TABLE review_helpful (...);
CREATE INDEX idx_review_helpful_review_id ON review_helpful(review_id);
```

#### Step 3: Update Dining Spots
```sql
ALTER TABLE dining_spots
ADD COLUMN average_rating NUMERIC(3,2) DEFAULT 0.00,
ADD COLUMN total_reviews INTEGER DEFAULT 0;

CREATE INDEX idx_dining_spots_average_rating 
ON dining_spots(average_rating DESC);
```

#### Step 4: Create Triggers
```sql
-- Update timestamp trigger
CREATE FUNCTION update_reviews_updated_at() ...
CREATE TRIGGER reviews_updated_at ...

-- Update rating stats trigger
CREATE FUNCTION update_dining_spot_rating_stats() ...
CREATE TRIGGER update_rating_stats_on_insert ...
CREATE TRIGGER update_rating_stats_on_update ...
CREATE TRIGGER update_rating_stats_on_delete ...
```

#### Step 5: Enable RLS
```sql
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_helpful ENABLE ROW LEVEL SECURITY;

-- Create policies (see docs/REVIEWS_SCHEMA.md)
CREATE POLICY "Reviews are viewable by everyone" ...
CREATE POLICY "Users can create their own reviews" ...
-- ... 7 more policies
```

#### Step 6: Setup Storage
```sql
INSERT INTO storage.buckets (id, name, public)
VALUES ('review-photos', 'review-photos', true);

-- Create 4 storage policies
CREATE POLICY "Users can upload review photos" ...
-- ... 3 more policies
```

#### Step 7: Create Helper View
```sql
CREATE VIEW reviews_with_profiles AS
SELECT r.*, u.full_name AS user_full_name, u.avatar_url AS user_avatar_url
FROM reviews r
LEFT JOIN users_profiles u ON r.user_id = u.id;
```

#### Step 8: Create Helper Function
```sql
CREATE FUNCTION get_rating_distribution(spot_id UUID) ...
```

#### Step 9: Enable Real-time
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE reviews;
ALTER PUBLICATION supabase_realtime ADD TABLE review_helpful;
```

---

## Testing Guide

### Feature 1: Map Sorting

#### Test Closest Sorting
1. Open Discover tab
2. Click sort button (top-right)
3. Select "Closest"
4. Verify: Markers rearrange (closest restaurants prioritized)
5. Note: Uses BSU coordinates as user location

#### Test Highest Rated Sorting
1. Click sort button
2. Select "Highest Rated"
3. Verify: Restaurants with highest ratings appear first
4. Note: Requires reviews in database

#### Test Default Sorting
1. Click sort button
2. Select "Default"
3. Verify: Original order restored

### Feature 2: Reviews

#### Test Review Submission
1. Click on a restaurant marker
2. Bottom sheet opens - click "Reviews" tab
3. Click "Write a Review" button
4. Select star rating (required)
5. Enter comment (optional)
6. Click "Submit Review"
7. Verify: Success alert shown
8. Verify: Review appears in list
9. Verify: "Write a Review" button replaced with "You've reviewed this place" banner

#### Test Review Editing
1. On Reviews tab, see banner "You've reviewed this place"
2. Click "Edit" button
3. Modify rating or comment
4. Click "Update Review"
5. Verify: Review updated in list

#### Test Helpful Marking
1. View another user's review
2. Click thumbs-up button
3. Verify: Button turns green/filled
4. Verify: Helpful count increments
5. Click again to unmark
6. Verify: Count decrements

#### Test Review Deletion
1. Find your own review in list
2. Click trash icon
3. Confirm deletion
4. Verify: Review removed from list
5. Verify: "Write a Review" button reappears

### Feature 3: Tabbed Bottom Sheet

#### Test Tab Navigation
1. Click restaurant marker
2. Verify: Default tab is "Overview"
3. Click "Reviews" tab
4. Verify: Reviews list shown
5. Click "Discussion" tab
6. Verify: Coming soon message shown
7. Verify: Tab indicators update correctly

#### Test Overview Tab
1. Select Overview tab
2. Verify: Photo displayed
3. Verify: Price shown with ₱ symbol
4. Verify: Rating shown (if reviews exist)
5. Verify: Description readable
6. Verify: Coordinates displayed

### Feature 4: Discussion Screen

#### Test Navigation
1. Click "Community" tab (4th tab)
2. Verify: Discussion screen opens
3. Verify: Coming soon overlay visible
4. Verify: Mock posts visible behind overlay

#### Test Search (Behind Overlay)
1. Note: Functional but covered by overlay
2. Type in search bar (can interact through overlay)
3. Future: Will filter posts

#### Test Categories (Behind Overlay)
1. Scroll category chips
2. Click different categories
3. Future: Will filter posts

---

## Files Created/Modified Summary

### New Files Created (13)
1. `components/SortButton.tsx` (175 lines) - Sort dropdown modal
2. `components/tabs/OverviewTab.tsx` (115 lines) - Restaurant overview
3. `components/tabs/ReviewsTab.tsx` (320 lines) - Reviews list and interactions
4. `components/tabs/DiscussionTab.tsx` (75 lines) - Discussion placeholder
5. `components/ReviewForm.tsx` (280 lines) - Review submission modal
6. `services/reviewService.ts` (380 lines) - Review CRUD operations
7. `app/(tabs)/DiscussionScreen.tsx` (425 lines) - Community discussions
8. `docs/REVIEWS_SCHEMA.md` (500+ lines) - Complete database guide
9. `docs/COMMUNITY_FEATURES_IMPLEMENTATION.md` (This file)

### Modified Files (4)
1. `services/restaurantService.ts` - Added sorting logic
2. `app/(tabs)/Map.tsx` - Integrated sort button
3. `components/RestaurantBottomSheet.tsx` - Complete rewrite with tabs
4. `app/(tabs)/_layout.tsx` - Added Discussion tab

### Backup Files Created (1)
1. `components/RestaurantBottomSheet.old.tsx` - Original version

---

## Performance Considerations

### Sorting Performance
- Haversine calculation: O(n) for all restaurants
- Array sorting: O(n log n)
- Expected: <100ms for typical dataset

### Review Loading
- Pagination supported (50 reviews per page)
- Indexed queries for fast retrieval
- Expected: <200ms per page

### Real-time Updates
- Selective subscriptions (per restaurant)
- Minimal bandwidth usage
- Instant UI updates

---

## Security Features

### Review System
- ✅ One review per user per restaurant (DB constraint)
- ✅ Rating validation (1-5 only)
- ✅ Users can only edit/delete own reviews (RLS)
- ✅ Helpful marks tracked (no duplicates)
- ✅ Photo uploads scoped to user folder

### Coming Soon (Discussion)
- Rate limiting for post creation
- Content moderation flags
- Spam prevention
- User reporting system

---

## User Experience

### Sorting UX
- Floating button clearly visible
- Modal with clear options
- Icon visual feedback
- Current selection highlighted

### Review UX
- Prominent "Write a Review" button
- Full-screen comfortable review form
- Star rating with labels
- Character counter for comments
- Helpful voting is one-tap
- Own reviews have delete option

### Tab UX
- Clear tab labels with icons
- Active tab indicator
- Smooth transitions
- Content loads instantly

### Discussion UX
- Coming soon message is clear
- Mock data shows future potential
- Search and filters are intuitive
- Post cards are readable

---

## Future Enhancements

### Phase 2: Reviews
- [ ] Photo upload for reviews (expo-image-picker)
- [ ] Review photo gallery modal
- [ ] Rating distribution chart
- [ ] Filter reviews by rating
- [ ] Sort reviews (helpful, recent, rating)
- [ ] Review replies/comments
- [ ] Report inappropriate reviews

### Phase 3: Discussion
- [ ] Create discussion posts
- [ ] Reply to discussions
- [ ] Like/upvote posts
- [ ] User profiles
- [ ] Follow users
- [ ] Notifications
- [ ] Search and advanced filters
- [ ] Pin important discussions
- [ ] Moderator tools

### Phase 4: Advanced Sorting
- [ ] GPS location permission
- [ ] Real-time location updates
- [ ] Distance display on markers
- [ ] Custom location selection
- [ ] Save favorite sort preference
- [ ] Sort by price (low to high)
- [ ] Sort by cuisine type
- [ ] Combined filters (budget + rating + distance)

---

## Troubleshooting

### Sorting Not Working
- **Issue**: Sort button doesn't change markers
- **Check**: Database has `average_rating` column
- **Check**: `userLocation` state has valid coordinates
- **Solution**: Run ALTER TABLE migration

### Reviews Not Appearing
- **Issue**: Review submitted but not shown
- **Check**: `reviews_with_profiles` view exists
- **Check**: RLS policies enabled
- **Solution**: Run Step 7 from database setup

### Helpful Count Wrong
- **Issue**: Helpful count doesn't match
- **Check**: `review_helpful` table populated
- **Solution**: Recalculate counts with SQL

### Tab Not Loading
- **Issue**: Tab content blank
- **Check**: Import paths correct (`@/components/tabs/...`)
- **Check**: Component exported properly
- **Solution**: Verify file structure

### Photo Upload Error
- **Issue**: "expo-image-picker not installed" alert
- **Solution**: Run `npx expo install expo-image-picker`
- **Note**: Currently disabled with placeholder

---

## Migration Checklist

- [ ] Run all SQL from `docs/REVIEWS_SCHEMA.md`
- [ ] Verify tables created: `reviews`, `review_helpful`
- [ ] Verify columns added to `dining_spots`
- [ ] Test RLS policies (try creating review)
- [ ] Verify storage bucket created
- [ ] Test photo upload (optional)
- [ ] Enable real-time subscriptions
- [ ] Verify view `reviews_with_profiles` exists
- [ ] Test helper function `get_rating_distribution`
- [ ] Seed initial review data (optional)

---

## API Reference

### reviewService Functions

```typescript
// Submit new review
submitReview(userId: string, reviewData: CreateReviewData)
  → Promise<{ data: Review | null; error: Error | null }>

// Get reviews for restaurant
getReviewsForRestaurant(diningSpotId: string, limit?: number, offset?: number)
  → Promise<{ data: Review[]; error: Error | null }>

// Get user's review
getUserReview(userId: string, diningSpotId: string)
  → Promise<{ data: Review | null; error: Error | null }>

// Update review
updateReview(reviewId: string, updates: UpdateReviewData)
  → Promise<{ data: Review | null; error: Error | null }>

// Delete review
deleteReview(reviewId: string)
  → Promise<{ error: Error | null }>

// Mark helpful
markReviewHelpful(userId: string, reviewId: string)
  → Promise<{ error: Error | null }>

// Unmark helpful
unmarkReviewHelpful(userId: string, reviewId: string)
  → Promise<{ error: Error | null }>

// Check helpful status
hasMarkedHelpful(userId: string, reviewId: string)
  → Promise<boolean>

// Get rating distribution
getRatingDistribution(diningSpotId: string)
  → Promise<{ data: RatingDistribution[]; error: Error | null }>
```

---

## Credits
- **Sorting**: Haversine formula for accurate distance calculation
- **UI Design**: Material Design principles, iOS HIG guidelines
- **Database**: PostgreSQL with Supabase extensions
- **Real-time**: Supabase Realtime Engine

---

## Support & Questions
For issues or questions:
1. Check Troubleshooting section
2. Verify database migrations completed
3. Check console for error logs
4. Review RLS policies in Supabase dashboard
