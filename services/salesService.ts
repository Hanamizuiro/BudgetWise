/**
 * Sales Service
 * Handles sales logging, summaries, and offline sync for restaurant owners
 */

import { logger } from "@/utils/logger";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { isOnline } from "./networkDetector";
import { supabase } from "./supabase";

const toNumber = (value: string | number | null | undefined): number => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

// Types
export interface SaleItem {
  menuItemId: string | null;
  menuItemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Sale {
  id?: string;
  localId: string; // Client-generated for offline support
  diningSpotId: string;
  totalAmount: number;
  itemsCount: number;
  items: SaleItem[];
  notes?: string;
  soldAt: string; // ISO timestamp
  synced: boolean;
}

export interface DailySummary {
  date: string;
  totalTransactions: number;
  totalRevenue: number;
  totalItemsSold: number;
  averageOrderValue: number;
}

export interface HourlySales {
  hour: number;
  transactionCount: number;
  revenue: number;
}

export interface TopSellerItem {
  menuItemId: string | null;
  menuItemName: string;
  totalQuantity: number;
  totalRevenue: number;
}

export interface SalesReport {
  date: string;
  diningSpotName: string;
  summary: DailySummary;
  hourlyBreakdown: HourlySales[];
  topSellers: TopSellerItem[];
  transactions: Sale[];
}

// Storage keys
const OFFLINE_SALES_KEY = "@offline_sales";
const SALES_CACHE_PREFIX = "@sales_cache_";

// Generate unique local ID for offline transactions
export const generateLocalId = (): string => {
  return `local_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
};

/**
 * Get pending offline sales that need to be synced
 */
export const getOfflineSales = async (
  diningSpotId: string,
): Promise<Sale[]> => {
  try {
    const key = `${OFFLINE_SALES_KEY}_${diningSpotId}`;
    const data = await AsyncStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    logger.error("[Sales] Error getting offline sales:", error);
    return [];
  }
};

/**
 * Save a sale to offline storage
 */
export const saveOfflineSale = async (sale: Sale): Promise<void> => {
  try {
    const key = `${OFFLINE_SALES_KEY}_${sale.diningSpotId}`;
    const existing = await getOfflineSales(sale.diningSpotId);
    existing.push(sale);
    await AsyncStorage.setItem(key, JSON.stringify(existing));
    logger.log("[Sales] Saved sale offline:", sale.localId);
  } catch (error) {
    logger.error("[Sales] Error saving offline sale:", error);
    throw error;
  }
};

/**
 * Remove a synced sale from offline storage
 */
export const removeOfflineSale = async (
  diningSpotId: string,
  localId: string,
): Promise<void> => {
  try {
    const key = `${OFFLINE_SALES_KEY}_${diningSpotId}`;
    const existing = await getOfflineSales(diningSpotId);
    const filtered = existing.filter((s) => s.localId !== localId);
    await AsyncStorage.setItem(key, JSON.stringify(filtered));
  } catch (error) {
    logger.error("[Sales] Error removing offline sale:", error);
  }
};

/**
 * Log a new sale (offline-first)
 */
export const logSale = async (
  sale: Omit<Sale, "localId" | "synced">,
): Promise<{ success: boolean; sale?: Sale; error?: string }> => {
  const localId = generateLocalId();
  const newSale: Sale = {
    ...sale,
    localId,
    synced: false,
  };

  // Always save locally first
  await saveOfflineSale(newSale);

  // Try to sync if online
  if (isOnline()) {
    try {
      const result = await syncSaleToServer(newSale);
      if (result.success) {
        await removeOfflineSale(sale.diningSpotId, localId);
        newSale.synced = true;
        newSale.id = result.id;
      }
    } catch (error) {
      logger.warn(
        "[Sales] Failed to sync immediately, will retry later:",
        error,
      );
    }
  }

  return { success: true, sale: newSale };
};

/**
 * Sync a single sale to the server
 */
const syncSaleToServer = async (
  sale: Sale,
): Promise<{ success: boolean; id?: string; error?: string }> => {
  try {
    // Insert transaction
    const { data: transactionData, error: transactionError } = await supabase
      .from("sales_transactions")
      .insert({
        dining_spot_id: sale.diningSpotId,
        total_amount: sale.totalAmount,
        items_count: sale.itemsCount,
        notes: sale.notes,
        local_id: sale.localId,
        sold_at: sale.soldAt,
        synced_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (transactionError) {
      // Check if already synced (duplicate local_id)
      if (transactionError.code === "23505") {
        logger.log("[Sales] Sale already synced:", sale.localId);
        return { success: true };
      }
      throw transactionError;
    }

    // Insert transaction items
    if (sale.items.length > 0) {
      const itemsToInsert = sale.items.map((item) => ({
        transaction_id: transactionData.id,
        menu_item_id: item.menuItemId,
        menu_item_name: item.menuItemName,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        subtotal: item.subtotal,
      }));

      const { error: itemsError } = await supabase
        .from("transaction_items")
        .insert(itemsToInsert);

      if (itemsError) {
        logger.error("[Sales] Error inserting items:", itemsError);
        // Transaction was created, items failed - log but don't fail
      }
    }

    logger.log("[Sales] Synced sale to server:", transactionData.id);
    return { success: true, id: transactionData.id };
  } catch (error) {
    logger.error("[Sales] Error syncing sale:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};

/**
 * Sync all pending offline sales
 */
export const syncOfflineSales = async (
  diningSpotId: string,
): Promise<{ synced: number; failed: number }> => {
  if (!isOnline()) {
    return { synced: 0, failed: 0 };
  }

  const pendingSales = await getOfflineSales(diningSpotId);
  let synced = 0;
  let failed = 0;

  for (const sale of pendingSales) {
    if (!sale.synced) {
      const result = await syncSaleToServer(sale);
      if (result.success) {
        await removeOfflineSale(diningSpotId, sale.localId);
        synced++;
      } else {
        failed++;
      }
    }
  }

  logger.log(`[Sales] Sync complete: ${synced} synced, ${failed} failed`);
  return { synced, failed };
};

/**
 * Get today's sales summary
 */
export const getTodaySummary = async (
  diningSpotId: string,
): Promise<DailySummary | null> => {
  const today = new Date().toISOString().split("T")[0];
  return getDailySummary(diningSpotId, today);
};

/**
 * Get daily summary for a specific date
 */
export const getDailySummary = async (
  diningSpotId: string,
  date: string,
): Promise<DailySummary | null> => {
  try {
    // Get from server if online
    if (isOnline()) {
      const { data, error } = await supabase
        .from("daily_sales_summary")
        .select("*")
        .eq("dining_spot_id", diningSpotId)
        .eq("sale_date", date)
        .maybeSingle();

      if (!error && data) {
        const summary: DailySummary = {
          date: data.sale_date ?? date,
          totalTransactions: data.total_transactions ?? 0,
          totalRevenue: toNumber(data.total_revenue),
          totalItemsSold: data.total_items_sold ?? 0,
          averageOrderValue: toNumber(data.average_order_value),
        };

        // Cache for offline
        await cacheDailySummary(diningSpotId, date, summary);
        return summary;
      }
    }

    // Fall back to cached data + offline sales
    return await getCachedDailySummary(diningSpotId, date);
  } catch (error) {
    logger.error("[Sales] Error getting daily summary:", error);
    return await getCachedDailySummary(diningSpotId, date);
  }
};

/**
 * Cache daily summary for offline access
 */
const cacheDailySummary = async (
  diningSpotId: string,
  date: string,
  summary: DailySummary,
): Promise<void> => {
  try {
    const key = `${SALES_CACHE_PREFIX}summary_${diningSpotId}_${date}`;
    await AsyncStorage.setItem(
      key,
      JSON.stringify({
        data: summary,
        timestamp: Date.now(),
      }),
    );
  } catch (error) {
    logger.error("[Sales] Error caching summary:", error);
  }
};

/**
 * Get cached daily summary + add offline sales
 */
const getCachedDailySummary = async (
  diningSpotId: string,
  date: string,
): Promise<DailySummary | null> => {
  try {
    const key = `${SALES_CACHE_PREFIX}summary_${diningSpotId}_${date}`;
    const cached = await AsyncStorage.getItem(key);

    let summary: DailySummary = {
      date,
      totalTransactions: 0,
      totalRevenue: 0,
      totalItemsSold: 0,
      averageOrderValue: 0,
    };

    if (cached) {
      const { data } = JSON.parse(cached);
      summary = data;
    }

    // Add offline sales for today
    const offlineSales = await getOfflineSales(diningSpotId);
    const todayOffline = offlineSales.filter(
      (s) => s.soldAt.startsWith(date) && !s.synced,
    );

    for (const sale of todayOffline) {
      summary.totalTransactions++;
      summary.totalRevenue += sale.totalAmount;
      summary.totalItemsSold += sale.itemsCount;
    }

    if (summary.totalTransactions > 0) {
      summary.averageOrderValue =
        summary.totalRevenue / summary.totalTransactions;
    }

    return summary;
  } catch (error) {
    logger.error("[Sales] Error getting cached summary:", error);
    return null;
  }
};

/**
 * Get hourly sales breakdown for a specific date
 */
export const getHourlySales = async (
  diningSpotId: string,
  date: string,
): Promise<HourlySales[]> => {
  try {
    if (isOnline()) {
      const { data, error } = await supabase.rpc("get_hourly_sales", {
        p_dining_spot_id: diningSpotId,
        p_date: date,
      });

      if (!error && data) {
        interface HourlySalesRow {
          hour: number;
          transaction_count: number;
          revenue: string | number;
        }
        return data.map((row: HourlySalesRow) => ({
          hour: row.hour,
          transactionCount: row.transaction_count,
          revenue: parseFloat(String(row.revenue)) || 0,
        }));
      }
    }

    // Calculate from offline sales
    return calculateOfflineHourlySales(diningSpotId, date);
  } catch (error) {
    logger.error("[Sales] Error getting hourly sales:", error);
    return calculateOfflineHourlySales(diningSpotId, date);
  }
};

/**
 * Calculate hourly sales from offline data
 */
const calculateOfflineHourlySales = async (
  diningSpotId: string,
  date: string,
): Promise<HourlySales[]> => {
  const offlineSales = await getOfflineSales(diningSpotId);
  const todaySales = offlineSales.filter((s) => s.soldAt.startsWith(date));

  const hourlyMap = new Map<number, { count: number; revenue: number }>();

  for (const sale of todaySales) {
    const hour = new Date(sale.soldAt).getHours();
    const existing = hourlyMap.get(hour) || { count: 0, revenue: 0 };
    existing.count++;
    existing.revenue += sale.totalAmount;
    hourlyMap.set(hour, existing);
  }

  return Array.from(hourlyMap.entries())
    .map(([hour, data]) => ({
      hour,
      transactionCount: data.count,
      revenue: data.revenue,
    }))
    .sort((a, b) => a.hour - b.hour);
};

/**
 * Get top selling items for a specific date or overall
 * Only returns items with quantity > 1 (multiple orders)
 */
export const getTopSellers = async (
  diningSpotId: string,
  limit: number = 10,
  date?: string,
): Promise<TopSellerItem[]> => {
  try {
    if (isOnline()) {
      let query = supabase
        .from("top_selling_items")
        .select("*")
        .eq("dining_spot_id", diningSpotId)
        .gt("total_quantity", 1); // Only items with more than 1 order

      if (date) {
        query = query.eq("sale_date", date);
      }

      const { data, error } = await query
        .order("total_quantity", { ascending: false })
        .limit(limit);

      if (!error && data) {
        // Aggregate by item name if no specific date
        const itemMap = new Map<string, TopSellerItem>();
        for (const row of data) {
          const key = row.menu_item_name ?? "Unknown item";
          const existing = itemMap.get(key) || {
            menuItemId: row.menu_item_id,
            menuItemName: row.menu_item_name ?? "Unknown item",
            totalQuantity: 0,
            totalRevenue: 0,
          };
          existing.totalQuantity += row.total_quantity ?? 0;
          existing.totalRevenue += toNumber(row.total_revenue);
          itemMap.set(key, existing);
        }
        return Array.from(itemMap.values())
          .sort((a, b) => b.totalQuantity - a.totalQuantity)
          .slice(0, limit);
      }
    }

    // Calculate from offline sales
    return calculateOfflineTopSellers(diningSpotId, date, limit);
  } catch (error) {
    logger.error("[Sales] Error getting top sellers:", error);
    return calculateOfflineTopSellers(diningSpotId, date, limit);
  }
};

/**
 * Calculate top sellers from offline data
 * Only returns items with quantity > 1 (multiple orders)
 */
const calculateOfflineTopSellers = async (
  diningSpotId: string,
  date: string | undefined,
  limit: number,
): Promise<TopSellerItem[]> => {
  const offlineSales = await getOfflineSales(diningSpotId);
  const filteredSales = date
    ? offlineSales.filter((s) => s.soldAt.startsWith(date))
    : offlineSales;

  const itemMap = new Map<string, TopSellerItem>();

  for (const sale of filteredSales) {
    for (const item of sale.items) {
      const key = item.menuItemName;
      const existing = itemMap.get(key) || {
        menuItemId: item.menuItemId,
        menuItemName: item.menuItemName,
        totalQuantity: 0,
        totalRevenue: 0,
      };
      existing.totalQuantity += item.quantity;
      existing.totalRevenue += item.subtotal;
      itemMap.set(key, existing);
    }
  }

  return Array.from(itemMap.values())
    .filter((item) => item.totalQuantity > 1) // Only items with more than 1 order
    .sort((a, b) => b.totalQuantity - a.totalQuantity)
    .slice(0, limit);
};

/**
 * Get transactions for a specific date
 */
export const getTransactions = async (
  diningSpotId: string,
  date: string,
): Promise<Sale[]> => {
  const transactions: Sale[] = [];

  try {
    if (isOnline()) {
      const startOfDay = `${date}T00:00:00`;
      const endOfDay = `${date}T23:59:59`;

      const { data, error } = await supabase
        .from("sales_transactions")
        .select(
          `
                    id,
                    total_amount,
                    items_count,
                    notes,
                    local_id,
                    sold_at,
                    transaction_items (
                        menu_item_id,
                        menu_item_name,
                        quantity,
                        unit_price,
                        subtotal
                    )
                `,
        )
        .eq("dining_spot_id", diningSpotId)
        .gte("sold_at", startOfDay)
        .lte("sold_at", endOfDay)
        .order("sold_at", { ascending: false });

      if (!error && data) {
        interface TransactionItemRow {
          menu_item_id: string;
          menu_item_name: string;
          quantity: number;
          unit_price: string | number;
          subtotal: string | number;
        }

        for (const row of data as Array<{
          id: string;
          total_amount: string | number;
          items_count: number | null;
          notes: string | null;
          local_id: string | null;
          sold_at: string;
          transaction_items: TransactionItemRow[] | TransactionItemRow | null;
        }>) {
          const transactionItems = Array.isArray(row.transaction_items)
            ? row.transaction_items
            : [];
          transactions.push({
            id: row.id,
            localId: row.local_id || row.id,
            diningSpotId,
            totalAmount: toNumber(row.total_amount),
            itemsCount: row.items_count ?? 0,
            items: transactionItems.map((item: TransactionItemRow) => ({
              menuItemId: item.menu_item_id,
              menuItemName: item.menu_item_name,
              quantity: item.quantity,
              unitPrice: parseFloat(String(item.unit_price)) || 0,
              subtotal: parseFloat(String(item.subtotal)) || 0,
            })),
            notes: row.notes ?? undefined,
            soldAt: row.sold_at,
            synced: true,
          });
        }
      }
    }
  } catch (error) {
    logger.error("[Sales] Error getting transactions:", error);
  }

  // Add offline transactions
  const offlineSales = await getOfflineSales(diningSpotId);
  const offlineForDate = offlineSales.filter(
    (s) => s.soldAt.startsWith(date) && !s.synced,
  );

  // Merge, avoiding duplicates
  const existingLocalIds = new Set(transactions.map((t) => t.localId));
  for (const sale of offlineForDate) {
    if (!existingLocalIds.has(sale.localId)) {
      transactions.push(sale);
    }
  }

  // Sort by time descending
  return transactions.sort(
    (a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime(),
  );
};

/**
 * Get full sales report for a date
 */
export const getSalesReport = async (
  diningSpotId: string,
  diningSpotName: string,
  date: string,
): Promise<SalesReport | null> => {
  const [summary, hourlyBreakdown, topSellers, transactions] =
    await Promise.all([
      getDailySummary(diningSpotId, date),
      getHourlySales(diningSpotId, date),
      getTopSellers(diningSpotId, 10, date),
      getTransactions(diningSpotId, date),
    ]);

  if (!summary) {
    return null;
  }

  return {
    date,
    diningSpotName,
    summary,
    hourlyBreakdown,
    topSellers,
    transactions,
  };
};

/**
 * Get sales history (list of dates with sales)
 */
export const getSalesHistory = async (
  diningSpotId: string,
  days: number = 30,
): Promise<DailySummary[]> => {
  const summaries: DailySummary[] = [];

  try {
    if (isOnline()) {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data, error } = await supabase
        .from("daily_sales_summary")
        .select("*")
        .eq("dining_spot_id", diningSpotId)
        .gte("sale_date", startDate.toISOString().split("T")[0])
        .order("sale_date", { ascending: false });

      if (!error && data) {
        for (const row of data) {
          summaries.push({
            date: row.sale_date ?? startDate.toISOString().split("T")[0],
            totalTransactions: row.total_transactions ?? 0,
            totalRevenue: toNumber(row.total_revenue),
            totalItemsSold: row.total_items_sold ?? 0,
            averageOrderValue: toNumber(row.average_order_value),
          });
        }
      }
    }
  } catch (error) {
    logger.error("[Sales] Error getting sales history:", error);
  }

  return summaries;
};

/**
 * Get sales data for a specific date range
 * Used for analytics and reporting
 */
export const getSalesByDateRange = async (
  diningSpotId: string,
  startDate: string,
  endDate: string,
): Promise<DailySummary[]> => {
  const summaries: DailySummary[] = [];

  try {
    if (isOnline()) {
      const { data, error } = await supabase
        .from("daily_sales_summary")
        .select("*")
        .eq("dining_spot_id", diningSpotId)
        .gte("sale_date", startDate)
        .lte("sale_date", endDate)
        .order("sale_date", { ascending: true });

      if (!error && data) {
        for (const row of data) {
          summaries.push({
            date: row.sale_date ?? startDate,
            totalTransactions: row.total_transactions ?? 0,
            totalRevenue: toNumber(row.total_revenue),
            totalItemsSold: row.total_items_sold ?? 0,
            averageOrderValue: toNumber(row.average_order_value),
          });
        }
      }
    }

    // Also include offline sales within the date range
    const offlineSales = await getOfflineSales(diningSpotId);
    const offlineInRange = offlineSales.filter((s) => {
      const saleDate = s.soldAt.split("T")[0];
      return saleDate >= startDate && saleDate <= endDate && !s.synced;
    });

    // Group offline sales by date and merge
    const offlineByDate = new Map<string, DailySummary>();
    for (const sale of offlineInRange) {
      const date = sale.soldAt.split("T")[0];
      const existing = offlineByDate.get(date) || {
        date,
        totalTransactions: 0,
        totalRevenue: 0,
        totalItemsSold: 0,
        averageOrderValue: 0,
      };
      existing.totalTransactions++;
      existing.totalRevenue += sale.totalAmount;
      existing.totalItemsSold += sale.itemsCount;
      offlineByDate.set(date, existing);
    }

    // Merge offline into summaries
    for (const [date, offlineSummary] of offlineByDate) {
      const existingIndex = summaries.findIndex((s) => s.date === date);
      if (existingIndex >= 0) {
        summaries[existingIndex].totalTransactions +=
          offlineSummary.totalTransactions;
        summaries[existingIndex].totalRevenue += offlineSummary.totalRevenue;
        summaries[existingIndex].totalItemsSold +=
          offlineSummary.totalItemsSold;
      } else {
        summaries.push(offlineSummary);
      }
    }

    // Recalculate averages and sort
    for (const summary of summaries) {
      if (summary.totalTransactions > 0) {
        summary.averageOrderValue =
          summary.totalRevenue / summary.totalTransactions;
      }
    }
    summaries.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    logger.error("[Sales] Error getting sales by date range:", error);
  }

  return summaries;
};

/**
 * Delete a transaction (for corrections)
 */
export const deleteTransaction = async (
  diningSpotId: string,
  transactionId: string,
  isLocalId: boolean = false,
): Promise<{ success: boolean; error?: string }> => {
  try {
    if (isLocalId || !isOnline()) {
      // Remove from offline storage
      const offlineSales = await getOfflineSales(diningSpotId);
      const filtered = offlineSales.filter(
        (s) => s.localId !== transactionId && s.id !== transactionId,
      );
      await AsyncStorage.setItem(
        `${OFFLINE_SALES_KEY}_${diningSpotId}`,
        JSON.stringify(filtered),
      );
      return { success: true };
    }

    // First delete transaction items (child records)
    const { error: itemsError } = await supabase
      .from("transaction_items")
      .delete()
      .eq("transaction_id", transactionId);

    if (itemsError) {
      logger.error("[Sales] Error deleting transaction items:", itemsError);
      // Continue anyway - the parent delete might still work due to CASCADE
    }

    // Delete the main transaction from server
    const { error } = await supabase
      .from("sales_transactions")
      .delete()
      .eq("id", transactionId);

    if (error) {
      throw error;
    }

    return { success: true };
  } catch (error) {
    logger.error("[Sales] Error deleting transaction:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
};
