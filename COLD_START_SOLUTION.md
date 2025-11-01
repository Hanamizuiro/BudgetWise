# Cold Start Problem Solution for BudgetWise

## Overview
The cold start problem occurs when a recommendation system has no user interaction data to base recommendations on. This is especially critical for new users who haven't favorited, reviewed, or interacted with any restaurants yet.

## Our Multi-Layered Solution

### 1. **User Preference Collection (Onboarding)**
When users first sign up, they go through a 3-step preference collection flow:

#### Step 1: Budget Range Selection
- Users select their comfortable price ranges (multiple selections allowed)
- Options: Budget (₱100-200), Moderate (₱200-400), Upscale (₱500-1000), Fine Dining (₱1000+)

#### Step 2: Cuisine Preferences
- Users select their favorite food categories
- 10 popular categories: Filipino, Fast Food, Café, Street Food, Asian, Western, Desserts, Seafood, Vegetarian, Bakery

#### Step 3: Dining Preferences
- How users prefer to enjoy meals: Dine In, Takeout, Delivery

### 2. **Intelligent Recommendation Algorithm**
Located in: `supabase/migrations/create_user_preferences.sql`

The `get_personalized_recommendations()` function uses a weighted scoring system:

```sql
Recommendation Score = 
  - Budget Match (40% weight)
  - Category Match (30% weight)  
  - Rating Quality (20% weight)
  - Review Popularity (10% weight)
```

**How it works:**
- If user preferences exist → Personalized recommendations
- If no preferences → Falls back to top-rated restaurants
- Restaurants are ranked by combined score for optimal results

### 3. **Fallback Strategy**
For users who skip preferences or aren't logged in:
- Show **Top Rated Restaurants** based on `average_rating` and `total_reviews`
- Provides quality recommendations even without personalization
- Encourages users to set preferences for better results

### 4. **Multiple Entry Points**

#### A. Onboarding Flow
- Path: `app/(onboarding)/preferences.tsx`
- Triggered after initial app walkthrough
- Users can skip if they prefer

#### B. "For You" Tab
- Path: `app/(tabs)/RecommendedScreen.tsx`
- Dedicated screen for personalized recommendations
- Shows top 20 recommendations with ranking badges
- Top 3 picks get special "Top Pick" badges
- Easy access to update preferences via settings icon

#### C. Map Filter
- "Recommended for You" filter in SearchBar
- Applies personalized filtering to map markers
- Integrated into existing search functionality

### 5. **Continuous Learning Opportunities**
Future enhancements can track:
- Restaurants users visit
- Reviews and ratings submitted
- Favorites saved
- Time spent viewing restaurant details
- Menu items ordered (if ordering integration added)

## Database Schema

### `user_preferences` Table
```sql
- id: UUID
- user_id: UUID (foreign key to auth.users)
- budget_ranges: INTEGER[] (array of 1-4)
- food_categories: TEXT[] (array of category strings)
- dining_preferences: TEXT[] (dine-in, takeout, delivery)
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

### Row Level Security (RLS)
- Users can only view/edit their own preferences
- Secure by default with Supabase auth integration

## Implementation Files

### Frontend
1. **Preferences Screen**: `app/(onboarding)/preferences.tsx`
   - Multi-step form with beautiful UI
   - Progress bar showing completion
   - Skip option for flexibility

2. **Recommended Screen**: `app/(tabs)/RecommendedScreen.tsx`
   - Personalized feed of restaurants
   - Ranking system (#1, #2, #3...)
   - Top pick badges
   - Settings button to update preferences

3. **Service Layer**: `services/restaurantService.ts`
   - `getPersonalizedRecommendations(userId)` - Gets personalized list
   - `getTopRatedRestaurants()` - Fallback for new users

4. **Map Integration**: `app/(tabs)/Map.tsx`
   - "Recommended" sort option
   - Uses personalized recommendations when logged in

### Backend
1. **Migration**: `supabase/migrations/create_user_preferences.sql`
   - Creates `user_preferences` table
   - Implements RLS policies
   - Defines recommendation algorithm function

## Usage Flow

### New User Journey
```
1. Opens app → Onboarding slides
2. Clicks "Get Started" → Preferences screen
3. Selects budget ranges → Next
4. Selects food categories → Next  
5. Selects dining preferences → Get Started
6. Preferences saved → Redirected to main app
7. Opens "For You" tab → Sees personalized recommendations
8. Opens Map → Can filter by "Recommended for You"
```

### Returning User
```
1. Opens "For You" tab → Immediately sees personalized list
2. Can update preferences anytime via settings icon
3. Filter map by "Recommended" for location-based personalized view
```

## Benefits

### For New Users
✅ No "empty state" problem - always have recommendations
✅ Immediate value from the app
✅ Personalization from day one
✅ Can skip and still get quality recommendations

### For Returning Users
✅ Continuously refined recommendations
✅ Easy preference updates
✅ Multiple ways to discover restaurants
✅ Saves time finding relevant options

### For the Platform
✅ Increased user engagement
✅ Better retention rates
✅ Rich preference data for analytics
✅ Foundation for future ML models

## Future Enhancements

### Phase 2: Implicit Signals
- Track restaurant page views
- Monitor search patterns
- Analyze favorite patterns
- Time spent on details

### Phase 3: Collaborative Filtering
- "Users like you also enjoyed..."
- Social recommendations
- Friend preferences influence

### Phase 4: Location Intelligence
- Popular restaurants in user's area
- Commute-based recommendations
- Time-of-day preferences

### Phase 5: Menu Intelligence
- Specific dish recommendations
- Dietary restriction support
- Ingredient-based matching

## Testing the Solution

### Test Case 1: New User
1. Clear app data
2. Go through onboarding
3. Set preferences (Budget + Filipino + Dine In)
4. Open "For You" tab
5. Verify restaurants match preferences
6. Check ranking order makes sense

### Test Case 2: Skipped Preferences
1. Skip onboarding preferences
2. Open "For You" tab
3. Verify shows top-rated restaurants
4. Click "Set Preferences" button
5. Complete preferences
6. Verify recommendations update

### Test Case 3: Map Integration
1. Open Map tab
2. Click filter button
3. Select "Recommended for You"
4. Verify map shows personalized spots
5. Verify markers match preferences

## Migration Instructions

1. **Run Database Migration**
```sql
-- In Supabase SQL Editor
-- Copy and paste contents of:
-- supabase/migrations/create_user_preferences.sql
```

2. **Test the Function**
```sql
-- Test with a user ID
SELECT * FROM get_personalized_recommendations(
    'user-uuid-here'::UUID, 
    10
);
```

3. **Verify RLS Policies**
```sql
-- Check policies are active
SELECT * FROM pg_policies WHERE tablename = 'user_preferences';
```

## Success Metrics

Track these KPIs to measure effectiveness:
- **Onboarding Completion Rate**: % of users who complete preferences
- **Recommendation Click-Through Rate**: % of recommendations clicked
- **Time to First Interaction**: How quickly users engage with restaurants
- **Preference Update Frequency**: How often users refine preferences
- **Comparison**: New user engagement vs. established user engagement

## Conclusion

This cold start solution provides a robust foundation for personalized recommendations from day one. By collecting explicit preferences upfront and combining them with an intelligent algorithm, we ensure every user gets relevant, high-quality restaurant recommendations - whether they're brand new or have been using the app for months.

The multi-layered approach (preferences + fallbacks + continuous learning) ensures the system degrades gracefully and improves over time.
