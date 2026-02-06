/**
 * Real-time Synchronization Service
 * 
 * Provides real-time data synchronization across the app when admin makes updates.
 * Uses Supabase real-time subscriptions for efficient updates.
 * 
 * Features:
 * - Automatic refresh when dining spots are created/updated/deleted
 * - Automatic refresh when menu items are modified
 * - Debounced updates to prevent excessive re-renders
 * - Memory leak prevention with proper cleanup
 * - Type-safe event handlers
 */

import { TIMING } from '@/constants/config';
import { logger } from '@/utils/logger';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

// Event types for type safety
export type RealtimeEventType = 'INSERT' | 'UPDATE' | 'DELETE';

export interface RealtimePayload<T = unknown> {
    eventType: RealtimeEventType;
    new: T | null;
    old: T | null;
    table: string;
}

// Callback type for subscribers
export type RealtimeCallback<T = unknown> = (payload: RealtimePayload<T>) => void;

/**
 * Debounce helper with cleanup to prevent memory leaks
 * Returns a debounced function with a cancel method
 */
interface DebouncedFunction<T extends (...args: unknown[]) => unknown> {
    (...args: Parameters<T>): void;
    cancel: () => void;
}

function debounce<T extends (...args: unknown[]) => unknown>(
    func: T,
    delay: number
): DebouncedFunction<T> {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const debouncedFn = (...args: Parameters<T>) => {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }

        timeoutId = setTimeout(() => {
            func(...args);
            timeoutId = null;
        }, delay);
    };

    // Add cancel method for cleanup
    debouncedFn.cancel = () => {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
    };

    return debouncedFn as DebouncedFunction<T>;
}

// Track debounced callbacks per channel for cleanup
const channelDebouncedCallbacks = new Map<RealtimeChannel, DebouncedFunction<(...args: unknown[]) => unknown>>();

/**
 * Subscribe to dining_spots table changes
 * 
 * @param callback Function to call when data changes
 * @returns RealtimeChannel for cleanup
 */
export function subscribeToDiningSpotsChanges(
    callback: RealtimeCallback
): RealtimeChannel {
    logger.log('[RealtimeSync] Subscribing to dining_spots changes');

    // Debounce the callback to prevent excessive updates
    const debouncedCallback = debounce(callback, TIMING.DEBOUNCE_DELAY);

    const channel = supabase
        .channel('dining_spots_changes')
        .on(
            'postgres_changes',
            {
                event: '*', // Listen to all events (INSERT, UPDATE, DELETE)
                schema: 'public',
                table: 'dining_spots',
            },
            (payload) => {
                logger.log('[RealtimeSync] Dining spots change detected:', payload.eventType);
                
                const realtimePayload: RealtimePayload = {
                    eventType: payload.eventType as RealtimeEventType,
                    new: payload.new || null,
                    old: payload.old || null,
                    table: 'dining_spots',
                };

                debouncedCallback(realtimePayload);
            }
        )
        .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
                logger.log('[RealtimeSync] Successfully subscribed to dining_spots');
            } else if (status === 'CHANNEL_ERROR') {
                // Realtime not enabled - this is non-critical, app will work with manual refresh
                if (err?.message?.includes('mismatch between server and client bindings')) {
                    logger.info('[RealtimeSync] Realtime not enabled for dining_spots (manual refresh required)');
                } else {
                    logger.warn('[RealtimeSync] Error subscribing to dining_spots:', err?.message || 'Unknown error');
                }
            } else if (status === 'TIMED_OUT') {
                logger.info('[RealtimeSync] Subscription to dining_spots timed out (non-critical)');
            } else if (status === 'CLOSED') {
                logger.log('[RealtimeSync] Subscription to dining_spots closed');
            }
        });

    // Track debounced callback for cleanup
    channelDebouncedCallbacks.set(channel, debouncedCallback);

    return channel;
}

/**
 * Subscribe to menu_items table changes
 * 
 * @param callback Function to call when data changes
 * @returns RealtimeChannel for cleanup
 */
export function subscribeToMenuItemsChanges(
    callback: RealtimeCallback
): RealtimeChannel {
    logger.log('[RealtimeSync] Subscribing to menu_items changes');

    const debouncedCallback = debounce(callback, TIMING.DEBOUNCE_DELAY);

    const channel = supabase
        .channel('menu_items_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'menu_items',
            },
            (payload) => {
                logger.log('[RealtimeSync] Menu items change detected:', payload.eventType);
                
                const realtimePayload: RealtimePayload = {
                    eventType: payload.eventType as RealtimeEventType,
                    new: payload.new || null,
                    old: payload.old || null,
                    table: 'menu_items',
                };

                debouncedCallback(realtimePayload);
            }
        )
        .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
                logger.log('[RealtimeSync] Successfully subscribed to menu_items');
            } else if (status === 'CHANNEL_ERROR') {
                logger.warn('[RealtimeSync] Error subscribing to menu_items:', err?.message || 'Unknown error');
                if (err?.message?.includes('mismatch between server and client bindings')) {
                    logger.warn('[RealtimeSync] Realtime replication not enabled for menu_items table.');
                    logger.warn('[RealtimeSync] Real-time updates disabled. Manual refresh will be required.');
                }
            } else if (status === 'TIMED_OUT') {
                logger.warn('[RealtimeSync] Subscription to menu_items timed out');
            } else if (status === 'CLOSED') {
                logger.log('[RealtimeSync] Subscription to menu_items closed');
            }
        });

    // Track debounced callback for cleanup
    channelDebouncedCallbacks.set(channel, debouncedCallback);

    return channel;
}

/**
 * Subscribe to menu_categories table changes
 * 
 * @param callback Function to call when data changes
 * @returns RealtimeChannel for cleanup
 */
export function subscribeToMenuCategoriesChanges(
    callback: RealtimeCallback
): RealtimeChannel {
    logger.log('[RealtimeSync] Subscribing to menu_categories changes');

    const debouncedCallback = debounce(callback, TIMING.DEBOUNCE_DELAY);

    const channel = supabase
        .channel('menu_categories_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'menu_categories',
            },
            (payload) => {
                logger.log('[RealtimeSync] Menu categories change detected:', payload.eventType);
                
                const realtimePayload: RealtimePayload = {
                    eventType: payload.eventType as RealtimeEventType,
                    new: payload.new || null,
                    old: payload.old || null,
                    table: 'menu_categories',
                };

                debouncedCallback(realtimePayload);
            }
        )
        .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
                logger.log('[RealtimeSync] Successfully subscribed to menu_categories');
            } else if (status === 'CHANNEL_ERROR') {
                logger.warn('[RealtimeSync] Error subscribing to menu_categories:', err?.message || 'Unknown error');
                if (err?.message?.includes('mismatch between server and client bindings')) {
                    logger.warn('[RealtimeSync] Realtime replication not enabled for menu_categories table.');
                    logger.warn('[RealtimeSync] Real-time updates disabled. Manual refresh will be required.');
                }
            } else if (status === 'TIMED_OUT') {
                logger.warn('[RealtimeSync] Subscription to menu_categories timed out');
            } else if (status === 'CLOSED') {
                logger.log('[RealtimeSync] Subscription to menu_categories closed');
            }
        });

    // Track debounced callback for cleanup
    channelDebouncedCallbacks.set(channel, debouncedCallback);

    return channel;
}

/**
 * Subscribe to menu_item_variants table changes
 * 
 * @param callback Function to call when data changes
 * @returns RealtimeChannel for cleanup
 */
export function subscribeToMenuItemVariantsChanges(
    callback: RealtimeCallback
): RealtimeChannel {
    logger.log('[RealtimeSync] Subscribing to menu_item_variants changes');

    const debouncedCallback = debounce(callback, TIMING.DEBOUNCE_DELAY);

    const channel = supabase
        .channel('menu_item_variants_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'menu_item_variants',
            },
            (payload) => {
                logger.log('[RealtimeSync] Menu item variants change detected:', payload.eventType);
                
                const realtimePayload: RealtimePayload = {
                    eventType: payload.eventType as RealtimeEventType,
                    new: payload.new || null,
                    old: payload.old || null,
                    table: 'menu_item_variants',
                };

                debouncedCallback(realtimePayload);
            }
        )
        .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
                logger.log('[RealtimeSync] Successfully subscribed to menu_item_variants');
            } else if (status === 'CHANNEL_ERROR') {
                logger.warn('[RealtimeSync] Error subscribing to menu_item_variants:', err?.message || 'Unknown error');
                if (err?.message?.includes('mismatch between server and client bindings')) {
                    logger.warn('[RealtimeSync] Realtime replication not enabled for menu_item_variants table.');
                    logger.warn('[RealtimeSync] Real-time updates disabled. Manual refresh will be required.');
                }
            } else if (status === 'TIMED_OUT') {
                logger.warn('[RealtimeSync] Subscription to menu_item_variants timed out');
            } else if (status === 'CLOSED') {
                logger.log('[RealtimeSync] Subscription to menu_item_variants closed');
            }
        });

    // Track debounced callback for cleanup
    channelDebouncedCallbacks.set(channel, debouncedCallback);

    return channel;
}

/**
 * Subscribe to reviews table changes
 * Updates ratings and review counts in real-time
 * 
 * @param callback Function to call when data changes
 * @returns RealtimeChannel for cleanup
 */
export function subscribeToReviewsChanges(
    callback: RealtimeCallback
): RealtimeChannel {
    logger.log('[RealtimeSync] Subscribing to reviews changes');

    const debouncedCallback = debounce(callback, TIMING.DEBOUNCE_DELAY);

    const channel = supabase
        .channel('reviews_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'reviews',
            },
            (payload) => {
                logger.log('[RealtimeSync] Reviews change detected:', payload.eventType);
                
                const realtimePayload: RealtimePayload = {
                    eventType: payload.eventType as RealtimeEventType,
                    new: payload.new || null,
                    old: payload.old || null,
                    table: 'reviews',
                };

                debouncedCallback(realtimePayload);
            }
        )
        .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
                logger.log('[RealtimeSync] Successfully subscribed to reviews');
            } else if (status === 'CHANNEL_ERROR') {
                logger.warn('[RealtimeSync] Error subscribing to reviews:', err?.message || 'Unknown error');
                if (err?.message?.includes('mismatch between server and client bindings')) {
                    logger.warn('[RealtimeSync] Realtime replication not enabled for reviews table.');
                    logger.warn('[RealtimeSync] Real-time updates disabled. Manual refresh will be required.');
                }
            } else if (status === 'TIMED_OUT') {
                logger.warn('[RealtimeSync] Subscription to reviews timed out');
            } else if (status === 'CLOSED') {
                logger.log('[RealtimeSync] Subscription to reviews closed');
            }
        });

    // Track debounced callback for cleanup
    channelDebouncedCallbacks.set(channel, debouncedCallback);

    return channel;
}

/**
 * Unsubscribe from a realtime channel and cancel associated debounced callbacks
 * 
 * @param channel The channel to unsubscribe from
 */
export async function unsubscribeChannel(channel: RealtimeChannel | null): Promise<void> {
    if (!channel) return;

    try {
        logger.log('[RealtimeSync] Unsubscribing from channel:', channel.topic);

        // Cancel any debounced callbacks associated with this channel
        const debouncedFn = channelDebouncedCallbacks.get(channel);
        if (debouncedFn) {
            debouncedFn.cancel();
            channelDebouncedCallbacks.delete(channel);
        }

        await supabase.removeChannel(channel);
        logger.log('[RealtimeSync] Successfully unsubscribed');
    } catch (error) {
        logger.error('[RealtimeSync] Error unsubscribing:', error);
    }
}

/**
 * Subscribe to all relevant changes for a complete app refresh
 * Returns an array of channels for bulk cleanup
 * 
 * @param onDiningSpotsChange Callback for dining spots changes
 * @param onMenuChange Callback for menu changes (items, categories, or variants)
 * @param onReviewsChange Callback for reviews changes
 * @returns Array of RealtimeChannels for cleanup
 */
export function subscribeToAllChanges(
    onDiningSpotsChange: RealtimeCallback,
    onMenuChange: RealtimeCallback,
    onReviewsChange: RealtimeCallback
): RealtimeChannel[] {
    const channels: RealtimeChannel[] = [];

    try {
        channels.push(subscribeToDiningSpotsChanges(onDiningSpotsChange));
        channels.push(subscribeToMenuItemsChanges(onMenuChange));
        channels.push(subscribeToMenuCategoriesChanges(onMenuChange));
        channels.push(subscribeToMenuItemVariantsChanges(onMenuChange));
        channels.push(subscribeToReviewsChanges(onReviewsChange));

        logger.log('[RealtimeSync] Subscribed to all changes');
    } catch (error) {
        logger.error('[RealtimeSync] Error subscribing to all changes:', error);
    }

    return channels;
}

/**
 * Cleanup all subscriptions
 * 
 * @param channels Array of channels to cleanup
 */
export async function cleanupAllSubscriptions(channels: RealtimeChannel[]): Promise<void> {
    logger.log('[RealtimeSync] Cleaning up all subscriptions');
    
    await Promise.all(
        channels.map(channel => unsubscribeChannel(channel))
    );
    
    logger.log('[RealtimeSync] All subscriptions cleaned up');
}
