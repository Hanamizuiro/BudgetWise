/**
 * Store Update Service
 *
 * Tracks when store owners update their prices or add products
 * and notifies users when they open the app.
 *
 * This service:
 * 1. Records updates when owners make changes
 * 2. Checks for relevant updates for users (based on favorites)
 * 3. Returns unread updates for display in-app
 */

import { logger } from "@/utils/logger";
import { Json } from "@/types/database";
import { supabase } from "./supabase";

// ============================================================================
// Types
// ============================================================================

export type UpdateType =
  | "price_change"
  | "new_item"
  | "item_removed"
  | "menu_update";

export interface StoreUpdate {
  id: string;
  diningSpotId: string;
  diningSpotName: string;
  diningSpotImage: string | null;
  updateType: UpdateType;
  title: string;
  description: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface UserStoreUpdate extends StoreUpdate {
  isRead: boolean;
  readAt: string | null;
}

const normalizeMetadata = (
  value: Json | null | undefined,
): Record<string, unknown> | null => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
};

// ============================================================================
// Store Update Recording (for owners/admins)
// ============================================================================

/**
 * Record a store update when owner makes changes
 * This will be called from menu management screens
 */
export async function recordStoreUpdate(
  diningSpotId: string,
  updateType: UpdateType,
  title: string,
  description: string,
  metadata?: Record<string, unknown>,
): Promise<boolean> {
  try {
    const { error } = await supabase.from("store_updates").insert({
      dining_spot_id: diningSpotId,
      update_type: updateType,
      title,
      description,
      metadata: (metadata || null) as Json | null,
      created_at: new Date().toISOString(),
    });

    if (error) {
      // Table may not exist yet - log warning, don't throw
      if (error.code === "42P01") {
        logger.warn(
          "[StoreUpdates] Table not configured. Feature will be enabled after migration.",
        );
        return false;
      }
      logger.error("[StoreUpdates] Failed to record update:", error);
      return false;
    }

    logger.log("[StoreUpdates] Update recorded:", {
      diningSpotId,
      updateType,
      title,
    });
    return true;
  } catch (error) {
    logger.error("[StoreUpdates] Error recording update:", error);
    return false;
  }
}

/**
 * Record a price change update
 */
export async function recordPriceChangeUpdate(
  diningSpotId: string,
  diningSpotName: string,
  menuItemName: string,
  oldPrice: number,
  newPrice: number,
): Promise<boolean> {
  const changePercent = ((newPrice - oldPrice) / oldPrice) * 100;
  const isIncrease = newPrice > oldPrice;

  return recordStoreUpdate(
    diningSpotId,
    "price_change",
    `Price ${isIncrease ? "Increase" : "Drop"} at ${diningSpotName}`,
    `${menuItemName} is now ₱${newPrice.toFixed(2)} (${isIncrease ? "+" : ""}${changePercent.toFixed(1)}%)`,
    {
      menuItemName,
      oldPrice,
      newPrice,
      changePercent,
      changeType: isIncrease ? "increase" : "decrease",
    },
  );
}

/**
 * Record a new menu item update
 */
export async function recordNewItemUpdate(
  diningSpotId: string,
  diningSpotName: string,
  menuItemName: string,
  price: number,
): Promise<boolean> {
  return recordStoreUpdate(
    diningSpotId,
    "new_item",
    `New Item at ${diningSpotName}`,
    `${menuItemName} is now available for ₱${price.toFixed(2)}`,
    {
      menuItemName,
      price,
    },
  );
}

// ============================================================================
// Fetching Updates for Users
// ============================================================================

/**
 * Get recent store updates for spots the user has favorited
 * Returns updates from the last 7 days that haven't been read
 */
export async function getUnreadStoreUpdates(
  userId: string,
  limit: number = 20,
): Promise<UserStoreUpdate[]> {
  try {
    // First, get user's favorite dining spots
    const { data: favorites, error: favError } = await supabase
      .from("favorites")
      .select("dining_spot_id")
      .eq("user_id", userId)
      .not("dining_spot_id", "is", null);

    if (favError) {
      logger.error("[StoreUpdates] Failed to get favorites:", favError);
      return [];
    }

    if (!favorites || favorites.length === 0) {
      // User has no favorites, no updates to show
      return [];
    }

    const favoriteSpotIds = favorites
      .map((f) => f.dining_spot_id)
      .filter((id): id is string => id !== null);

    if (favoriteSpotIds.length === 0) {
      // User only has campus service favorites, no dining spot updates
      return [];
    }

    // Get updates for favorite spots from the last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: updates, error: updateError } = await supabase
      .from("store_updates")
      .select(
        `
        id,
        dining_spot_id,
        update_type,
        title,
        description,
        metadata,
        created_at,
        dining_spots!inner (
          name,
          image_url
        )
      `,
      )
      .in("dining_spot_id", favoriteSpotIds)
      .gte("created_at", sevenDaysAgo.toISOString())
      .order("created_at", { ascending: false })
      .limit(limit);

    if (updateError) {
      // Table may not exist
      if (updateError.code === "42P01" || updateError.code === "PGRST204") {
        logger.warn("[StoreUpdates] Table not configured yet.");
        return [];
      }
      logger.error("[StoreUpdates] Failed to fetch updates:", updateError);
      return [];
    }

    if (!updates || updates.length === 0) {
      return [];
    }

    // Check which updates the user has already read
    const updateIds = updates.map((u) => u.id);
    const { data: readUpdates } = await supabase
      .from("user_read_updates")
      .select("update_id, read_at")
      .eq("user_id", userId)
      .in("update_id", updateIds);

    const readMap = new Map(
      (readUpdates || []).map((r) => [r.update_id, r.read_at]),
    );

    // Transform and return
    return updates.map((update) => {
      const spot = update.dining_spots as unknown as {
        name: string;
        image_url: string | null;
      };
      const readAt = readMap.get(update.id) || null;

      return {
        id: update.id,
        diningSpotId: update.dining_spot_id,
        diningSpotName: spot?.name || "Unknown Store",
        diningSpotImage: spot?.image_url || null,
        updateType: update.update_type as UpdateType,
        title: update.title,
        description: update.description ?? "",
        metadata: normalizeMetadata(update.metadata),
        createdAt: update.created_at,
        isRead: !!readAt,
        readAt,
      };
    });
  } catch (error) {
    logger.error("[StoreUpdates] Error fetching updates:", error);
    return [];
  }
}

/**
 * Get only unread updates count (for badge display)
 */
export async function getUnreadUpdateCount(userId: string): Promise<number> {
  try {
    const updates = await getUnreadStoreUpdates(userId);
    return updates.filter((u) => !u.isRead).length;
  } catch {
    return 0;
  }
}

/**
 * Mark a store update as read
 */
export async function markUpdateAsRead(
  userId: string,
  updateId: string,
): Promise<boolean> {
  try {
    const { error } = await supabase.from("user_read_updates").upsert(
      {
        user_id: userId,
        update_id: updateId,
        read_at: new Date().toISOString(),
      },
      {
        onConflict: "user_id,update_id",
      },
    );

    if (error) {
      logger.error("[StoreUpdates] Failed to mark as read:", error);
      return false;
    }

    return true;
  } catch (error) {
    logger.error("[StoreUpdates] Error marking as read:", error);
    return false;
  }
}

/**
 * Mark all updates as read for a user
 */
export async function markAllUpdatesAsRead(userId: string): Promise<boolean> {
  try {
    const updates = await getUnreadStoreUpdates(userId);
    const unreadUpdates = updates.filter((u) => !u.isRead);

    if (unreadUpdates.length === 0) return true;

    const inserts = unreadUpdates.map((u) => ({
      user_id: userId,
      update_id: u.id,
      read_at: new Date().toISOString(),
    }));

    const { error } = await supabase.from("user_read_updates").upsert(inserts, {
      onConflict: "user_id,update_id",
    });

    if (error) {
      logger.error("[StoreUpdates] Failed to mark all as read:", error);
      return false;
    }

    return true;
  } catch (error) {
    logger.error("[StoreUpdates] Error marking all as read:", error);
    return false;
  }
}
