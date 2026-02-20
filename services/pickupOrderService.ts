import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";

export type PickupOrderItemInput = {
  itemId: string;
  variantId?: string;
  itemName: string;
  variantName?: string;
  quantity: number;
  unitPrice: number;
};

export type PickupOrderStatus =
  | "pending"
  | "accepted"
  | "denied"
  | "ready"
  | "completed"
  | "cancelled";

export type MyPickupOrderItem = {
  id: string;
  item_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

export type MyPickupOrder = {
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
  pickup_order_items: MyPickupOrderItem[];
};

type CreatePickupOrderRow = {
  success: boolean | null;
  message: string | null;
  pickup_order_id: string | null;
};

export async function createPickupOrder(params: {
  diningSpotId: string;
  pickupDate: string;
  pickupTime: string;
  notes?: string;
  items: PickupOrderItemInput[];
}): Promise<{ success: boolean; message: string; orderId?: string }> {
  try {
    const { data, error } = await supabase.rpc("create_pickup_order", {
      p_dining_spot_id: params.diningSpotId,
      p_pickup_date: params.pickupDate,
      p_pickup_time: params.pickupTime,
      p_notes: params.notes?.trim() || null,
      p_items: params.items,
    });

    if (error) {
      logger.error("[PickupOrder] create_pickup_order RPC failed:", error);
      return {
        success: false,
        message: error.message || "Failed to create pickup order",
      };
    }

    const row = (data?.[0] ?? null) as CreatePickupOrderRow | null;
    if (!row) {
      return { success: false, message: "No response from pickup order RPC" };
    }

    return {
      success: !!row.success,
      message: row.message || "Pickup order processed",
      orderId: row.pickup_order_id ?? undefined,
    };
  } catch (error) {
    logger.error("[PickupOrder] Unexpected create pickup order error:", error);
    return { success: false, message: "Unexpected pickup order error" };
  }
}

export async function getMyPickupOrders(
  status?: PickupOrderStatus | "all",
  limit: number = 100,
): Promise<MyPickupOrder[]> {
  try {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    let query = supabase
      .from("pickup_orders")
      .select(
        "id,dining_spot_id,pickup_date,pickup_time,notes,owner_notes,status,total_amount,items_count,created_at,pickup_order_items(id,item_name,variant_name,quantity,unit_price,subtotal)",
      )
      .order("created_at", { ascending: false })
      .limit(safeLimit);

    if (status && status !== "all") {
      query = query.eq("status", status);
    }

    const { data, error } = await query;

    if (error) {
      logger.error("[PickupOrder] Failed to load my pickup orders:", error);
      return [];
    }

    return (data as MyPickupOrder[]) ?? [];
  } catch (error) {
    logger.error("[PickupOrder] Unexpected my pickup orders error:", error);
    return [];
  }
}

export async function getMyActivePickupOrdersCount(): Promise<number> {
  try {
    const { count, error } = await supabase
      .from("pickup_orders")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "accepted", "ready"]);

    if (error) {
      logger.error("[PickupOrder] Failed to load active pickup count:", error);
      return 0;
    }

    return count ?? 0;
  } catch (error) {
    logger.error("[PickupOrder] Unexpected active pickup count error:", error);
    return 0;
  }
}
