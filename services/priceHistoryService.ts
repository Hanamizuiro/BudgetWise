import { logger } from "@/utils/logger";
import { supabase } from "./supabase";

export interface PriceHistoryRecord {
  id: string;
  menu_item_id: string;
  menu_item_name: string;
  old_price: number;
  new_price: number;
  price_change: number;
  price_change_percent: number;
  changed_at: string;
  changed_by: string | null;
  changed_by_email: string | null;
}

export type PriceStabilityStatus = "stable" | "changed" | "volatile";

export interface MenuItemStability {
  id: string;
  name: string;
  current_price: number;
  status: PriceStabilityStatus;
  change_count: number;
  last_change_date: string | null;
  total_change_percent: number;
}

/**
 * Get price history for all menu items in a restaurant
 */
export async function getPriceHistory(
  restaurantId: string,
): Promise<PriceHistoryRecord[]> {
  logger.log(
    `[PriceHistory] Fetching price history for restaurant: ${restaurantId}`,
  );

  try {
    // First get all menu item IDs for this restaurant
    const { data: menuItems, error: menuError } = await supabase
      .from("menu_items")
      .select("id, name")
      .eq("dining_spot_id", restaurantId);

    if (menuError) {
      logger.error(
        "[PriceHistory] Error fetching menu items:",
        menuError.message,
      );
      return [];
    }

    if (!menuItems || menuItems.length === 0) {
      logger.log("[PriceHistory] No menu items found for restaurant");
      return [];
    }

    const menuItemIds = menuItems.map((m) => m.id);
    const menuItemNames = Object.fromEntries(
      menuItems.map((m) => [m.id, m.name]),
    );

    logger.log(
      `[PriceHistory] Found ${menuItemIds.length} menu items, fetching price history...`,
    );

    // Now fetch price history for these menu items
    const { data, error } = await supabase
      .from("menu_item_price_history")
      .select("id, menu_item_id, old_price, new_price, changed_at, changed_by")
      .in("menu_item_id", menuItemIds)
      .order("changed_at", { ascending: false })
      .limit(100);

    if (error) {
      logger.error(
        "[PriceHistory] Error fetching price history:",
        error.message,
        error.code,
        error.details,
      );
      return [];
    }

    logger.log(
      `[PriceHistory] Found ${data?.length || 0} price history records`,
    );

    interface PriceHistoryRow {
      id: string;
      menu_item_id: string;
      old_price: number;
      new_price: number;
      changed_at: string;
      changed_by: string | null;
    }

    return (data || []).map((record: PriceHistoryRow) => ({
      id: record.id,
      menu_item_id: record.menu_item_id,
      menu_item_name: menuItemNames[record.menu_item_id] || "Unknown Item",
      old_price: record.old_price,
      new_price: record.new_price,
      price_change: record.new_price - record.old_price,
      price_change_percent:
        record.old_price > 0
          ? ((record.new_price - record.old_price) / record.old_price) * 100
          : 0,
      changed_at: record.changed_at,
      changed_by: record.changed_by,
      changed_by_email: null,
    }));
  } catch (error) {
    logger.error("[PriceHistory] Unexpected error:", error);
    return [];
  }
}

/**
 * Get price history for a specific menu item
 */
export async function getMenuItemPriceHistory(
  menuItemId: string,
): Promise<PriceHistoryRecord[]> {
  try {
    // First fetch the menu item name
    const { data: menuItem, error: menuItemError } = await supabase
      .from("menu_items")
      .select("name")
      .eq("id", menuItemId)
      .maybeSingle();

    if (menuItemError) {
      logger.error("[PriceHistory] Error fetching menu item:", menuItemError);
    }

    const menuItemName = menuItem?.name || "Unknown Item";

    // Fetch price history without foreign key join
    const { data, error } = await supabase
      .from("menu_item_price_history")
      .select("id, menu_item_id, old_price, new_price, changed_at, changed_by")
      .eq("menu_item_id", menuItemId)
      .order("changed_at", { ascending: false });

    if (error) {
      logger.error("[PriceHistory] Error fetching item price history:", error);
      return [];
    }

    interface PriceHistoryRow {
      id: string;
      menu_item_id: string;
      old_price: number;
      new_price: number;
      changed_at: string;
      changed_by: string | null;
    }

    return ((data || []) as PriceHistoryRow[]).map((record) => ({
      id: record.id,
      menu_item_id: record.menu_item_id,
      menu_item_name: menuItemName,
      old_price: record.old_price,
      new_price: record.new_price,
      price_change: record.new_price - record.old_price,
      price_change_percent:
        record.old_price > 0
          ? ((record.new_price - record.old_price) / record.old_price) * 100
          : 0,
      changed_at: record.changed_at,
      changed_by: record.changed_by,
      changed_by_email: null,
    }));
  } catch (error) {
    logger.error("[PriceHistory] Unexpected error:", error);
    return [];
  }
}

/**
 * Manually record a price change (fallback if DB trigger doesn't fire)
 * This ensures price history is recorded even if the trigger has issues
 */
export async function recordPriceChange(
  menuItemId: string,
  oldPrice: number,
  newPrice: number,
  changedBy?: string,
): Promise<boolean> {
  // Don't record if prices are the same
  if (oldPrice === newPrice) {
    logger.log("[PriceHistory] Prices are the same, skipping record");
    return true;
  }

  logger.log(
    `[PriceHistory] Recording price change: ${oldPrice} → ${newPrice} for item ${menuItemId}`,
  );

  try {
    const insertData = {
      menu_item_id: menuItemId,
      old_price: oldPrice,
      new_price: newPrice,
      changed_by: changedBy || null,
      changed_at: new Date().toISOString(),
    };

    logger.log("[PriceHistory] Inserting:", JSON.stringify(insertData));

    const { data, error } = await supabase
      .from("menu_item_price_history")
      .insert(insertData)
      .select();

    if (error) {
      // Ignore duplicate entry errors (trigger may have also fired)
      if (error.code === "23505") {
        logger.log(
          "[PriceHistory] Price history already recorded (trigger fired)",
        );
        return true;
      }
      logger.error(
        "[PriceHistory] Error recording price change:",
        error.message,
        error.code,
        error.details,
      );
      return false;
    }

    logger.log(`[PriceHistory] Successfully recorded price change:`, data);
    return true;
  } catch (error) {
    logger.error(
      "[PriceHistory] Unexpected error recording price change:",
      error,
    );
    return false;
  }
}

/**
 * Get all menu items with their price stability status
 * - stable: No price changes recorded
 * - changed: 1-2 price changes
 * - volatile: 3+ price changes
 */
export async function getMenuItemsStability(
  restaurantId: string,
): Promise<MenuItemStability[]> {
  logger.log(
    `[PriceHistory] Fetching menu items stability for restaurant: ${restaurantId}`,
  );

  try {
    // Get all menu items for this restaurant
    const { data: menuItems, error: menuError } = await supabase
      .from("menu_items")
      .select("id, name, price")
      .eq("dining_spot_id", restaurantId)
      .order("name");

    if (menuError) {
      logger.error(
        "[PriceHistory] Error fetching menu items:",
        menuError.message,
      );
      return [];
    }

    if (!menuItems || menuItems.length === 0) {
      logger.log("[PriceHistory] No menu items found for restaurant");
      return [];
    }

    const menuItemIds = menuItems.map((m) => m.id);

    // Get price history for all items
    const { data: priceHistory, error: historyError } = await supabase
      .from("menu_item_price_history")
      .select("menu_item_id, old_price, new_price, changed_at")
      .in("menu_item_id", menuItemIds)
      .order("changed_at", { ascending: false });

    if (historyError) {
      logger.error(
        "[PriceHistory] Error fetching price history:",
        historyError.message,
      );
    }

    // Group price history by menu item
    const historyByItem: Record<
      string,
      { count: number; lastChange: string | null; totalChangePercent: number }
    > = {};

    interface PriceHistoryItem {
      menu_item_id: string;
      old_price: number;
      new_price: number;
      changed_at: string;
    }

    (priceHistory || []).forEach((record: PriceHistoryItem) => {
      if (!historyByItem[record.menu_item_id]) {
        historyByItem[record.menu_item_id] = {
          count: 0,
          lastChange: null,
          totalChangePercent: 0,
        };
      }
      historyByItem[record.menu_item_id].count++;
      if (!historyByItem[record.menu_item_id].lastChange) {
        historyByItem[record.menu_item_id].lastChange = record.changed_at;
      }
      // Calculate percent change for each record
      if (record.old_price > 0) {
        const changePercent =
          ((record.new_price - record.old_price) / record.old_price) * 100;
        historyByItem[record.menu_item_id].totalChangePercent += changePercent;
      }
    });

    interface MenuItemRow {
      id: string;
      name: string;
      price: number;
    }

    // Build stability data for each menu item
    return (menuItems as MenuItemRow[]).map((item) => {
      const history = historyByItem[item.id];
      const changeCount = history?.count || 0;

      let status: PriceStabilityStatus = "stable";
      if (changeCount >= 3) {
        status = "volatile";
      } else if (changeCount > 0) {
        status = "changed";
      }

      return {
        id: item.id,
        name: item.name,
        current_price: item.price,
        status,
        change_count: changeCount,
        last_change_date: history?.lastChange || null,
        total_change_percent: history?.totalChangePercent || 0,
      };
    });
  } catch (error) {
    logger.error("[PriceHistory] Unexpected error:", error);
    return [];
  }
}
