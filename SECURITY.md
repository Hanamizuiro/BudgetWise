# Security & Environment Variables Guide

## ⚠️ Important: Protecting Your API Keys

Never commit your actual API keys to GitHub! This repository is configured to safely handle secrets.

## Setup for Local Development

### 1. Create Your `.env` File
Copy `.env.example` and fill in your actual credentials:
```bash
cp .env.example .env
```

Then edit `.env` and add your real tokens:
```
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=pk.eyJ1Ijoiyourtoken...
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 2. Files Configuration
- **`.env`** - Ignored by git (in `.gitignore`), stores your actual secrets locally
- **`.env.example`** - Committed to git, serves as template for developers
- **`eas.json`** - Uses `@VARIABLE_NAME` syntax to reference EAS secrets (see below)

## Setup for EAS Cloud Builds

### 1. Create EAS Secrets
For cloud builds with EAS, set up secrets in the EAS dashboard:

```bash
# Login to EAS
eas login

# Create secrets for your environment
eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_URL
eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_ANON_KEY
eas secret:create --scope project --name EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN
```

### 2. Reference Secrets in `eas.json`
The `eas.json` already references these secrets correctly:
```json
"env": {
  "EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN": "@EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN",
  "EXPO_PUBLIC_SUPABASE_URL": "@EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY": "@EXPO_PUBLIC_SUPABASE_ANON_KEY"
}
```

### 3. Build with EAS
```bash
eas build --platform android --profile preview
```

## Local Build Security

For local builds, Expo automatically loads from `.env`:
```bash
npm run android  # Loads EXPO_PUBLIC_* from .env
```

## Getting Your API Keys

### Supabase Keys
1. Go to https://app.supabase.com
2. Select your project
3. Go to **Settings** → **API**
4. Copy:
   - **URL** → `EXPO_PUBLIC_SUPABASE_URL`
   - **anon (public)** → `EXPO_PUBLIC_SUPABASE_ANON_KEY`

### Mapbox Token
1. Go to https://account.mapbox.com/tokens
2. Create a new token or use default
3. Copy to `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN`

## Security Best Practices

✅ **DO:**
- Keep `.env` file locally only
- Use `.env.example` as a template
- Rotate API keys periodically
- Use EAS secrets for production builds
- Add `.env` to `.gitignore` (already done)

❌ **DON'T:**
- Commit `.env` to git (it's in `.gitignore`)
- Hardcode secrets in source code
- Share API keys via Slack/Email
- Use production keys for development
- Expose keys in error messages

## If Keys Are Accidentally Exposed

1. **Immediately rotate the compromised keys** in Supabase and Mapbox dashboards
2. Create new tokens
3. Update `.env` and EAS secrets
4. If committed to GitHub, use `git filter-branch` to remove from history
5. Force push to remote

## Reference

- Expo Environment Variables: https://docs.expo.dev/build-reference/variables/
- EAS Secrets: https://docs.expo.dev/build/secrets/
- Supabase Security: https://supabase.com/docs/guides/auth
- Mapbox Documentation: https://docs.mapbox.com/
