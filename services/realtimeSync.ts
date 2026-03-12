/**
 * Real-time Synchronization Service
 *
 * Provides real-time data synchronization across the app.
 * Uses Supabase real-time subscriptions for efficient updates.
 */

import { TIMING } from "@/constants/config";
import { logger } from "@/utils/logger";
import { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";

// ============================================================================
// Types
// ============================================================================

export type RealtimeEventType = "INSERT" | "UPDATE" | "DELETE";

export interface RealtimePayload<T = any> {
  eventType: RealtimeEventType;
  new: T | null;
  old: T | null;
  table: string;
  /**
   * Stable idempotency key for this event. Use to ignore duplicates.
   */
  eventKey?: string;
  /**
   * Unix epoch timestamp in ms when the event was committed/observed.
   */
  eventTimestamp?: number;
}

export type RealtimeCallback<T = any> = (payload: RealtimePayload<T>) => void;

export type RealtimeTableSubscriptionSpec = {
  table: string;
  /**
   * Optional explicit channel name. If omitted, `${table}_changes` is used.
   */
  channelName?: string;
  /**
   * Optional Postgres realtime filter, e.g. `user_id=eq.xxx`.
   */
  filter?: string;
};

export type RealtimeHealthState = "idle" | "live" | "reconnecting";

export interface ManagedRealtimeSubscription {
  id: string;
  getHealth: () => RealtimeHealthState;
  subscribeHealth: (
    listener: (state: RealtimeHealthState) => void,
  ) => () => void;
  cleanup: () => Promise<void>;
}

export type RealtimeChannelLifecycleStatus =
  | "SUBSCRIBED"
  | "CHANNEL_ERROR"
  | "TIMED_OUT"
  | "CLOSED"
  | "SUBSCRIBING";

export interface RealtimeSubscriptionStatusPayload {
  status: RealtimeChannelLifecycleStatus | string;
  table: string;
  channelName: string;
  topic: string;
  errorMessage?: string;
}

type SubscribeToTableOptions = {
  debounceMs?: number;
  onStatus?: (payload: RealtimeSubscriptionStatusPayload) => void;
};

type SubscribeToTableSetOptions = {
  debounceMs?: number;
  onStatus?: (payload: RealtimeSubscriptionStatusPayload) => void;
};

export type ManagedTableSetOptions = {
  id?: string;
  specs: RealtimeTableSubscriptionSpec[];
  callback: RealtimeCallback;
  bufferMs?: number;
  minBackoffMs?: number;
  maxBackoffMs?: number;
  maxBackoffAttempts?: number;
};

interface CallbackDispatcher<T extends (...args: any[]) => any> {
  enqueue: (...args: Parameters<T>) => void;
  cancel: () => void;
}

// ============================================================================
// Internal State & Helpers
// ============================================================================

const channelCallbackDispatchers = new Map<
  RealtimeChannel,
  CallbackDispatcher<(...args: any[]) => any>
>();
const channelMetadata = new Map<
  RealtimeChannel,
  {
    tableName: string;
    baseChannelName: string;
    filter?: string;
    createdAt: number;
  }
>();
const recentEventTimestamps = new Map<string, number>();
let channelSequence = 0;

const EVENT_DEDUP_WINDOW_MS = 1500;
const EVENT_DEDUP_CLEANUP_INTERVAL_MS = 30000;
let lastDedupCleanupAt = 0;

function createUniqueChannelName(baseName: string): string {
  channelSequence += 1;
  return `${baseName}_${channelSequence}_${Date.now()}`;
}

function buildEventFingerprint(
  tableName: string,
  payload: {
    eventType?: string;
    new?: Record<string, unknown> | null;
    old?: Record<string, unknown> | null;
    commit_timestamp?: string;
  },
): string {
  const eventType = payload.eventType || "UNKNOWN";
  const next = payload.new || {};
  const prev = payload.old || {};
  const rowId = next.id || prev.id || "";
  const versionStamp =
    payload.commit_timestamp ||
    (next.updated_at as string) ||
    (next.created_at as string) ||
    (prev.updated_at as string) ||
    (prev.created_at as string) ||
    "";

  return `${tableName}:${eventType}:${String(rowId)}:${String(versionStamp)}`;
}

function shouldSkipDuplicateEvent(fingerprint: string): boolean {
  const now = Date.now();
  const lastSeenAt = recentEventTimestamps.get(fingerprint);
  recentEventTimestamps.set(fingerprint, now);

  if (now - lastDedupCleanupAt > EVENT_DEDUP_CLEANUP_INTERVAL_MS) {
    for (const [key, ts] of recentEventTimestamps.entries()) {
      if (now - ts > EVENT_DEDUP_CLEANUP_INTERVAL_MS) {
        recentEventTimestamps.delete(key);
      }
    }
    lastDedupCleanupAt = now;
  }

  return !!lastSeenAt && now - lastSeenAt < EVENT_DEDUP_WINDOW_MS;
}

function clampRealtimeBufferMs(bufferMs?: number): number {
  const fallback =
    typeof TIMING.DEBOUNCE_DELAY === "number" ? TIMING.DEBOUNCE_DELAY : 300;
  const value = typeof bufferMs === "number" ? bufferMs : fallback;
  return Math.max(200, Math.min(500, value));
}

/**
 * Dispatches the first event immediately, then batches follow-up events
 * during the cooldown window and flushes them in order.
 *
 * This keeps UI updates snappy while avoiding event loss from trailing-only
 * debounce behavior.
 */
function createRealtimeDispatcher<T extends (...args: any[]) => any>(
  func: T,
  delay: number,
): CallbackDispatcher<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let isCoolingDown = false;
  let queuedArgs: Array<Parameters<T>> = [];
  const MAX_QUEUED_EVENTS = 20;

  const flushQueue = () => {
    if (queuedArgs.length === 0) {
      isCoolingDown = false;
      timeoutId = null;
      return;
    }

    const nextBatch = queuedArgs;
    queuedArgs = [];

    for (const args of nextBatch) {
      func(...args);
    }

    timeoutId = setTimeout(flushQueue, delay);
  };

  const enqueue = (...args: Parameters<T>) => {
    if (!isCoolingDown) {
      func(...args);
      isCoolingDown = true;
      timeoutId = setTimeout(flushQueue, delay);
      return;
    }

    if (queuedArgs.length >= MAX_QUEUED_EVENTS) {
      // Coalesce bursts: keep the latest event instead of unbounded queue growth.
      queuedArgs = [args];
      return;
    }

    queuedArgs.push(args);
  };

  const cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    queuedArgs = [];
    isCoolingDown = false;
  };

  return {
    enqueue,
    cancel,
  };
}

/**
 * Generic helper to subscribe to any table changes
 */
export function subscribeToTable<T = any>(
  tableName: string,
  channelName: string,
  callback: RealtimeCallback<T>,
  filter?: string,
  options: SubscribeToTableOptions = {},
): RealtimeChannel {
  const uniqueChannelName = createUniqueChannelName(channelName);
  logger.log(
    `[RealtimeSync] Subscribing to ${tableName} changes (${uniqueChannelName})`,
  );

  const callbackDispatcher = createRealtimeDispatcher(
    callback,
    clampRealtimeBufferMs(options.debounceMs),
  );

  const channel = supabase
    .channel(uniqueChannelName)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: tableName,
        filter: filter,
      },
      (payload) => {
        const eventKey = buildEventFingerprint(tableName, payload);
        if (shouldSkipDuplicateEvent(eventKey)) {
          logger.log(
            `[RealtimeSync] Skipping duplicate ${tableName} event (${payload.eventType})`,
          );
          return;
        }

        logger.log(
          `[RealtimeSync] ${tableName} change detected:`,
          payload.eventType,
        );

        const realtimePayload: RealtimePayload<T> = {
          eventType: payload.eventType as RealtimeEventType,
          new: payload.new as T | null,
          old: payload.old as T | null,
          table: tableName,
          eventKey,
          eventTimestamp: payload.commit_timestamp
            ? Number.isNaN(Date.parse(payload.commit_timestamp))
              ? Date.now()
              : Date.parse(payload.commit_timestamp)
            : Date.now(),
        };

        callbackDispatcher.enqueue(realtimePayload);
      },
    )
    .subscribe((status, err) => {
      options.onStatus?.({
        status,
        table: tableName,
        channelName: uniqueChannelName,
        topic: channel.topic,
        errorMessage: err?.message,
      });
      if (status === "SUBSCRIBED") {
        logger.log(
          `[RealtimeSync] Successfully subscribed to ${tableName} (${uniqueChannelName})`,
        );
      } else if (status === "CHANNEL_ERROR") {
        logger.warn(
          `[RealtimeSync] Channel error for ${tableName} (${uniqueChannelName}):`,
          err?.message || "Unknown error",
        );
      } else if (status === "TIMED_OUT" || status === "CLOSED") {
        logger.warn(
          `[RealtimeSync] Channel ${status.toLowerCase()} for ${tableName} (${uniqueChannelName})`,
        );
      }
    });

  channelCallbackDispatchers.set(channel, callbackDispatcher);
  channelMetadata.set(channel, {
    tableName,
    baseChannelName: channelName,
    filter,
    createdAt: Date.now(),
  });
  return channel;
}

// ============================================================================
// Public Subscriptions
// ============================================================================

export function subscribeToDiningSpotsChanges(callback: RealtimeCallback) {
  return subscribeToTable("dining_spots", "dining_spots_changes", callback);
}

export function subscribeToFavorites(
  userId: string,
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "favorites",
    `favorites_${userId}`,
    callback,
    `user_id=eq.${userId}`,
  );
}

export function subscribeToCampusServicesChanges(callback: RealtimeCallback) {
  return subscribeToTable(
    "campus_services",
    "campus_services_changes",
    callback,
  );
}

export function subscribeToMenuItemsChanges(
  callback: RealtimeCallback,
  diningSpotId?: string,
) {
  return subscribeToTable(
    "menu_items",
    "menu_items_changes",
    callback,
    diningSpotId ? `dining_spot_id=eq.${diningSpotId}` : undefined,
  );
}

export function subscribeToMenuCategoriesChanges(
  callback: RealtimeCallback,
  diningSpotId?: string,
) {
  // The app stores menu categories in `menu_sections` (not `menu_categories`).
  return subscribeToTable(
    "menu_sections",
    "menu_sections_changes",
    callback,
    diningSpotId ? `dining_spot_id=eq.${diningSpotId}` : undefined,
  );
}

export function subscribeToMenuItemVariantsChanges(callback: RealtimeCallback) {
  return subscribeToTable(
    "menu_item_variants",
    "menu_item_variants_changes",
    callback,
  );
}

export function subscribeToReviewsChanges(callback: RealtimeCallback) {
  return subscribeToTable("reviews", "reviews_changes", callback);
}

export function subscribeToUsersChanges(callback: RealtimeCallback) {
  return subscribeToTable("users_profiles", "users_profiles_changes", callback);
}

export function subscribeToUserProfileChanges(
  userId: string,
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "users_profiles",
    `users_profile_${userId}`,
    callback,
    `id=eq.${userId}`,
  );
}

export function subscribeToAdminUsersChanges(callback: RealtimeCallback) {
  return subscribeToTable("admin_users", "admin_users_changes", callback);
}

export function subscribeToUserNotifications(
  userId: string,
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "user_notifications",
    `user_notifications_${userId}`,
    callback,
    `user_id=eq.${userId}`,
  );
}

export function subscribeToStoreUpdates(callback: RealtimeCallback) {
  return subscribeToTable("store_updates", "store_updates_changes", callback);
}

export function subscribeToCollaboratorChanges(
  diningSpotId: string,
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "restaurant_collaborators",
    `collaborators_${diningSpotId}`,
    callback,
    `dining_spot_id=eq.${diningSpotId}`,
  );
}

export function subscribeToUserCollaborations(
  userId: string,
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "restaurant_collaborators",
    `user_collaborations_${userId}`,
    callback,
    `user_id=eq.${userId}`,
  );
}

export function subscribeToReviewReplies(
  reviewId: string,
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "reviews",
    `review_replies_${reviewId}`,
    callback,
    `id=eq.${reviewId}`,
  );
}

// ============================================================================
// Admin Subscriptions
// ============================================================================

export function subscribeToAuditLogsChanges(callback: RealtimeCallback) {
  return subscribeToTable(
    "admin_audit_logs",
    "admin_audit_logs_changes",
    callback,
  );
}

export function subscribeToSubmissionsChanges(callback: RealtimeCallback) {
  return subscribeToTable(
    "restaurant_submissions",
    "submissions_changes",
    callback,
  );
}

export function subscribeToReportsChanges(callback: RealtimeCallback) {
  return subscribeToTable("reports", "reports_changes", callback);
}

export function subscribeToSupportMessagesChanges(callback: RealtimeCallback) {
  return subscribeToTable(
    "support_messages",
    "support_messages_changes",
    callback,
  );
}

export function subscribeToServiceItemsChanges(
  callback: RealtimeCallback,
  campusServiceId?: string,
) {
  return subscribeToTable(
    "service_items",
    "service_items_changes",
    callback,
    campusServiceId ? `campus_service_id=eq.${campusServiceId}` : undefined,
  );
}

export function subscribeToPriceReportsChanges(callback: RealtimeCallback) {
  return subscribeToTable("price_reports", "price_reports_changes", callback);
}

export function subscribeToOwnerRegistrationsChanges(
  callback: RealtimeCallback,
) {
  return subscribeToTable(
    "restaurant_owners",
    "owner_registrations_changes",
    callback,
  );
}

export function subscribeToSalesTransactionsChanges(
  callback: RealtimeCallback,
  options?: {
    diningSpotId?: string;
  },
) {
  return subscribeToTable(
    "sales_transactions",
    "sales_transactions_changes",
    callback,
    options?.diningSpotId
      ? `dining_spot_id=eq.${options.diningSpotId}`
      : undefined,
  );
}

export function subscribeToVisitFeedbackChanges(callback: RealtimeCallback) {
  return subscribeToTable("visit_feedback", "visit_feedback_changes", callback);
}

export function subscribeToPickupOrdersChanges(
  callback: RealtimeCallback,
  options?: {
    userId?: string;
    diningSpotId?: string;
  },
) {
  const filter = options?.userId
    ? `user_id=eq.${options.userId}`
    : options?.diningSpotId
      ? `dining_spot_id=eq.${options.diningSpotId}`
      : undefined;

  return subscribeToTable(
    "pickup_orders",
    "pickup_orders_changes",
    callback,
    filter,
  );
}

export function subscribeToSchoolEmailVerificationsChanges(
  callback: RealtimeCallback,
  userId?: string,
) {
  return subscribeToTable(
    "school_email_verifications",
    "school_email_verifications_changes",
    callback,
    userId ? `user_id=eq.${userId}` : undefined,
  );
}

// ============================================================================
// Cleanup & Lifecycle
// ============================================================================

export async function unsubscribeChannel(channel: RealtimeChannel | null) {
  if (!channel) return;

  const callbackDispatcher = channelCallbackDispatchers.get(channel);
  if (callbackDispatcher) {
    callbackDispatcher.cancel();
    channelCallbackDispatchers.delete(channel);
  }

  try {
    await supabase.removeChannel(channel);
    logger.log("[RealtimeSync] Unsubscribed from channel:", channel.topic);
  } catch (err) {
    logger.error("[RealtimeSync] Error removing channel:", err);
  } finally {
    channelMetadata.delete(channel);
  }
}

export function getRealtimeSubscriptionStats() {
  const now = Date.now();
  const channels = Array.from(channelMetadata.entries()).map(
    ([channel, meta]) => ({
      topic: channel.topic,
      table: meta.tableName,
      baseChannelName: meta.baseChannelName,
      filter: meta.filter || null,
      ageMs: now - meta.createdAt,
    }),
  );

  return {
    activeChannels: channels.length,
    channels,
  };
}

export function subscribeToAllChanges(
  onDiningSpotsChange: RealtimeCallback,
  onMenuChange: RealtimeCallback,
  onReviewsChange: RealtimeCallback,
): RealtimeChannel[] {
  const channels: RealtimeChannel[] = [];
  try {
    channels.push(subscribeToDiningSpotsChanges(onDiningSpotsChange));
    channels.push(subscribeToMenuItemsChanges(onMenuChange));
    channels.push(subscribeToMenuCategoriesChanges(onMenuChange));
    channels.push(subscribeToMenuItemVariantsChanges(onMenuChange));
    channels.push(subscribeToReviewsChanges(onReviewsChange));
  } catch (error) {
    logger.error("[RealtimeSync] Error subscribing to all changes:", error);
  }
  return channels;
}

/**
 * Subscribe to a set of tables using a single callback.
 * Useful for screen-level refresh flows that need filtered table subscriptions
 * with shared debounce/coalescing logic in the consumer.
 */
export function subscribeToTableSet(
  specs: RealtimeTableSubscriptionSpec[],
  callback: RealtimeCallback,
  options: SubscribeToTableSetOptions = {},
): RealtimeChannel[] {
  const uniqueSpecs = Array.from(
    new Map(
      specs
        .filter((spec) => !!spec.table)
        .map((spec) => {
          const channelName = spec.channelName || `${spec.table}_changes`;
          const key = `${spec.table}|${channelName}|${spec.filter || ""}`;
          return [key, { ...spec, channelName }];
        }),
    ).values(),
  );

  return uniqueSpecs.map((spec) =>
    subscribeToTable(
      spec.table,
      spec.channelName || `${spec.table}_changes`,
      callback,
      spec.filter,
      options,
    ),
  );
}

export function subscribeToManagedTableSet({
  id,
  specs,
  callback,
  bufferMs,
  minBackoffMs = 1000,
  maxBackoffMs = 30000,
  maxBackoffAttempts = 8,
}: ManagedTableSetOptions): ManagedRealtimeSubscription {
  const managedId =
    id || `managed_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const normalizedSpecs = Array.from(
    new Map(
      specs
        .filter((spec) => !!spec.table)
        .map((spec) => {
          const channelName = spec.channelName || `${spec.table}_changes`;
          const key = `${spec.table}|${channelName}|${spec.filter || ""}`;
          return [key, { ...spec, channelName }];
        }),
    ).values(),
  );

  const healthListeners = new Set<(state: RealtimeHealthState) => void>();
  const channelStatuses = new Map<
    string,
    RealtimeChannelLifecycleStatus | string
  >();
  let activeChannels: RealtimeChannel[] = [];
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;
  let isDisposed = false;
  let lifecycleGeneration = 0;
  let health: RealtimeHealthState =
    normalizedSpecs.length > 0 ? "reconnecting" : "idle";
  let restartChain = Promise.resolve();

  const clampedBufferMs = clampRealtimeBufferMs(bufferMs);
  const minDelay = Math.max(300, minBackoffMs);
  const maxDelay = Math.max(minDelay, maxBackoffMs);

  const notifyHealth = (nextState: RealtimeHealthState) => {
    if (health === nextState) return;
    health = nextState;
    healthListeners.forEach((listener) => {
      try {
        listener(nextState);
      } catch (err) {
        logger.error("[RealtimeSync] Error in health listener:", err);
      }
    });
  };

  const clearReconnectTimer = () => {
    if (!reconnectTimer) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const subscribeOnce = () => {
    if (isDisposed) return;
    if (normalizedSpecs.length === 0) {
      notifyHealth("idle");
      return;
    }

    lifecycleGeneration += 1;
    const currentGeneration = lifecycleGeneration;
    channelStatuses.clear();
    notifyHealth("reconnecting");

    activeChannels = subscribeToTableSet(normalizedSpecs, callback, {
      debounceMs: clampedBufferMs,
      onStatus: (statusPayload) => {
        if (isDisposed || currentGeneration !== lifecycleGeneration) return;
        channelStatuses.set(statusPayload.topic, statusPayload.status);

        if (statusPayload.status === "SUBSCRIBED") {
          const allSubscribed = activeChannels.every(
            (channel) => channelStatuses.get(channel.topic) === "SUBSCRIBED",
          );
          if (allSubscribed) {
            reconnectAttempts = 0;
            clearReconnectTimer();
            notifyHealth("live");
          }
          return;
        }

        if (
          statusPayload.status === "CHANNEL_ERROR" ||
          statusPayload.status === "TIMED_OUT" ||
          statusPayload.status === "CLOSED"
        ) {
          notifyHealth("reconnecting");
          if (reconnectTimer || isDisposed) return;

          const attempt = Math.min(
            reconnectAttempts,
            Math.max(0, maxBackoffAttempts - 1),
          );
          const maxJitterDelay = Math.min(
            maxDelay,
            minDelay * Math.pow(2, attempt),
          );
          const delay = Math.round(Math.random() * maxJitterDelay);
          reconnectAttempts += 1;

          logger.warn(
            `[RealtimeSync] Managed subscription "${managedId}" reconnect in ${delay}ms (attempt ${reconnectAttempts})`,
          );

          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            restartChain = restartChain.then(async () => {
              if (isDisposed) return;
              const channelsToCleanup = activeChannels;
              activeChannels = [];
              if (channelsToCleanup.length > 0) {
                await cleanupAllSubscriptions(channelsToCleanup);
              }
              subscribeOnce();
            });
          }, delay);
        }
      },
    });
  };

  subscribeOnce();

  return {
    id: managedId,
    getHealth: () => health,
    subscribeHealth: (listener) => {
      healthListeners.add(listener);
      listener(health);
      return () => {
        healthListeners.delete(listener);
      };
    },
    cleanup: async () => {
      isDisposed = true;
      clearReconnectTimer();
      notifyHealth("idle");
      const channelsToCleanup = activeChannels;
      activeChannels = [];
      if (channelsToCleanup.length > 0) {
        await cleanupAllSubscriptions(channelsToCleanup);
      }
      await restartChain;
      healthListeners.clear();
      channelStatuses.clear();
    },
  };
}

export async function cleanupAllSubscriptions(channels: RealtimeChannel[]) {
  logger.log("[RealtimeSync] Cleaning up all subscriptions");
  await Promise.all(channels.map((channel) => unsubscribeChannel(channel)));
}
