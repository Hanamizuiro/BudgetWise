import { logger } from '@/utils/logger';
import { supabase } from './supabase';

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
export async function getPriceHistory(restaurantId: string): Promise<PriceHistoryRecord[]> {
    try {
        const { data, error } = await supabase
            .from('menu_item_price_history')
            .select(`
                id,
                menu_item_id,
                old_price,
                new_price,
                changed_at,
                changed_by,
                menu_items!inner (
                    name,
                    dining_spot_id
                )
            `)
            .eq('menu_items.dining_spot_id', restaurantId)
            .order('changed_at', { ascending: false })
            .limit(100);

        if (error) {
            logger.error('[PriceHistory] Error fetching price history:', error);
            return [];
        }

        return (data || []).map((record: any) => ({
            id: record.id,
            menu_item_id: record.menu_item_id,
            menu_item_name: record.menu_items?.name || 'Unknown Item',
            old_price: record.old_price,
            new_price: record.new_price,
            price_change: record.new_price - record.old_price,
            price_change_percent: record.old_price > 0 
                ? ((record.new_price - record.old_price) / record.old_price) * 100 
                : 0,
            changed_at: record.changed_at,
            changed_by: record.changed_by,
            changed_by_email: null,
        }));
    } catch (error) {
        logger.error('[PriceHistory] Unexpected error:', error);
        return [];
    }
}

/**
 * Get price history for a specific menu item
 */
export async function getMenuItemPriceHistory(menuItemId: string): Promise<PriceHistoryRecord[]> {
    try {
        const { data, error } = await supabase
            .from('menu_item_price_history')
            .select(`
                id,
                menu_item_id,
                old_price,
                new_price,
                changed_at,
                changed_by,
                menu_items!inner (
                    name
                )
            `)
            .eq('menu_item_id', menuItemId)
            .order('changed_at', { ascending: false });

        if (error) {
            logger.error('[PriceHistory] Error fetching item price history:', error);
            return [];
        }

        return (data || []).map((record: any) => ({
            id: record.id,
            menu_item_id: record.menu_item_id,
            menu_item_name: record.menu_items?.name || 'Unknown Item',
            old_price: record.old_price,
            new_price: record.new_price,
            price_change: record.new_price - record.old_price,
            price_change_percent: record.old_price > 0 
                ? ((record.new_price - record.old_price) / record.old_price) * 100 
                : 0,
            changed_at: record.changed_at,
            changed_by: record.changed_by,
            changed_by_email: null,
        }));
    } catch (error) {
        logger.error('[PriceHistory] Unexpected error:', error);
        return [];
    }
}
