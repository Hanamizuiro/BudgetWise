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

/**
 * Get price history for all menu items in a restaurant
 */
export async function getPriceHistory(
  restaurantId: string
): Promise<PriceHistoryRecord[]> {
  logger.log(
    `[PriceHistory] Fetching price history for restaurant: ${restaurantId}`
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
        menuError.message
      );
      return [];
    }

    if (!menuItems || menuItems.length === 0) {
      logger.log("[PriceHistory] No menu items found for restaurant");
      return [];
    }

    const menuItemIds = menuItems.map((m) => m.id);
    const menuItemNames = Object.fromEntries(
      menuItems.map((m) => [m.id, m.name])
    );

    logger.log(
      `[PriceHistory] Found ${menuItemIds.length} menu items, fetching price history...`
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
        error.details
      );
      return [];
    }

    logger.log(
      `[PriceHistory] Found ${data?.length || 0} price history records`
    );

    return (data || []).map((record: any) => ({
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
  menuItemId: string
): Promise<PriceHistoryRecord[]> {
  try {
    const { data, error } = await supabase
      .from("menu_item_price_history")
      .select(
        `
                id,
                menu_item_id,
                old_price,
                new_price,
                changed_at,
                changed_by,
                menu_items!inner (
                    name
                )
            `
      )
      .eq("menu_item_id", menuItemId)
      .order("changed_at", { ascending: false });

    if (error) {
      logger.error("[PriceHistory] Error fetching item price history:", error);
      return [];
    }

    return (data || []).map((record: any) => ({
      id: record.id,
      menu_item_id: record.menu_item_id,
      menu_item_name: record.menu_items?.name || "Unknown Item",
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
  changedBy?: string
): Promise<boolean> {
  // Don't record if prices are the same
  if (oldPrice === newPrice) {
    logger.log("[PriceHistory] Prices are the same, skipping record");
    return true;
  }

  logger.log(
    `[PriceHistory] Recording price change: ${oldPrice} → ${newPrice} for item ${menuItemId}`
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
          "[PriceHistory] Price history already recorded (trigger fired)"
        );
        return true;
      }
      logger.error(
        "[PriceHistory] Error recording price change:",
        error.message,
        error.code,
        error.details
      );
      return false;
    }

    logger.log(`[PriceHistory] Successfully recorded price change:`, data);
    return true;
  } catch (error) {
    logger.error(
      "[PriceHistory] Unexpected error recording price change:",
      error
    );
    return false;
  }
}
