# Supabase Setup Guide for Budget Wise

## Issues Fixed

### 1. ✅ Mapbox Route Rendering Error
**Error**: `view: 168 but is null (timeout or resolve)`

**Fix**: Updated route rendering to use proper GeoJSON FeatureCollection format:
- Changed from single Feature to FeatureCollection with features array
- Added null check for `routeGeoJSON.geometry`
- Wrapped MapView children in Fragment for proper component mounting

### 2. ✅ RLS Policy Error for User Profiles
**Error**: `new row violates row-level security policy for table "users_profiles"`

**Fix**: Updated `signUp()` function to handle RLS policy violations gracefully:
- Profile creation now wrapped in try-catch
- Signup continues even if profile creation fails
- Profile can be created via database trigger (recommended approach)

**Recommended Solution - Database Trigger**:

Run this SQL in your Supabase SQL Editor:

```sql
-- Create a trigger function to automatically create user profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users_profiles (id, email, full_name, created_at, updated_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger on auth.users table
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
```

**Alternative - Fix RLS Policies**:

If you prefer to create profiles from the app, update your RLS policies:

```sql
-- Enable RLS on users_profiles table
ALTER TABLE users_profiles ENABLE ROW LEVEL SECURITY;

-- Policy for users to insert their own profile
CREATE POLICY "Users can insert their own profile"
ON users_profiles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

-- Policy for users to read their own profile
CREATE POLICY "Users can read their own profile"
ON users_profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);

-- Policy for users to update their own profile
CREATE POLICY "Users can update their own profile"
ON users_profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);
```

### 3. 🔧 Google Sign-In Configuration

**Current Status**: Updated `signInWithGoogle()` function to return OAuth URL

**Required Configuration**:

#### A. In Supabase Dashboard:

1. Go to **Authentication > Providers**
2. Enable **Google** provider
3. Add your Google OAuth credentials:
   - **Client ID**: Get from Google Cloud Console
   - **Client Secret**: Get from Google Cloud Console

#### B. In Google Cloud Console:

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable **Google+ API**
4. Go to **Credentials**
5. Create **OAuth 2.0 Client ID**:
   - Application type: **Android** (for React Native)
   - Package name: Get from your `app.json` (e.g., `com.yourcompany.budgetwise`)
   - SHA-1 certificate fingerprint:
     ```bash
     # For development (debug keystore)
     keytool -keystore ~/.android/debug.keystore -list -v
     # Password is usually: android
     ```
   
6. Also create **OAuth 2.0 Client ID** for:
   - Application type: **Web application**
   - Authorized redirect URIs:
     - `https://[YOUR_SUPABASE_PROJECT_REF].supabase.co/auth/v1/callback`
     - `budgetwisev10://` (your deep link scheme)

#### C. Update Your Code:

The OAuth callback needs to be handled in your app when it reopens. Add this to your `AuthProvider`:

```typescript
import { handleOAuthCallback } from '@/services/authService';
import * as Linking from 'expo-linking';

// In your AuthProvider component
useEffect(() => {
  // Listen for deep links (OAuth callbacks)
  const subscription = Linking.addEventListener('url', async ({ url }) => {
    if (url.includes('budgetwisev10://')) {
      await handleOAuthCallback();
      // Refresh auth state
      checkAuth();
    }
  });

  return () => {
    subscription.remove();
  };
}, []);
```

## Testing Checklist

### ✅ Email/Password Sign Up
1. Try registering with a new email
2. Check if user profile is created in `users_profiles` table
3. If it fails with RLS error, implement database trigger (recommended)

### ✅ Email/Password Sign In
1. Try logging in with existing credentials
2. Should work without issues

### ✅ Google Sign-In
1. Tap "Continue with Google" button
2. Should open browser/WebView with Google sign-in
3. After signing in, should redirect back to app
4. Profile should be created automatically

### ✅ Directions Feature
1. Open map screen
2. Tap on a restaurant marker
3. Tap Directions button (compass icon)
4. Green walking route should appear on map
5. Alert should show distance

## Environment Variables

Make sure these are set in your `.env` file:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your-mapbox-token
```

## Common Issues

### "Registration successful but profile not created"
- Implement database trigger (recommended) OR
- Fix RLS policies to allow INSERT

### "Google Sign-In opens browser but doesn't return to app"
- Check deep link scheme in `app.json` matches redirect URI
- Test deep linking: `npx uri-scheme open budgetwisev10:// --android`

### "Mapbox route doesn't appear"
- Check Mapbox token is valid
- Check console for API errors
- Verify user location is set correctly

### "InternalBytecode.js not found"
- This is a Metro bundler source map issue
- Not critical - doesn't affect app functionality
- Can be ignored or clear Metro cache: `npx expo start -c`

## Next Steps

1. **Implement Database Trigger** (highest priority)
   - Automatically creates user profiles
   - Solves RLS policy issues
   - More reliable than app-side creation

2. **Configure Google OAuth**
   - Get credentials from Google Cloud Console
   - Add to Supabase dashboard
   - Test OAuth flow

3. **Test All Features**
   - Sign up/in with email
   - Google sign-in
   - Directions feature
   - Profile creation

4. **Production Considerations**
   - Get production SHA-1 fingerprint for Android
   - Update Google OAuth redirect URIs
   - Test on physical devices
   - Monitor Supabase logs for errors
