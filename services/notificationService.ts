/**
 * Push Notification Service
 *
 * Handles push notification registration, permissions, and delivery
 * for price change alerts and other app notifications.
 */

import { logger } from "@/utils/logger";
import { Json, TablesInsert } from "@/types/database";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { isOnline } from "./networkDetector";
import { syncQueue } from "./offlineCache";
import { supabase } from "./supabase";

// ============================================================================
// Types
// ============================================================================

export interface PushToken {
  token: string;
  platform: "ios" | "android" | "web";
}

export interface NotificationPreferences {
  priceChangeAlerts: boolean; // Price increase alerts
  priceDropAlerts: boolean; // Price drop alerts
  priceDropOnly: boolean; // Only notify on price drops, not increases
  minPriceChangePercent: number; // Minimum % change to notify (default: 5.0)
  favoriteSpotAlerts: boolean;
  newMenuAlerts: boolean;
  newRestaurantAlerts: boolean;
  promotionAlerts: boolean;
  reviewReplies: boolean;
  orderStatusAlerts: boolean;
  allowLowPriority: boolean;
  allowMediumPriority: boolean;
  allowHighPriority: boolean;
  digestMode: "instant" | "daily" | "weekly";
  quietHoursStart: string | null; // Time format: "HH:MM:SS"
  quietHoursEnd: string | null;
}

export type NotificationType =
  | "price_change"
  | "new_menu_item"
  | "new_restaurant"
  | "favorite_spot_update"
  | "promotion"
  | "review_reply"
  | "order_status"
  | "owner_new_order"
  | "admin_report"
  | "admin_support";

export type NotificationPriority = "critical" | "high" | "normal" | "low";

export interface UserNotification {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  notificationType: NotificationType;
  menuItemId?: string;
  menuItemName?: string;
  oldPrice?: number;
  newPrice?: number;
  changePercent?: number;
  changeType?: "increase" | "decrease";
  isRead: boolean;
  readAt: string | null;
  pushSent: boolean;
  pushSentAt: string | null;
  eventKey?: string;
  collapseKey?: string;
  deepLink?: string;
  imageUrl?: string;
  templateKey?: string;
  templateParams?: Record<string, unknown>;
  experimentVariant?: string;
  priority: NotificationPriority;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

type RawNotificationRow = {
  id: string;
  user_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  notification_type?: string | null;
  type?: string | null;
  menu_item_id?: string | null;
  menu_item_name?: string | null;
  old_price?: number | null;
  new_price?: number | null;
  change_percent?: number | null;
  change_type?: string | null;
  is_read: boolean;
  read_at: string | null;
  push_sent: boolean;
  push_sent_at: string | null;
  event_key?: string | null;
  collapse_key?: string | null;
  deep_link?: string | null;
  image_url?: string | null;
  template_key?: string | null;
  template_params?: Record<string, unknown> | null;
  experiment_variant?: string | null;
  priority?: string | null;
  created_at: string;
  metadata?: Record<string, unknown> | null;
};

const NOTIFICATIONS_CACHE_PREFIX = "@budgetwise_cache_notifications_";
const IN_APP_SOUND_CUE_FLAG = "__soundCueOnly";
const IN_APP_SOUND_CUE_THROTTLE_MS = 1200;
let lastInAppSoundCueAt = 0;
const FALLBACK_EXPO_PROJECT_ID = "3db7e316-51ea-40a5-b2ba-dcb15f8dab2b";

export type InAppNotificationCueType =
  | "owner_new_order"
  | "admin_report"
  | "admin_support"
  | "order_status";

function buildNotificationsCacheKey(userId: string): string {
  return `${NOTIFICATIONS_CACHE_PREFIX}${userId}`;
}

function resolveExpoProjectId(): string | null {
  const easProjectId =
    (Constants?.easConfig as { projectId?: string } | null | undefined)
      ?.projectId ||
    (
      Constants?.expoConfig?.extra as
        | { eas?: { projectId?: string } }
        | undefined
    )?.eas?.projectId;

  if (typeof easProjectId === "string" && easProjectId.trim().length > 0) {
    return easProjectId.trim();
  }

  if (
    typeof FALLBACK_EXPO_PROJECT_ID === "string" &&
    FALLBACK_EXPO_PROJECT_ID.trim().length > 0
  ) {
    return FALLBACK_EXPO_PROJECT_ID.trim();
  }

  return null;
}

function isNotificationPermissionGranted(
  settings: Notifications.NotificationPermissionsStatus,
): boolean {
  const iosStatus = settings.ios?.status;
  const iosAuthorizationStatus = Notifications.IosAuthorizationStatus;
  const grantedStatuses = new Set<unknown>(
    [
      iosAuthorizationStatus?.AUTHORIZED,
      iosAuthorizationStatus?.PROVISIONAL,
      iosAuthorizationStatus?.EPHEMERAL,
    ].filter((value) => value !== undefined),
  );

  return (
    settings.granted === true ||
    settings.status === "granted" ||
    (iosStatus !== undefined && grantedStatuses.has(iosStatus))
  );
}

// ============================================================================
// Configuration
// ============================================================================

// Configure how notifications are handled when app is in foreground.
// Guard this to avoid boot crashes on environments where notifications are unavailable.
try {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const rawData = notification.request.content.data;
      const soundCueOnly =
        rawData &&
        typeof rawData === "object" &&
        ((rawData as Record<string, unknown>)[IN_APP_SOUND_CUE_FLAG] === true ||
          (rawData as Record<string, unknown>)[IN_APP_SOUND_CUE_FLAG] ===
            "true");

      if (soundCueOnly) {
        return {
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: false,
          shouldShowList: false,
          priority: Notifications.AndroidNotificationPriority.DEFAULT,
        };
      }

      return {
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
      };
    },
  });
} catch (error) {
  logger.warn("[Notifications] Failed to set notification handler:", error);
}

// ============================================================================
// Push Token Registration
// ============================================================================

/**
 * Register for push notifications and get the Expo push token
 * Returns null if permissions are denied or device doesn't support push
 *
 * NOTE: Push notifications require Firebase setup (google-services.json for Android).
 * If Firebase is not configured, the app gracefully falls back to in-app notifications only.
 *
 * To enable push notifications:
 * 1. Run: eas credentials (and follow prompts for Android push setup)
 * 2. Download google-services.json from Firebase and place in android/app/
 * 3. Rebuild the app: npx expo prebuild --clean && npx expo run:android
 */
export async function registerForPushNotifications(): Promise<PushToken | null> {
  // Must be a physical device for push notifications
  if (!Device.isDevice) {
    logger.log(
      "[Notifications] Not a physical device. Using in-app notifications only.",
    );
    return null;
  }

  try {
    // Android: create notification channels BEFORE requesting permissions or tokens.
    // On Android 13+ (API 33), the permission prompt won't appear until at least
    // one channel exists. See: https://docs.expo.dev/versions/latest/sdk/notifications/#android
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("price-alerts", {
        name: "Price Alerts",
        description: "Notifications when menu prices change",
        importance: Notifications.AndroidImportance.HIGH,
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#4CAF50",
        sound: "default",
      });

      await Notifications.setNotificationChannelAsync("general", {
        name: "General",
        description: "General app notifications",
        importance: Notifications.AndroidImportance.HIGH,
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PUBLIC,
        sound: "default",
      });

      await Notifications.setNotificationChannelAsync("order-updates", {
        name: "Order Updates",
        description: "Critical updates for pickup orders",
        importance: Notifications.AndroidImportance.HIGH,
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PUBLIC,
        vibrationPattern: [0, 300, 150, 300],
        sound: "default",
      });

      await Notifications.setNotificationChannelAsync("low-priority", {
        name: "Low Priority",
        description: "Promotional and non-urgent notifications",
        importance: Notifications.AndroidImportance.DEFAULT,
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }

    // Check existing permissions
    const existingSettings = await Notifications.getPermissionsAsync();
    let permissionSettings = existingSettings;

    // Request permissions if not already granted
    if (!isNotificationPermissionGranted(existingSettings)) {
      permissionSettings = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
    }

    if (!isNotificationPermissionGranted(permissionSettings)) {
      logger.warn(
        "[Notifications] Push notification permission denied",
        permissionSettings,
      );
      return null;
    }

    // Get the Expo push token
    const projectId = resolveExpoProjectId();
    if (!projectId) {
      logger.warn(
        "[Notifications] Missing Expo projectId; push token unavailable",
      );
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId,
    });

    const token = tokenData.data;
    const platform = Platform.OS as "ios" | "android" | "web";

    logger.log(
      "[Notifications] Push token registered:",
      token.substring(0, 20) + "...",
    );

    return { token, platform };
  } catch (error: unknown) {
    // E_REGISTRATION_FAILED is expected when Firebase/FCM is not configured (common in development)
    const errorCode =
      typeof error === "object" && error !== null
        ? (error as { code?: string; message?: string }).code ||
          (error as { code?: string; message?: string }).message
        : undefined;
    if (
      errorCode === "E_REGISTRATION_FAILED" ||
      errorCode === "ERR_NOTIFICATIONS_NOT_AVAILABLE"
    ) {
      logger.warn(
        "[Notifications] Push notifications unavailable - FCM may not be configured. This is expected in development without google-services.json",
      );
    } else {
      logger.error(
        "[Notifications] Failed to register for push notifications:",
        error,
      );
    }
    return null;
  }
}

// ============================================================================
// Token Refresh / Re-registration
// ============================================================================

const TOKEN_REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const TOKEN_LAST_REGISTERED_KEY = "@budgetwise_push_token_last_registered";
const TOKEN_LAST_VALUE_KEY = "@budgetwise_push_token_last_value";

/**
 * Re-register push token if enough time has elapsed since last registration,
 * or if the device token has changed. Call this on app resume to ensure
 * the token saved in the database is always current and active.
 *
 * Returns the push token if registration/save succeeded, null otherwise.
 */
export async function refreshPushTokenIfNeeded(
  userId: string,
): Promise<PushToken | null> {
  try {
    // Check when we last registered
    const lastRegisteredStr = await AsyncStorage.getItem(
      TOKEN_LAST_REGISTERED_KEY,
    );
    const lastRegistered = lastRegisteredStr
      ? parseInt(lastRegisteredStr, 10)
      : 0;
    const lastTokenValue = await AsyncStorage.getItem(TOKEN_LAST_VALUE_KEY);
    const elapsed = Date.now() - lastRegistered;

    // Get current device token to detect changes
    const currentToken = await registerForPushNotifications();
    if (!currentToken) {
      return null;
    }

    // Only save if token changed OR enough time has elapsed
    const tokenChanged = currentToken.token !== lastTokenValue;
    const intervalElapsed = elapsed >= TOKEN_REFRESH_INTERVAL_MS;

    if (!tokenChanged && !intervalElapsed) {
      return currentToken; // Token is fresh, no need to re-save
    }

    if (tokenChanged) {
      logger.log(
        "[Notifications] Push token changed, re-registering...",
        currentToken.token.substring(0, 20) + "...",
      );
    } else {
      logger.log("[Notifications] Periodic push token refresh...");
    }

    const saved = await savePushToken(userId, currentToken);
    if (saved) {
      await AsyncStorage.setItem(TOKEN_LAST_REGISTERED_KEY, String(Date.now()));
      await AsyncStorage.setItem(TOKEN_LAST_VALUE_KEY, currentToken.token);
    }

    return currentToken;
  } catch (error) {
    logger.warn("[Notifications] refreshPushTokenIfNeeded error:", error);
    return null;
  }
}

/**
 * Save the push token to Supabase for the current user.
 * Also deactivates any OTHER tokens for this user (stale devices)
 * so push notifications aren't wasted on dead endpoints.
 */
export async function savePushToken(
  userId: string,
  pushToken: PushToken,
): Promise<boolean> {
  // If offline, queue the token save for later sync
  if (!isOnline()) {
    logger.log("[Notifications] Offline — queueing push token save for sync");
    await syncQueue.enqueue(
      "SAVE_PUSH_TOKEN",
      { userId, token: pushToken.token, platform: pushToken.platform },
      {
        priority: 2,
        maxRetries: 5,
        dedupeKey: `push-token:${userId}`,
        conflictPolicy: "latest-wins",
      },
    );
    return true; // Queued successfully
  }

  try {
    const { error: rpcError } = await supabase.rpc("upsert_push_token", {
      p_user_id: userId,
      p_push_token: pushToken.token,
      p_platform: pushToken.platform,
      p_device_id: null,
    });

    if (rpcError) {
      const timestamp = new Date().toISOString();

      const { data: existingToken, error: lookupError } = await supabase
        .from("user_push_tokens")
        .select("id")
        .eq("user_id", userId)
        .eq("push_token", pushToken.token)
        .limit(1)
        .maybeSingle();

      let fallbackError = lookupError;

      if (!fallbackError) {
        if (existingToken?.id) {
          const { error } = await supabase
            .from("user_push_tokens")
            .update({
              platform: pushToken.platform,
              is_active: true,
              updated_at: timestamp,
            })
            .eq("id", existingToken.id);
          fallbackError = error;
        } else {
          const { error } = await supabase.from("user_push_tokens").insert({
            user_id: userId,
            push_token: pushToken.token,
            platform: pushToken.platform,
            is_active: true,
            updated_at: timestamp,
          });
          fallbackError = error;
        }
      }

      if (fallbackError) {
        logger.error(
          "[Notifications] Failed to save push token (rpc + fallback):",
          { rpcError, fallbackError },
        );
        return false;
      }
    }

    // Deactivate any OTHER tokens for this user that aren't the current one.
    // This prevents sending push to stale/dead device tokens.
    try {
      await supabase
        .from("user_push_tokens")
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .neq("push_token", pushToken.token)
        .eq("is_active", true);
    } catch (deactivateErr) {
      // Non-critical — the edge function will deactivate them on DeviceNotRegistered
      logger.warn(
        "[Notifications] Failed to deactivate old tokens:",
        deactivateErr,
      );
    }

    logger.log("[Notifications] Push token saved successfully");
    await AsyncStorage.setItem(TOKEN_LAST_REGISTERED_KEY, String(Date.now()));
    await AsyncStorage.setItem(TOKEN_LAST_VALUE_KEY, pushToken.token);
    return true;
  } catch (error) {
    logger.error("[Notifications] Error saving push token:", error);
    return false;
  }
}

/**
 * Remove push token when user signs out
 */
export async function removePushToken(userId: string): Promise<void> {
  try {
    await supabase.from("user_push_tokens").delete().eq("user_id", userId);
    logger.log("[Notifications] Push token removed");
  } catch (error) {
    logger.error("[Notifications] Failed to remove push token:", error);
  }
}

/**
 * Trigger delivery of unsent push notifications for this user.
 * Call after re-registering a push token on app resume so that notifications
 * created while the token was inactive get delivered immediately.
 */
export async function triggerUnsentPushDelivery(
  userId: string,
): Promise<number> {
  try {
    const { data, error } = await supabase.rpc("trigger_unsent_push_for_user", {
      p_user_id: userId,
    });
    if (error) {
      logger.warn(
        "[Notifications] triggerUnsentPushDelivery RPC error:",
        error.message,
      );
      return 0;
    }
    const requeued = typeof data === "number" ? data : 0;
    if (requeued > 0) {
      logger.log(
        `[Notifications] Re-queued ${requeued} unsent notifications for push delivery`,
      );
    }
    return requeued;
  } catch (error) {
    logger.warn("[Notifications] triggerUnsentPushDelivery error:", error);
    return 0;
  }
}

// ============================================================================
// Notification Preferences
// ============================================================================

const DEFAULT_PREFERENCES: NotificationPreferences = {
  priceChangeAlerts: true,
  priceDropAlerts: true,
  priceDropOnly: false,
  minPriceChangePercent: 5.0,
  favoriteSpotAlerts: true,
  newMenuAlerts: true,
  newRestaurantAlerts: true,
  promotionAlerts: true,
  reviewReplies: true,
  orderStatusAlerts: true,
  allowLowPriority: true,
  allowMediumPriority: true,
  allowHighPriority: true,
  digestMode: "instant",
  quietHoursStart: null,
  quietHoursEnd: null,
};

/**
 * Get user's notification preferences
 */
export async function getNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences> {
  try {
    const { data, error } = await supabase
      .from("user_notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_PREFERENCES;
    }

    return {
      priceChangeAlerts: data.price_change_alerts ?? true,
      priceDropAlerts: data.price_drop_alerts ?? true,
      priceDropOnly: data.price_drop_only ?? false,
      minPriceChangePercent: data.min_price_change_percent ?? 5.0,
      favoriteSpotAlerts: data.favorite_spot_alerts ?? true,
      newMenuAlerts: data.new_menu_alerts ?? true,
      newRestaurantAlerts: data.new_restaurant_alerts ?? true,
      promotionAlerts: data.promotion_alerts ?? true,
      reviewReplies: data.review_replies ?? true,
      orderStatusAlerts: data.order_status_alerts ?? true,
      allowLowPriority: data.allow_low_priority ?? true,
      allowMediumPriority: data.allow_medium_priority ?? true,
      allowHighPriority: data.allow_high_priority ?? true,
      digestMode:
        data.digest_mode === "daily" || data.digest_mode === "weekly"
          ? data.digest_mode
          : "instant",
      quietHoursStart: data.quiet_hours_start ?? null,
      quietHoursEnd: data.quiet_hours_end ?? null,
    };
  } catch (error) {
    logger.error("[Notifications] Failed to get preferences:", error);
    return DEFAULT_PREFERENCES;
  }
}

/**
 * Update user's notification preferences
 */
export async function updateNotificationPreferences(
  userId: string,
  preferences: Partial<NotificationPreferences>,
): Promise<boolean> {
  try {
    const payload: TablesInsert<"user_notification_preferences"> = {
      user_id: userId,
      updated_at: new Date().toISOString(),
    };
    if (preferences.priceChangeAlerts !== undefined) {
      payload.price_change_alerts = preferences.priceChangeAlerts;
    }
    if (preferences.priceDropAlerts !== undefined) {
      payload.price_drop_alerts = preferences.priceDropAlerts;
    }
    if (preferences.priceDropOnly !== undefined) {
      payload.price_drop_only = preferences.priceDropOnly;
    }
    if (preferences.minPriceChangePercent !== undefined) {
      payload.min_price_change_percent = preferences.minPriceChangePercent;
    }
    if (preferences.favoriteSpotAlerts !== undefined) {
      payload.favorite_spot_alerts = preferences.favoriteSpotAlerts;
    }
    if (preferences.newMenuAlerts !== undefined) {
      payload.new_menu_alerts = preferences.newMenuAlerts;
    }
    if (preferences.newRestaurantAlerts !== undefined) {
      payload.new_restaurant_alerts = preferences.newRestaurantAlerts;
    }
    if (preferences.promotionAlerts !== undefined) {
      payload.promotion_alerts = preferences.promotionAlerts;
    }
    if (preferences.reviewReplies !== undefined) {
      payload.review_replies = preferences.reviewReplies;
    }
    if (preferences.orderStatusAlerts !== undefined) {
      payload.order_status_alerts = preferences.orderStatusAlerts;
    }
    if (preferences.allowLowPriority !== undefined) {
      payload.allow_low_priority = preferences.allowLowPriority;
    }
    if (preferences.allowMediumPriority !== undefined) {
      payload.allow_medium_priority = preferences.allowMediumPriority;
    }
    if (preferences.allowHighPriority !== undefined) {
      payload.allow_high_priority = preferences.allowHighPriority;
    }
    if (preferences.digestMode !== undefined) {
      payload.digest_mode = preferences.digestMode;
    }
    if (preferences.quietHoursStart !== undefined) {
      payload.quiet_hours_start = preferences.quietHoursStart;
    }
    if (preferences.quietHoursEnd !== undefined) {
      payload.quiet_hours_end = preferences.quietHoursEnd;
    }

    const { error } = await supabase
      .from("user_notification_preferences")
      .upsert(payload, {
        onConflict: "user_id",
      });

    if (error) {
      logger.error("[Notifications] Failed to update preferences:", error);
      return false;
    }

    return true;
  } catch (error) {
    logger.error("[Notifications] Error updating preferences:", error);
    return false;
  }
}

// ============================================================================
// Price Change Notifications
// ============================================================================

// Flag to track if notifications table exists (avoid repeated error logs)
let notificationsTableChecked = false;
let notificationsTableExists = true;
const NOTIFICATION_FETCH_MAX_ATTEMPTS = 3;
const NOTIFICATION_FETCH_BASE_RETRY_MS = 350;
const NOTIFICATION_FETCH_MAX_RETRY_MS = 2500;
const NOTIFICATION_CATCHUP_DEFAULT_PAGE_SIZE = 120;
const NOTIFICATION_CATCHUP_DEFAULT_MAX_PAGES = 25;
const RETRYABLE_NOTIFICATION_HTTP_CODES = new Set([
  408, 409, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526,
]);

const USER_NOTIFICATIONS_SELECT_FIELDS = `
  id,
  user_id,
  restaurant_id,
  restaurant_name,
  notification_type,
  type,
  menu_item_id,
  menu_item_name,
  old_price,
  new_price,
  change_percent,
  change_type,
  is_read,
  read_at,
  push_sent,
  push_sent_at,
  event_key,
  collapse_key,
  deep_link,
  image_url,
  template_key,
  template_params,
  experiment_variant,
  priority,
  created_at,
  metadata
`;

type NotificationFetchError = {
  code?: string | number | null;
  status?: string | number | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function toNotificationFetchError(error: unknown): NotificationFetchError {
  if (!error || typeof error !== "object") {
    return {};
  }

  const value = error as Record<string, unknown>;
  return {
    code:
      typeof value.code === "string" || typeof value.code === "number"
        ? value.code
        : undefined,
    status:
      typeof value.status === "string" || typeof value.status === "number"
        ? value.status
        : undefined,
    message: typeof value.message === "string" ? value.message : undefined,
    details: typeof value.details === "string" ? value.details : undefined,
    hint: typeof value.hint === "string" ? value.hint : undefined,
  };
}

function parseNumericStatus(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function extractNotificationFetchMessage(
  error: NotificationFetchError,
): string {
  return (
    error.message ||
    error.details ||
    error.hint ||
    (error.code !== undefined && error.code !== null ? String(error.code) : "")
  );
}

function isRetryableNotificationFetchError(
  error: NotificationFetchError,
): boolean {
  const code = parseNumericStatus(error.code);
  const status = parseNumericStatus(error.status);
  if (
    (code !== null && RETRYABLE_NOTIFICATION_HTTP_CODES.has(code)) ||
    (status !== null && RETRYABLE_NOTIFICATION_HTTP_CODES.has(status))
  ) {
    return true;
  }

  const normalized = extractNotificationFetchMessage(error).toLowerCase();
  return (
    normalized.includes("error code: 522") ||
    normalized.includes("gateway") ||
    normalized.includes("cloudflare") ||
    normalized.includes("origin") ||
    normalized.includes("network request failed") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("timeout") ||
    normalized.includes("timed out") ||
    normalized.includes("connection") ||
    normalized.includes("temporarily unavailable")
  );
}

function isNotificationsSchemaMissingError(
  error: NotificationFetchError,
): boolean {
  const normalized = extractNotificationFetchMessage(error).toLowerCase();
  return (
    error.code === "PGRST205" ||
    error.code === "42703" ||
    (normalized.includes("relation") &&
      normalized.includes("user_notifications") &&
      normalized.includes("does not exist")) ||
    (normalized.includes("column") &&
      normalized.includes("user_notifications") &&
      normalized.includes("does not exist"))
  );
}

async function fetchUserNotificationRows(
  userId: string,
  limit: number,
): Promise<{
  data: RawNotificationRow[] | null;
  error: NotificationFetchError | null;
}> {
  const { data, error } = await supabase
    .from("user_notifications")
    .select(USER_NOTIFICATIONS_SELECT_FIELDS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return {
    data: (data || null) as RawNotificationRow[] | null,
    error: error ? toNotificationFetchError(error) : null,
  };
}

async function fetchUserNotificationRowsSince(
  userId: string,
  sinceCreatedAt: string,
  page: number,
  pageSize: number,
): Promise<{
  data: RawNotificationRow[] | null;
  error: NotificationFetchError | null;
}> {
  const start = page * pageSize;
  const end = start + pageSize - 1;

  const { data, error } = await supabase
    .from("user_notifications")
    .select(USER_NOTIFICATIONS_SELECT_FIELDS)
    .eq("user_id", userId)
    .gt("created_at", sinceCreatedAt)
    .order("created_at", { ascending: true })
    .range(start, end);

  return {
    data: (data || null) as RawNotificationRow[] | null,
    error: error ? toNotificationFetchError(error) : null,
  };
}

const toFiniteNumberOrUndefined = (value: unknown): number | undefined => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const normalizeNotificationType = (
  row: RawNotificationRow,
): NotificationType => {
  const directType = row.notification_type || row.type;
  const metadataType =
    typeof row.metadata?.type === "string" ? row.metadata.type : undefined;
  const candidate = (directType || metadataType || "").toLowerCase();

  if (
    candidate === "price_change" ||
    candidate === "new_menu_item" ||
    candidate === "new_restaurant" ||
    candidate === "favorite_spot_update" ||
    candidate === "promotion" ||
    candidate === "review_reply" ||
    candidate === "order_status" ||
    candidate === "owner_new_order" ||
    candidate === "admin_report" ||
    candidate === "admin_support"
  ) {
    return candidate;
  }

  // Infer best effort for legacy payloads.
  const hasPriceData =
    (toFiniteNumberOrUndefined(row.old_price) ??
      toFiniteNumberOrUndefined(row.metadata?.oldPrice) ??
      toFiniteNumberOrUndefined(row.metadata?.old_price)) !== undefined &&
    (toFiniteNumberOrUndefined(row.new_price) ??
      toFiniteNumberOrUndefined(row.metadata?.newPrice) ??
      toFiniteNumberOrUndefined(row.metadata?.new_price)) !== undefined;
  if (hasPriceData) return "price_change";
  if (row.menu_item_id || row.menu_item_name) return "new_menu_item";
  return "new_restaurant";
};

const shouldIncludeNotification = (
  item: UserNotification,
  preferences: NotificationPreferences,
): boolean => {
  switch (item.notificationType) {
    case "price_change": {
      const isDrop = item.changeType === "decrease";
      const isIncrease = item.changeType === "increase";
      if (isDrop && !preferences.priceDropAlerts) return false;
      if (isIncrease && !preferences.priceChangeAlerts) return false;
      if (
        !isDrop &&
        !isIncrease &&
        !preferences.priceChangeAlerts &&
        !preferences.priceDropAlerts
      ) {
        return false;
      }
      if (
        preferences.priceDropOnly &&
        item.changeType &&
        item.changeType !== "decrease"
      ) {
        return false;
      }
      if (
        typeof item.changePercent === "number" &&
        Math.abs(item.changePercent) < preferences.minPriceChangePercent
      ) {
        return false;
      }
      return true;
    }
    case "new_menu_item":
      return preferences.newMenuAlerts;
    case "new_restaurant":
      return preferences.newRestaurantAlerts;
    case "favorite_spot_update":
      return preferences.favoriteSpotAlerts;
    case "promotion":
      return preferences.promotionAlerts;
    case "review_reply":
      return preferences.reviewReplies;
    case "order_status":
      return preferences.orderStatusAlerts;
    case "owner_new_order":
      return preferences.orderStatusAlerts;
    case "admin_report":
    case "admin_support":
      return true;
    default:
      return true;
  }
};

async function readCachedUserNotifications(
  userId: string,
): Promise<UserNotification[]> {
  try {
    const raw = await AsyncStorage.getItem(buildNotificationsCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as UserNotification[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    logger.error("[Notifications] Failed reading notifications cache:", error);
    return [];
  }
}

async function writeCachedUserNotifications(
  userId: string,
  data: UserNotification[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      buildNotificationsCacheKey(userId),
      JSON.stringify(data),
    );
  } catch (error) {
    logger.error("[Notifications] Failed writing notifications cache:", error);
  }
}

const toNotificationPriority = (value: unknown): NotificationPriority => {
  const normalized = typeof value === "string" ? value.toLowerCase() : "";
  if (
    normalized === "critical" ||
    normalized === "high" ||
    normalized === "normal" ||
    normalized === "low"
  ) {
    return normalized;
  }
  return "normal";
};

function passesPriorityPreference(
  notification: UserNotification,
  preferences: NotificationPreferences,
): boolean {
  if (notification.priority === "critical") return true;
  if (notification.priority === "high") return preferences.allowHighPriority;
  if (notification.priority === "low") return preferences.allowLowPriority;
  return preferences.allowMediumPriority;
}

function normalizeNotificationRows(
  rows: RawNotificationRow[],
): UserNotification[] {
  return rows.map((n) => {
    const oldPrice =
      toFiniteNumberOrUndefined(n.old_price) ??
      toFiniteNumberOrUndefined(n.metadata?.oldPrice) ??
      toFiniteNumberOrUndefined(n.metadata?.old_price);
    const newPrice =
      toFiniteNumberOrUndefined(n.new_price) ??
      toFiniteNumberOrUndefined(n.metadata?.newPrice) ??
      toFiniteNumberOrUndefined(n.metadata?.new_price);
    const changePercent =
      toFiniteNumberOrUndefined(n.change_percent) ??
      toFiniteNumberOrUndefined(n.metadata?.changePercent) ??
      toFiniteNumberOrUndefined(n.metadata?.change_percent);
    const metadataChangeType =
      typeof n.metadata?.changeType === "string"
        ? n.metadata.changeType
        : typeof n.metadata?.change_type === "string"
          ? n.metadata.change_type
          : undefined;

    return {
      id: n.id,
      userId: n.user_id,
      restaurantId:
        n.restaurant_id ||
        (typeof n.metadata?.restaurantId === "string"
          ? n.metadata.restaurantId
          : ""),
      restaurantName:
        n.restaurant_name ||
        (typeof n.metadata?.restaurantName === "string"
          ? n.metadata.restaurantName
          : "Store Update"),
      notificationType: normalizeNotificationType(n),
      menuItemId:
        n.menu_item_id ||
        (typeof n.metadata?.menuItemId === "string"
          ? n.metadata.menuItemId
          : undefined),
      menuItemName:
        n.menu_item_name ||
        (typeof n.metadata?.menuItemName === "string"
          ? n.metadata.menuItemName
          : undefined),
      oldPrice,
      newPrice,
      changePercent,
      changeType:
        n.change_type === "increase" || n.change_type === "decrease"
          ? n.change_type
          : metadataChangeType === "increase" ||
              metadataChangeType === "decrease"
            ? metadataChangeType
            : undefined,
      isRead: n.is_read,
      readAt: n.read_at,
      pushSent: n.push_sent,
      pushSentAt: n.push_sent_at,
      eventKey: n.event_key || undefined,
      collapseKey: n.collapse_key || undefined,
      deepLink:
        n.deep_link ||
        (typeof n.metadata?.deepLink === "string"
          ? n.metadata.deepLink
          : undefined),
      imageUrl: n.image_url || undefined,
      templateKey: n.template_key || undefined,
      templateParams: (n.template_params || undefined) as
        | Record<string, unknown>
        | undefined,
      experimentVariant: n.experiment_variant || undefined,
      priority: toNotificationPriority(n.priority ?? n.metadata?.priority),
      createdAt: n.created_at,
      metadata: (n.metadata || undefined) as
        | Record<string, unknown>
        | undefined,
    } as UserNotification;
  });
}

function applyNotificationPreferenceFilters(
  notifications: UserNotification[],
  preferences: NotificationPreferences,
): UserNotification[] {
  const byPreferences = notifications.filter(
    (item) =>
      shouldIncludeNotification(item, preferences) &&
      passesPriorityPreference(item, preferences),
  );

  const dedupedByEvent = new Map<string, UserNotification>();
  for (const item of byPreferences) {
    const dedupeKey =
      item.eventKey ||
      `${item.notificationType}:${item.restaurantId}:${item.menuItemId || ""}:${item.createdAt}`;
    if (!dedupedByEvent.has(dedupeKey)) {
      dedupedByEvent.set(dedupeKey, item);
    }
  }

  return Array.from(dedupedByEvent.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/**
 * Get unread notifications for the user
 */
export async function getUserNotifications(
  userId: string,
  limit: number = 50,
): Promise<UserNotification[]> {
  if (!isOnline()) {
    const cached = await readCachedUserNotifications(userId);
    return cached.slice(0, Math.max(1, limit));
  }

  // Skip if we already know the table doesn't exist
  if (notificationsTableChecked && !notificationsTableExists) {
    return await readCachedUserNotifications(userId);
  }

  try {
    const preferences = await getNotificationPreferences(userId);
    let data: RawNotificationRow[] | null = null;
    let fetchError: NotificationFetchError | null = null;
    let attempt = 0;

    while (attempt < NOTIFICATION_FETCH_MAX_ATTEMPTS) {
      attempt += 1;
      const result = await fetchUserNotificationRows(userId, limit);
      data = result.data;
      fetchError = result.error;

      if (!fetchError || isNotificationsSchemaMissingError(fetchError)) {
        break;
      }

      if (
        !isRetryableNotificationFetchError(fetchError) ||
        attempt >= NOTIFICATION_FETCH_MAX_ATTEMPTS
      ) {
        break;
      }

      const delay = Math.min(
        NOTIFICATION_FETCH_BASE_RETRY_MS * Math.pow(2, attempt - 1) +
          Math.random() * 250,
        NOTIFICATION_FETCH_MAX_RETRY_MS,
      );
      await wait(delay);
    }

    if (fetchError) {
      if (isNotificationsSchemaMissingError(fetchError)) {
        notificationsTableChecked = true;
        notificationsTableExists = false;
        logger.warn(
          "[Notifications] user_notifications table/columns not configured. Feature disabled.",
        );
        return [];
      }

      if (isRetryableNotificationFetchError(fetchError)) {
        logger.warn(
          `[Notifications] Notification fetch temporarily unavailable after ${attempt} attempt(s). Using cached notifications.`,
          fetchError,
        );
      } else {
        logger.error(
          "[Notifications] Failed to fetch notifications:",
          fetchError,
        );
      }
      return await readCachedUserNotifications(userId);
    }

    notificationsTableChecked = true;
    notificationsTableExists = true;

    const normalized = normalizeNotificationRows(
      (data || []) as RawNotificationRow[],
    );
    const preferenceFiltered = applyNotificationPreferenceFilters(
      normalized,
      preferences,
    );

    if (preferences.digestMode === "instant") {
      await writeCachedUserNotifications(userId, preferenceFiltered);
      return preferenceFiltered;
    }

    // Digest mode reduces notification churn in-app by keeping only the latest
    // notification per category + store within the digest window.
    const digestWindowMs =
      preferences.digestMode === "weekly"
        ? 7 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
    const digestThreshold = Date.now() - digestWindowMs;
    const recent = preferenceFiltered.filter((item) => {
      const timestamp = new Date(item.createdAt).getTime();
      return Number.isFinite(timestamp) && timestamp >= digestThreshold;
    });

    const dedupedMap = new Map<string, UserNotification>();
    for (const item of recent) {
      const key = `${item.notificationType}:${item.restaurantId || "unknown"}`;
      if (!dedupedMap.has(key)) {
        dedupedMap.set(key, item);
      }
    }

    const digested = Array.from(dedupedMap.values()).sort((a, b) => {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    await writeCachedUserNotifications(userId, digested);
    return digested;
  } catch (error) {
    const normalizedError = toNotificationFetchError(error);
    if (isRetryableNotificationFetchError(normalizedError)) {
      logger.warn(
        "[Notifications] Notification fetch interrupted by transient network issue. Using cached notifications.",
        normalizedError,
      );
    } else {
      logger.error("[Notifications] Error fetching notifications:", error);
    }
    return await readCachedUserNotifications(userId);
  }
}

/**
 * Fetch notifications created after a known timestamp.
 * Used for reconnect catch-up to avoid missing live events while offline.
 */
export async function getUserNotificationsSince(
  userId: string,
  sinceCreatedAt: string,
  options: {
    pageSize?: number;
    maxPages?: number;
  } = {},
): Promise<UserNotification[]> {
  if (!sinceCreatedAt || typeof sinceCreatedAt !== "string") return [];
  if (!isOnline()) return [];

  if (notificationsTableChecked && !notificationsTableExists) {
    return [];
  }

  const pageSize = Math.max(
    20,
    Math.min(200, options.pageSize ?? NOTIFICATION_CATCHUP_DEFAULT_PAGE_SIZE),
  );
  const maxPages = Math.max(
    1,
    Math.min(50, options.maxPages ?? NOTIFICATION_CATCHUP_DEFAULT_MAX_PAGES),
  );

  try {
    const preferences = await getNotificationPreferences(userId);
    const rows: RawNotificationRow[] = [];

    for (let page = 0; page < maxPages; page += 1) {
      const { data, error } = await fetchUserNotificationRowsSince(
        userId,
        sinceCreatedAt,
        page,
        pageSize,
      );

      if (error) {
        if (isNotificationsSchemaMissingError(error)) {
          notificationsTableChecked = true;
          notificationsTableExists = false;
          logger.warn(
            "[Notifications] user_notifications table/columns not configured. Feature disabled.",
          );
          return [];
        }

        logger.warn(
          "[Notifications] Failed to fetch reconnect catch-up notifications:",
          error,
        );
        return [];
      }

      notificationsTableChecked = true;
      notificationsTableExists = true;

      const chunk = (data || []) as RawNotificationRow[];
      if (chunk.length === 0) break;

      rows.push(...chunk);
      if (chunk.length < pageSize) break;
    }

    if (rows.length === 0) return [];

    const normalized = normalizeNotificationRows(rows);
    return applyNotificationPreferenceFilters(normalized, preferences);
  } catch (error) {
    logger.warn(
      "[Notifications] Failed reconnect catch-up due to unexpected error:",
      error,
    );
    return [];
  }
}

/**
 * Mark notification as read
 */
export async function markNotificationAsRead(
  userId: string,
  notificationId: string,
  options: { fromSync?: boolean } = {},
): Promise<boolean> {
  if (!options.fromSync && !isOnline()) {
    await syncQueue.enqueue(
      "MARK_NOTIFICATION_READ",
      { userId, notificationId },
      {
        priority: 2,
        maxRetries: 6,
        dedupeKey: `notification:mark-read:${userId}:${notificationId}`,
        conflictPolicy: "latest-wins",
      },
    );
    return true;
  }

  try {
    const { error } = await supabase
      .from("user_notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", userId);
    if (error) {
      logger.error("[Notifications] Failed to mark as read:", error);
      return false;
    }
    return true;
  } catch (error) {
    logger.error("[Notifications] Failed to mark as read:", error);
    return false;
  }
}

/**
 * Mark all notifications as read for a user
 */
export async function markAllNotificationsAsRead(
  userId: string,
  options: { fromSync?: boolean } = {},
): Promise<boolean> {
  if (!options.fromSync && !isOnline()) {
    await syncQueue.enqueue(
      "MARK_ALL_NOTIFICATIONS_READ",
      { userId },
      {
        priority: 2,
        maxRetries: 6,
        dedupeKey: `notification:mark-all-read:${userId}`,
        conflictPolicy: "latest-wins",
      },
    );
    return true;
  }

  try {
    const { error } = await supabase
      .from("user_notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("is_read", false);
    if (error) {
      logger.error("[Notifications] Failed to mark all as read:", error);
      return false;
    }
    return true;
  } catch (error) {
    logger.error("[Notifications] Failed to mark all as read:", error);
    return false;
  }
}

/**
 * Get unread notification count
 */
export async function getUnreadNotificationCount(
  userId: string,
): Promise<number> {
  try {
    if (!isOnline()) {
      const cached = await readCachedUserNotifications(userId);
      return cached.filter((item) => !item.isRead).length;
    }

    const { count, error } = await supabase
      .from("user_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    if (error) {
      const cached = await readCachedUserNotifications(userId);
      return cached.filter((item) => !item.isRead).length;
    }

    return count || 0;
  } catch {
    const cached = await readCachedUserNotifications(userId);
    return cached.filter((item) => !item.isRead).length;
  }
}

export async function logNotificationInteraction(
  params: {
    userId: string;
    notificationId?: string;
    interactionType:
      | "open"
      | "dismiss"
      | "mark_read"
      | "mark_all_read"
      | "action_click";
    metadata?: Record<string, unknown>;
  },
  options: { fromSync?: boolean } = {},
): Promise<boolean> {
  if (!options.fromSync && !isOnline()) {
    await syncQueue.enqueue("LOG_NOTIFICATION_INTERACTION", params, {
      priority: 1,
      maxRetries: 4,
      dedupeKey: `notification:interaction:${params.userId}:${params.interactionType}:${params.notificationId || "none"}:${Math.floor(Date.now() / 30000)}`,
      conflictPolicy: "latest-wins",
    });
    return true;
  }

  try {
    const { error } = await supabase.rpc("log_notification_interaction", {
      p_user_id: params.userId,
      p_notification_id: params.notificationId ?? null,
      p_interaction_type: params.interactionType,
      p_metadata: (params.metadata ?? {}) as Json,
    });
    if (error) {
      logger.error("[Notifications] Failed to log interaction:", error);
      return false;
    }
    return true;
  } catch (error) {
    logger.error("[Notifications] Failed to log interaction:", error);
    return false;
  }
}

// ============================================================================
// Local Notifications (for testing/fallback)
// ============================================================================

/**
 * Schedule a local notification (useful for testing)
 */
export async function scheduleLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<string | null> {
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data,
        sound: "default",
      },
      trigger: null, // Send immediately
    });
    return id;
  } catch (error) {
    logger.error(
      "[Notifications] Failed to schedule local notification:",
      error,
    );
    return null;
  }
}

export async function playInAppNotificationCue(
  cueType: InAppNotificationCueType = "owner_new_order",
): Promise<boolean> {
  const now = Date.now();
  if (now - lastInAppSoundCueAt < IN_APP_SOUND_CUE_THROTTLE_MS) {
    return false;
  }
  lastInAppSoundCueAt = now;

  try {
    const settings = await Notifications.getPermissionsAsync();
    if (!isNotificationPermissionGranted(settings)) {
      return false;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: cueType === "owner_new_order" ? "New Order" : "New Update",
        body: "Live update",
        sound: "default",
        data: {
          [IN_APP_SOUND_CUE_FLAG]: true,
          cueType,
        },
      },
      trigger: null,
    });
    return true;
  } catch (error) {
    logger.warn(
      "[Notifications] Failed to play in-app notification cue:",
      error,
    );
    return false;
  }
}

/**
 * Send a price change notification locally (for immediate display)
 */
export async function sendPriceChangeNotification(
  menuItemName: string,
  restaurantName: string,
  oldPrice: number,
  newPrice: number,
  restaurantId: string,
): Promise<void> {
  const changePercent = ((newPrice - oldPrice) / oldPrice) * 100;
  const isIncrease = newPrice > oldPrice;

  const title = isIncrease ? "📈 Price Increase" : "📉 Price Drop!";
  const body = `${menuItemName} at ${restaurantName} is now ₱${newPrice.toFixed(2)} (${isIncrease ? "+" : ""}${changePercent.toFixed(1)}%)`;

  await scheduleLocalNotification(title, body, {
    type: "price_change",
    restaurantId,
    menuItemName,
    oldPrice,
    newPrice,
  });
}

// ============================================================================
// Notification Listeners Setup
// ============================================================================

/**
 * Add listener for when a notification is received while app is foregrounded
 */
export function addNotificationReceivedListener(
  callback: (notification: Notifications.Notification) => void,
): Notifications.EventSubscription {
  return Notifications.addNotificationReceivedListener(callback);
}

/**
 * Add listener for when user taps on a notification
 */
export function addNotificationResponseListener(
  callback: (response: Notifications.NotificationResponse) => void,
): Notifications.EventSubscription {
  return Notifications.addNotificationResponseReceivedListener(callback);
}

/**
 * Listen for push token changes at runtime.
 * In rare situations the OS may rotate the push token while the app is
 * running. Register this listener to re-save the new token immediately
 * so push delivery is never disrupted.
 */
export function addPushTokenListener(
  callback: (token: Notifications.DevicePushToken) => void,
): Notifications.EventSubscription {
  return Notifications.addPushTokenListener(callback);
}

/**
 * Get the last notification response (if app was opened from a notification)
 */
export async function getLastNotificationResponse(): Promise<Notifications.NotificationResponse | null> {
  return Notifications.getLastNotificationResponseAsync();
}

/**
 * Clear the badge count
 */
export async function clearBadgeCount(): Promise<void> {
  await Notifications.setBadgeCountAsync(0);
}

/**
 * Set the badge count
 */
export async function setBadgeCount(count: number): Promise<void> {
  await Notifications.setBadgeCountAsync(count);
}
