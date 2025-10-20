# Quick Action Items - Do This Before Next Build

## 🚨 CRITICAL - Must Do Before Building APK

### 1. Add SHA-1 to Google Cloud Console (5 minutes)
**What:** Your Google Sign-In won't work without this  
**Where:** https://console.cloud.google.com/ → APIs & Services → Credentials  
**Action:** Add this SHA-1 fingerprint to your Android OAuth client:
```
E4:1A:62:92:F9:10:25:F0:C5:4A:3F:E8:42:6C:32:73:70:2E:F0:6D
```

### 2. Configure Supabase Redirect URLs (2 minutes)
**What:** Email verification and password reset links won't open the app without this  
**Where:** https://app.supabase.com/ → Your Project → Authentication → URL Configuration  
**Action:** Add these redirect URLs:
```
budgetwise://auth/callback
budgetwise://reset-password
```

### 3. Run SQL Migration (1 minute)
**What:** Restaurant ratings won't update automatically without this  
**Where:** https://app.supabase.com/ → Your Project → SQL Editor  
**Action:** Copy and paste the entire contents of:
```
supabase/migrations/20241020_add_review_rating_triggers.sql
```
Then click "Run"

---

## ✅ Already Fixed in Code (No Action Needed)

These are already fixed and will work in your next build:
- ✅ Deep linking for email verification
- ✅ Deep linking for password reset
- ✅ Map marker touch responsiveness (hitSlop, activeOpacity, zIndex)
- ✅ First navigation zoom (timing fix with 1500ms delay)
- ✅ Edit review functionality (data flow from ReviewsTab to ReviewForm)
- ✅ Dark mode in review form (theme colors applied)

---

## 📦 Build Command

After completing the 3 actions above:

```bash
npx eas-cli build --platform android --profile preview
```

---

## 🧪 Testing After Build

### Must Test:
1. **Google Sign-In** - Should show account picker, not DEVELOPER_ERROR
2. **Email Verification** - Click email link → App opens
3. **Password Reset** - Click email link → App opens
4. **Map Markers** - Should respond to first tap (with visual feedback)
5. **First Navigation** - Should zoom to user on first try (not just second)
6. **Edit Review** - Should pre-fill existing review data
7. **Review Ratings** - Should update immediately after submit/edit/delete
8. **Dark Mode** - Review form should respect theme

---

## ⏱️ Time Estimate
- Google Console: 5 minutes
- Supabase URLs: 2 minutes
- SQL Migration: 1 minute
- Build APK: 15-20 minutes
- **Total: ~30 minutes**
