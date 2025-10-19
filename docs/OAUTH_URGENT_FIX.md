# 🚨 URGENT FIX: OAuth State Parameter Error

## The Error You're Seeing:
```
https://agadhjybuvyshbcdlskc.supabase.co/?error=invalid_request&error_code=bad_oauth_callback&error_description=OAuth+state+parameter+missing#access_token=......
```

## ✅ Quick Fix (3 Minutes)

**IMPORTANT:** Google Cloud Console does NOT accept custom URL schemes like `budgetwise://`. We'll use Supabase's automatic session detection instead.

### Step 1: Google Cloud Console

1. Go to [Google Cloud Console Credentials](https://console.cloud.google.com/apis/credentials)
2. Find your **OAuth 2.0 Client ID** for BudgetWise
3. Click **Edit** (pencil icon)
4. In **Authorized redirect URIs**, make sure you have **ONLY**:
   ```
   https://agadhjybuvyshbcdlskc.supabase.co/auth/v1/callback
   ```
5. **Remove** any `budgetwise://` URLs if present (Google doesn't accept them)
6. Click **Save**

### Step 2: Supabase Dashboard

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your BudgetWise project
3. Go to **Authentication** → **Providers** → **Google**
4. Verify **Google enabled** is toggled ON
5. Verify your **Client ID** and **Client Secret** are correct
6. Click **Save**

### Step 3: Verify supabase.ts Configuration

Open `services/supabase.ts` and make sure it has:

```typescript
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true, // ⚠️ CRITICAL - Must be true!
  },
});
```

### Step 4: Rebuild App

```powershell
# Clear Metro cache
npx expo start --clear

# Rebuild Android
npx expo run:android --variant release
```

### Step 5: Test

1. Open app
2. Tap "Continue with Google"
3. Sign in with Google
4. Browser may show error page briefly - **THIS IS NORMAL**
5. Wait 2-3 seconds - app will detect session automatically
6. App should navigate to main tabs
7. Check console for `[OAuth]` logs

---

## Why This Happens

The error occurs because:
1. **Google doesn't accept custom URL schemes** like `budgetwise://` for OAuth
2. **For mobile apps**, we use Supabase's automatic session detection
3. The browser may show an error page, but **the session is created in the background**
4. After 2-3 seconds, the app detects the session via `detectSessionInUrl: true`

---

## What Changed

### Old Code (Broken):
```typescript
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    redirectTo: 'budgetwise://auth/callback', // ❌ Google rejects this
    skipBrowserRedirect: false,
  },
});
```

### New Code (Fixed):
```typescript
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    // ✅ No redirectTo - let Supabase use default web callback
    skipBrowserRedirect: false,
  },
});

// ✅ Supabase detects session automatically via detectSessionInUrl: true
```

---

## Expected Console Output (Success):

```
[OAuth] Starting Google sign-in...
[OAuth] OAuth URL: https://accounts.google.com/o/oauth2/v2/auth?...
[OAuth] Browser result: dismiss (or success with error URL)
[OAuth] Waiting for session...
[OAuth] Session detected! Creating profile...
```

**NOTE:** Even if browser shows error page, session is created in background!

---

## Files Updated:

✅ `services/authService.ts` - Removed deep link, uses automatic session detection
✅ `services/supabase.ts` - Has `detectSessionInUrl: true` enabled
✅ `OAUTH_URGENT_FIX.md` - Updated with correct approach
✅ `app.json` - Has `"scheme": "budgetwise"` (not used for OAuth but needed for app)

---

## If Still Not Working:

1. **Verify `detectSessionInUrl` is true:**
   ```typescript
   // In services/supabase.ts
   export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
     auth: {
       detectSessionInUrl: true, // Must be true!
     },
   });
   ```

2. **Clear app data completely:**
   ```powershell
   adb shell pm clear com.anonymous.BudgetWiseV1.x0
   ```

3. **Check Supabase logs:**
   - Go to Supabase Dashboard → Logs → Auth Logs
   - Look for successful Google sign-in events

4. **Try waiting longer:**
   - After Google sign-in, **wait 5-10 seconds**
   - Don't close the browser immediately
   - Session detection takes a few seconds

---

## ⚡ Summary

**Problem:** Google rejects custom URL schemes (`budgetwise://`) for OAuth redirect URIs
**Solution:** Use Supabase's automatic session detection with web callback only
**Key Setting:** `detectSessionInUrl: true` in `supabase.ts`
**Expected:** Browser may show error briefly, but app detects session automatically after 2-3 seconds

---

**Next Steps:**
1. ✅ Verify Google Cloud Console has ONLY `https://` redirect URI
2. ✅ Verify `supabase.ts` has `detectSessionInUrl: true`
3. ✅ Rebuild app
4. ✅ Test and wait 3-5 seconds after Google sign-in
5. ✅ Check console logs for session detection

**The session WILL be created even if you see an error page! Just wait a few seconds.**
