import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";

export type PickupOrderStatus =
  | "pending"
  | "accepted"
  | "denied"
  | "ready"
  | "completed"
  | "cancelled";

export type OwnerPickupOrderItem = {
  id: string;
  item_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

export type OwnerPickupOrder = {
  id: string;
  dining_spot_id: string;
  pickup_date: string;
  pickup_time: string;
  notes: string | null;
  owner_notes: string | null;
  status: PickupOrderStatus;
  total_amount: number;
  items_count: number;
  created_at: string;
  pickup_order_items: OwnerPickupOrderItem[];
};

export async function getOwnerPickupOrders(params: {
  diningSpotId: string;
  status?: PickupOrderStatus | "all";
  limit?: number;
}): Promise<OwnerPickupOrder[]> {
  try {
    const limit = Math.min(Math.max(params.limit ?? 100, 1), 200);
    let query = supabase
      .from("pickup_orders")
      .select(
        "id,dining_spot_id,pickup_date,pickup_time,notes,owner_notes,status,total_amount,items_count,created_at,pickup_order_items(id,item_name,variant_name,quantity,unit_price,subtotal)",
      )
      .eq("dining_spot_id", params.diningSpotId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (params.status && params.status !== "all") {
      query = query.eq("status", params.status);
    }

    const { data, error } = await query;
    if (error) {
      logger.error("[OwnerPickup] Failed to load pickup orders:", error);
      return [];
    }

    return (data as OwnerPickupOrder[]) ?? [];
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected load pickup orders error:", error);
    return [];
  }
}

export async function updateOwnerPickupOrder(params: {
  orderId: string;
  status?: PickupOrderStatus;
  ownerNotes?: string;
}): Promise<{ success: boolean; message?: string }> {
  try {
    if (!params.status && typeof params.ownerNotes !== "string") {
      return { success: true };
    }

    const { data, error } = await supabase.rpc("update_pickup_order_owner_action", {
      p_order_id: params.orderId,
      p_status: params.status ?? null,
      p_owner_notes:
        typeof params.ownerNotes === "string" ? params.ownerNotes : null,
    });

    if (error) {
      const message = error.message || "";
      const isMissingRpc =
        message.includes("Could not find the function public.update_pickup_order_owner_action") ||
        message.includes("function public.update_pickup_order_owner_action") ||
        message.includes("schema cache");

      if (!isMissingRpc) {
        logger.error("[OwnerPickup] Failed to update pickup order:", error);
        return { success: false, message: message || "Update failed" };
      }

      // Fallback for environments where RPC is not yet migrated: direct row update.
      const nextValues: {
        status?: PickupOrderStatus;
        owner_notes?: string | null;
      } = {};

      if (params.status) {
        nextValues.status = params.status;
      }
      if (typeof params.ownerNotes === "string") {
        nextValues.owner_notes = params.ownerNotes.trim() || null;
      }

      const { error: fallbackError } = await supabase
        .from("pickup_orders")
        .update(nextValues)
        .eq("id", params.orderId);

      if (fallbackError) {
        logger.error("[OwnerPickup] Fallback update failed:", fallbackError);
        return { success: false, message: fallbackError.message || "Update failed" };
      }

      return { success: true };
    }

    const row = data?.[0];
    if (!row?.success) {
      return { success: false, message: row?.message || "Update failed" };
    }

    return { success: true };
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected pickup update error:", error);
    return { success: false, message: "Unexpected update error" };
  }
}

export async function getOwnerPendingPickupOrdersCount(
  diningSpotId: string,
): Promise<number> {
  try {
    const { count, error } = await supabase
      .from("pickup_orders")
      .select("id", { count: "exact", head: true })
      .eq("dining_spot_id", diningSpotId)
      .eq("status", "pending");

    if (error) {
      logger.error("[OwnerPickup] Failed to load pending pickup count:", error);
      return 0;
    }

    return count ?? 0;
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected pending pickup count error:", error);
    return 0;
  }
}

export async function getPendingPickupOrdersCountForDiningSpots(
  diningSpotIds: string[],
): Promise<number> {
  if (!diningSpotIds.length) return 0;

  try {
    const { count, error } = await supabase
      .from("pickup_orders")
      .select("id", { count: "exact", head: true })
      .in("dining_spot_id", diningSpotIds)
      .eq("status", "pending");

    if (error) {
      logger.error(
        "[OwnerPickup] Failed to load pending pickup count for spots:",
        error,
      );
      return 0;
    }

    return count ?? 0;
  } catch (error) {
    logger.error(
      "[OwnerPickup] Unexpected pending pickup count for spots error:",
      error,
    );
    return 0;
  }
}
