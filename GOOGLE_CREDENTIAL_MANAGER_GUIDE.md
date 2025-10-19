# 🚀 Google Credential Manager Implementation Guide
**Modern Android Native Google Sign-In for BudgetWise**

Based on: https://developer.android.com/identity/sign-in/credential-manager-siwg

---

## 🎯 **WHY USE CREDENTIAL MANAGER?**

### Problems with Current Browser-Based OAuth:
- ❌ Shows error pages after sign-in
- ❌ Requires browser redirect
- ❌ Slow session detection (2-5 seconds wait)
- ❌ Poor user experience
- ❌ Complex deep link configuration

### Benefits of Credential Manager:
- ✅ **Native Android integration** - No browser needed!
- ✅ **One-tap sign in** - Uses saved Google accounts
- ✅ **Instant authentication** - No waiting for session
- ✅ **Better UX** - Smooth, professional experience
- ✅ **Google's recommended approach** - Official Android solution
- ✅ **More secure** - No token exposure in URLs

---

## 📦 **INSTALLATION**

### Step 1: Install Expo Google Sign-In

```bash
npx expo install @react-native-google-signin/google-signin
```

### Step 2: Install Config Plugin

Add to `app.json`:

```json
{
  "expo": {
    "plugins": [
      [
        "@react-native-google-signin/google-signin",
        {
          "iosUrlScheme": "com.googleusercontent.apps.YOUR_IOS_CLIENT_ID"
        }
      ]
    ]
  }
}
```

---

## 🔧 **GOOGLE CLOUD CONSOLE SETUP**

### Step 1: Create Android OAuth Client

1. Go to [Google Cloud Console Credentials](https://console.cloud.google.com/apis/credentials)
2. Click **"+ Create Credentials"** → **"OAuth client ID"**
3. Choose **"Android"**

**Configure:**
- **Name:** `BudgetWise Android`
- **Package name:** `com.anonymous.BudgetWiseV1.x0` (from your app.json)
- **SHA-1 certificate fingerprint:** (Get this from your keystore)

### Step 2: Get SHA-1 Fingerprint

**For Debug Build:**
```powershell
cd android
./gradlew signingReport
```

Look for `SHA1:` under `Variant: debug`

**For Release Build (if using custom keystore):**
```powershell
keytool -list -v -keystore path/to/your/keystore.jks -alias your-key-alias
```

**For Default Expo Release:**
```powershell
# The SHA-1 is auto-generated, get it from:
keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android
```

### Step 3: Important Client IDs

You'll need **TWO** OAuth clients:
1. **Web Client ID** - For Supabase (already have this)
2. **Android Client ID** - For Credential Manager (new)

---

## 💻 **CODE IMPLEMENTATION**

### Step 1: Create Google Sign-In Service

Create `services/googleSignIn.ts`:

```typescript
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { supabase } from './supabase';

// Configure Google Sign-In
GoogleSignin.configure({
  webClientId: 'YOUR_WEB_CLIENT_ID.apps.googleusercontent.com', // From Supabase
  offlineAccess: true,
  scopes: ['profile', 'email'],
});

export interface GoogleSignInResult {
  user: any | null;
  session: any | null;
  error: Error | null;
}

/**
 * Sign in with Google using Credential Manager
 * This is the native Android approach
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  try {
    console.log('[Google] Checking Play Services...');
    
    // Check if Play Services are available
    await GoogleSignin.hasPlayServices();
    
    console.log('[Google] Prompting user to select account...');
    
    // Show Google account picker
    const userInfo = await GoogleSignin.signIn();
    
    console.log('[Google] User selected account:', userInfo.user.email);
    
    // Get ID token
    const { idToken } = userInfo;
    
    if (!idToken) {
      throw new Error('No ID token received from Google');
    }
    
    console.log('[Google] Got ID token, signing in to Supabase...');
    
    // Sign in to Supabase with Google ID token
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    
    if (error) {
      console.error('[Google] Supabase sign-in error:', error);
      return {
        user: null,
        session: null,
        error,
      };
    }
    
    console.log('[Google] Successfully signed in!');
    
    // Create user profile
    await createOAuthProfile(data.user);
    
    return {
      user: data.user,
      session: data.session,
      error: null,
    };
  } catch (error: any) {
    console.error('[Google] Sign-in error:', error);
    
    if (error.code === statusCodes.SIGN_IN_CANCELLED) {
      return {
        user: null,
        session: null,
        error: new Error('Sign in cancelled'),
      };
    } else if (error.code === statusCodes.IN_PROGRESS) {
      return {
        user: null,
        session: null,
        error: new Error('Sign in already in progress'),
      };
    } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return {
        user: null,
        session: null,
        error: new Error('Play Services not available'),
      };
    } else {
      return {
        user: null,
        session: null,
        error: error as Error,
      };
    }
  }
}

/**
 * Sign out from Google
 */
export async function signOutFromGoogle(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch (error) {
    console.error('[Google] Sign out error:', error);
  }
}

/**
 * Create or update user profile
 */
async function createOAuthProfile(user: any): Promise<void> {
  try {
    await supabase
      .from('users_profiles')
      .upsert({
        id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || user.user_metadata?.name || '',
        avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'id',
        ignoreDuplicates: false,
      });
  } catch (err) {
    console.error('[Google] Profile creation error:', err);
  }
}
```

### Step 2: Update authService.ts

Replace the `signInWithGoogle()` function:

```typescript
import { signInWithGoogle as googleSignIn } from './googleSignIn';

/**
 * Sign in with Google using native Credential Manager
 */
export async function signInWithGoogle(): Promise<AuthResponse> {
  const result = await googleSignIn();
  return {
    user: result.user,
    session: result.session,
    error: result.error,
  };
}
```

### Step 3: Update login.tsx

The login screen code stays the same! Just use `signInWithGoogle()` as before:

```typescript
const handleGoogleSignIn = async () => {
  setIsLoading(true);
  try {
    const res = await signInWithGoogle();
    if (res.error) {
      Alert.alert('Google Sign In Failed', res.error.message);
    } else if (res.session || res.user) {
      router.replace('/(tabs)'); // Navigate to main app
    }
  } catch (error) {
    Alert.alert('Error', 'An unexpected error occurred');
  } finally {
    setIsLoading(false);
  }
};
```

---

## 🛠️ **SUPABASE CONFIGURATION**

### Enable Google Sign-In with ID Token

1. Go to Supabase Dashboard → **Authentication** → **Providers** → **Google**
2. Enable **"Use ID tokens instead of access tokens"** ✅
3. Enter your **Web Client ID** (not Android Client ID)
4. Save

---

## 🏗️ **BUILD & TEST**

### Step 1: Prebuild

```bash
npx expo prebuild --clean
```

This generates Android native code with Google Sign-In configured.

### Step 2: Build

```bash
npx expo run:android --variant release
```

### Step 3: Test

1. Open app
2. Tap "Continue with Google"
3. Native Google account picker appears (no browser!)
4. Select account
5. Instantly signed in!
6. Navigate to main app

---

## 📊 **EXPECTED BEHAVIOR**

### Console Logs (Success):
```
[Google] Checking Play Services...
[Google] Prompting user to select account...
[Google] User selected account: user@gmail.com
[Google] Got ID token, signing in to Supabase...
[Google] Successfully signed in!
```

### User Experience:
1. Tap "Continue with Google" ✅
2. Native Android bottom sheet appears ✅
3. Shows saved Google accounts ✅
4. Tap account to sign in ✅
5. **Instant sign in** (no browser, no waiting!) ✅
6. Navigate to app ✅

---

## 🔍 **TROUBLESHOOTING**

### Issue 1: "DEVELOPER_ERROR"

**Cause:** SHA-1 fingerprint not configured or wrong

**Fix:**
1. Get SHA-1: `cd android && ./gradlew signingReport`
2. Add to Google Cloud Console → Android OAuth client
3. Wait 5 minutes
4. Rebuild app

### Issue 2: "SIGN_IN_REQUIRED"

**Cause:** No Google accounts on device

**Fix:**
1. Go to Android Settings → Accounts
2. Add a Google account
3. Try again

### Issue 3: "Play Services not available"

**Cause:** Emulator doesn't have Google Play Services

**Fix:**
1. Use physical device
2. OR use emulator with Play Store (not AOSP image)

### Issue 4: "No ID token received"

**Cause:** Web Client ID not configured correctly

**Fix:**
1. Verify Web Client ID in `googleSignIn.ts`
2. Must be the SAME as Supabase Google provider Client ID
3. Rebuild app

---

## ✅ **MIGRATION CHECKLIST**

- [ ] Install `@react-native-google-signin/google-signin`
- [ ] Add plugin to `app.json`
- [ ] Create Android OAuth client in Google Cloud
- [ ] Get SHA-1 fingerprint and add to Google
- [ ] Create `services/googleSignIn.ts`
- [ ] Update `services/authService.ts`
- [ ] Enable ID token mode in Supabase
- [ ] Run `npx expo prebuild --clean`
- [ ] Build and test: `npx expo run:android`

---

## 🎉 **BENEFITS**

### Before (Browser OAuth):
- Browser opens → Sign in → Error page → Wait 3-5 seconds → Maybe works
- ❌ 5-10 second flow
- ❌ Poor UX
- ❌ Complex setup

### After (Credential Manager):
- Native picker → Select account → Instant sign in
- ✅ 1-2 second flow
- ✅ Professional UX
- ✅ Simple setup
- ✅ Google's recommended way

---

## 📚 **REFERENCES**

- [Android Credential Manager](https://developer.android.com/identity/sign-in/credential-manager-siwg)
- [React Native Google Sign-In](https://github.com/react-native-google-signin/google-signin)
- [Supabase Google Auth](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Expo Config Plugin](https://docs.expo.dev/guides/config-plugins/)

---

## 🚀 **NEXT STEPS**

1. Read this guide completely
2. Follow installation steps
3. Configure Google Cloud Console
4. Implement the code
5. Prebuild and test
6. Enjoy native Google Sign-In! 🎊

**This is the PROPER way to do Google Sign-In on Android!**
