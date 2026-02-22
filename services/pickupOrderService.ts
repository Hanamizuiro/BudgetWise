import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getNormalizedMyOrders,
  upsertNormalizedMyOrders,
} from "./entityCache";
import { isOnline } from "./networkDetector";
import { syncQueue } from "./offlineCache";
import { trackPersonalizationEvent } from "./personalizationEventsService";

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

const MY_PICKUP_ORDERS_CACHE_PREFIX = "@budgetwise_cache_my_pickup_orders_";
const DEFAULT_MY_ORDERS_CACHE_KEY = "me";

async function resolveMyOrdersCacheKey(): Promise<string> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? DEFAULT_MY_ORDERS_CACHE_KEY;
  } catch {
    return DEFAULT_MY_ORDERS_CACHE_KEY;
  }
}

async function resolveCurrentUserId(): Promise<string | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

function buildMyPickupOrdersCacheKey(
  cacheKey: string,
  status?: PickupOrderStatus | "all",
): string {
  return `${MY_PICKUP_ORDERS_CACHE_PREFIX}${cacheKey}_${status ?? "all"}`;
}

async function readMyPickupOrdersCache(
  cacheKey: string,
  status?: PickupOrderStatus | "all",
): Promise<MyPickupOrder[] | null> {
  try {
    const raw = await AsyncStorage.getItem(
      buildMyPickupOrdersCacheKey(cacheKey, status),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MyPickupOrder[];
    return Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    logger.error("[PickupOrder] Failed reading pickup orders cache:", error);
    return null;
  }
}

async function writeMyPickupOrdersCache(
  cacheKey: string,
  status: PickupOrderStatus | "all" | undefined,
  data: MyPickupOrder[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      buildMyPickupOrdersCacheKey(cacheKey, status),
      JSON.stringify(data),
    );
  } catch (error) {
    logger.error("[PickupOrder] Failed writing pickup orders cache:", error);
  }
}

type CreatePickupOrderRow = {
  success: boolean | null;
  message: string | null;
  pickup_order_id: string | null;
};

function isLikelyNetworkErrorMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("network request failed") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("timeout") ||
    normalized.includes("timed out") ||
    normalized.includes("connection") ||
    normalized.includes("offline")
  );
}

function buildPickupOrderDedupeKey(params: {
  diningSpotId: string;
  pickupDate: string;
  pickupTime: string;
  notes?: string;
  items: PickupOrderItemInput[];
}): string {
  const itemKey = [...params.items]
    .map((item) => ({
      itemId: item.itemId,
      variantId: item.variantId || "",
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    }))
    .sort((a, b) =>
      `${a.itemId}:${a.variantId}`.localeCompare(`${b.itemId}:${b.variantId}`),
    )
    .map((item) => `${item.itemId}:${item.variantId}:${item.quantity}:${item.unitPrice}`)
    .join("|");

  return [
    "pickup-create",
    params.diningSpotId,
    params.pickupDate.trim(),
    params.pickupTime.trim(),
    (params.notes || "").trim().toLowerCase(),
    itemKey,
  ].join(":");
}

async function enqueuePickupOrderCreate(params: {
  diningSpotId: string;
  pickupDate: string;
  pickupTime: string;
  notes?: string;
  items: PickupOrderItemInput[];
}): Promise<{ success: boolean; message: string }> {
  const normalizedParams = {
    ...params,
    pickupDate: params.pickupDate.trim(),
    pickupTime: params.pickupTime.trim(),
    notes: params.notes?.trim() || undefined,
  };

  await syncQueue.enqueue("CREATE_PICKUP_ORDER", normalizedParams, {
    priority: 3,
    maxRetries: 6,
    dedupeKey: buildPickupOrderDedupeKey(normalizedParams),
    conflictPolicy: "client-wins",
  });

  const userId = await resolveCurrentUserId();
  if (userId) {
    void trackPersonalizationEvent({
      userId,
      eventType: "order",
      entityType: "dining_spot",
      entityId: normalizedParams.diningSpotId,
      eventKey: `pickup-order-queued:${userId}:${buildPickupOrderDedupeKey(normalizedParams)}`,
      metadata: {
        source: "pickup_orders",
        queuedOffline: true,
        itemCount: normalizedParams.items.reduce(
          (total, item) => total + item.quantity,
          0,
        ),
      },
    });
  }

  return {
    success: true,
    message: "Saved offline. Your order will submit when connection is restored.",
  };
}

export async function createPickupOrder(params: {
  diningSpotId: string;
  pickupDate: string;
  pickupTime: string;
  notes?: string;
  items: PickupOrderItemInput[];
}, options: { fromSync?: boolean } = {}): Promise<{ success: boolean; message: string; orderId?: string }> {
  if (!options.fromSync && !isOnline()) {
    return enqueuePickupOrderCreate(params);
  }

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
      if (!options.fromSync && isLikelyNetworkErrorMessage(error.message || "")) {
        return enqueuePickupOrderCreate(params);
      }
      return {
        success: false,
        message: error.message || "Failed to create pickup order",
      };
    }

    const row = (data?.[0] ?? null) as CreatePickupOrderRow | null;
    if (!row) {
      return { success: false, message: "No response from pickup order RPC" };
    }

    if (row.success) {
      const userId = await resolveCurrentUserId();
      if (userId) {
        void trackPersonalizationEvent({
          userId,
          eventType: "order",
          entityType: "dining_spot",
          entityId: params.diningSpotId,
          eventKey: `pickup-order:${userId}:${row.pickup_order_id || buildPickupOrderDedupeKey(params)}`,
          metadata: {
            source: "pickup_orders",
            orderId: row.pickup_order_id,
            itemCount: params.items.reduce(
              (total, item) => total + item.quantity,
              0,
            ),
            fromSync: !!options.fromSync,
          },
        });
      }
    }

    return {
      success: !!row.success,
      message: row.message || "Pickup order processed",
      orderId: row.pickup_order_id ?? undefined,
    };
  } catch (error) {
    logger.error("[PickupOrder] Unexpected create pickup order error:", error);
    const message =
      error instanceof Error ? error.message : "Unexpected pickup order error";
    if (!options.fromSync && isLikelyNetworkErrorMessage(message)) {
      return enqueuePickupOrderCreate(params);
    }
    return { success: false, message: "Unexpected pickup order error" };
  }
}

export async function getMyPickupOrders(
  status?: PickupOrderStatus | "all",
  limit: number = 100,
): Promise<MyPickupOrder[]> {
  const cacheKey = await resolveMyOrdersCacheKey();
  const userId = await resolveCurrentUserId();
  if (!userId) {
    return [];
  }
  try {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    let query = supabase
      .from("pickup_orders")
      .select(
        "id,dining_spot_id,pickup_date,pickup_time,notes,owner_notes,status,total_amount,items_count,created_at,pickup_order_items(id,item_name,variant_name,quantity,unit_price,subtotal)",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(safeLimit);

    if (status && status !== "all") {
      query = query.eq("status", status);
    }

    const { data, error } = await query;

    if (error) {
      logger.error("[PickupOrder] Failed to load my pickup orders:", error);
      const cached = await readMyPickupOrdersCache(cacheKey, status);
      return cached ?? [];
    }

    const orders = (data as MyPickupOrder[]) ?? [];
    await writeMyPickupOrdersCache(cacheKey, status, orders);
    upsertNormalizedMyOrders(cacheKey, orders);
    return orders;
  } catch (error) {
    logger.error("[PickupOrder] Unexpected my pickup orders error:", error);
    const cached = await readMyPickupOrdersCache(cacheKey, status);
    if (cached && cached.length > 0) {
      return cached;
    }
    return getNormalizedMyOrders<MyPickupOrder>(cacheKey);
  }
}

export async function getMyActivePickupOrdersCount(): Promise<number> {
  try {
    const userId = await resolveCurrentUserId();
    if (!userId) {
      return 0;
    }

    const { count, error } = await supabase
      .from("pickup_orders")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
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
