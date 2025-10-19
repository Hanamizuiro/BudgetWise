# Google OAuth Callback Fix - October 19, 2025

## Problem
When attempting to sign in with Google, the app crashed with error:
```
Unmatched route: page could not be found budgetwise://auth/callback
```

## Root Cause
The OAuth flow was redirecting to `budgetwise://auth/callback` but there was:
1. **No callback route** - The app had no route to handle the deep link
2. **Wrong redirect URL** - The OAuth configuration was using an incorrect redirect URL format
3. **No deep link handler** - The app wasn't configured to receive deep link callbacks

## Solution Implemented

### 1. Created OAuth Callback Route
**File**: `app/(auth)/callback.tsx`

A new route that handles the OAuth callback when Google redirects back to the app:
- Shows a loading spinner while processing the OAuth session
- Calls `handleOAuthCallback()` to create user profile if needed
- Automatically navigates to the app (via AuthContext) on success
- Falls back to login on error

### 2. Registered Callback Route
**File**: `app/(auth)/_layout.tsx`

Added the callback screen to the auth navigation stack:
```tsx
<Stack.Screen 
  name="callback"
  options={{
    headerShown: false,
  }}
/>
```

### 3. Fixed OAuth Redirect URL
**File**: `services/authService.ts`

Updated the redirect URL in `signInWithGoogle()`:
```typescript
// BEFORE (incorrect)
redirectTo: 'budgetwisev10://'

// AFTER (correct)
redirectTo: 'budgetwise://auth/callback'
```

This matches:
- App scheme: `budgetwise://` (from app.json)
- Route: `auth/callback` (maps to `app/(auth)/callback.tsx`)

## How It Works

### OAuth Flow Diagram
```
1. User taps "Continue with Google"
   ↓
2. signInWithGoogle() opens browser with Google OAuth URL
   ↓
3. User signs in with Google account
   ↓
4. Google redirects to: budgetwise://auth/callback
   ↓
5. Deep link routes to app/(auth)/callback.tsx
   ↓
6. Callback screen handles OAuth session
   ↓
7. User profile created (if new user)
   ↓
8. AuthContext detects session → Auto-navigate to (tabs)
```

### Deep Link Routing
Expo Router automatically routes based on file structure:
- Deep link: `budgetwise://auth/callback`
- File path: `app/(auth)/callback.tsx`
- Route name: `(auth)/callback`

## Files Modified

1. **app/(auth)/callback.tsx** (NEW)
   - Handles OAuth callback deep link
   - Processes the OAuth session
   - Shows loading UI

2. **app/(auth)/_layout.tsx** (MODIFIED)
   - Added callback screen to Stack

3. **services/authService.ts** (MODIFIED)
   - Fixed redirect URL: `budgetwisev10://` → `budgetwise://auth/callback`

4. **app/_layout.tsx** (MODIFIED)
   - Verified deep link handling is working

## Testing

### Manual Test Steps
1. Open app on device
2. Tap "Continue with Google" button
3. Sign in with a Google account in browser
4. **Expected**: App redirects to callback → Shows loading → Auto-navigates to main app
5. **Previous**: Error message about unmatched route

### Verification Checklist
- [ ] Google sign-in button opens browser
- [ ] User can sign in with Google
- [ ] Redirected back to app (not error message)
- [ ] Loading spinner shows briefly
- [ ] Auto-navigates to main app (tabs)
- [ ] User profile is created

## Configuration Notes

### app.json
- Scheme: `budgetwise`
- Package: `com.anonymous.BudgetWiseV1.x0`

### Supabase Setup
Make sure your Supabase project has:
1. Google OAuth provider configured
2. Redirect URLs configured:
   - For development: `http://localhost:3000/auth/v1/callback`
   - For production: `https://yourdomain.com/auth/v1/callback`
   - For mobile: The app's deep link scheme (handled automatically by Expo)

## Next Steps

1. **Test the fix**: Tap "Continue with Google" and verify it navigates correctly
2. **Verify user creation**: Check that new Google users have profiles created
3. **Test both screens**: Try from login and register screens
4. **Monitor**: Check logs for any OAuth errors

## Common Issues & Fixes

### Issue: Still getting "unmatched route" error
- **Solution**: Make sure you did `npm run android` or rebuilt the APK
- **Reason**: The callback route only exists in the rebuilt app

### Issue: Redirects to blank screen
- **Solution**: Check that `handleOAuthCallback()` is being called in callback.tsx
- **Reason**: The OAuth session may not be processed correctly

### Issue: User profile not created
- **Solution**: Check Supabase RLS policies on `users_profiles` table
- **Reason**: The profile creation might be blocked by database permissions

## Related Documentation

- **Supabase OAuth**: https://supabase.com/docs/guides/auth/social-login/auth-google
- **Expo Deep Linking**: https://docs.expo.dev/guides/deep-linking/
- **React Navigation Deep Linking**: https://reactnavigation.org/docs/deep-linking/

## Commit Info

```
Commit: 8619f12
Message: Fix Google OAuth callback: Add /callback route, correct redirect URL, handle deep link
Changes:
- app/(auth)/callback.tsx (NEW)
- app/(auth)/_layout.tsx (MODIFIED)
- services/authService.ts (MODIFIED)
- app/_layout.tsx (MODIFIED)
```
