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
}

interface ExpoPushResponse {
  data: {
    status: "ok" | "error";
    id?: string;
    message?: string;
    details?: { error?: string };
  }[];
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

    // Prepare Expo push messages
    const messages: ExpoPushMessage[] = pendingNotifications.map(
      (n: PendingNotification) => {
        const type =
          typeof n.data?.type === "string" ? String(n.data.type) : "";
        return {
          to: n.push_token,
          title: n.title,
          body: n.body,
          data: n.data,
          sound: "default",
          priority: "high",
          channelId: type === "price_change" ? "price-alerts" : "general",
          ttl: 86400, // 24 hours
        };
      },
    );

    // Send to Expo Push API in chunks of 100 (Expo's limit)
    const chunks: ExpoPushMessage[][] = [];
    for (let i = 0; i < messages.length; i += 100) {
      chunks.push(messages.slice(i, i + 100));
    }

    const sentNotificationIds: string[] = [];
    const failedNotificationIds: string[] = [];

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
      const chunk = chunks[chunkIndex];
      const chunkStart = chunkIndex * 100;
      try {
        const response = await fetch(EXPO_PUSH_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Accept-Encoding": "gzip, deflate",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(chunk),
        });

        const result: ExpoPushResponse = await response.json();

        // Process results
        result.data.forEach((ticket, index) => {
          const notification = pendingNotifications[
            chunkStart + index
          ] as PendingNotification;
          if (ticket.status === "ok") {
            sentNotificationIds.push(notification.notification_id);
          } else {
            console.warn(
              `Push failed for ${notification.notification_id}:`,
              ticket.message,
            );
            failedNotificationIds.push(notification.notification_id);

            // If token is invalid, deactivate it
            if (ticket.details?.error === "DeviceNotRegistered") {
              supabase
                .from("user_push_tokens")
                .update({ is_active: false })
                .eq("push_token", notification.push_token)
                .then(() =>
                  console.log(
                    `Deactivated invalid token for user ${notification.user_id}`,
                  ),
                );
            }
          }
        });
      } catch (pushError) {
        console.error("Error sending push chunk:", pushError);
        // Mark all in this chunk as failed
        chunk.forEach((_, index) => {
          const notification = pendingNotifications[
            chunkStart + index
          ] as PendingNotification;
          failedNotificationIds.push(notification.notification_id);
        });
      }
    }

    // Mark successful notifications as sent
    if (sentNotificationIds.length > 0) {
      const { data: markedCount, error: markError } = await supabase.rpc(
        "mark_push_notifications_sent",
        { notification_ids: sentNotificationIds },
      );

      if (markError) {
        console.error("Error marking notifications as sent:", markError);
      } else {
        console.log(`Marked ${markedCount} notifications as sent`);
      }
    }

    return new Response(
      JSON.stringify({
        message: "Push notifications processed",
        total: pendingNotifications.length,
        sent: sentNotificationIds.length,
        failed: failedNotificationIds.length,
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
