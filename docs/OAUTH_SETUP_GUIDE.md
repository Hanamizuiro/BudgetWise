# Google OAuth Setup Instructions for BudgetWise
**Complete Guide to Set Up Google Authentication from Scratch**

---

## 🎯 **OVERVIEW**

This guide will help you set up Google OAuth for your BudgetWise React Native app using Supabase. We'll configure Google Cloud Console and Supabase to work together properly.

---

## 📋 **PREREQUISITES**

- ✅ Supabase project created
- ✅ Google Cloud Console account
- ✅ Your Supabase project URL: `https://agadhjybuvyshbcdlskc.supabase.co`

---

## 🔧 **PART 1: GOOGLE CLOUD CONSOLE SETUP**

### Step 1: Create a New Project (or use existing)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click the project dropdown at the top
3. Click **"New Project"**
4. Name it: `BudgetWise` (or any name you prefer)
5. Click **"Create"**

### Step 2: Enable Google+ API

1. In the left sidebar, go to **APIs & Services** → **Library**
2. Search for **"Google+ API"**
3. Click on it and press **"Enable"**

### Step 3: Configure OAuth Consent Screen

1. Go to **APIs & Services** → **OAuth consent screen**
2. Choose **"External"** (unless you have Google Workspace)
3. Click **"Create"**

**Fill in the form:**
- **App name:** `BudgetWise`
- **User support email:** Your email
- **App logo:** (Optional) Upload your app logo
- **Application home page:** `https://agadhjybuvyshbcdlskc.supabase.co`
- **Developer contact information:** Your email
- Click **"Save and Continue"**

**Scopes (Step 2):**
- Click **"Add or Remove Scopes"**
- Select these scopes:
  - `userinfo.email`
  - `userinfo.profile`
  - `openid`
- Click **"Update"** → **"Save and Continue"**

**Test Users (Step 3):**
- Add your email address(es) for testing
- Click **"Save and Continue"**

**Summary (Step 4):**
- Review and click **"Back to Dashboard"**

### Step 4: Create OAuth 2.0 Credentials

1. Go to **APIs & Services** → **Credentials**
2. Click **"+ Create Credentials"** → **"OAuth client ID"**
3. Choose **"Web application"**

**Configure the OAuth client:**
- **Name:** `BudgetWise Web Client`
  
**Authorized JavaScript origins:** (Leave empty for mobile apps)

**Authorized redirect URIs:** (⚠️ CRITICAL!)
```
https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
budgetwise://auth/callback
```

Add **BOTH** URLs - one for web, one for mobile deep link!

4. Click **"Create"**
5. **IMPORTANT:** Copy and save these values:
   - ✅ **Client ID** (looks like: `123456789-abc.apps.googleusercontent.com`)
   - ✅ **Client Secret** (looks like: `GOCSPX-abc123...`)

---

## 🛠️ **PART 2: SUPABASE CONFIGURATION**

### Step 1: Open Supabase Dashboard

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your **BudgetWise** project

### Step 2: Configure Google Provider

1. In the left sidebar, go to **Authentication** → **Providers**
2. Scroll down to find **"Google"**
3. Toggle it **ON** (enable it)

**Fill in the configuration:**
- **Client ID (for OAuth):** Paste your Google Client ID from above
- **Client Secret (for OAuth):** Paste your Google Client Secret from above
- **Redirect URL:** (Pre-filled) Should show:
  ```
  https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
  ```
- **Authorized Client IDs:** (Leave empty for web OAuth)

4. Click **"Save"**

### Step 3: Verify Redirect URLs

1. Still in **Authentication** → **Providers**
2. Click on **"URL Configuration"** tab at the top
3. Verify these settings:

**Site URL:** 
```
https://agadhjybuvyshbcdlskc.supabase.co
```

**Redirect URLs:** (Add if not present)
```
https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
budgetwise://auth/callback
```

**IMPORTANT:** Add **BOTH** URLs for mobile support!

4. Click **"Save"**

---

## 📱 **PART 3: UPDATE YOUR CODE**

### Step 1: Replace authService.ts

1. **Backup your current file:**
   ```bash
   # Already done! Backup is at: services/authService.ts.backup
   ```

2. **Replace with the new file:**
   - Delete current `services/authService.ts`
   - Rename `services/authService.NEW.ts` to `services/authService.ts`

   **OR** manually update the `signInWithGoogle()` function to use:
   ```typescript
   redirectTo: 'https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback'
   ```

### Step 2: Verify supabase.ts Configuration

Open `services/supabase.ts` and ensure it has:

```typescript
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true, // ⚠️ Important for OAuth!
  },
});
```

### Step 3: Verify Environment Variables

Check your `.env` file has:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://agadhjybuvyshbcdlskc.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your_mapbox_token_here
```

---

## 🧪 **PART 4: TESTING**

### Test OAuth Flow

1. **Rebuild the app:**
   ```bash
   npx expo run:android --variant release
   # OR
   npx expo run:ios
   ```

2. **Test the flow:**
   - Open the app
   - Tap **"Continue with Google"**
   - Browser should open with Google sign-in
   - Sign in with your Google account
   - Browser should close automatically
   - App should navigate to main tabs
   - Check console logs for `[OAuth]` messages

### What to Look For in Console:

**✅ Success:**
```
[OAuth] Starting Google sign-in...
[OAuth] Opening browser with URL: https://accounts.google.com/...
[OAuth] Browser result: success
[OAuth] Success! Extracting tokens...
[OAuth] Tokens found: { hasAccessToken: true, hasRefreshToken: true }
[OAuth] Session created! Creating profile...
```

**❌ Failure:**
```
[OAuth] Error getting OAuth URL: ...
[OAuth] No session created
```

---

## 🔍 **TROUBLESHOOTING**

### Issue 0: "OAuth state parameter missing" or "bad_oauth_callback"

**Error URL:** `https://agadhjybuvyshbcdlskc.supabase.co/?error=invalid_request&error_code=bad_oauth_callback&error_description=OAuth+state+parameter+missing#access_token=...`

**Cause:** Deep link scheme not properly configured in Google Cloud Console

**Fix:**
1. Go to Google Cloud Console → Credentials
2. Edit your OAuth client
3. **ADD BOTH redirect URIs:**
   ```
   https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
   budgetwise://auth/callback
   ```
4. Make sure `budgetwise://auth/callback` is added!
5. Save and wait 5-10 minutes for Google to update
6. Go to Supabase → Authentication → Providers → URL Configuration
7. **ADD BOTH redirect URLs:**
   ```
   https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
   budgetwise://auth/callback
   ```
8. Save Supabase settings
9. Rebuild the app: `npx expo run:android --variant release`

### Issue 1: "Redirect URI mismatch" Error

**Cause:** Google redirect URI doesn't match Supabase callback URL

**Fix:**
1. Go to Google Cloud Console → Credentials
2. Edit your OAuth client
3. Ensure **Authorized redirect URIs** has EXACTLY:
   ```
   https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
   ```
4. No trailing slash, no typos!
5. Save and wait 5 minutes for Google to update

### Issue 2: "Access blocked" Error

**Cause:** OAuth consent screen not published or test user not added

**Fix:**
1. Go to Google Cloud Console → **OAuth consent screen**
2. Add your email to **Test users**
3. OR publish the app (click **"Publish App"**)

### Issue 3: Browser Opens but Nothing Happens

**Cause:** Tokens not being extracted from callback URL

**Fix:**
1. Check console logs for `[OAuth]` messages
2. Verify `detectSessionInUrl: true` in `supabase.ts`
3. Try clearing app cache and rebuilding

### Issue 4: "No session created"

**Cause:** Session not being set properly after OAuth

**Fix:**
1. Verify Supabase project has Google provider enabled
2. Check Client ID and Secret are correct
3. Ensure user email is verified in Google
4. Try signing in with a different Google account

### Issue 5: "Invalid Client" Error

**Cause:** Wrong Client ID or Secret in Supabase

**Fix:**
1. Go to Google Cloud Console → Credentials
2. Copy Client ID and Secret again
3. Go to Supabase → Authentication → Providers → Google
4. Paste correct credentials
5. Save and test again

---

## ✅ **VERIFICATION CHECKLIST**

Before testing, verify:

- [ ] Google Cloud Project created
- [ ] OAuth consent screen configured
- [ ] OAuth 2.0 credentials created (Web application)
- [ ] Google redirect URI: `https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback` **AND** `budgetwise://auth/callback`
- [ ] Supabase Google provider enabled
- [ ] Supabase has correct Client ID and Secret
- [ ] Supabase redirect URLs include both web and deep link URLs
- [ ] `authService.ts` uses deep link redirect URL
- [ ] `app.json` has `"scheme": "budgetwise"` configured
- [ ] `supabase.ts` has `detectSessionInUrl: true`
- [ ] App rebuilt after code changes
- [ ] Test user added in Google console (if not published)

---

## 📝 **IMPORTANT NOTES**

### ⚠️ **DO NOT USE:**
- Deep links (`budgetwise://`)
- Custom schemes in OAuth
- Mobile OAuth (Android/iOS specific)

### ✅ **USE:**
- Web OAuth with Supabase callback URL
- `expo-web-browser` for in-app browser
- Token extraction from callback URL

### 🔒 **Security:**
- Never commit `.env` file to git
- Keep Client Secret private
- Use environment variables for sensitive data
- Enable Row Level Security (RLS) in Supabase

---

## 📚 **REFERENCE LINKS**

- [Supabase Auth Docs](https://supabase.com/docs/guides/auth)
- [Google OAuth Setup](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Expo WebBrowser Docs](https://docs.expo.dev/versions/latest/sdk/webbrowser/)
- [React Native OAuth Guide](https://supabase.com/docs/guides/auth/social-login/auth-google?platform=react-native)

---

## 🆘 **STILL NOT WORKING?**

1. **Check all console logs** - Look for `[OAuth]` messages
2. **Verify redirect URLs match exactly** - No extra slashes or characters
3. **Wait 5-10 minutes** after Google changes - Google caches OAuth configs
4. **Try a different Google account** - Some accounts have restrictions
5. **Check Supabase logs** - Dashboard → Logs → Auth Logs
6. **Test on physical device** - Not just emulator

---

## 🎉 **SUCCESS!**

Once working, you should be able to:
- ✅ Click "Continue with Google"
- ✅ Sign in with Google account
- ✅ Automatically create user profile
- ✅ Navigate to main app
- ✅ Access all authenticated features

**Happy coding! 🚀**
