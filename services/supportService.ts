/**
 * Support Service
 *
 * Handles submitting and managing support messages (bugs, feedback, questions).
 * Messages are stored in the database and visible to admins.
 */

import { APP_INFO } from "@/constants/config";
import { logger } from "@/utils/logger";
import { supabase } from "./supabase";

export type SupportMessageType = "bug" | "feedback" | "question";

export interface SupportMessage {
  id: string;
  user_id: string | null;
  user_email: string;
  message_type: SupportMessageType;
  subject: string | null;
  message: string;
  app_version: string | null;
  status: "pending" | "in_progress" | "resolved" | "closed";
  admin_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

const normalizeSupportMessage = (message: {
  id: string;
  user_id: string | null;
  user_email: string;
  message_type: string;
  subject: string | null;
  message: string;
  app_version: string | null;
  status: "pending" | "in_progress" | "resolved" | "closed";
  admin_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}): SupportMessage => ({
  ...message,
  message_type: message.message_type as SupportMessageType,
});

/**
 * Submit a support message
 */
export async function submitSupportMessage(params: {
  messageType: SupportMessageType;
  subject?: string;
  message: string;
  userEmail: string;
  userId?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase
      .from("support_messages")
      .insert({
        user_id: params.userId || null,
        user_email: params.userEmail,
        message_type: params.messageType,
        subject: params.subject || null,
        message: params.message,
        app_version: APP_INFO.VERSION,
        status: "pending",
      })
      .select()
      .single();

    if (error) {
      logger.error("[Support] Error submitting message:", error);
      return { success: false, error: error.message };
    }

    logger.log("[Support] Message submitted successfully:", data.id);
    return { success: true };
  } catch (error) {
    logger.error("[Support] Error submitting support message:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Get all support messages (admin only)
 */
export async function getAllSupportMessages(params?: {
  status?: SupportMessage["status"];
  type?: SupportMessageType;
  page?: number;
  pageSize?: number;
}): Promise<{ data: SupportMessage[]; total: number }> {
  try {
    const page = params?.page || 1;
    const pageSize = params?.pageSize || 20;
    const offset = (page - 1) * pageSize;

    let query = supabase
      .from("support_messages")
      .select(
        `
        id,
        user_id,
        user_email,
        message_type,
        subject,
        message,
        app_version,
        status,
        admin_notes,
        resolved_by,
        resolved_at,
        created_at,
        updated_at
      `,
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (params?.status) {
      query = query.eq("status", params.status);
    }

    if (params?.type) {
      query = query.eq("message_type", params.type);
    }

    const { data, error, count } = await query;

    if (error) {
      logger.error("[Support] Error fetching messages:", error);
      return { data: [], total: 0 };
    }

    return {
      data: (data || []).map(normalizeSupportMessage),
      total: count || 0,
    };
  } catch (error) {
    logger.error("[Support] Error fetching support messages:", error);
    return { data: [], total: 0 };
  }
}

/**
 * Update support message status (admin only)
 */
export async function updateSupportMessageStatus(
  messageId: string,
  status: SupportMessage["status"],
  adminNotes?: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data: userData } = await supabase.auth.getUser();

    const updateData: Record<string, string | null> = {
      status,
      admin_notes: adminNotes || null,
    };

    if (status === "resolved" || status === "closed") {
      updateData.resolved_by = userData.user?.id || null;
      updateData.resolved_at = new Date().toISOString();
    }

    const { error } = await supabase
      .from("support_messages")
      .update(updateData)
      .eq("id", messageId);

    if (error) {
      logger.error("[Support] Error updating message:", error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error) {
    logger.error("[Support] Error updating support message:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Get pending support messages count (for admin dashboard badge)
 */
export async function getPendingSupportCount(): Promise<number> {
  try {
    const { count, error } = await supabase
      .from("support_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    if (error) {
      logger.error("[Support] Error getting pending count:", error);
      return 0;
    }

    return count || 0;
  } catch (error) {
    logger.error("[Support] Error getting pending support count:", error);
    return 0;
  }
}

/**
 * Get user's own support messages
 */
export async function getMySupportMessages(): Promise<SupportMessage[]> {
  try {
    const { data, error } = await supabase
      .from("support_messages")
      .select(
        `
        id,
        user_id,
        user_email,
        message_type,
        subject,
        message,
        app_version,
        status,
        admin_notes,
        resolved_by,
        resolved_at,
        created_at,
        updated_at
      `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      logger.error("[Support] Error fetching user messages:", error);
      return [];
    }

    return (data || []).map(normalizeSupportMessage);
  } catch (error) {
    logger.error("[Support] Error fetching user support messages:", error);
    return [];
  }
}

export default {
  submitSupportMessage,
  getAllSupportMessages,
  updateSupportMessageStatus,
  getPendingSupportCount,
  getMySupportMessages,
};
