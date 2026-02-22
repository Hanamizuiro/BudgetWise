/**
 * Supabase Edge Function: Send Price Change Push Notifications
 *
 * This function is triggered by a cron job or webhook to process
 * pending price change notifications and send them via Expo Push.
 *
 * Deploy: supabase functions deploy send-push-notifications
 * Schedule: Add cron trigger in Supabase dashboard (every 5 minutes)
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Expo Push API endpoint
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default" | null;
  badge?: number;
  channelId?: string;
  priority?: "default" | "normal" | "high";
  ttl?: number;
}

interface PendingNotification {
  notification_id: string;
  user_id: string;
  push_token: string;
  platform: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  created_at: string;
  notification_priority: "critical" | "high" | "normal" | "low";
  collapse_key: string | null;
  event_key: string | null;
}

interface ExpoPushResponse {
  data: {
    status: "ok" | "error";
    id?: string;
    message?: string;
    details?: { error?: string };
  }[];
}

type GroupedPushMessage = {
  message: ExpoPushMessage;
  sourceNotificationIds: string[];
  pushToken: string;
  userId: string;
};

const COALESCE_WINDOW_MS = 45_000;

function toEpochMs(value: string | null | undefined): number {
  if (!value) return Date.now();
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function resolvePriorityWeight(priority: string | null | undefined): number {
  switch ((priority || "normal").toLowerCase()) {
    case "critical":
      return 4;
    case "high":
      return 3;
    case "normal":
      return 2;
    case "low":
      return 1;
    default:
      return 2;
  }
}

function resolveChannelId(priority: string | null | undefined, type: string): string {
  if (type === "order_status") return "order-updates";
  if ((priority || "").toLowerCase() === "low") return "low-priority";
  if (type === "price_change") return "price-alerts";
  return "general";
}

function resolveExpoPriority(priority: string | null | undefined): ExpoPushMessage["priority"] {
  const normalized = (priority || "normal").toLowerCase();
  if (normalized === "critical" || normalized === "high") return "high";
  return "normal";
}

function buildGroupedMessages(pending: PendingNotification[]): GroupedPushMessage[] {
  const grouped = new Map<string, PendingNotification[]>();

  const sorted = [...pending].sort(
    (a, b) => toEpochMs(a.created_at) - toEpochMs(b.created_at),
  );

  for (const notification of sorted) {
    const type =
      typeof notification.data?.type === "string"
        ? String(notification.data.type)
        : "update";
    const collapseKey =
      notification.collapse_key ||
      `${type}:${String(notification.data?.restaurantId || "global")}`;
    const bucket = Math.floor(toEpochMs(notification.created_at) / COALESCE_WINDOW_MS);
    const groupKey = `${notification.user_id}:${notification.push_token}:${collapseKey}:${bucket}`;

    const existing = grouped.get(groupKey);
    if (existing) {
      existing.push(notification);
    } else {
      grouped.set(groupKey, [notification]);
    }
  }

  const output: GroupedPushMessage[] = [];

  for (const notifications of grouped.values()) {
    const sourceNotificationIds = notifications.map((item) => item.notification_id);
    const latest = notifications[notifications.length - 1];
    const latestType =
      typeof latest.data?.type === "string" ? String(latest.data.type) : "update";
    const highestPriority = notifications.reduce((current, item) => {
      return resolvePriorityWeight(item.notification_priority) >
        resolvePriorityWeight(current.notification_priority)
        ? item
        : current;
    }, latest);

    let title = latest.title;
    let body = latest.body;
    let data: Record<string, unknown> = {
      ...(latest.data || {}),
      grouped: notifications.length > 1,
      groupedCount: notifications.length,
      notificationIds: sourceNotificationIds,
    };

    if (notifications.length > 1) {
      const restaurantName =
        typeof latest.data?.restaurantName === "string"
          ? latest.data.restaurantName
          : null;
      title = restaurantName
        ? `${notifications.length} updates from ${restaurantName}`
        : `${notifications.length} new updates`;
      body = "Open BudgetWise to view the latest changes.";
      data = {
        ...data,
        type: "digest",
        sourceType: latestType,
      };
    }

    output.push({
      message: {
        to: latest.push_token,
        title,
        body,
        data,
        sound: "default",
        priority: resolveExpoPriority(highestPriority.notification_priority),
        channelId: resolveChannelId(highestPriority.notification_priority, latestType),
        ttl: 86400, // 24 hours
      },
      sourceNotificationIds,
      pushToken: latest.push_token,
      userId: latest.user_id,
    });
  }

  return output;
}

// CORS headers for browser requests
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Initialize Supabase client with service role key
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get pending notifications (batch of 100)
    const { data: pendingNotifications, error: fetchError } =
      await supabase.rpc("get_pending_push_notifications", { batch_size: 100 });

    if (fetchError) {
      console.error("Error fetching pending notifications:", fetchError);
      return new Response(
        JSON.stringify({
          error: "Failed to fetch notifications",
          details: fetchError,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (!pendingNotifications || pendingNotifications.length === 0) {
      return new Response(
        JSON.stringify({ message: "No pending notifications", count: 0 }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    console.log(`Processing ${pendingNotifications.length} notifications`);

    const groupedMessages = buildGroupedMessages(
      pendingNotifications as PendingNotification[],
    );

    // Send to Expo Push API in chunks of 100 (Expo's limit)
    const chunks: GroupedPushMessage[][] = [];
    for (let i = 0; i < groupedMessages.length; i += 100) {
      chunks.push(groupedMessages.slice(i, i + 100));
    }

    const sentNotificationIds = new Set<string>();
    const failedNotificationIds = new Set<string>();

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
      const chunk = chunks[chunkIndex];
      const chunkPayload = chunk.map((item) => item.message);
      try {
        const response = await fetch(EXPO_PUSH_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Accept-Encoding": "gzip, deflate",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(chunkPayload),
        });

        const result: ExpoPushResponse = await response.json();

        // Process results
        result.data.forEach((ticket, index) => {
          const groupedMessage = chunk[index];
          if (ticket.status === "ok") {
            groupedMessage.sourceNotificationIds.forEach((id) =>
              sentNotificationIds.add(id),
            );
          } else {
            groupedMessage.sourceNotificationIds.forEach((id) =>
              failedNotificationIds.add(id),
            );
            console.warn(
              `Push failed for ${groupedMessage.sourceNotificationIds.join(",")}:`,
              ticket.message,
            );

            // If token is invalid, deactivate it
            if (ticket.details?.error === "DeviceNotRegistered") {
              supabase
                .from("user_push_tokens")
                .update({ is_active: false })
                .eq("push_token", groupedMessage.pushToken)
                .then(() =>
                  console.log(
                    `Deactivated invalid token for user ${groupedMessage.userId}`,
                  ),
                );
            }
          }
        });
      } catch (pushError) {
        console.error("Error sending push chunk:", pushError);
        // Mark all in this chunk as failed so backoff/retry kicks in.
        chunk.forEach((groupedMessage) => {
          groupedMessage.sourceNotificationIds.forEach((id) =>
            failedNotificationIds.add(id),
          );
        });
      }
    }

    // If any token succeeded for a notification, treat as sent.
    sentNotificationIds.forEach((id) => failedNotificationIds.delete(id));
    const sentIds = Array.from(sentNotificationIds);
    const failedIds = Array.from(failedNotificationIds);

    // Mark successful notifications as sent
    if (sentIds.length > 0) {
      const { data: markedCount, error: markError } = await supabase.rpc(
        "mark_push_notifications_sent",
        { notification_ids: sentIds },
      );

      if (markError) {
        console.error("Error marking notifications as sent:", markError);
      } else {
        console.log(`Marked ${markedCount} notifications as sent`);
      }
    }

    if (failedIds.length > 0) {
      const { error: failMarkError } = await supabase.rpc(
        "mark_push_notifications_failed",
        {
          notification_ids: failedIds,
          failure_reason: "Expo push delivery failed",
        },
      );

      if (failMarkError) {
        console.error("Error marking notifications as failed:", failMarkError);
      }
    }

    return new Response(
      JSON.stringify({
        message: "Push notifications processed",
        total: pendingNotifications.length,
        grouped: groupedMessages.length,
        sent: sentIds.length,
        failed: failedIds.length,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({
        error: "Internal server error",
        details: String(error),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
