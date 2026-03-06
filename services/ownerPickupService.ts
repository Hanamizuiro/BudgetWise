import { isOnline } from "@/services/networkDetector";
import { submitReport } from "@/services/reportService";
import { supabase } from "@/services/supabase";
import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { OWNER_PICKUP_CONFLICT_POLICY } from "./conflictPolicies";
import {
  getNormalizedOwnerOrders,
  upsertNormalizedOwnerOrders,
} from "./entityCache";

export type PickupOrderStatus =
  | "pending"
  | "accepted"
  | "denied"
  | "ready"
  | "completed"
  | "cancelled";

export type OwnerPickupOrderItem = {
  id: string;
  menu_item_id: string | null;
  item_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

export type OwnerPickupOrder = {
  id: string;
  user_id?: string | null;
  customer_name: string | null;
  program?: string | null;
  section?: string | null;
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

export type OwnerPickupMisconductCategory =
  | "pickup_no_show"
  | "pickup_abusive_behavior"
  | "pickup_fraudulent_order"
  | "pickup_other_misconduct";

type PendingOwnerPickupUpdate = {
  id: string;
  dedupeKey: string;
  orderId: string;
  status?: PickupOrderStatus;
  ownerNotes?: string;
  queuedAt: string;
  updatedAt: string;
  nextAttemptAt: string;
  attempts: number;
  lastError?: string;
  conflictPolicy: typeof OWNER_PICKUP_CONFLICT_POLICY;
};

export type PendingOwnerPickupUpdateSnapshot = PendingOwnerPickupUpdate;

const OWNER_PICKUP_CACHE_PREFIX = "@budgetwise_cache_owner_pickup_orders_";
const OWNER_PICKUP_PENDING_UPDATES_KEY =
  "@budgetwise_pending_owner_pickup_updates";
const OWNER_PICKUP_OUTBOX_KEY = "@budgetwise_owner_pickup_outbox_v2";
const OWNER_PICKUP_OUTBOX_MAX_ATTEMPTS = 8;
const OWNER_PICKUP_OUTBOX_BASE_RETRY_MS = 1500;
const OWNER_PICKUP_OUTBOX_MAX_RETRY_MS = 2 * 60 * 1000;

function buildOwnerPickupCacheKey(
  diningSpotId: string,
  status: PickupOrderStatus | "all",
): string {
  return `${OWNER_PICKUP_CACHE_PREFIX}${diningSpotId}:${status}`;
}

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

function isRetryableOwnerPickupError(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    isLikelyNetworkErrorMessage(message) ||
    normalized.includes("sales log write failed") ||
    normalized.includes("failed to insert sales transaction") ||
    normalized.includes("failed to insert transaction items")
  );
}

function isMissingOwnerPickupRpcMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes(
      "could not find the function public.update_pickup_order_owner_action",
    ) ||
    normalized.includes("function public.update_pickup_order_owner_action") ||
    normalized.includes("update_pickup_order_owner_action(") ||
    normalized.includes("schema cache")
  );
}

function isMissingPickupCustomerNameColumnMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("customer_name") &&
    normalized.includes("pickup_orders") &&
    normalized.includes("does not exist")
  );
}

function isRecoverableOwnerPickupSchemaDriftMessage(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes(
      'column "updated_at" of relation "sales_transactions" does not exist',
    ) ||
    normalized.includes(
      "there is no unique or exclusion constraint matching the on conflict specification",
    ) ||
    (normalized.includes("on conflict") &&
      normalized.includes("sales_transactions") &&
      normalized.includes("no unique")) ||
    (normalized.includes("sales_transactions") &&
      normalized.includes("updated_at") &&
      normalized.includes("does not exist"))
  );
}

function shouldFallbackOwnerPickupRpc(message: string): boolean {
  return (
    isMissingOwnerPickupRpcMessage(message) ||
    isRecoverableOwnerPickupSchemaDriftMessage(message)
  );
}

async function performOwnerPickupOrderFallbackUpdate(params: {
  orderId: string;
  status?: PickupOrderStatus;
  ownerNotes?: string;
}): Promise<{ success: boolean; message?: string }> {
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
    return {
      success: false,
      message: fallbackError.message || "Update failed",
    };
  }

  if (params.status === "completed") {
    const salesLogged = await logCompletedPickupOrderSale(params.orderId);
    if (!salesLogged) {
      return {
        success: false,
        message: "Order completed but sales log write failed",
      };
    }
  }

  return { success: true };
}

async function readOwnerPickupCache(
  diningSpotId: string,
  status: PickupOrderStatus | "all",
): Promise<OwnerPickupOrder[] | null> {
  try {
    const cached = await AsyncStorage.getItem(
      buildOwnerPickupCacheKey(diningSpotId, status),
    );
    if (!cached) return null;
    const parsed = JSON.parse(cached) as OwnerPickupOrder[];
    return Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    logger.error("[OwnerPickup] Failed to read owner pickup cache:", error);
    return null;
  }
}

async function writeOwnerPickupCache(
  diningSpotId: string,
  status: PickupOrderStatus | "all",
  orders: OwnerPickupOrder[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      buildOwnerPickupCacheKey(diningSpotId, status),
      JSON.stringify(orders),
    );
  } catch (error) {
    logger.error("[OwnerPickup] Failed to write owner pickup cache:", error);
  }
}

async function readPendingOwnerPickupUpdates(): Promise<
  PendingOwnerPickupUpdate[]
> {
  try {
    const [outboxRaw, legacyRaw] = await Promise.all([
      AsyncStorage.getItem(OWNER_PICKUP_OUTBOX_KEY),
      AsyncStorage.getItem(OWNER_PICKUP_PENDING_UPDATES_KEY),
    ]);

    if (outboxRaw) {
      const parsed = JSON.parse(outboxRaw) as PendingOwnerPickupUpdate[];
      return Array.isArray(parsed) ? parsed : [];
    }

    if (!legacyRaw) {
      return [];
    }

    // One-time migration from legacy queue shape.
    const legacy = JSON.parse(legacyRaw) as {
      orderId: string;
      status?: PickupOrderStatus;
      ownerNotes?: string;
      queuedAt: string;
      attempts: number;
    }[];
    if (!Array.isArray(legacy)) {
      return [];
    }

    const nowIso = new Date().toISOString();
    const migrated: PendingOwnerPickupUpdate[] = legacy.map((item) => ({
      id: `owner-pickup:${item.orderId}`,
      dedupeKey: `owner-pickup:${item.orderId}`,
      orderId: item.orderId,
      status: item.status,
      ownerNotes: item.ownerNotes,
      queuedAt: item.queuedAt || nowIso,
      updatedAt: nowIso,
      nextAttemptAt: nowIso,
      attempts: Number(item.attempts) || 0,
      conflictPolicy: OWNER_PICKUP_CONFLICT_POLICY,
    }));

    await AsyncStorage.setItem(
      OWNER_PICKUP_OUTBOX_KEY,
      JSON.stringify(migrated),
    );
    await AsyncStorage.removeItem(OWNER_PICKUP_PENDING_UPDATES_KEY);
    return migrated;
  } catch (error) {
    logger.error("[OwnerPickup] Failed to read pending pickup updates:", error);
    return [];
  }
}

async function writePendingOwnerPickupUpdates(
  updates: PendingOwnerPickupUpdate[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      OWNER_PICKUP_OUTBOX_KEY,
      JSON.stringify(updates),
    );
  } catch (error) {
    logger.error(
      "[OwnerPickup] Failed to write pending pickup updates:",
      error,
    );
  }
}

async function applyOrderUpdateToCachedOrders(
  orderId: string,
  payload: {
    status?: PickupOrderStatus;
    ownerNotes?: string;
  },
): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const ownerPickupCacheKeys = keys.filter((key) =>
      key.startsWith(OWNER_PICKUP_CACHE_PREFIX),
    );

    if (ownerPickupCacheKeys.length === 0) return;

    const keyValues = await AsyncStorage.multiGet(ownerPickupCacheKeys);
    const updates: [string, string][] = [];

    for (const [key, value] of keyValues) {
      if (!value) continue;
      let parsed: OwnerPickupOrder[];
      try {
        parsed = JSON.parse(value) as OwnerPickupOrder[];
      } catch {
        continue;
      }
      if (!Array.isArray(parsed)) continue;

      let changed = false;
      const nextOrders = parsed.map((order) => {
        if (order.id !== orderId) return order;
        changed = true;
        return {
          ...order,
          status: payload.status ?? order.status,
          owner_notes:
            typeof payload.ownerNotes === "string"
              ? payload.ownerNotes.trim() || null
              : order.owner_notes,
        };
      });

      if (changed) {
        updates.push([key, JSON.stringify(nextOrders)]);
      }
    }

    if (updates.length > 0) {
      await AsyncStorage.multiSet(updates);
    }
  } catch (error) {
    logger.error(
      "[OwnerPickup] Failed to apply cached pickup order update:",
      error,
    );
  }
}

function isTerminalPickupStatus(status: PickupOrderStatus): boolean {
  return (
    status === "completed" || status === "cancelled" || status === "denied"
  );
}

function getRetryDelayMs(attempts: number): number {
  const maxDelay = Math.min(
    OWNER_PICKUP_OUTBOX_BASE_RETRY_MS * Math.pow(2, attempts),
    OWNER_PICKUP_OUTBOX_MAX_RETRY_MS,
  );
  // Full jitter to avoid synchronized retries when many devices reconnect.
  return Math.floor(Math.random() * maxDelay);
}

function getNextAttemptAtIso(attempts: number): string {
  const delayMs = getRetryDelayMs(attempts);
  return new Date(Date.now() + delayMs).toISOString();
}

async function getRemotePickupOrderState(orderId: string): Promise<{
  status: PickupOrderStatus;
  owner_notes: string | null;
} | null> {
  try {
    const { data, error } = await supabase
      .from("pickup_orders")
      .select("status,owner_notes")
      .eq("id", orderId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as { status: PickupOrderStatus; owner_notes: string | null };
  } catch {
    return null;
  }
}

async function performOwnerPickupOrderUpdateRemote(params: {
  orderId: string;
  status?: PickupOrderStatus;
  ownerNotes?: string;
}): Promise<{ success: boolean; message?: string }> {
  try {
    const { data, error } = await supabase.rpc(
      "update_pickup_order_owner_action",
      {
        p_order_id: params.orderId,
        p_owner_notes:
          typeof params.ownerNotes === "string" ? params.ownerNotes : null,
        p_status: params.status ?? null,
      },
    );

    if (error) {
      const message = error.message || "";
      if (!shouldFallbackOwnerPickupRpc(message)) {
        logger.error("[OwnerPickup] Failed to update pickup order:", error);
        return { success: false, message: message || "Update failed" };
      }
      return performOwnerPickupOrderFallbackUpdate(params);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.success) {
      const message = row?.message || "Update failed";
      if (shouldFallbackOwnerPickupRpc(message)) {
        return performOwnerPickupOrderFallbackUpdate(params);
      }
      return { success: false, message };
    }

    if (params.status === "completed") {
      const salesLogged = await logCompletedPickupOrderSale(params.orderId);
      if (!salesLogged) {
        return {
          success: false,
          message: "Order completed but sales log write failed",
        };
      }
    }

    // Trigger push notification delivery so the customer gets an
    // immediate notification about the status change. The DB
    // trigger (pg_net) may silently fail if vault secrets aren't
    // configured, so this client-side call is a reliable fallback.
    if (params.status) {
      void supabase.functions
        .invoke("send-push-notifications", { body: {} })
        .catch((err) =>
          logger.warn("[OwnerPickup] Push dispatch hint failed:", err),
        );
    }

    return { success: true };
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected pickup update error:", error);
    const message =
      error instanceof Error ? error.message : "Unexpected update error";
    return { success: false, message };
  }
}

export async function getOwnerPickupOrders(params: {
  diningSpotId: string;
  status?: PickupOrderStatus | "all";
  limit?: number;
}): Promise<OwnerPickupOrder[]> {
  const statusFilter = params.status ?? "all";
  try {
    const limit = Math.min(Math.max(params.limit ?? 100, 1), 200);
    let query = supabase
      .from("pickup_orders")
      .select(
        "id,user_id,customer_name,dining_spot_id,pickup_date,pickup_time,notes,owner_notes,status,total_amount,items_count,created_at,pickup_order_items(id,menu_item_id,item_name,variant_name,quantity,unit_price,subtotal)",
      )
      .eq("dining_spot_id", params.diningSpotId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (params.status && params.status !== "all") {
      query = query.eq("status", params.status);
    }

    const initialResult = await query;
    let data = initialResult.data as unknown[] | null;
    let error = initialResult.error;
    if (
      error &&
      isMissingPickupCustomerNameColumnMessage(error.message || "")
    ) {
      let fallbackQuery = supabase
        .from("pickup_orders")
        .select(
          "id,user_id,dining_spot_id,pickup_date,pickup_time,notes,owner_notes,status,total_amount,items_count,created_at,pickup_order_items(id,menu_item_id,item_name,variant_name,quantity,unit_price,subtotal)",
        )
        .eq("dining_spot_id", params.diningSpotId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (params.status && params.status !== "all") {
        fallbackQuery = fallbackQuery.eq("status", params.status);
      }

      const fallbackResult = await fallbackQuery;
      data = fallbackResult.data as unknown[] | null;
      error = fallbackResult.error;
    }

    if (error) {
      logger.error("[OwnerPickup] Failed to load pickup orders:", error);
      const cached = await readOwnerPickupCache(
        params.diningSpotId,
        statusFilter,
      );
      if (cached && cached.length > 0) {
        return cached;
      }
      const normalized = getNormalizedOwnerOrders<OwnerPickupOrder>(
        params.diningSpotId,
      );
      if (statusFilter === "all") {
        return normalized;
      }
      return normalized.filter((order) => order.status === statusFilter);
    }

    const orders = ((data as Partial<OwnerPickupOrder>[]) ?? []).map(
      (order) => ({
        ...order,
        user_id: order.user_id ?? null,
        customer_name: order.customer_name ?? null,
        program: order.program ?? null,
        section: order.section ?? null,
        pickup_order_items: order.pickup_order_items ?? [],
      }),
    ) as OwnerPickupOrder[];

    const userIds = Array.from(
      new Set(
        orders
          .map((order) => order.user_id)
          .filter((userId): userId is string => !!userId),
      ),
    );

    if (userIds.length > 0) {
      const { data: profiles, error: profilesError } = await supabase
        .from("users_profiles")
        .select("id,program,section")
        .in("id", userIds);

      if (profilesError) {
        logger.warn(
          "[OwnerPickup] Failed to load customer academic info:",
          profilesError,
        );
      } else {
        const profileMap = new Map(
          (
            (profiles as
              | {
                  id: string;
                  program?: string | null;
                  section?: string | null;
                }[]
              | null) ?? []
          ).map((profile) => [profile.id, profile]),
        );

        orders.forEach((order) => {
          const profile = order.user_id ? profileMap.get(order.user_id) : null;
          if (!profile) {
            return;
          }
          order.program = profile.program ?? null;
          order.section = profile.section ?? null;
        });
      }
    }

    await writeOwnerPickupCache(params.diningSpotId, statusFilter, orders);
    upsertNormalizedOwnerOrders(params.diningSpotId, orders);
    return orders;
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected load pickup orders error:", error);
    const cached = await readOwnerPickupCache(
      params.diningSpotId,
      statusFilter,
    );
    if (cached && cached.length > 0) {
      return cached;
    }
    const normalized = getNormalizedOwnerOrders<OwnerPickupOrder>(
      params.diningSpotId,
    );
    if (statusFilter === "all") {
      return normalized;
    }
    return normalized.filter((order) => order.status === statusFilter);
  }
}

export async function updateOwnerPickupOrder(params: {
  orderId: string;
  status?: PickupOrderStatus;
  ownerNotes?: string;
}): Promise<{ success: boolean; message?: string }> {
  if (!params.status && typeof params.ownerNotes !== "string") {
    return { success: true };
  }

  if (!isOnline()) {
    await enqueuePendingOwnerPickupUpdate(params);
    await applyOrderUpdateToCachedOrders(params.orderId, params);
    return {
      success: true,
      message: "Saved offline. Syncing when connection is restored.",
    };
  }

  const result = await performOwnerPickupOrderUpdateRemote(params);
  if (result.success) {
    await applyOrderUpdateToCachedOrders(params.orderId, params);
    return { success: true };
  }

  const message = result.message || "";
  if (isLikelyNetworkErrorMessage(message)) {
    await enqueuePendingOwnerPickupUpdate(params);
    await applyOrderUpdateToCachedOrders(params.orderId, params);
    return {
      success: true,
      message: "Saved offline. Syncing when connection is restored.",
    };
  }

  return result;
}

export async function submitOwnerPickupMisconductReport(params: {
  order: Pick<
    OwnerPickupOrder,
    | "id"
    | "user_id"
    | "customer_name"
    | "dining_spot_id"
    | "pickup_date"
    | "pickup_time"
    | "status"
    | "total_amount"
    | "items_count"
  >;
  restaurantName?: string | null;
  category: OwnerPickupMisconductCategory;
  description?: string;
}): Promise<{ success: boolean; message?: string }> {
  try {
    if (!params.order.user_id) {
      return {
        success: false,
        message: "This order has no linked customer account to report.",
      };
    }

    const description = params.description?.trim();
    const result = await submitReport(
      "user",
      params.order.user_id,
      params.category,
      description,
      {
        metadata: {
          source: "pickup_owner_report",
          pickupOrderId: params.order.id,
          pickupOrderStatus: params.order.status,
          diningSpotId: params.order.dining_spot_id,
          restaurantName: params.restaurantName?.trim() || null,
          customerName: params.order.customer_name?.trim() || null,
          pickupDate: params.order.pickup_date,
          pickupTime: params.order.pickup_time,
          totalAmount: Number(params.order.total_amount) || 0,
          itemsCount: Number(params.order.items_count) || 0,
        },
      },
    );

    if (!result.success) {
      return {
        success: false,
        message: result.error || "Could not submit misconduct report.",
      };
    }

    return {
      success: true,
      message: "Report submitted for admin review.",
    };
  } catch (error) {
    logger.error("[OwnerPickup] Failed to submit misconduct report:", error);
    return {
      success: false,
      message: "Unexpected misconduct report error.",
    };
  }
}

export async function hasOwnerPickupMisconductReport(
  orderId: string,
): Promise<boolean> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return false;

    const { data, error } = await supabase
      .from("reports")
      .select("id,metadata")
      .eq("reporter_id", user.id)
      .eq("target_type", "user")
      .eq("status", "pending");

    if (error || !Array.isArray(data)) {
      return false;
    }

    return data.some((report) => {
      const metadata = report.metadata as Record<string, unknown> | null;
      return (
        metadata?.source === "pickup_owner_report" &&
        metadata?.pickupOrderId === orderId
      );
    });
  } catch (error) {
    logger.warn(
      "[OwnerPickup] Failed to check misconduct report state:",
      error,
    );
    return false;
  }
}

async function logCompletedPickupOrderSale(orderId: string): Promise<boolean> {
  try {
    const { data: order, error: orderError } = await supabase
      .from("pickup_orders")
      .select(
        "id,dining_spot_id,total_amount,items_count,notes,pickup_order_items(menu_item_id,item_name,variant_name,quantity,unit_price,subtotal)",
      )
      .eq("id", orderId)
      .single();

    if (orderError || !order) {
      logger.error(
        "[OwnerPickup] Failed to load pickup order for sales log:",
        orderError,
      );
      return false;
    }

    const localId = `pickup-order-${orderId}`;
    const saleNotes = order.notes?.trim()
      ? `Pickup order #${orderId.slice(0, 8)} - ${order.notes.trim()}`
      : `Pickup order #${orderId.slice(0, 8)}`;

    const { data: insertedSale, error: saleInsertError } = await supabase
      .from("sales_transactions")
      .insert({
        dining_spot_id: order.dining_spot_id,
        total_amount: Number(order.total_amount) || 0,
        items_count: Number(order.items_count) || 0,
        notes: saleNotes,
        local_id: localId,
        sold_at: new Date().toISOString(),
        synced_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    let transactionId = insertedSale?.id as string | undefined;

    if (saleInsertError) {
      if (saleInsertError.code !== "23505") {
        logger.error(
          "[OwnerPickup] Failed to insert sales transaction:",
          saleInsertError,
        );
        return false;
      }

      const { data: existingSale, error: existingSaleError } = await supabase
        .from("sales_transactions")
        .select("id")
        .eq("local_id", localId)
        .maybeSingle();

      if (existingSaleError || !existingSale?.id) {
        logger.error(
          "[OwnerPickup] Failed to resolve existing sales transaction:",
          existingSaleError,
        );
        return false;
      }

      transactionId = existingSale.id;
    }

    if (!transactionId) {
      return false;
    }

    const { count: existingItemsCount, error: existingItemsError } =
      await supabase
        .from("transaction_items")
        .select("id", { count: "exact", head: true })
        .eq("transaction_id", transactionId);

    if (existingItemsError) {
      logger.error(
        "[OwnerPickup] Failed to check existing transaction items:",
        existingItemsError,
      );
      return false;
    }

    if ((existingItemsCount ?? 0) > 0) {
      return true;
    }

    const orderItems = (order.pickup_order_items ?? []) as {
      menu_item_id: string | null;
      item_name: string;
      variant_name: string | null;
      quantity: number;
      unit_price: number;
      subtotal: number;
    }[];

    if (orderItems.length === 0) {
      return true;
    }

    const itemsToInsert = orderItems.map((item) => ({
      transaction_id: transactionId,
      menu_item_id: item.menu_item_id,
      menu_item_name: item.variant_name
        ? `${item.item_name} (${item.variant_name})`
        : item.item_name,
      quantity: Number(item.quantity) || 0,
      unit_price: Number(item.unit_price) || 0,
      subtotal: Number(item.subtotal) || 0,
    }));

    const { error: itemsInsertError } = await supabase
      .from("transaction_items")
      .insert(itemsToInsert);

    if (itemsInsertError) {
      logger.error(
        "[OwnerPickup] Failed to insert transaction items:",
        itemsInsertError,
      );
      return false;
    }

    return true;
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected pickup sales log error:", error);
    return false;
  }
}

async function enqueuePendingOwnerPickupUpdate(params: {
  orderId: string;
  status?: PickupOrderStatus;
  ownerNotes?: string;
}): Promise<void> {
  const pending = await readPendingOwnerPickupUpdates();
  const dedupeKey = `owner-pickup:${params.orderId}`;
  const existingIndex = pending.findIndex(
    (item) => item.dedupeKey === dedupeKey,
  );
  const nowIso = new Date().toISOString();

  if (existingIndex >= 0) {
    const existing = pending[existingIndex];
    pending[existingIndex] = {
      ...existing,
      dedupeKey,
      status: params.status ?? existing.status,
      ownerNotes:
        typeof params.ownerNotes === "string"
          ? params.ownerNotes
          : existing.ownerNotes,
      updatedAt: nowIso,
      nextAttemptAt: nowIso,
      attempts: 0,
      lastError: undefined,
    };
  } else {
    pending.push({
      id: dedupeKey,
      dedupeKey,
      orderId: params.orderId,
      status: params.status,
      ownerNotes:
        typeof params.ownerNotes === "string" ? params.ownerNotes : undefined,
      queuedAt: nowIso,
      updatedAt: nowIso,
      nextAttemptAt: nowIso,
      attempts: 0,
      conflictPolicy: OWNER_PICKUP_CONFLICT_POLICY,
    });
  }

  await writePendingOwnerPickupUpdates(pending);
}

export async function getPendingOwnerPickupUpdatesCount(): Promise<number> {
  const pending = await readPendingOwnerPickupUpdates();
  return pending.length;
}

export async function getPendingOwnerPickupUpdates(): Promise<
  PendingOwnerPickupUpdate[]
> {
  return readPendingOwnerPickupUpdates();
}

export async function clearPendingOwnerPickupUpdates(): Promise<void> {
  await writePendingOwnerPickupUpdates([]);
}

export async function syncPendingOwnerPickupUpdates(): Promise<{
  synced: number;
  failed: number;
  remaining: number;
  conflicts: number;
}> {
  const pending = await readPendingOwnerPickupUpdates();
  if (pending.length === 0) {
    return { synced: 0, failed: 0, remaining: 0, conflicts: 0 };
  }

  if (!isOnline()) {
    return { synced: 0, failed: 0, remaining: pending.length, conflicts: 0 };
  }

  const nextPending: PendingOwnerPickupUpdate[] = [];
  let synced = 0;
  let failed = 0;
  let conflicts = 0;
  const now = Date.now();

  for (const item of pending) {
    const dueAt = Date.parse(item.nextAttemptAt);
    if (!Number.isNaN(dueAt) && dueAt > now) {
      nextPending.push(item);
      continue;
    }

    const remoteOrder = await getRemotePickupOrderState(item.orderId);
    const hasTerminalConflict =
      item.conflictPolicy === OWNER_PICKUP_CONFLICT_POLICY &&
      !!item.status &&
      !!remoteOrder &&
      isTerminalPickupStatus(remoteOrder.status) &&
      remoteOrder.status !== item.status;

    if (hasTerminalConflict) {
      logger.warn("[OwnerPickup] Outbox conflict dropped by policy:", {
        orderId: item.orderId,
        queuedStatus: item.status,
        remoteStatus: remoteOrder?.status,
      });
      conflicts += 1;
      continue;
    }

    const result = await performOwnerPickupOrderUpdateRemote({
      orderId: item.orderId,
      status: item.status,
      ownerNotes: item.ownerNotes,
    });

    if (result.success) {
      await applyOrderUpdateToCachedOrders(item.orderId, {
        status: item.status,
        ownerNotes: item.ownerNotes,
      });
      synced += 1;
      continue;
    }

    const attempts = item.attempts + 1;
    const message = result.message || "Sync failed";
    const retryable = isRetryableOwnerPickupError(message);

    if (!retryable || attempts >= OWNER_PICKUP_OUTBOX_MAX_ATTEMPTS) {
      failed += 1;
      logger.error("[OwnerPickup] Outbox item exhausted/dropped:", {
        orderId: item.orderId,
        attempts,
        message,
      });
      continue;
    }

    failed += 1;
    nextPending.push({
      ...item,
      attempts,
      updatedAt: new Date().toISOString(),
      nextAttemptAt: getNextAttemptAtIso(attempts),
      lastError: message,
    });
  }

  await writePendingOwnerPickupUpdates(nextPending);
  return { synced, failed, remaining: nextPending.length, conflicts };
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
      const cachedPending = await readOwnerPickupCache(diningSpotId, "pending");
      return cachedPending?.length ?? 0;
    }

    return count ?? 0;
  } catch (error) {
    logger.error("[OwnerPickup] Unexpected pending pickup count error:", error);
    const cachedPending = await readOwnerPickupCache(diningSpotId, "pending");
    return cachedPending?.length ?? 0;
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
      const cachedCounts = await Promise.all(
        diningSpotIds.map(async (spotId) => {
          const cachedPending = await readOwnerPickupCache(spotId, "pending");
          return cachedPending?.length ?? 0;
        }),
      );
      return cachedCounts.reduce((sum, count) => sum + count, 0);
    }

    return count ?? 0;
  } catch (error) {
    logger.error(
      "[OwnerPickup] Unexpected pending pickup count for spots error:",
      error,
    );
    const cachedCounts = await Promise.all(
      diningSpotIds.map(async (spotId) => {
        const cachedPending = await readOwnerPickupCache(spotId, "pending");
        return cachedPending?.length ?? 0;
      }),
    );
    return cachedCounts.reduce((sum, count) => sum + count, 0);
  }
}
