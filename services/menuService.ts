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

export interface MenuItem {
    id: string;
    category_id: string;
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
            .from('menu_categories')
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
                items: items?.filter((item) => item.category_id === category.id) || [],
            })
        );

        return categoriesWithItems;
    } catch (error) {
        console.error('Error fetching restaurant menu:', error);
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
            .from('menu_categories')
            .select('*')
            .eq('id', categoryId)
            .single();

        if (categoryError) throw categoryError;

        const { data: items, error: itemsError } = await supabase
            .from('menu_items')
            .select('*')
            .eq('category_id', categoryId)
            .eq('is_available', true)
            .order('display_order', { ascending: true });

        if (itemsError) throw itemsError;

        return {
            ...category,
            items: items || [],
        };
    } catch (error) {
        console.error('Error fetching menu category:', error);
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
        console.error('Error fetching menu item:', error);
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
            .from('menu_categories')
            .insert({
                dining_spot_id: restaurantId,
                name,
                description,
                display_order: displayOrder ?? 0,
            })
            .select()
            .single();

        if (error) throw error;

        return data;
    } catch (error) {
        console.error('Error creating menu category:', error);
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
    }
): Promise<MenuItem> {
    try {
        const { data, error } = await supabase
            .from('menu_items')
            .insert({
                category_id: categoryId,
                dining_spot_id: restaurantId,
                ...itemData,
            })
            .select()
            .single();

        if (error) throw error;

        return data;
    } catch (error) {
        console.error('Error creating menu item:', error);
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
            .from('menu_categories')
            .update(updates)
            .eq('id', categoryId)
            .select()
            .single();

        if (error) throw error;

        return data;
    } catch (error) {
        console.error('Error updating menu category:', error);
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

        return data;
    } catch (error) {
        console.error('Error updating menu item:', error);
        throw error;
    }
}

/**
 * Delete a menu category (for restaurant owners)
 */
export async function deleteMenuCategory(categoryId: string): Promise<void> {
    try {
        const { error } = await supabase
            .from('menu_categories')
            .delete()
            .eq('id', categoryId);

        if (error) throw error;
    } catch (error) {
        console.error('Error deleting menu category:', error);
        throw error;
    }
}

/**
 * Delete a menu item (for restaurant owners)
 */
export async function deleteMenuItem(itemId: string): Promise<void> {
    try {
        const { error } = await supabase
            .from('menu_items')
            .delete()
            .eq('id', itemId);

        if (error) throw error;
    } catch (error) {
        console.error('Error deleting menu item:', error);
        throw error;
    }
}
