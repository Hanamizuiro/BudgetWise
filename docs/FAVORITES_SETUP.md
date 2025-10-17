# Favorites Feature Setup Guide

## Database Schema Setup

### 1. Create the `user_favorites` Table

Run this SQL in your Supabase SQL Editor:

```sql
-- Create user_favorites table
CREATE TABLE IF NOT EXISTS public.user_favorites (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dining_spot_id TEXT NOT NULL,
    restaurant_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(user_id, dining_spot_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_favorites_user_id ON public.user_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_user_favorites_dining_spot_id ON public.user_favorites(dining_spot_id);
CREATE INDEX IF NOT EXISTS idx_user_favorites_created_at ON public.user_favorites(created_at DESC);

-- Add comment
COMMENT ON TABLE public.user_favorites IS 'Stores user favorite dining spots with denormalized restaurant data for quick access';
```

### 2. Enable Row Level Security (RLS)

```sql
-- Enable RLS
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own favorites
CREATE POLICY "Users can view own favorites"
    ON public.user_favorites
    FOR SELECT
    USING (auth.uid() = user_id);

-- Policy: Users can insert their own favorites
CREATE POLICY "Users can insert own favorites"
    ON public.user_favorites
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own favorites
CREATE POLICY "Users can delete own favorites"
    ON public.user_favorites
    FOR DELETE
    USING (auth.uid() = user_id);

-- Policy: Users can update their own favorites
CREATE POLICY "Users can update own favorites"
    ON public.user_favorites
    FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
```

### 3. Enable Realtime (Optional but Recommended)

```sql
-- Enable realtime for the user_favorites table
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_favorites;
```

## Table Structure

### user_favorites

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key, auto-generated |
| `user_id` | UUID | Foreign key to auth.users |
| `dining_spot_id` | TEXT | Reference to dining spot (matches dining_spots.dining_spot_id) |
| `restaurant_data` | JSONB | Denormalized restaurant data (name, photo, price, description) |
| `created_at` | TIMESTAMP | When the favorite was added |

### Why JSONB for restaurant_data?

We store denormalized restaurant data in JSONB to:
- **Performance**: Avoid joins when fetching favorites
- **Offline Support**: Have all data needed to display favorites
- **Flexibility**: Store dynamic restaurant information
- **Quick Access**: Fast retrieval without multiple queries

## Verification

After running the SQL, verify the setup:

```sql
-- Check table exists
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'user_favorites';

-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename = 'user_favorites';

-- Check policies
SELECT policyname, cmd, qual 
FROM pg_policies 
WHERE tablename = 'user_favorites';

-- Check indexes
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'user_favorites';
```

## Testing

Test the setup with these queries:

```sql
-- Insert a test favorite (replace with actual user_id)
INSERT INTO public.user_favorites (user_id, dining_spot_id, restaurant_data)
VALUES (
    'your-user-id-here',
    'test-spot-1',
    '{"name": "Test Restaurant", "average_price": 250, "primary_photo_url": "https://example.com/photo.jpg", "description": "A test restaurant"}'::jsonb
);

-- Query favorites
SELECT * FROM public.user_favorites WHERE user_id = 'your-user-id-here';

-- Delete test data
DELETE FROM public.user_favorites WHERE dining_spot_id = 'test-spot-1';
```

## Security Notes

- ✅ **RLS Enabled**: Only authenticated users can access their own favorites
- ✅ **CASCADE DELETE**: Favorites are automatically deleted when user is deleted
- ✅ **UNIQUE Constraint**: Prevents duplicate favorites for the same restaurant
- ✅ **Foreign Key**: Ensures data integrity with auth.users table

## Next Steps

After setting up the database:
1. Implement `favoritesService.ts` for CRUD operations
2. Create `FavoritesContext` for global state management
3. Update UI components to use favorites
4. Test real-time sync functionality
