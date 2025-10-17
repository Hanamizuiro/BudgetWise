# Profile & Settings Database Schema

## Overview
This document describes the database schema updates needed for the Profile & Settings feature.

## Schema Updates

### Add Columns to users_profiles Table

Run this SQL in your Supabase SQL Editor:

```sql
-- Add default_budget column for user's default budget preference
ALTER TABLE public.users_profiles 
ADD COLUMN IF NOT EXISTS default_budget NUMERIC(10, 2) DEFAULT 500.00;

-- Add preferences column for storing user preferences as JSONB
ALTER TABLE public.users_profiles 
ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}'::jsonb;

-- Add comment to explain the columns
COMMENT ON COLUMN public.users_profiles.default_budget IS 'User default budget for dining spots filtering (in local currency)';
COMMENT ON COLUMN public.users_profiles.preferences IS 'User preferences stored as JSON (notifications, theme, etc.)';
```

## Updated Table Structure

### users_profiles

| Column | Type | Description | Default |
|--------|------|-------------|---------|
| `id` | UUID | Primary key, references auth.users(id) | - |
| `email` | TEXT | User email address | - |
| `full_name` | TEXT | User's full name | NULL |
| `avatar_url` | TEXT | URL to user's avatar image | NULL |
| `default_budget` | NUMERIC(10,2) | Default budget for filtering | 500.00 |
| `preferences` | JSONB | User preferences (theme, notifications, etc.) | {} |
| `created_at` | TIMESTAMPTZ | When profile was created | NOW() |
| `updated_at` | TIMESTAMPTZ | Last update timestamp | NOW() |

## Storage Setup for Avatars

### 1. Create Storage Bucket

Run this in Supabase Dashboard → Storage → Create Bucket:

```
Bucket Name: avatars
Public: true
File size limit: 2MB
Allowed MIME types: image/jpeg, image/png, image/webp
```

Or via SQL:

```sql
-- Create avatars bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;
```

### 2. Set Storage Policies

```sql
-- Allow users to upload their own avatar
CREATE POLICY "Users can upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow users to update their own avatar
CREATE POLICY "Users can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow users to delete their own avatar
CREATE POLICY "Users can delete own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow public read access to avatars
CREATE POLICY "Public can view avatars"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'avatars');
```

## Preferences Schema

The `preferences` JSONB column stores user preferences:

```json
{
  "theme": "light",
  "notifications": {
    "favorites": true,
    "newSpots": false
  },
  "language": "en",
  "currency": "PHP"
}
```

## Verification

After running the SQL, verify the setup:

```sql
-- Check table structure
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
AND table_name = 'users_profiles';

-- Check storage bucket
SELECT * FROM storage.buckets WHERE id = 'avatars';

-- Check storage policies
SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'storage'
AND tablename = 'objects'
AND policyname LIKE '%avatar%';
```

## Migration Rollback

If you need to rollback:

```sql
-- Remove added columns
ALTER TABLE public.users_profiles DROP COLUMN IF EXISTS default_budget;
ALTER TABLE public.users_profiles DROP COLUMN IF EXISTS preferences;

-- Remove storage bucket (this will delete all avatars!)
DELETE FROM storage.buckets WHERE id = 'avatars';
```

## Notes

- **default_budget** is stored as NUMERIC(10,2) to handle decimal values accurately
- **preferences** uses JSONB for flexible schema-less data
- **avatar_url** can be NULL if user hasn't uploaded an avatar
- **Storage policies** ensure users can only manage their own avatars
- **Public bucket** allows avatars to be displayed without authentication

## Next Steps

After running the migration:
1. Implement `profileService.ts` for CRUD operations
2. Create avatar upload functionality
3. Build settings UI
4. Test profile updates
5. Verify storage policies work correctly
