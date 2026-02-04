# EAS Build Setup Guide

## Prerequisites
- EAS CLI installed: `npm install -g eas-cli`
- Logged into your Expo account: `eas login`

## Required Environment Variables

Set these secrets in your EAS project using:
```bash
eas secret:create --scope project --name SECRET_NAME --value "your-value" --type string
```

### Core Services
1. **EXPO_PUBLIC_SUPABASE_URL**
   - Your Supabase project URL
   - Example: `https://your-project.supabase.co`

2. **EXPO_PUBLIC_SUPABASE_ANON_KEY**
   - Supabase anonymous/public API key
   - Found in: Supabase Dashboard > Settings > API

### Mapbox (Required for maps functionality)
3. **EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN**
   - Public Mapbox access token
   - Get from: https://account.mapbox.com/access-tokens/

4. **EXPO_PUBLIC_MAPBOX_DOWNLOAD_TOKEN** or **RNMAPBOX_MAPS_DOWNLOAD_TOKEN**
   - Mapbox download token (for SDK downloads)
   - Note: Mapbox removed the download token requirement, but keep for compatibility

### Google Sign-In
5. **EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID**
6. **EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID**
7. **EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID**
   - Get from: Google Cloud Console > Credentials

### Sentry (Error Tracking - Optional)
8. **SENTRY_DSN**
   - Your Sentry project DSN
   - Example: `https://xxxxx@sentry.io/xxxxx`
   - Get from: Sentry Dashboard > Settings > Client Keys (DSN)

9. **SENTRY_AUTH_TOKEN** (Only for production builds with source maps)
   - Authentication token for uploading source maps
   - Get from: Sentry > Settings > Auth Tokens
   - Create with scopes: `project:read`, `project:releases`, `org:read`

10. **SENTRY_ORG** (Optional - defaults to "your-org")
    - Your Sentry organization slug

11. **SENTRY_PROJECT** (Optional - defaults to "budgetwise")
    - Your Sentry project slug

## Setting Up Secrets

### List all secrets
```bash
eas secret:list
```

### Create a secret
```bash
# Interactive mode
eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_URL --type string

# Or provide value directly
eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_URL --value "https://xxx.supabase.co" --type string
```

### Delete a secret
```bash
eas secret:delete --name SECRET_NAME
```

## Build Commands

### Development Build
```bash
eas build --profile development --platform android
eas build --profile development --platform ios
```

### Preview Build (APK for testing)
```bash
eas build --profile preview --platform android
```

### Production Build
```bash
eas build --profile production --platform android
eas build --profile production --platform ios
```

## Sentry Source Maps

- **Development & Preview**: Source map upload is **disabled** (faster builds)
- **Production**: Source map upload is **enabled** (requires `SENTRY_AUTH_TOKEN`)

To disable Sentry completely, remove the `SENTRY_DSN` secret.

## Troubleshooting

### "Gradle build failed with unknown error"
1. Check that all required secrets are set: `eas secret:list`
2. Verify Sentry token is valid (if using Sentry)
3. Check build logs for specific errors

### Sentry Upload Failed
- For dev/preview builds: This is expected if `SENTRY_AUTH_TOKEN` is not set
- For production: Ensure `SENTRY_AUTH_TOKEN` is set and has correct permissions

### Mapbox Build Errors
- Ensure `EXPO_PUBLIC_MAPBOX_DOWNLOAD_TOKEN` or `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` is set
- Note: As of 2024, Mapbox no longer requires download tokens for most SDKs

## Local Development

For local builds, create a `.env` file in the project root:

```bash
# .env (DO NOT COMMIT)
EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=xxx
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=xxx
EXPO_PUBLIC_MAPBOX_DOWNLOAD_TOKEN=xxx
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=xxx
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=xxx
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=xxx
SENTRY_DSN=https://xxx@sentry.io/xxx
SENTRY_AUTH_TOKEN=sntrys_xxx
SENTRY_ORG=your-org
SENTRY_PROJECT=budgetwise
```

## Security Notes

⚠️ **NEVER commit these files:**
- `.env` files
- `android/sentry.properties` (contains auth tokens)
- `ios/sentry.properties`
- Any files with API keys or secrets

These are already in `.gitignore`, but verify before committing!
