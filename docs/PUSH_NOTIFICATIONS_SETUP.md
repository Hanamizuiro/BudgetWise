# Push Notifications Setup Guide

This guide explains how to set up and enable push notifications for BudgetWise across iOS and Android platforms.

## Overview

BudgetWise uses Expo push notifications with:

- **Expo Notifications** for notification handling
- **Supabase** for storing push tokens
- **Android FCM (Firebase Cloud Messaging)** for Android devices
- **APNs (Apple Push Notification service)** for iOS devices

## Current Status

✅ **Already Configured:**

- Expo project ID: `3db7e316-51ea-40a5-b2ba-dcb15f8dab2b`
- Notification service with permission handling
- Notification context for app-wide notification management
- Database table for storing push tokens (`user_push_tokens`)
- Notification channels for Android
- In-app notification fallback when push is unavailable

⚠️ **Still Needed:**

- Android: Firebase configuration (`google-services.json`)
- iOS: APNs certificate setup
- Backend: API endpoint to send push notifications
- Database schema validation

---

## Setup Steps

### 1. Android Setup (Firebase Cloud Messaging)

#### 1.1 Create/Configure Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project (or use existing) named "BudgetWise"
3. Add Android app:
   - Package name: `com.budgetwise.app`
   - App nickname: `BudgetWise Android`
   - SHA-1 fingerprint: Get from your keystore (see below)

#### 1.2 Get SHA-1 Fingerprint

Run this command to get your SHA-1 fingerprint:

```bash
# Find your keystore file (usually in ~/.android/debug.keystore)
keytool -list -v -keystore ~/.android/debug.keystore
# Password: android (default)
```

Look for the SHA1 fingerprint in the output.

#### 1.3 Download google-services.json

1. In Firebase Console, download `google-services.json`
2. Place it at: `android/app/google-services.json`

#### 1.4 Update Android Gradle (if needed)

The file `android/build.gradle` should have:

```gradle
classpath 'com.google.gms:google-services:4.3.15'
```

And `android/app/build.gradle` should have:

```gradle
apply plugin: 'com.google.gms.google-services'
```

### 2. iOS Setup (Apple Push Notifications)

#### 2.1 Create Apple Developer Signing Certificates

1. Go to [Apple Developer Portal](https://developer.apple.com/account/)
2. Create a Push Notification certificate:
   - Certificates, Identifiers & Profiles → Certificates
   - Create new certificate → Apple Push Notification service SSL (Sandbox & Production)
   - Follow the CSR process

#### 2.2 Configure in EAS

Run this command to set up iOS credentials:

```bash
npx eas credentials
# Follow prompts to configure iOS push notifications
```

This will:

- Guide you through certificate creation
- Store credentials securely in EAS
- Configure your app for push notifications

### 3. Configure Backend API

Your backend needs an endpoint to send push notifications using the Expo Push API:

#### 3.1 Example Node.js/TypeScript endpoint

```typescript
import { Expo } from "expo-server-sdk";

const expo = new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN });

export async function sendPriceChangeNotification(
  pushTokens: string[],
  notification: {
    title: string;
    body: string;
    data: Record<string, any>;
  },
) {
  const messages = pushTokens.map((token) => ({
    to: token,
    sound: "default",
    title: notification.title,
    body: notification.body,
    data: notification.data,
    badge: 1,
    priority: "high",
  }));

  const chunks = expo.chunkPushNotifications(messages);

  for (const chunk of chunks) {
    try {
      await expo.sendPushNotificationsAsync(chunk);
    } catch (error) {
      console.error("Error sending push notifications:", error);
    }
  }
}
```

#### 3.2 Get Expo Access Token

1. Go to [Expo Dashboard](https://expo.dev/)
2. Go to Account Settings
3. Generate new Expo Token
4. Set it as `EXPO_ACCESS_TOKEN` environment variable

### 4. Verify Database Schema

Ensure your Supabase database has the `user_push_tokens` table:

```sql
CREATE TABLE user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  UNIQUE(user_id, push_token)
);

-- Index for faster lookups
CREATE INDEX idx_user_push_tokens_user_id ON user_push_tokens(user_id);
```

### 5. Test Notifications Locally

#### 5.1 Test with Expo Go (Development)

For Android in Expo Go, notifications are simulated only. Full FCM requires a development build.

#### 5.2 Build Development Client

Create a development build with push notification support:

```bash
# Android
npx expo prebuild --clean
npx expo run:android

# iOS
npx expo prebuild --clean
npx expo run:ios
```

#### 5.3 Verify Token Registration

Check Supabase to verify the push token was saved:

```sql
SELECT * FROM user_push_tokens WHERE user_id = '<your-user-id>';
```

### 6. Environment Variables

Add these to your `.env.local` or EAS Secrets:

```bash
EXPO_PUBLIC_SUPABASE_URL=your_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_key
EXPO_ACCESS_TOKEN=your_expo_token
FIREBASE_PROJECT_ID=your_firebase_project
```

---

## Implementation Checklist

- [ ] Firebase project created and configured
- [ ] `google-services.json` downloaded and placed in `android/app/`
- [ ] iOS APNs certificate created
- [ ] `npx eas credentials` completed
- [ ] Backend API endpoint created for sending notifications
- [ ] Expo access token generated and stored
- [ ] `user_push_tokens` table created in Supabase
- [ ] Development build created (`npx expo prebuild`)
- [ ] Push token successfully saved to database
- [ ] Test notification sent successfully

---

## Usage in App

### Register for Push Notifications

In your app startup (e.g., `NotificationContext`):

```typescript
import {
  registerForPushNotifications,
  savePushToken,
} from "@/services/notificationService";

const pushToken = await registerForPushNotifications();
if (pushToken) {
  await savePushToken(userId, pushToken);
}
```

### Send Notification from Backend

```typescript
// When a price changes
await sendPriceChangeNotification([pushToken], {
  title: "Price Alert",
  body: `${menuItemName} is now $${newPrice}`,
  data: {
    type: "price_change",
    menuItemId,
    restaurantId,
    oldPrice,
    newPrice,
  },
});
```

---

## Troubleshooting

### Issue: "E_REGISTRATION_FAILED"

**Cause:** Firebase/FCM not configured

**Solution:**

1. Ensure `google-services.json` is in `android/app/`
2. Run `npx expo prebuild --clean && npx expo run:android`
3. Make sure you're on a physical device (not emulator)

### Issue: Push tokens not being saved

**Solution:**

1. Check that user is authenticated
2. Verify `user_push_tokens` table exists in Supabase
3. Check Supabase RLS policies allow inserts
4. Review app logs in Supabase dashboard

### Issue: Notifications not received on iOS

**Solution:**

1. Verify APNs certificate is configured in EAS
2. Run `npx eas credentials` again
3. Rebuild with `npx expo prebuild --clean && npx expo run:ios`
4. Check notification permissions are granted

### Issue: Notifications not received on Android

**Solution:**

1. Verify `google-services.json` is present
2. Check Firebase Console for FCM errors
3. Ensure device has Google Play Services installed
4. Test with physical device (emulator may not receive FCM)

---

## Additional Resources

- [Expo Push Notifications Docs](https://docs.expo.dev/push-notifications/overview/)
- [Firebase Cloud Messaging](https://firebase.google.com/docs/cloud-messaging)
- [Apple Push Notification service](https://developer.apple.com/notifications/)
- [EAS Credentials](https://docs.expo.dev/build/credentials/)

---

## Next Steps

1. Complete the Firebase and iOS setup above
2. Create backend API endpoint for sending notifications
3. Run `npx expo prebuild && npx expo run:android` to build with FCM
4. Test push notifications on a physical device
5. Monitor for errors in Supabase logs
