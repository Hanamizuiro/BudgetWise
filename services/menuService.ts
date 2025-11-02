import { logger } from '@/utils/logger';
import { isOnline } from './networkDetector';
import { cacheMenu, clearMenuCache, getCachedMenu } from './offlineCache';
import { supabase } from './supabase';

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
    name: string;                    // e.g., "Small", "Regular", "Large"
    price: number;
    size_value: string | null;       // e.g., "75ml", "100ml", "8oz"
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
    dietary_tags: string[] | null;
    spice_level: number | null;
    serving_size: string | null;
    display_order: number;
    has_variants: boolean;           // Indicates if item has multiple variants
    base_price: number;              // Base/starting price (typically lowest variant price)
    variants?: MenuItemVariant[];    // Array of variants (optional, populated when needed)
    created_at: string;
    updated_at: string;
}

export interface MenuCategoryWithItems extends MenuCategory {
    items: MenuItem[];
}

/**
 * Fetch all menu categories with their items for a specific restaurant
 */
export async function getRestaurantMenu(
    restaurantId: string
): Promise<MenuCategoryWithItems[]> {
    try {
        // Fetch categories
        const { data: categories, error: categoriesError } = await supabase
            .from('menu_sections')
            .select('*')
            .eq('dining_spot_id', restaurantId)
            .eq('is_active', true)
            .order('display_order', { ascending: true });

        if (categoriesError) throw categoriesError;

        if (!categories || categories.length === 0) {
            return [];
        }

        // Fetch all items for this restaurant
        const { data: items, error: itemsError } = await supabase
            .from('menu_items')
            .select('*')
            .eq('dining_spot_id', restaurantId)
            .eq('is_available', true)
            .order('display_order', { ascending: true });

        if (itemsError) throw itemsError;

        // Group items by category
        const categoriesWithItems: MenuCategoryWithItems[] = categories.map(
            (category) => ({
                ...category,
                items: items?.filter((item) => item.section_id === category.id) || [],
            })
        );

        return categoriesWithItems;
    } catch (error) {
        logger.error('[Menu] Error fetching restaurant menu:', error);
        throw error;
    }
}

/**
 * Fetch a specific menu category with its items
 */
export async function getMenuCategory(
    categoryId: string
): Promise<MenuCategoryWithItems | null> {
    try {
        const { data: category, error: categoryError } = await supabase
            .from('menu_sections')
            .select('*')
            .eq('id', categoryId)
            .single();

        if (categoryError) throw categoryError;

        const { data: items, error: itemsError } = await supabase
            .from('menu_items')
            .select('*')
            .eq('section_id', categoryId)
            .eq('is_available', true)
            .order('display_order', { ascending: true });

        if (itemsError) throw itemsError;

        return {
            ...category,
            items: items || [],
        };
    } catch (error) {
        logger.error('[Menu] Error fetching menu category:', error);
        throw error;
    }
}

/**
 * Fetch a specific menu item
 */
export async function getMenuItem(itemId: string): Promise<MenuItem | null> {
    try {
        const { data, error } = await supabase
            .from('menu_items')
            .select('*')
            .eq('id', itemId)
            .single();

        if (error) throw error;

        return data;
    } catch (error) {
        logger.error('[Menu] Error fetching menu item:', error);
        throw error;
    }
}

/**
 * Create a new menu category (for restaurant owners)
 */
export async function createMenuCategory(
    restaurantId: string,
    name: string,
    description?: string,
    displayOrder?: number
): Promise<MenuCategory> {
    try {
        const { data, error } = await supabase
            .from('menu_sections')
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
        logger.error('[Menu] Error creating menu category:', error);
        throw error;
    }
}

/**
 * Create a new menu item (for restaurant owners)
 */
export async function createMenuItem(
    categoryId: string,
    restaurantId: string,
    itemData: {
        name: string;
        description?: string;
        price: number;
        image_url?: string;
        dietary_tags?: string[];
        spice_level?: number;
        serving_size?: string;
        display_order?: number;
        is_popular?: boolean;
        is_available?: boolean;
        has_variants?: boolean;
    }
): Promise<MenuItem> {
    try {
        const { data, error } = await supabase
            .from('menu_items')
            .insert({
                section_id: categoryId,
                dining_spot_id: restaurantId,
                ...itemData,
                // Set base_price to the price value (required field)
                base_price: itemData.price,
                // Default has_variants to false if not provided
                has_variants: itemData.has_variants ?? false,
            })
            .select()
            .single();

        if (error) throw error;

        // Clear menu cache for this restaurant
        clearMenuCache(restaurantId);

        return data;
    } catch (error) {
        logger.error('[Menu] Error creating menu item:', error);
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
        description?: string;
        display_order?: number;
        is_active?: boolean;
    }
): Promise<MenuCategory> {
    try {
        const { data, error } = await supabase
            .from('menu_sections')
            .update(updates)
            .eq('id', categoryId)
            .select()
            .single();

        if (error) throw error;

        // Clear menu cache for this restaurant
        if (data?.dining_spot_id) {
            clearMenuCache(data.dining_spot_id);
        }

        return data;
    } catch (error) {
        logger.error('[Menu] Error updating menu category:', error);
        throw error;
    }
}

/**
 * Update a menu item (for restaurant owners)
 */
export async function updateMenuItem(
    itemId: string,
    updates: Partial<Omit<MenuItem, 'id' | 'created_at' | 'updated_at'>>
): Promise<MenuItem> {
    try {
        const { data, error } = await supabase
            .from('menu_items')
            .update(updates)
            .eq('id', itemId)
            .select()
            .single();

        if (error) throw error;

        // Clear menu cache for this restaurant
        if (data?.dining_spot_id) {
            clearMenuCache(data.dining_spot_id);
        }

        return data;
    } catch (error) {
        logger.error('[Menu] Error updating menu item:', error);
        throw error;
    }
}

/**
 * Delete a menu category (for restaurant owners)
 */
export async function deleteMenuCategory(categoryId: string): Promise<void> {
    try {
        logger.log('[Menu] Attempting to delete menu category:', categoryId);
        
        // Get restaurant ID before deleting
        const { data: category } = await supabase
            .from('menu_sections')
            .select('dining_spot_id')
            .eq('id', categoryId)
            .single();
        
        const { error } = await supabase
            .from('menu_sections')
            .delete()
            .eq('id', categoryId);

        if (error) {
            logger.error('[Menu] Delete category error:', error);
            throw error;
        }
        
        // Clear menu cache for this restaurant
        if (category?.dining_spot_id) {
            clearMenuCache(category.dining_spot_id);
        }
        
        logger.log('[Menu] Menu category deleted successfully');
    } catch (error) {
        logger.error('[Menu] Error deleting menu category:', error);
        throw error;
    }
}

/**
 * Delete a menu item (for restaurant owners)
 */
export async function deleteMenuItem(itemId: string): Promise<void> {
    try {
        logger.log('[Menu] Attempting to delete menu item:', itemId);
        
        // Get restaurant ID before deleting
        const { data: item } = await supabase
            .from('menu_items')
            .select('dining_spot_id')
            .eq('id', itemId)
            .single();
        
        const { error } = await supabase
            .from('menu_items')
            .delete()
            .eq('id', itemId);

        if (error) {
            logger.error('[Menu] Delete item error:', error);
            throw error;
        }
        
        // Clear menu cache for this restaurant
        if (item?.dining_spot_id) {
            clearMenuCache(item.dining_spot_id);
        }
        
        logger.log('[Menu] Menu item deleted successfully');
    } catch (error) {
        logger.error('[Menu] Error deleting menu item:', error);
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
    restaurantId: string
): Promise<MenuCategoryWithItems[]> {
    try {
        // STEP 1: Try cache first
        const cached = await getCachedMenu(restaurantId);
        
        if (cached && cached.categories && cached.categories.length > 0) {
            logger.log('[Offline] Using cached menu for restaurant:', restaurantId);
            
            // Transform cached data to expected format
            const categoriesWithItems: MenuCategoryWithItems[] = cached.categories.map(
                (category) => ({
                    ...category,
                    items: cached.items?.filter((item) => item.section_id === category.id) || [],
                })
            );
            
            // Background refresh if online
            if (isOnline()) {
                refreshMenuInBackground(restaurantId);
            }
            
            return categoriesWithItems;
        }

        // STEP 2: No cache available
        if (!isOnline()) {
            logger.warn('[Offline] No cached menu and device is offline');
            return [];
        }

        // STEP 3: Fetch fresh menu
        const menu = await getRestaurantMenu(restaurantId);
        
        // Cache the menu for future offline use
        if (menu && menu.length > 0) {
            // Flatten structure for caching
            const categories = menu;
            const items = menu.flatMap(category => category.items);
            await cacheMenu(restaurantId, { categories, items });
        }
        
        return menu;
    } catch (error) {
        logger.error('[Offline] Error in getRestaurantMenuOffline:', error);
        
        // Fallback to cache on error
        const cached = await getCachedMenu(restaurantId);
        if (cached && cached.categories) {
            const categoriesWithItems: MenuCategoryWithItems[] = cached.categories.map(
                (category) => ({
                    ...category,
                    items: cached.items?.filter((item) => item.section_id === category.id) || [],
                })
            );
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
            const items = freshMenu.flatMap(category => category.items);
            await cacheMenu(restaurantId, { categories, items });
            logger.log('[Offline] Menu updated in background for:', restaurantId);
        }
    } catch (error) {
        // Silently fail - don't affect user experience
        logger.error('[Offline] Menu background sync failed (non-critical):', error);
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
    restaurantId: string
): Promise<MenuItem[]> {
    try {
        // Fetch all menu items for the restaurant
        const { data: items, error: itemsError } = await supabase
            .from('menu_items')
            .select('*')
            .eq('dining_spot_id', restaurantId)
            .eq('is_available', true)
            .order('display_order', { ascending: true });

        if (itemsError) throw itemsError;

        if (!items || items.length === 0) {
            return [];
        }

        // Get all item IDs
        const itemIds = items.map(item => item.id);

        // Fetch all variants for these items
        const { data: variants, error: variantsError } = await supabase
            .from('menu_item_variants')
            .select('*')
            .in('menu_item_id', itemIds)
            .order('sort_order', { ascending: true });

        if (variantsError) throw variantsError;

        // Attach variants to their respective items
        const itemsWithVariants: MenuItem[] = items.map(item => ({
            ...item,
            variants: variants?.filter(v => v.menu_item_id === item.id) || [],
        }));

        return itemsWithVariants;
    } catch (error) {
        logger.error('[MenuService] Error fetching menu items with variants:', error);
        throw error;
    }
}

/**
 * Fetch variants for a specific menu item
 * @param menuItemId - Menu item ID
 * @returns Promise<MenuItemVariant[]> - Array of variants
 */
export async function getMenuItemVariants(
    menuItemId: string
): Promise<MenuItemVariant[]> {
    try {
        const { data, error } = await supabase
            .from('menu_item_variants')
            .select('*')
            .eq('menu_item_id', menuItemId)
            .order('sort_order', { ascending: true });

        if (error) throw error;

        return data || [];
    } catch (error) {
        logger.error('[MenuService] Error fetching menu item variants:', error);
        throw error;
    }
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
    }
): Promise<MenuItemVariant> {
    try {
        // Input validation
        if (!menuItemId || !menuItemId.trim()) {
            throw new Error('Menu item ID is required');
        }
        
        if (!variantData.name || !variantData.name.trim()) {
            throw new Error('Variant name is required');
        }
        
        if (variantData.name.length > 50) {
            throw new Error('Variant name must be 50 characters or less');
        }
        
        if (typeof variantData.price !== 'number' || variantData.price < 0) {
            throw new Error('Valid price is required (must be >= 0)');
        }
        
        // Check maximum variants limit
        const { data: existingVariants, error: countError } = await supabase
            .from('menu_item_variants')
            .select('id')
            .eq('menu_item_id', menuItemId);
        
        if (countError) throw countError;
        
        if (existingVariants && existingVariants.length >= 10) {
            throw new Error('Maximum 10 variants allowed per item');
        }

        // If this is the default variant, get current variant count
        // to set as the first item
        let sortOrder = variantData.sort_order ?? 999;
        
        if (variantData.is_default) {
            // Use the existing variants count (already fetched above for limit check)
            sortOrder = existingVariants?.length || 0;
        }

        const { data, error } = await supabase
            .from('menu_item_variants')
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

        // Update the menu item to indicate it has variants
        const { data: menuItem } = await supabase
            .from('menu_items')
            .update({ has_variants: true })
            .eq('id', menuItemId)
            .select('dining_spot_id')
            .single();

        // Clear menu cache for this restaurant
        if (menuItem?.dining_spot_id) {
            clearMenuCache(menuItem.dining_spot_id);
        }

        logger.log('[MenuService] Added variant:', data);
        return data;
    } catch (error) {
        logger.error('[MenuService] Error adding menu item variant:', error);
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
        size_value?: string;
        is_default?: boolean;
        sort_order?: number;
    }
): Promise<MenuItemVariant> {
    try {
        // Input validation
        if (!variantId || !variantId.trim()) {
            throw new Error('Variant ID is required');
        }
        
        if (updates.name !== undefined) {
            if (!updates.name.trim()) {
                throw new Error('Variant name cannot be empty');
            }
            if (updates.name.length > 50) {
                throw new Error('Variant name must be 50 characters or less');
            }
        }
        
        if (updates.price !== undefined) {
            if (typeof updates.price !== 'number' || updates.price < 0) {
                throw new Error('Valid price is required (must be >= 0)');
            }
        }
        
        const { data, error } = await supabase
            .from('menu_item_variants')
            .update(updates)
            .eq('id', variantId)
            .select('*, menu_item:menu_items(dining_spot_id)')
            .single();

        if (error) throw error;

        // Clear menu cache for this restaurant
        const menuItemData = data.menu_item as any;
        if (menuItemData?.dining_spot_id) {
            clearMenuCache(menuItemData.dining_spot_id);
        }

        logger.log('[MenuService] Updated variant:', data);
        return data;
    } catch (error) {
        logger.error('[MenuService] Error updating menu item variant:', error);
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
            .from('menu_item_variants')
            .select('menu_item_id, menu_item:menu_items(dining_spot_id)')
            .eq('id', variantId)
            .single();

        const { error } = await supabase
            .from('menu_item_variants')
            .delete()
            .eq('id', variantId);

        if (error) throw error;

        // Check if this was the last variant
        if (variant?.menu_item_id) {
            const { data: remainingVariants } = await supabase
                .from('menu_item_variants')
                .select('id')
                .eq('menu_item_id', variant.menu_item_id);

            // If no more variants, update the menu item
            if (!remainingVariants || remainingVariants.length === 0) {
                await supabase
                    .from('menu_items')
                    .update({ has_variants: false })
                    .eq('id', variant.menu_item_id);
            }
            
            // Clear menu cache for this restaurant
            const menuItemData = variant.menu_item as any;
            if (menuItemData?.dining_spot_id) {
                clearMenuCache(menuItemData.dining_spot_id);
            }
        }

        logger.log('[MenuService] Deleted variant:', variantId);
    } catch (error) {
        logger.error('[MenuService] Error deleting menu item variant:', error);
        throw error;
    }
}

/**
 * Reorder menu item variants
 * @param variantIds - Array of variant IDs in the desired order
 * @returns Promise<void>
 */
export async function reorderMenuItemVariants(
    variantIds: string[]
): Promise<void> {
    try {
        // Update sort_order for each variant based on its position in the array
        const updates = variantIds.map((id, index) =>
            supabase
                .from('menu_item_variants')
                .update({ sort_order: index })
                .eq('id', id)
        );

        await Promise.all(updates);
        logger.log('[MenuService] Reordered variants');
    } catch (error) {
        logger.error('[MenuService] Error reordering menu item variants:', error);
        throw error;
    }
}

/**
 * Set a variant as the default for its menu item
 * @param variantId - Variant ID to set as default
 * @returns Promise<MenuItemVariant> - Updated variant
 */
export async function setDefaultVariant(
    variantId: string
): Promise<MenuItemVariant> {
    try {
        // The trigger will automatically unset other defaults
        // We just need to set this one to true
        const { data, error } = await supabase
            .from('menu_item_variants')
            .update({ is_default: true })
            .eq('id', variantId)
            .select()
            .single();

        if (error) throw error;

        logger.log('[MenuService] Set default variant:', data);
        return data;
    } catch (error) {
        logger.error('[MenuService] Error setting default variant:', error);
        throw error;
    }
}
