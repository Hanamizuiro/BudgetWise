# 🚀 Quick Start Guide - Authentication

## Prerequisites

Before starting, make sure you have:
- ✅ A Supabase account and project
- ✅ Expo development environment set up
- ✅ Node.js and npm/yarn installed

## Step-by-Step Setup

### 1. Create Database Table (5 minutes)

1. Go to your [Supabase Dashboard](https://app.supabase.com/)
2. Navigate to **SQL Editor**
3. Copy and paste the SQL from `docs/AUTHENTICATION_SETUP.md` (section "Create users_profiles Table")
4. Click **Run** to execute the SQL
5. Verify the `users_profiles` table was created under **Table Editor**

### 2. Set Environment Variables (2 minutes)

1. Create a `.env` file in the root directory if it doesn't exist:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your-mapbox-token
```

2. Find your Supabase credentials:
   - Go to **Settings** > **API** in your Supabase Dashboard
   - Copy the **Project URL** (EXPO_PUBLIC_SUPABASE_URL)
   - Copy the **anon/public key** (EXPO_PUBLIC_SUPABASE_ANON_KEY)

### 3. Enable Email Authentication (1 minute)

1. In Supabase Dashboard, go to **Authentication** > **Providers**
2. Ensure **Email** provider is enabled (should be enabled by default)
3. For development, you can disable email confirmation:
   - Go to **Authentication** > **Settings**
   - Under **Email Auth**, toggle off **Enable email confirmations**

### 4. Run the App (1 minute)

```bash
# Install dependencies (if not already done)
npm install

# Start the development server
npm start

# or
expo start
```

5. Press:
   - `a` for Android
   - `i` for iOS
   - `w` for web

### 5. Test Authentication (2 minutes)

#### Test Registration:
1. You should see the **Login Screen**
2. Click **"Sign Up"**
3. Fill in the registration form:
   - Full Name: Test User
   - Email: test@example.com
   - Password: test123456
   - Confirm Password: test123456
4. Click **"Sign Up"**
5. You should see a success message

#### Test Login:
1. Enter your credentials:
   - Email: test@example.com
   - Password: test123456
2. Click **"Sign In"**
3. You should be redirected to the **Map Screen**

#### Test Logout:
1. Navigate to the **Profile** tab
2. Click **"Sign Out"**
3. You should be redirected back to the **Login Screen**

## 🎉 You're Done!

Your authentication system is now fully functional!

### What Works Now:

- ✅ User registration with profile creation
- ✅ Email/password login
- ✅ Persistent sessions (survives app restarts)
- ✅ Automatic redirects based on auth state
- ✅ Protected routes
- ✅ User profile display
- ✅ Logout functionality

## 🔐 Optional: Enable Google Sign In (15 minutes)

If you want to add Google OAuth:

1. Follow the detailed guide in `docs/AUTHENTICATION_SETUP.md` (section "Google OAuth Setup")
2. Main steps:
   - Create Google OAuth credentials
   - Configure in Supabase
   - Test on device

## 🐛 Troubleshooting

### Issue: "Invalid login credentials"
**Solution:** 
- Check email and password are correct
- If email confirmation is enabled, check your inbox

### Issue: App crashes on startup
**Solution:**
- Clear cache: `expo start -c`
- Check `.env` file has correct Supabase credentials
- Verify database table was created

### Issue: "Session not persisting"
**Solution:**
- Clear app data
- Reinstall the app
- Check AsyncStorage is installed: `npm list @react-native-async-storage/async-storage`

### Issue: Can't connect to Supabase
**Solution:**
- Verify internet connection
- Check Supabase credentials in `.env`
- Ensure Supabase project is active (not paused)

## 📱 Testing Checklist

Use this checklist to verify everything works:

- [ ] User can register with new account
- [ ] User receives confirmation email (if enabled)
- [ ] User can login with email/password
- [ ] Session persists after closing app
- [ ] Protected routes redirect to login when not authenticated
- [ ] User can view profile information
- [ ] User can logout successfully
- [ ] Profile data is stored in database

## 🔗 Helpful Resources

- [Full Authentication Setup Guide](./AUTHENTICATION_SETUP.md)
- [Implementation Details](./AUTHENTICATION_IMPLEMENTATION.md)
- [Supabase Auth Docs](https://supabase.com/docs/guides/auth)
- [Expo Router Authentication](https://docs.expo.dev/router/reference/authentication/)

## 💡 Tips

1. **Development**: Disable email confirmation for faster testing
2. **Production**: Enable email confirmation for security
3. **Debugging**: Check Supabase logs in Dashboard > Logs
4. **Testing**: Use a real device for OAuth testing

## 🎯 Next Steps

Once authentication is working, you can:

1. Customize the UI/branding
2. Add profile editing functionality
3. Implement password reset
4. Add more OAuth providers
5. Enable two-factor authentication
6. Add user role management

---

Need help? Check the troubleshooting section or open an issue in the repository.
