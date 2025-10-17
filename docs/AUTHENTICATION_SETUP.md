# Authentication Setup Guide

## Overview
This guide will help you set up complete authentication for the Budget Wise app using Supabase.

## Database Setup

### 1. Create users_profiles Table

Run this SQL in your Supabase SQL Editor:

```sql
-- Create users_profiles table
CREATE TABLE IF NOT EXISTS public.users_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.users_profiles ENABLE ROW LEVEL SECURITY;

-- Create policies
-- Users can view their own profile
CREATE POLICY "Users can view own profile"
    ON public.users_profiles
    FOR SELECT
    USING (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
    ON public.users_profiles
    FOR UPDATE
    USING (auth.uid() = id);

-- Users can insert their own profile
CREATE POLICY "Users can insert own profile"
    ON public.users_profiles
    FOR INSERT
    WITH CHECK (auth.uid() = id);

-- Create function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER set_updated_at
    BEFORE UPDATE ON public.users_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();
```

## Google OAuth Setup

### 1. Get Google OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Navigate to **APIs & Services** > **Credentials**
4. Click **Create Credentials** > **OAuth Client ID**
5. Configure OAuth consent screen if not already done
6. Select **Web application** as application type
7. Add the following to **Authorized redirect URIs**:
   ```
   https://[YOUR-PROJECT-REF].supabase.co/auth/v1/callback
   ```
   Replace `[YOUR-PROJECT-REF]` with your Supabase project reference ID

8. Copy the **Client ID** and **Client Secret**

### 2. Configure Supabase

1. Go to your [Supabase Dashboard](https://app.supabase.com/)
2. Select your project
3. Navigate to **Authentication** > **Providers**
4. Find **Google** in the list and enable it
5. Enter your Google **Client ID** and **Client Secret**
6. Save the configuration

### 3. Configure Deep Linking (Optional for Native App)

For production apps, you'll need to set up deep linking:

1. In your `app.json`, the scheme is already set to `budgetwisev10`
2. Add this URL to Google OAuth redirect URIs:
   ```
   budgetwisev10://
   ```

## Environment Variables

Make sure your `.env` file has the following variables:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=your_mapbox_token
```

## Email Authentication Setup

### Enable Email Provider

1. In Supabase Dashboard, go to **Authentication** > **Providers**
2. Make sure **Email** is enabled
3. Configure email templates under **Authentication** > **Email Templates** (optional)

### Email Confirmation

By default, Supabase requires email confirmation. To disable for development:

1. Go to **Authentication** > **Settings**
2. Under **Email Auth**, toggle off **Enable email confirmations**
3. For production, keep this enabled for security

## Testing Authentication

### Test Email/Password Sign Up

1. Run your app: `npm start` or `expo start`
2. Navigate to the Register screen
3. Enter a valid email and password (min 6 characters)
4. Check your email for confirmation (if enabled)
5. Log in with your credentials

### Test Google Sign In

1. Click "Continue with Google" button
2. Select your Google account
3. Grant permissions
4. You should be redirected back to the app

## Troubleshooting

### Common Issues

1. **"Invalid redirect URL"**
   - Verify your redirect URLs in Google Cloud Console match Supabase settings
   - Ensure you're using the correct Supabase project reference

2. **"Email not confirmed"**
   - Check your email inbox for confirmation link
   - Or disable email confirmation in Supabase settings for development

3. **"Session not persisting"**
   - Make sure `@react-native-async-storage/async-storage` is installed
   - Clear app data/cache and try again

4. **Google Sign In not working on device**
   - Ensure deep linking is properly configured
   - Check that the app scheme matches in `app.json`

## Security Best Practices

1. **Never commit `.env` file** - Add it to `.gitignore`
2. **Use Row Level Security** - Enable RLS on all tables
3. **Validate user input** - Always validate on both client and server
4. **Enable email confirmation** - For production apps
5. **Use HTTPS** - Always use secure connections in production

## Additional Resources

- [Supabase Auth Documentation](https://supabase.com/docs/guides/auth)
- [Google OAuth Documentation](https://developers.google.com/identity/protocols/oauth2)
- [Expo Router Authentication](https://docs.expo.dev/router/reference/authentication/)
