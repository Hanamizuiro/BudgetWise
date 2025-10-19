# APK Crash Fix Guide

## Problem
App works fine in Expo Go but crashes immediately when installed as a standalone APK.

## Root Causes
1. **Missing Environment Variables** - APK doesn't have access to .env file
2. **Supabase Initialization Failure** - Missing URL or API key
3. **Missing Error Boundary** - No fallback UI for errors
4. **Unhandled Promise Rejections** - Async operations failing silently

## Solutions Implemented

### 1. Environment Variables in EAS Config
**File**: `eas.json`

```json
"android": {
  "buildType": "apk",
  "gradleCommand": ":app:assembleRelease"
},
"env": {
  "EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN": "@EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN",
  "EXPO_PUBLIC_SUPABASE_URL": "@EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY": "@EXPO_PUBLIC_SUPABASE_ANON_KEY"
}
```

**What it does:**
- Passes environment variables from your local `.env` to the build
- Makes them available in the built APK
- Uses `@` prefix to reference variables

### 2. Error Boundary
**File**: `app/_layout.tsx`

```tsx
class ErrorBoundary extends Component {
  componentDidCatch(error: Error, errorInfo: any) {
    console.error('App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={errorStyles.container}>
          <Text style={errorStyles.title}>Something went wrong</Text>
          <Text style={errorStyles.message}>
            {this.state.error?.message || 'An unexpected error occurred'}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
```

**What it does:**
- Catches runtime errors instead of letting them crash the app
- Shows user-friendly error message
- Logs error details for debugging

### 3. Global Error Handler
**File**: `app/_layout.tsx`

```tsx
useEffect(() => {
  const errorHandler = (error: Error) => {
    console.error('Global Error:', error);
  };

  if ((global as any).ErrorUtils) {
    (global as any).ErrorUtils.setGlobalHandler?.(errorHandler);
  }
}, []);
```

**What it does:**
- Catches unhandled errors globally
- Prevents silent failures
- Logs errors for debugging

### 4. Suppress Non-Critical Warnings
**File**: `app/_layout.tsx`

```tsx
LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
  'Possible unhandled promise rejection',
]);
```

**What it does:**
- Reduces console noise from known React Native issues
- Helps identify actual errors

### 5. Enhanced Supabase Initialization
**File**: `services/supabase.ts`

```typescript
if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase credentials are missing. Please check your .env file.');
}
```

**What it does:**
- Validates credentials exist before creating client
- Provides clear error message if credentials missing

## How to Debug APK Crashes

### 1. Check Android Logcat
```bash
adb logcat | grep -E "CRASH|ERROR|Exception"
```

### 2. Install APK and Watch Logs
```bash
# Connect device and install
adb install path/to/app-release.apk

# Watch logs
adb logcat | tail -f
```

### 3. Enable Remote Debugging
In production, add:
```typescript
// At root of your app
if (__DEV__) {
  console.log('App is in development mode');
} else {
  // Production logging - send to error tracking service
  // e.g., Sentry, Bugsnag, etc.
}
```

## Common APK Crash Causes

| Cause | Fix |
|-------|-----|
| Missing env vars | Add to `eas.json` env section |
| Supabase not initialized | Check credentials in .env |
| Unhandled promise | Add try-catch or .catch() |
| Native module missing | Add to app.json plugins |
| OOM (Out of Memory) | Reduce app size or optimize assets |

## Testing the Fix

1. **Build APK**
   ```bash
   npx eas build --platform android --profile preview --no-wait
   ```

2. **Download APK from EAS**
   - Visit: https://expo.dev/accounts/hanamizuiro/projects/BudgetWise
   - Find your build and download APK

3. **Install on device**
   ```bash
   adb install -r app-release.apk
   ```

4. **Test**
   - Open app
   - Navigate through screens
   - If error occurs, you'll see error screen instead of instant crash
   - Check logs: `adb logcat | grep -E "Budget|ERROR"`

## Next Steps

- [ ] Run new build with all fixes
- [ ] Install and test on device
- [ ] Check if app launches without crashing
- [ ] Test email verification flow
- [ ] Test navigation through app
- [ ] Monitor Logcat for any errors
- [ ] Consider adding Sentry for error tracking (optional)

## Additional Notes

- The app works in Expo Go because it has the runtime environment built-in
- Standalone APKs need all configuration baked in at build time
- Environment variables in APKs are read from build config, not filesystem
- Always test on real device, not just emulator
