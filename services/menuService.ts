import { logger } from "@/utils/logger";
import { isOnline } from "./networkDetector";
import {
  getNutritionWithFallback,
  parseServingSizeToGrams,
} from "./nutritionService";
import {
  cacheMenuVariants,
  cacheMenu,
  clearMenuCache,
  getCachedMenu,
  getCachedMenuOffline,
  getCachedMenuVariantsOffline,
} from "./offlineCache";
import { recordPriceChange } from "./priceHistoryService";
import { invalidateDiningSpotCaches } from "./restaurantService";
import { supabase } from "./supabase";

// ============================================================================
// PRICE RANGE AUTO-CALCULATION
// ============================================================================

/**
 * Recalculate and update dining spot min/max prices based on menu items
 * Called after menu item create/update/delete operations
 *
 * @param diningSpotId - Dining spot ID to update
 */
export async function updateDiningSpotPriceRange(
  diningSpotId: string,
): Promise<void> {
  try {
    logger.log(
      "[Menu] Recalculating price range for dining spot:",
      diningSpotId,
    );

    // Get menu item IDs and base prices so we can combine item + variant prices.
    const { data: menuItems, error: priceError } = await supabase
      .from("menu_items")
      .select("id, price")
      .eq("dining_spot_id", diningSpotId);

    if (priceError) {
      logger.error("[Menu] Error fetching menu item prices:", priceError);
      throw priceError;
    }

    let minPrice: number | null = null;
    let maxPrice: number | null = null;
    let priceRangeText: string | null = null;

    const itemIds = (menuItems || [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const basePrices = (menuItems || [])
      .map((item) => item.price)
      .filter(
        (price): price is number =>
          typeof price === "number" && Number.isFinite(price) && price > 0,
      );

    let variantPrices: number[] = [];
    if (itemIds.length > 0) {
      const { data: variants, error: variantsError } = await supabase
        .from("menu_item_variants")
        .select("price")
        .in("menu_item_id", itemIds);

      if (variantsError) {
        logger.error(
          "[Menu] Error fetching menu item variant prices:",
          variantsError,
        );
        throw variantsError;
      }

      variantPrices = (variants || [])
        .map((variant) => variant.price)
        .filter(
          (price): price is number =>
            typeof price === "number" && Number.isFinite(price) && price > 0,
        );
    }

    const prices = [...basePrices, ...variantPrices];

    if (prices.length > 0) {
      minPrice = Math.min(...prices);
      maxPrice = Math.max(...prices);

      // Format price range text
      if (minPrice === maxPrice) {
        priceRangeText = `₱${minPrice}`;
      } else {
        priceRangeText = `₱${minPrice} - ₱${maxPrice}`;
      }

      logger.log("[Menu] Calculated merged item/variant price range:", {
        minPrice,
        maxPrice,
        priceRangeText,
        menuItemsCount: menuItems?.length || 0,
        variantPricesCount: variantPrices.length,
      });
    } else {
      // No menu items with valid prices - reset to null
      logger.log("[Menu] No menu items with prices, resetting price range");
    }

    // Update dining spot with calculated prices
    const { error: updateError } = await supabase
      .from("dining_spots")
      .update({
        min_price: minPrice,
        max_price: maxPrice,
        price_range_text: priceRangeText,
      })
      .eq("id", diningSpotId);

    if (updateError) {
      logger.error("[Menu] Error updating dining spot prices:", updateError);
      throw updateError;
    }

    invalidateDiningSpotCaches(diningSpotId, { clearPersistentCache: true });

    logger.log("[Menu] Dining spot price range updated successfully");
  } catch (error) {
    logger.error("[Menu] Error in updateDiningSpotPriceRange:", error);
    // Log but don't throw - price update failure shouldn't break menu operations
    // However, track it so we can detect persistent failures
    if (error instanceof Error) {
      logger.warn(
        "[Menu] Price range update failed for spot:",
        diningSpotId,
        "- Reason:",
        error.message,
      );
    }
  }
}

export interface MenuCategory {
  id: string;
  dining_spot_id: string;
  name: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MenuItemVariant {
  id: string;
  menu_item_id: string;
  name: string; // e.g., "Small", "Regular", "Large"
  price: number | null;
  size_value: string | null; // e.g., "75ml", "100ml", "8oz"
  is_default: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface MenuItem {
  id: string;
  section_id: string;
  dining_spot_id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_available: boolean;
  is_popular: boolean;
  allergens: string[] | null; // Array of allergen strings (peanuts, nuts, milk, eggs, etc.)
  dietary_tags: string[] | null; // vegetarian, vegan, gluten-free, etc.
  spice_level: number | null; // 0-5 scale
  serving_size: string | null;
  calories: number | null; // Calorie count for nutritional intelligence
  // Extended nutrition fields
  protein_g: number | null; // Protein in grams
  carbs_g: number | null; // Carbohydrates in grams
  fat_g: number | null; // Total fat in grams
  fiber_g: number | null; // Dietary fiber in grams
  sugar_g: number | null; // Sugar in grams
  sodium_mg: number | null; // Sodium in milligrams
  saturated_fat_g: number | null; // Saturated fat in grams
  cholesterol_mg: number | null; // Cholesterol in milligrams
  serving_size_g: number | null; // Serving size in grams
  nutrition_source: "api" | "manual" | "estimated" | null; // Source of nutrition data
  nutrition_fetched_at: string | null; // When nutrition was last fetched
  display_order: number;
  has_variants: boolean; // Indicates if item has multiple variants
  base_price: number; // Base/starting price (typically lowest variant price)
  variants?: MenuItemVariant[]; // Array of variants (optional, populated when needed)
  created_at: string;
  updated_at: string;
}

export interface MenuCategoryWithItems extends MenuCategory {
  items: MenuItem[];
}

/**
 * Fetch all menu categories with their items for a specific restaurant
 * Uses cache-first pattern for offline support
 */
export async function getRestaurantMenu(
  restaurantId: string,
): Promise<MenuCategoryWithItems[]> {
  try {
    // If offline, return cached menu
    if (!isOnline()) {
      logger.log("[Menu] Offline - returning cached menu");
      const cached = await getCachedMenu(restaurantId);
      if (cached) {
        // Reconstruct MenuCategoryWithItems from cached data
        return cached.categories.map((category: MenuCategory) => ({
          ...category,
          items: cached.items.filter(
            (item: MenuItem) => item.section_id === category.id,
          ),
        }));
      }
      return [];
    }

    // Fetch categories with items in a single joined query (avoids N+1)
    const { data: categoriesWithItems, error: fetchError } = await supabase
      .from("menu_sections")
      .select(
        `
        *,
        menu_items!menu_items_section_id_fkey (
          *
        )
      `,
      )
      .eq("dining_spot_id", restaurantId)
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (fetchError) throw fetchError;

    if (!categoriesWithItems || categoriesWithItems.length === 0) {
      return [];
    }

    // Transform to MenuCategoryWithItems and filter available items
    const result: MenuCategoryWithItems[] = categoriesWithItems.map(
      (category) => ({
        id: category.id,
        dining_spot_id: category.dining_spot_id,
        name: category.name,
        description: category.description,
        display_order: category.display_order,
        is_active: category.is_active,
        created_at: category.created_at,
        updated_at: category.updated_at,
        items: (category.menu_items || []).sort(
          (a: MenuItem, b: MenuItem) => a.display_order - b.display_order,
        ),
      }),
    );

    // Extract flat items list for caching
    const allItems = result.flatMap((cat) => cat.items);
    const categories = result.map(({ items: _items, ...cat }) => cat);

    // Cache for offline use
    await cacheMenu(restaurantId, {
      categories: categories,
      items: allItems,
    });

    return result;
  } catch (error) {
    logger.error("[Menu] Error fetching restaurant menu:", error);
    // Try to return cached data on error
    const cached = await getCachedMenuOffline(restaurantId);
    if (cached) {
      logger.log("[Menu] Returning cached menu after error");
      return cached.categories.map((category: MenuCategory) => ({
        ...category,
        items: cached.items.filter(
          (item: MenuItem) => item.section_id === category.id,
        ),
      }));
    }
    throw error;
  }
}

/**
 * Fetch all menu categories with ALL items for admin/owner management
 * Unlike getRestaurantMenu, this does NOT filter out unavailable items
 * so admins can see and edit items marked as unavailable
 */
export async function getRestaurantMenuForAdmin(
  restaurantId: string,
): Promise<MenuCategoryWithItems[]> {
  try {
    // Fetch categories with ALL items (no is_available filter)
    const { data: categoriesWithItems, error: fetchError } = await supabase
      .from("menu_sections")
      .select(
        `
        *,
        menu_items!menu_items_section_id_fkey (
          *
        )
      `,
      )
      .eq("dining_spot_id", restaurantId)
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (fetchError) throw fetchError;

    if (!categoriesWithItems || categoriesWithItems.length === 0) {
      return [];
    }

    // Transform to MenuCategoryWithItems WITHOUT filtering is_available
    const result: MenuCategoryWithItems[] = categoriesWithItems.map(
      (category) => ({
        id: category.id,
        dining_spot_id: category.dining_spot_id,
        name: category.name,
        description: category.description,
        display_order: category.display_order,
        is_active: category.is_active,
        created_at: category.created_at,
        updated_at: category.updated_at,
        items: (category.menu_items || []).sort(
          (a: MenuItem, b: MenuItem) => a.display_order - b.display_order,
        ),
      }),
    );

    return result;
  } catch (error) {
    logger.error("[Menu] Error fetching admin restaurant menu:", error);
    throw error;
  }
}

/**
 * Fetch a specific menu category with its items
 * Uses a single joined query to avoid N+1 pattern
 */
export async function getMenuCategory(
  categoryId: string,
): Promise<MenuCategoryWithItems | null> {
  try {
    // Single query with relational join - avoids N+1
    const { data: categoryWithItems, error } = await supabase
      .from("menu_sections")
      .select(
        `
        *,
        menu_items!menu_items_section_id_fkey (
          *
        )
      `,
      )
      .eq("id", categoryId)
      .maybeSingle();

    if (error) throw error;
    if (!categoryWithItems) return null;

    return {
      id: categoryWithItems.id,
      dining_spot_id: categoryWithItems.dining_spot_id,
      name: categoryWithItems.name,
      description: categoryWithItems.description,
      display_order: categoryWithItems.display_order,
      is_active: categoryWithItems.is_active,
      created_at: categoryWithItems.created_at,
      updated_at: categoryWithItems.updated_at,
      items: (categoryWithItems.menu_items || [])
        .filter((item: MenuItem) => item.is_available)
        .sort((a: MenuItem, b: MenuItem) => a.display_order - b.display_order),
    };
  } catch (error) {
    logger.error("[Menu] Error fetching menu category:", error);
    throw error;
  }
}

/**
 * Fetch a specific menu item
 */
export async function getMenuItem(itemId: string): Promise<MenuItem | null> {
  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();

    if (error) throw error;

    return data;
  } catch (error) {
    logger.error("[Menu] Error fetching menu item:", error);
    throw error;
  }
}

/**
 * Create a new menu category (for restaurant owners)
 */
export async function createMenuCategory(
  restaurantId: string,
  name: string,
  description?: string | null,
  displayOrder?: number,
): Promise<MenuCategory> {
  try {
    const { data, error } = await supabase
      .from("menu_sections")
      .insert({
        dining_spot_id: restaurantId,
        name,
        description,
        display_order: displayOrder ?? 0,
      })
      .select()
      .single();

    if (error) throw error;

    // Clear menu cache for this restaurant
    clearMenuCache(restaurantId);

    return data;
  } catch (error) {
    logger.error("[Menu] Error creating menu category:", error);
    throw error;
  }
}

/**
 * Create a new menu item (for restaurant owners)
 * Optionally fetches nutrition data from API
 */
export async function createMenuItem(
  categoryId: string,
  restaurantId: string,
  itemData: {
    name: string;
    description?: string | null;
    price: number;
    image_url?: string;
    allergens?: string[];
    dietary_tags?: string[];
    spice_level?: number;
    serving_size?: string;
    calories?: number;
    display_order?: number;
    is_popular?: boolean;
    is_available?: boolean;
    has_variants?: boolean;
    // Nutrition fields (can be manually provided or auto-fetched)
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fiber_g?: number;
    sugar_g?: number;
    sodium_mg?: number;
    saturated_fat_g?: number;
    cholesterol_mg?: number;
    serving_size_g?: number;
    nutrition_source?: "api" | "manual" | "estimated";
  },
  options?: {
    fetchNutrition?: boolean; // Whether to auto-fetch nutrition from API
  },
): Promise<MenuItem> {
  try {
    let nutritionData: Partial<MenuItem> = {};

    // Auto-fetch nutrition if requested and no manual data provided
    if (options?.fetchNutrition && !itemData.calories && !itemData.protein_g) {
      logger.log("[Menu] Fetching nutrition data for:", itemData.name);

      // Parse serving size to grams for API query
      const portionGrams = itemData.serving_size
        ? parseServingSizeToGrams(itemData.serving_size)
        : null;

      const { data, source } = await getNutritionWithFallback(itemData.name, {
        portionGrams: portionGrams || undefined,
        portionSize: itemData.serving_size || undefined,
      });

      nutritionData = {
        calories: data.calories,
        protein_g: data.protein_g,
        carbs_g: data.carbs_g,
        fat_g: data.fat_g,
        fiber_g: data.fiber_g,
        sugar_g: data.sugar_g,
        sodium_mg: data.sodium_mg,
        saturated_fat_g: data.saturated_fat_g,
        cholesterol_mg: data.cholesterol_mg,
        serving_size_g: data.serving_size_g,
        nutrition_source: source,
        nutrition_fetched_at: new Date().toISOString(),
      };

      logger.log("[Menu] Nutrition data fetched:", source, nutritionData);
    } else if (itemData.calories || itemData.protein_g) {
      // Manual nutrition data provided
      nutritionData = {
        calories: itemData.calories,
        protein_g: itemData.protein_g,
        carbs_g: itemData.carbs_g,
        fat_g: itemData.fat_g,
        fiber_g: itemData.fiber_g,
        sugar_g: itemData.sugar_g,
        sodium_mg: itemData.sodium_mg,
        saturated_fat_g: itemData.saturated_fat_g,
        cholesterol_mg: itemData.cholesterol_mg,
        serving_size_g: itemData.serving_size_g,
        nutrition_source: itemData.nutrition_source || "manual",
        nutrition_fetched_at: new Date().toISOString(),
      };
    }

    const { data, error } = await supabase
      .from("menu_items")
      .insert({
        section_id: categoryId,
        dining_spot_id: restaurantId,
        name: itemData.name,
        description: itemData.description,
        price: itemData.price,
        image_url: itemData.image_url,
        allergens: itemData.allergens,
        dietary_tags: itemData.dietary_tags,
        spice_level: itemData.spice_level,
        serving_size: itemData.serving_size,
        display_order: itemData.display_order,
        is_popular: itemData.is_popular,
        is_available: itemData.is_available,
        // Set base_price to the price value (required field)
        base_price: itemData.price,
        // Default has_variants to false if not provided
        has_variants: itemData.has_variants ?? false,
        // Spread nutrition data
        ...nutritionData,
      })
      .select()
      .single();

    if (error) throw error;

    // Clear menu cache for this restaurant
    clearMenuCache(restaurantId);

    // Update dining spot price range based on menu items
    await updateDiningSpotPriceRange(restaurantId);

    return data;
  } catch (error) {
    logger.error("[Menu] Error creating menu item:", error);
    throw error;
  }
}

/**
 * Update a menu category (for restaurant owners)
 */
export async function updateMenuCategory(
  categoryId: string,
  updates: {
    name?: string;
    description?: string | null;
    display_order?: number;
    is_active?: boolean;
  },
): Promise<MenuCategory> {
  try {
    const { data, error } = await supabase
      .from("menu_sections")
      .update(updates)
      .eq("id", categoryId)
      .select()
      .single();

    if (error) throw error;

    // Clear menu cache for this restaurant
    if (data?.dining_spot_id) {
      clearMenuCache(data.dining_spot_id);
    }

    return data;
  } catch (error) {
    logger.error("[Menu] Error updating menu category:", error);
    throw error;
  }
}

/**
 * Update a menu item (for restaurant owners)
 */
export async function updateMenuItem(
  itemId: string,
  updates: Partial<Omit<MenuItem, "id" | "created_at" | "updated_at">>,
): Promise<MenuItem> {
  try {
    // If price is being updated, get the current price first for history
    let oldPrice: number | null = null;
    if (updates.price !== undefined) {
      const { data: currentItem } = await supabase
        .from("menu_items")
        .select("price")
        .eq("id", itemId)
        .maybeSingle();
      oldPrice = currentItem?.price ?? null;
    }

    const { data, error } = await supabase
      .from("menu_items")
      .update(updates)
      .eq("id", itemId)
      .select()
      .single();

    if (error) throw error;

    // Manually record price change as fallback (in case DB trigger doesn't fire)
    if (
      oldPrice !== null &&
      updates.price !== undefined &&
      oldPrice !== updates.price
    ) {
      // Get current user for changed_by field
      const {
        data: { user },
      } = await supabase.auth.getUser();
      await recordPriceChange(itemId, oldPrice, updates.price, user?.id);
    }

    // Clear menu cache for this restaurant
    if (data?.dining_spot_id) {
      clearMenuCache(data.dining_spot_id);

      // Update dining spot price range if price was changed
      if (updates.price !== undefined) {
        await updateDiningSpotPriceRange(data.dining_spot_id);
      }
    }

    return data;
  } catch (error) {
    logger.error("[Menu] Error updating menu item:", error);
    throw error;
  }
}

/**
 * Fetch and update nutrition data for an existing menu item
 * Useful for batch updating items or refreshing stale data
 *
 * @param itemId - Menu item ID
 * @returns Updated MenuItem with nutrition data
 */
export async function fetchNutritionForMenuItem(
  itemId: string,
): Promise<MenuItem | null> {
  try {
    // Get current item data - use maybeSingle to avoid PGRST116 error
    const { data: item, error: fetchError } = await supabase
      .from("menu_items")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!item) {
      logger.warn("[Menu] Menu item not found:", itemId);
      return null;
    }

    logger.log("[Menu] Fetching nutrition for existing item:", item.name);

    // Parse serving size to grams for API query
    const portionGrams = item.serving_size
      ? parseServingSizeToGrams(item.serving_size)
      : null;

    const { data: nutritionData, source } = await getNutritionWithFallback(
      item.name,
      {
        portionGrams: portionGrams || undefined,
        portionSize: item.serving_size || undefined,
      },
    );

    // Update the item with nutrition data
    const { data: updatedItem, error: updateError } = await supabase
      .from("menu_items")
      .update({
        calories: nutritionData.calories,
        protein_g: nutritionData.protein_g,
        carbs_g: nutritionData.carbs_g,
        fat_g: nutritionData.fat_g,
        fiber_g: nutritionData.fiber_g,
        sugar_g: nutritionData.sugar_g,
        sodium_mg: nutritionData.sodium_mg,
        saturated_fat_g: nutritionData.saturated_fat_g,
        cholesterol_mg: nutritionData.cholesterol_mg,
        serving_size_g: nutritionData.serving_size_g,
        nutrition_source: source,
        nutrition_fetched_at: new Date().toISOString(),
      })
      .eq("id", itemId)
      .select()
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updatedItem) {
      logger.warn("[Menu] Failed to update menu item:", itemId);
      return null;
    }

    // Clear menu cache for this restaurant
    if (updatedItem?.dining_spot_id) {
      clearMenuCache(updatedItem.dining_spot_id);
    }

    logger.log("[Menu] Nutrition updated for item:", item.name, source);
    return updatedItem;
  } catch (error) {
    logger.error("[Menu] Error fetching nutrition for item:", error);
    throw error;
  }
}

/**
 * Batch fetch nutrition for multiple menu items
 * Useful for populating nutrition data for an entire restaurant menu
 *
 * @param restaurantId - Restaurant ID
 * @param onProgress - Optional callback for progress updates
 * @returns Number of items updated
 */
export async function batchFetchNutritionForRestaurant(
  restaurantId: string,
  onProgress?: (current: number, total: number) => void,
): Promise<{ updated: number; failed: number }> {
  try {
    // Get all menu items without nutrition data
    const { data: items, error } = await supabase
      .from("menu_items")
      .select("id, name")
      .eq("dining_spot_id", restaurantId)
      .is("calories", null);

    if (error) throw error;
    if (!items || items.length === 0) {
      logger.log("[Menu] No items need nutrition data");
      return { updated: 0, failed: 0 };
    }

    logger.log("[Menu] Batch fetching nutrition for", items.length, "items");

    let updated = 0;
    let failed = 0;

    for (let i = 0; i < items.length; i++) {
      try {
        await fetchNutritionForMenuItem(items[i].id);
        updated++;
      } catch (err) {
        logger.error(
          "[Menu] Failed to fetch nutrition for:",
          items[i].name,
          err,
        );
        failed++;
      }

      // Report progress
      if (onProgress) {
        onProgress(i + 1, items.length);
      }

      // Add small delay to avoid rate limiting
      if (i < items.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }

    logger.log("[Menu] Batch nutrition fetch complete:", { updated, failed });
    return { updated, failed };
  } catch (error) {
    logger.error("[Menu] Error in batch nutrition fetch:", error);
    throw error;
  }
}

/**
 * Delete a menu category (for restaurant owners)
 */
export async function deleteMenuCategory(categoryId: string): Promise<void> {
  try {
    logger.log("[Menu] Attempting to delete menu category:", categoryId);

    // Get restaurant ID before deleting
    const { data: category } = await supabase
      .from("menu_sections")
      .select("dining_spot_id")
      .eq("id", categoryId)
      .maybeSingle();

    const { error } = await supabase
      .from("menu_sections")
      .delete()
      .eq("id", categoryId);

    if (error) {
      logger.error("[Menu] Delete category error:", error);
      throw error;
    }

    // Clear menu cache for this restaurant
    if (category?.dining_spot_id) {
      clearMenuCache(category.dining_spot_id);
    }

    logger.log("[Menu] Menu category deleted successfully");
  } catch (error) {
    logger.error("[Menu] Error deleting menu category:", error);
    throw error;
  }
}

/**
 * Delete a menu item (for restaurant owners)
 */
export async function deleteMenuItem(itemId: string): Promise<void> {
  try {
    logger.log("[Menu] Attempting to delete menu item:", itemId);

    // Get restaurant ID before deleting
    const { data: item } = await supabase
      .from("menu_items")
      .select("dining_spot_id")
      .eq("id", itemId)
      .maybeSingle();

    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", itemId);

    if (error) {
      logger.error("[Menu] Delete item error:", error);
      throw error;
    }

    // Clear menu cache for this restaurant
    if (item?.dining_spot_id) {
      clearMenuCache(item.dining_spot_id);

      // Update dining spot price range after item deletion
      await updateDiningSpotPriceRange(item.dining_spot_id);
    }

    logger.log("[Menu] Menu item deleted successfully");
  } catch (error) {
    logger.error("[Menu] Error deleting menu item:", error);
    throw error;
  }
}

/**
 * Update display orders for multiple categories (for drag-and-drop reordering)
 * @param orderedCategories - Array of {id, display_order} in new order
 * @param restaurantId - Restaurant ID for cache invalidation
 */
export async function updateCategoryDisplayOrders(
  orderedCategories: { id: string; display_order: number }[],
  restaurantId: string,
): Promise<void> {
  try {
    logger.log(
      "[Menu] Updating category display orders:",
      orderedCategories.length,
    );

    // Use Promise.all for parallel updates
    await Promise.all(
      orderedCategories.map(({ id, display_order }) =>
        supabase.from("menu_sections").update({ display_order }).eq("id", id),
      ),
    );

    // Clear menu cache
    clearMenuCache(restaurantId);

    logger.log("[Menu] Category display orders updated successfully");
  } catch (error) {
    logger.error("[Menu] Error updating category display orders:", error);
    throw error;
  }
}

/**
 * Update display orders for multiple items (for drag-and-drop reordering)
 * @param orderedItems - Array of {id, display_order} in new order
 * @param restaurantId - Restaurant ID for cache invalidation
 */
export async function updateItemDisplayOrders(
  orderedItems: { id: string; display_order: number }[],
  restaurantId: string,
): Promise<void> {
  try {
    logger.log("[Menu] Updating item display orders:", orderedItems.length);

    // Use Promise.all for parallel updates
    await Promise.all(
      orderedItems.map(({ id, display_order }) =>
        supabase.from("menu_items").update({ display_order }).eq("id", id),
      ),
    );

    // Clear menu cache
    clearMenuCache(restaurantId);

    logger.log("[Menu] Item display orders updated successfully");
  } catch (error) {
    logger.error("[Menu] Error updating item display orders:", error);
    throw error;
  }
}

// ============================================================================
// OFFLINE SUPPORT FUNCTIONS
// ============================================================================

/**
 * Get restaurant menu with offline support
 * Strategy: Show cached menu immediately, then update in background if online
 *
 * @param restaurantId - Restaurant ID
 * @returns Promise<MenuCategoryWithItems[]>
 */
export async function getRestaurantMenuOffline(
  restaurantId: string,
): Promise<MenuCategoryWithItems[]> {
  try {
    // STEP 1: Try cache first
    const cached = await getCachedMenuOffline(restaurantId);

    if (cached && cached.categories && cached.categories.length > 0) {
      logger.log("[Offline] Using cached menu for restaurant:", restaurantId);

      // Transform cached data to expected format
      const categoriesWithItems: MenuCategoryWithItems[] =
        cached.categories.map((category) => ({
          ...category,
          items:
            cached.items?.filter((item) => item.section_id === category.id) ||
            [],
        }));

      // Background refresh if online
      if (isOnline()) {
        refreshMenuInBackground(restaurantId);
      }

      return categoriesWithItems;
    }

    // STEP 2: No cache available
    if (!isOnline()) {
      logger.warn("[Offline] No cached menu and device is offline");
      return [];
    }

    // STEP 3: Fetch fresh menu
    const menu = await getRestaurantMenu(restaurantId);

    // Cache the menu for future offline use
    if (menu && menu.length > 0) {
      // Flatten structure for caching
      const categories = menu;
      const items = menu.flatMap((category) => category.items);
      await cacheMenu(restaurantId, { categories, items });
    }

    return menu;
  } catch (error) {
    logger.error("[Offline] Error in getRestaurantMenuOffline:", error);

    // Fallback to cache on error
    const cached = await getCachedMenu(restaurantId);
    if (cached && cached.categories) {
      const categoriesWithItems: MenuCategoryWithItems[] =
        cached.categories.map((category) => ({
          ...category,
          items:
            cached.items?.filter((item) => item.section_id === category.id) ||
            [],
        }));
      return categoriesWithItems;
    }

    return [];
  }
}

/**
 * Background refresh for menu (non-blocking)
 * Updates cache silently without affecting UI
 */
async function refreshMenuInBackground(restaurantId: string): Promise<void> {
  try {
    const freshMenu = await getRestaurantMenu(restaurantId);

    if (freshMenu && freshMenu.length > 0) {
      const categories = freshMenu;
      const items = freshMenu.flatMap((category) => category.items);
      await cacheMenu(restaurantId, { categories, items });
      logger.log("[Offline] Menu updated in background for:", restaurantId);
    }
  } catch (error) {
    // Silently fail - don't affect user experience
    logger.error(
      "[Offline] Menu background sync failed (non-critical):",
      error,
    );
  }
}

export async function getMenuVariantsForItems(
  restaurantId: string,
  itemIds: string[],
): Promise<Record<string, MenuItemVariant[]>> {
  if (!restaurantId || itemIds.length === 0) {
    return {};
  }

  if (!isOnline()) {
    const cached = await getCachedMenuVariantsOffline(restaurantId);
    if (!cached) {
      return {};
    }

    const filtered: Record<string, MenuItemVariant[]> = {};
    itemIds.forEach((itemId) => {
      if (cached[itemId]) {
        filtered[itemId] = cached[itemId];
      }
    });
    return filtered;
  }

  try {
    const { data: variants, error } = await supabase
      .from("menu_item_variants")
      .select("*")
      .in("menu_item_id", itemIds)
      .order("sort_order", { ascending: true });

    if (error) throw error;

    const variantsByItemId: Record<string, MenuItemVariant[]> = {};
    (variants || []).forEach((variant) => {
      if (!variantsByItemId[variant.menu_item_id]) {
        variantsByItemId[variant.menu_item_id] = [];
      }
      variantsByItemId[variant.menu_item_id].push(variant);
    });

    await cacheMenuVariants(restaurantId, variantsByItemId);
    return variantsByItemId;
  } catch (error) {
    logger.error(
      "[MenuService] Error fetching menu variants by item IDs:",
      error,
    );
    const cached = await getCachedMenuVariantsOffline(restaurantId);
    if (!cached) {
      return {};
    }
    const filtered: Record<string, MenuItemVariant[]> = {};
    itemIds.forEach((itemId) => {
      if (cached[itemId]) {
        filtered[itemId] = cached[itemId];
      }
    });
    return filtered;
  }
}

// ============================================================================
// MENU ITEM VARIANTS FUNCTIONS
// ============================================================================

/**
 * Fetch menu items with their variants for a specific restaurant
 * @param restaurantId - Restaurant ID
 * @returns Promise<MenuItem[]> - Menu items with their variants populated
 */
export async function getMenuItemsWithVariants(
  restaurantId: string,
): Promise<MenuItem[]> {
  try {
    if (!isOnline()) {
      const cachedMenu = await getCachedMenuOffline(restaurantId);
      if (!cachedMenu?.items || cachedMenu.items.length === 0) {
        return [];
      }

      const availableItems = cachedMenu.items.filter(
        (item) => item.is_available,
      );
      const variantsByItemId = await getMenuVariantsForItems(
        restaurantId,
        availableItems.map((item) => item.id),
      );

      return availableItems.map((item) => ({
        ...item,
        variants: variantsByItemId[item.id] || [],
      }));
    }

    // Fetch all menu items for the restaurant
    const { data: items, error: itemsError } = await supabase
      .from("menu_items")
      .select("*")
      .eq("dining_spot_id", restaurantId)
      .eq("is_available", true)
      .order("display_order", { ascending: true });

    if (itemsError) throw itemsError;

    if (!items || items.length === 0) {
      return [];
    }

    // Get all item IDs
    const itemIds = items.map((item) => item.id);
    const variantsByItemId = await getMenuVariantsForItems(
      restaurantId,
      itemIds,
    );

    const itemsWithVariants: MenuItem[] = items.map((item) => ({
      ...item,
      variants: variantsByItemId[item.id] || [],
    }));

    return itemsWithVariants;
  } catch (error) {
    logger.error(
      "[MenuService] Error fetching menu items with variants:",
      error,
    );
    throw error;
  }
}

/**
 * Fetch variants for a specific menu item
 * @param menuItemId - Menu item ID
 * @returns Promise<MenuItemVariant[]> - Array of variants
 */
export async function getMenuItemVariants(
  menuItemId: string,
): Promise<MenuItemVariant[]> {
  try {
    const { data, error } = await supabase
      .from("menu_item_variants")
      .select("*")
      .eq("menu_item_id", menuItemId)
      .order("sort_order", { ascending: true });

    if (error) throw error;

    return data || [];
  } catch (error) {
    logger.error("[MenuService] Error fetching menu item variants:", error);
    throw error;
  }
}

async function syncMenuItemPriceFromVariants(
  menuItemId: string,
): Promise<string | undefined> {
  const { data: menuItem } = await supabase
    .from("menu_items")
    .select("dining_spot_id")
    .eq("id", menuItemId)
    .maybeSingle();

  const { data: variants, error: variantsError } = await supabase
    .from("menu_item_variants")
    .select("price")
    .eq("menu_item_id", menuItemId);

  if (variantsError) throw variantsError;

  if (!variants || variants.length === 0) {
    return menuItem?.dining_spot_id;
  }

  const numericPrices = variants
    .map((variant) => variant.price)
    .filter((price): price is number => typeof price === "number");

  if (numericPrices.length === 0) {
    return menuItem?.dining_spot_id;
  }

  const minVariantPrice = Math.min(...numericPrices);

  const { error: updateError } = await supabase
    .from("menu_items")
    .update({
      has_variants: true,
      base_price: minVariantPrice,
      price: minVariantPrice,
    })
    .eq("id", menuItemId);

  if (updateError) throw updateError;

  return menuItem?.dining_spot_id;
}

/**
 * Add a new variant to a menu item
 * @param menuItemId - Menu item ID
 * @param variantData - Variant data
 * @returns Promise<MenuItemVariant> - Created variant
 */
export async function addMenuItemVariant(
  menuItemId: string,
  variantData: {
    name: string;
    price: number;
    size_value?: string;
    is_default?: boolean;
    sort_order?: number;
  },
): Promise<MenuItemVariant> {
  try {
    // Input validation
    if (!menuItemId || !menuItemId.trim()) {
      throw new Error("Menu item ID is required");
    }

    if (!variantData.name || !variantData.name.trim()) {
      throw new Error("Variant name is required");
    }

    if (variantData.name.length > 50) {
      throw new Error("Variant name must be 50 characters or less");
    }

    if (typeof variantData.price !== "number" || variantData.price < 0) {
      throw new Error("Valid price is required (must be >= 0)");
    }

    // Check maximum variants limit
    const { data: existingVariants, error: countError } = await supabase
      .from("menu_item_variants")
      .select("id")
      .eq("menu_item_id", menuItemId);

    if (countError) throw countError;

    if (existingVariants && existingVariants.length >= 10) {
      throw new Error("Maximum 10 variants allowed per item");
    }

    // If this is the default variant, get current variant count
    // to set as the first item
    let sortOrder = variantData.sort_order ?? 999;

    if (variantData.is_default) {
      // Use the existing variants count (already fetched above for limit check)
      sortOrder = existingVariants?.length || 0;
    }

    const { data, error } = await supabase
      .from("menu_item_variants")
      .insert({
        menu_item_id: menuItemId,
        name: variantData.name,
        price: variantData.price,
        size_value: variantData.size_value || null,
        is_default: variantData.is_default || false,
        sort_order: sortOrder,
      })
      .select()
      .single();

    if (error) throw error;

    const diningSpotId = await syncMenuItemPriceFromVariants(menuItemId);

    // Clear menu cache for this restaurant
    if (diningSpotId) {
      clearMenuCache(diningSpotId);
    }

    logger.log("[MenuService] Added variant:", data);
    return data;
  } catch (error) {
    logger.error("[MenuService] Error adding menu item variant:", error);
    throw error;
  }
}

/**
 * Update an existing menu item variant
 * @param variantId - Variant ID
 * @param updates - Partial variant data to update
 * @returns Promise<MenuItemVariant> - Updated variant
 */
export async function updateMenuItemVariant(
  variantId: string,
  updates: {
    name?: string;
    price?: number;
    size_value?: string | null;
    is_default?: boolean;
    sort_order?: number;
  },
): Promise<MenuItemVariant> {
  try {
    // Input validation
    if (!variantId || !variantId.trim()) {
      throw new Error("Variant ID is required");
    }

    if (updates.name !== undefined) {
      if (!updates.name.trim()) {
        throw new Error("Variant name cannot be empty");
      }
      if (updates.name.length > 50) {
        throw new Error("Variant name must be 50 characters or less");
      }
    }

    if (updates.price !== undefined) {
      if (typeof updates.price !== "number" || updates.price < 0) {
        throw new Error("Valid price is required (must be >= 0)");
      }
    }

    const sanitizedUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined),
    );

    const { data, error } = await supabase
      .from("menu_item_variants")
      .update(sanitizedUpdates)
      .eq("id", variantId)
      .select()
      .single();

    if (error) throw error;

    const diningSpotId = await syncMenuItemPriceFromVariants(data.menu_item_id);

    // Clear menu cache for this restaurant
    if (diningSpotId) {
      clearMenuCache(diningSpotId);
    }

    logger.log("[MenuService] Updated variant:", data);
    return data;
  } catch (error) {
    logger.error("[MenuService] Error updating menu item variant:", error);
    throw error;
  }
}

/**
 * Delete a menu item variant
 * @param variantId - Variant ID
 * @returns Promise<void>
 */
export async function deleteMenuItemVariant(variantId: string): Promise<void> {
  try {
    // Get the menu_item_id and restaurant_id before deleting
    const { data: variant } = await supabase
      .from("menu_item_variants")
      .select("menu_item_id, menu_item:menu_items(dining_spot_id)")
      .eq("id", variantId)
      .single();

    const { error } = await supabase
      .from("menu_item_variants")
      .delete()
      .eq("id", variantId);

    if (error) throw error;

    // Check if this was the last variant
    if (variant?.menu_item_id) {
      const { data: remainingVariants } = await supabase
        .from("menu_item_variants")
        .select("id")
        .eq("menu_item_id", variant.menu_item_id);

      // If no more variants, update the menu item
      if (!remainingVariants || remainingVariants.length === 0) {
        await supabase
          .from("menu_items")
          .update({ has_variants: false })
          .eq("id", variant.menu_item_id);
      } else {
        await syncMenuItemPriceFromVariants(variant.menu_item_id);
      }

      // Clear menu cache for this restaurant
      const menuItemData = variant.menu_item as unknown as {
        dining_spot_id: string;
      } | null;
      if (menuItemData?.dining_spot_id) {
        clearMenuCache(menuItemData.dining_spot_id);
      }
    }

    logger.log("[MenuService] Deleted variant:", variantId);
  } catch (error) {
    logger.error("[MenuService] Error deleting menu item variant:", error);
    throw error;
  }
}

/**
 * Reorder menu item variants
 * @param variantIds - Array of variant IDs in the desired order
 * @returns Promise<void>
 */
export async function reorderMenuItemVariants(
  variantIds: string[],
): Promise<void> {
  try {
    // Update sort_order for each variant based on its position in the array
    const updates = variantIds.map((id, index) =>
      supabase
        .from("menu_item_variants")
        .update({ sort_order: index })
        .eq("id", id),
    );

    await Promise.all(updates);
    logger.log("[MenuService] Reordered variants");
  } catch (error) {
    logger.error("[MenuService] Error reordering menu item variants:", error);
    throw error;
  }
}

/**
 * Set a variant as the default for its menu item
 * @param variantId - Variant ID to set as default
 * @returns Promise<MenuItemVariant> - Updated variant
 */
export async function setDefaultVariant(
  variantId: string,
): Promise<MenuItemVariant> {
  try {
    // The trigger will automatically unset other defaults
    // We just need to set this one to true
    const { data, error } = await supabase
      .from("menu_item_variants")
      .update({ is_default: true })
      .eq("id", variantId)
      .select()
      .single();

    if (error) throw error;

    logger.log("[MenuService] Set default variant:", data);
    return data;
  } catch (error) {
    logger.error("[MenuService] Error setting default variant:", error);
    throw error;
  }
}

// ============================================================================
// Nutrition Statistics
// ============================================================================

export interface NutritionStats {
  total_items: number;
  items_with_nutrition: number;
  items_without_nutrition: number;
  nutrition_coverage_percent: number;
  items_by_source: {
    api: number;
    manual: number;
    estimated: number;
  };
}

/**
 * Get nutrition statistics for a restaurant's menu items
 * @param restaurantId - Dining spot ID
 * @returns Promise<NutritionStats> - Nutrition coverage statistics
 */
export async function getMenuNutritionStats(
  restaurantId: string,
): Promise<NutritionStats> {
  try {
    // Fetch all menu items for this restaurant
    const { data: items, error } = await supabase
      .from("menu_items")
      .select("id, calories, nutrition_source")
      .eq("dining_spot_id", restaurantId);

    if (error) throw error;

    const totalItems = items?.length || 0;
    const itemsWithNutrition =
      items?.filter((i) => i.calories !== null).length || 0;
    const itemsWithoutNutrition = totalItems - itemsWithNutrition;

    // Count by nutrition source
    const apiCount =
      items?.filter((i) => i.nutrition_source === "api").length || 0;
    const manualCount =
      items?.filter((i) => i.nutrition_source === "manual").length || 0;
    const estimatedCount =
      items?.filter((i) => i.nutrition_source === "estimated").length || 0;

    return {
      total_items: totalItems,
      items_with_nutrition: itemsWithNutrition,
      items_without_nutrition: itemsWithoutNutrition,
      nutrition_coverage_percent:
        totalItems > 0
          ? Math.round((itemsWithNutrition / totalItems) * 100)
          : 0,
      items_by_source: {
        api: apiCount,
        manual: manualCount,
        estimated: estimatedCount,
      },
    };
  } catch (error) {
    logger.error("[MenuService] Error getting nutrition stats:", error);
    return {
      total_items: 0,
      items_with_nutrition: 0,
      items_without_nutrition: 0,
      nutrition_coverage_percent: 0,
      items_by_source: { api: 0, manual: 0, estimated: 0 },
    };
  }
}

/**
 * Get menu items that are missing nutrition data
 * @param restaurantId - Dining spot ID
 * @returns Promise<MenuItem[]> - Items without calories
 */
export async function getItemsMissingNutrition(
  restaurantId: string,
): Promise<MenuItem[]> {
  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .eq("dining_spot_id", restaurantId)
      .is("calories", null)
      .order("name", { ascending: true });

    if (error) throw error;

    return data || [];
  } catch (error) {
    logger.error("[MenuService] Error getting items missing nutrition:", error);
    return [];
  }
}
