import { AllergenBadges } from '@/components/features/restaurant/AllergenBadges';
import { CalorieDisplay } from '@/components/features/restaurant/CalorieDisplay';
import { NutritionalInfoModal } from '@/components/features/restaurant/NutritionalInfoModal';
import { SmartFoodDescription } from '@/components/features/restaurant/SmartFoodDescription';
import { useTheme } from '@/contexts/ThemeContext';
import { getRestaurantMenuOffline, MenuCategoryWithItems, MenuItem, MenuItemVariant } from '@/services/menuService';
import { subscribeToMenuCategoriesChanges, subscribeToMenuItemsChanges, subscribeToMenuItemVariantsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import { supabase } from '@/services/supabase';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { Ionicons } from '@expo/vector-icons';
import { RealtimeChannel } from '@supabase/supabase-js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface MenuTabProps {
    restaurantId: string;
    useBottomSheet?: boolean; // Whether this is used in BottomSheet context
    highlightedItemId?: string; // Menu item to highlight and scroll to
}

export default function MenuTab({ restaurantId, useBottomSheet = true, highlightedItemId }: MenuTabProps) {
    const { theme } = useTheme();
    const [menuCategories, setMenuCategories] = useState<MenuCategoryWithItems[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({}); // itemId -> variantId
    const [itemVariants, setItemVariants] = useState<Record<string, MenuItemVariant[]>>({}); // itemId -> variants[]
    const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(null);
    const [isNutritionalModalVisible, setIsNutritionalModalVisible] = useState(false);
    const [highlightedItem, setHighlightedItem] = useState<string | null>(highlightedItemId || null);
    const scrollViewRef = useRef<ScrollView>(null);
    const itemRefsMap = useRef<Record<string, View | null>>({});
    
    // Timeout refs for cleanup (prevents memory leaks)
    const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    
    // Real-time sync refs
    const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

    const fetchMenu = useCallback(async () => {
        let isMounted = true;
        
        try {
            setLoading(true);
            // Use offline-enabled function
            const menu = await getRestaurantMenuOffline(restaurantId);
            
            if (!isMounted) return;
            setMenuCategories(menu);
            
            // Load variants for items that have them - OPTIMIZED: Batch loading
            const variantsMap: Record<string, MenuItemVariant[]> = {};
            const defaultSelectionsMap: Record<string, string> = {};
            
            // Collect all items with variants
            const itemsWithVariants: { id: string }[] = [];
            for (const category of menu) {
                for (const item of category.items) {
                    if (item.has_variants) {
                        itemsWithVariants.push({ id: item.id });
                    }
                }
            }
            
            // Batch load all variants in a single query
            if (itemsWithVariants.length > 0) {
                try {
                    const itemIds = itemsWithVariants.map(item => item.id);
                    const { data: allVariants, error } = await supabase
                        .from('menu_item_variants')
                        .select('*')
                        .in('menu_item_id', itemIds)
                        .order('sort_order', { ascending: true });
                    
                    if (error) throw error;
                    
                    if (!isMounted) return;
                    
                    // Group variants by menu_item_id
                    if (allVariants) {
                        for (const variant of allVariants) {
                            if (!variantsMap[variant.menu_item_id]) {
                                variantsMap[variant.menu_item_id] = [];
                            }
                            variantsMap[variant.menu_item_id].push(variant);
                            
                            // Set default selections
                            if (variant.is_default) {
                                defaultSelectionsMap[variant.menu_item_id] = variant.id;
                            }
                        }
                        
                        // If no default was set, use first variant
                        for (const itemId in variantsMap) {
                            if (!defaultSelectionsMap[itemId] && variantsMap[itemId].length > 0) {
                                defaultSelectionsMap[itemId] = variantsMap[itemId][0].id;
                            }
                        }
                    }
                } catch (error) {
                    logger.error('[MenuTab] Error loading variants in batch:', error);
                }
            }
            
            if (!isMounted) return;
            setItemVariants(variantsMap);
            setSelectedVariants(defaultSelectionsMap);
        } catch (error) {
            logger.error('[MenuTab] Error fetching menu:', error);
        } finally {
            if (isMounted) {
                setLoading(false);
            }
        }
        
        return () => { isMounted = false; };
    }, [restaurantId]);

    useEffect(() => {
        fetchMenu();
    }, [fetchMenu]);

    // Auto-scroll to highlighted item after menu loads
    useEffect(() => {
        if (highlightedItemId && !loading && menuCategories.length > 0) {
            // Small delay to ensure layout is complete
            const timer = setTimeout(() => {
                const itemRef = itemRefsMap.current[highlightedItemId];
                if (itemRef && scrollViewRef.current) {
                    itemRef.measureLayout(
                        scrollViewRef.current as any,
                        (_left, top) => {
                            scrollViewRef.current?.scrollTo({ y: top - 20, animated: true });
                        },
                        () => logger.warn('[MenuTab] Failed to measure highlighted item')
                    );
                }
                
                // Clear highlight after 2 seconds - store in ref for cleanup
                highlightTimerRef.current = setTimeout(() => setHighlightedItem(null), 2000);
            }, 300);

            return () => {
                clearTimeout(timer);
                // Also clear inner highlight timer to prevent memory leak
                if (highlightTimerRef.current) {
                    clearTimeout(highlightTimerRef.current);
                    highlightTimerRef.current = null;
                }
            };
        }
    }, [highlightedItemId, loading, menuCategories]);

    // Real-time synchronization: Refresh menu when admin updates it
    useEffect(() => {
        logger.log('[MenuTab] Setting up real-time subscriptions for restaurant:', restaurantId);

        // Subscribe to menu items changes
        const menuItemsChannel = subscribeToMenuItemsChanges((payload) => {
            logger.log('[MenuTab] Menu item changed, refreshing menu:', payload.eventType);
            // Only refresh if the change is for this restaurant
            const item = payload.new || payload.old;
            if (item && (item as any).dining_spot_id === restaurantId) {
                fetchMenu();
            }
        });

        // Subscribe to menu categories changes
        const categoriesChannel = subscribeToMenuCategoriesChanges((payload) => {
            logger.log('[MenuTab] Menu category changed, refreshing menu:', payload.eventType);
            // Only refresh if the change is for this restaurant
            const category = payload.new || payload.old;
            if (category && (category as any).dining_spot_id === restaurantId) {
                fetchMenu();
            }
        });

        // Subscribe to menu item variants changes
        const variantsChannel = subscribeToMenuItemVariantsChanges((payload) => {
            logger.log('[MenuTab] Menu item variant changed, refreshing menu:', payload.eventType);
            // Refresh menu when variants are added/updated/deleted
            fetchMenu();
        });

        realtimeChannelsRef.current = [menuItemsChannel, categoriesChannel, variantsChannel];

        // Cleanup subscriptions on unmount
        return () => {
            logger.log('[MenuTab] Cleaning up real-time subscriptions');
            realtimeChannelsRef.current.forEach(channel => {
                unsubscribeChannel(channel);
            });
            realtimeChannelsRef.current = [];
        };
    }, [restaurantId, fetchMenu]);

    // Helper function to get current price for an item
    const getCurrentPrice = (itemId: string, basePrice: number): number => {
        if (!itemVariants[itemId] || itemVariants[itemId].length === 0) {
            return basePrice;
        }
        
        const selectedVariantId = selectedVariants[itemId];
        if (!selectedVariantId) {
            return basePrice;
        }
        
        const variant = itemVariants[itemId].find(v => v.id === selectedVariantId);
        return variant ? variant.price : basePrice;
    };

    const renderHeader = () => (
        <>
            {menuCategories.length === 0 && !loading && (
                <View style={[styles.noticeCard, { backgroundColor: theme.colors.primaryLight, borderColor: theme.colors.primary }]}>
                    <Ionicons name="information-circle" size={24} color={theme.colors.primary} />
                    <Text style={[styles.noticeText, { color: theme.colors.primary }]}>
                        Menu not available yet. Restaurant owners can add their menu soon!
                    </Text>
                </View>
            )}
        </>
    );

    const renderCategory = ({ item: category }: { item: MenuCategoryWithItems }) => (
        <View style={styles.categorySection}>
            <View style={styles.categoryHeader}>
                <Ionicons name="restaurant" size={20} color={theme.colors.primary} />
                <Text style={[styles.categoryName, { color: theme.colors.text }]}>
                    {category.name}
                </Text>
            </View>
            {category.description && (
                <Text style={[styles.categoryDescription, { color: theme.colors.textSecondary }]}>
                    {category.description}
                </Text>
            )}

            {category.items.map((item) => {
                const variants = itemVariants[item.id] || [];
                const hasVariants = item.has_variants && variants.length > 0;
                const currentPrice = hasVariants 
                    ? getCurrentPrice(item.id, item.base_price || item.price)
                    : item.price;
                
                const isHighlighted = highlightedItem === item.id;
                
                return (
                    <View 
                        key={item.id}
                        ref={ref => {
                            if (ref) {
                                itemRefsMap.current[item.id] = ref;
                            }
                        }}
                        style={[
                            styles.menuItem, 
                            { 
                                backgroundColor: isHighlighted ? theme.colors.primary + '10' : theme.colors.surface,
                                borderColor: isHighlighted ? theme.colors.primary : theme.colors.border,
                                borderWidth: isHighlighted ? 2 : 1,
                            }
                        ]}
                    >
                        <View style={styles.itemHeader}>
                            <View style={styles.itemTitleRow}>
                                <Text style={[styles.itemName, { color: theme.colors.text }]}>
                                    {item.name}
                                </Text>
                                {item.is_popular && (
                                    <View style={[styles.popularBadge, { backgroundColor: theme.colors.primary }]}>
                                        <Ionicons name="star" size={12} color="#fff" />
                                        <Text style={styles.popularText}>Popular</Text>
                                    </View>
                                )}
                            </View>
                            <Text style={[styles.itemPrice, { color: theme.colors.primary }]}>
                                {hasVariants ? 'from ' : ''}₱{currentPrice.toFixed(0)}
                            </Text>
                        </View>
                        
                        {/* Variant Selector */}
                        {hasVariants && (
                            <View style={styles.variantSelector}>
                                <Text style={[styles.variantLabel, { color: theme.colors.textSecondary }]}>
                                    Select Size:
                                </Text>
                                <ScrollView 
                                    horizontal 
                                    showsHorizontalScrollIndicator={false}
                                    style={styles.variantOptions}
                                >
                                    {variants.map((variant) => {
                                        const isSelected = selectedVariants[item.id] === variant.id;
                                        return (
                                            <TouchableOpacity
                                                key={variant.id}
                                                style={[
                                                    styles.variantOption,
                                                    {
                                                        backgroundColor: isSelected 
                                                            ? theme.colors.primary 
                                                            : theme.colors.background,
                                                        borderColor: isSelected 
                                                            ? theme.colors.primary 
                                                            : theme.colors.border,
                                                    }
                                                ]}
                                                onPress={() => setSelectedVariants(prev => ({
                                                    ...prev,
                                                    [item.id]: variant.id
                                                }))}
                                            >
                                                <Text style={[
                                                    styles.variantOptionText,
                                                    { 
                                                        color: isSelected 
                                                            ? '#FFF' 
                                                            : theme.colors.text 
                                                    }
                                                ]}>
                                                    {variant.name}
                                                    {variant.size_value ? ` (${variant.size_value})` : ''}
                                                </Text>
                                                <Text style={[
                                                    styles.variantPrice,
                                                    { 
                                                        color: isSelected 
                                                            ? '#FFF' 
                                                            : theme.colors.primary 
                                                    }
                                                ]}>
                                                    ₱{variant.price.toFixed(0)}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}
                    
                    {/* Smart Food Description with allergen highlighting */}
                    {item.description && (
                        <SmartFoodDescription 
                            description={item.description}
                            allergens={item.allergens}
                            maxLines={3}
                        />
                    )}

                    {/* Calorie Display */}
                    {item.calories !== null && item.calories !== undefined && item.calories > 0 && (
                        <View style={styles.calorieContainer}>
                            <CalorieDisplay calories={item.calories} compact />
                        </View>
                    )}

                    {/* Allergen Badges */}
                    {item.allergens && item.allergens.length > 0 && (
                        <View style={styles.allergenContainer}>
                            <AllergenBadges allergens={item.allergens} compact />
                        </View>
                    )}

                    {/* Additional details */}
                    <View style={styles.itemDetails}>
                        {item.serving_size && (
                            <View style={styles.detailBadge}>
                                <Ionicons name="people-outline" size={14} color={theme.colors.textSecondary} />
                                <Text style={[styles.detailText, { color: theme.colors.textSecondary }]}>
                                    {item.serving_size}
                                </Text>
                            </View>
                        )}
                        {item.spice_level !== null && item.spice_level > 0 && (
                            <View style={styles.detailBadge}>
                                <Ionicons name="flame-outline" size={14} color="#EF5350" />
                                <Text style={[styles.detailText, { color: theme.colors.textSecondary }]}>
                                    {'🌶️'.repeat(item.spice_level)}
                                </Text>
                            </View>
                        )}
                        {item.dietary_tags && item.dietary_tags.length > 0 && (
                            <View style={styles.dietaryTags}>
                                {item.dietary_tags.map((tag, index) => (
                                    <View 
                                        key={index} 
                                        style={[styles.dietaryTag, { 
                                            backgroundColor: theme.colors.primaryLight,
                                            borderColor: theme.colors.primary 
                                        }]}
                                    >
                                        <Text style={[styles.dietaryTagText, { color: theme.colors.primary }]}>
                                            {tag}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* View Nutritional Info Button */}
                    {((item.calories !== null && item.calories !== undefined && item.calories > 0) || (item.allergens && item.allergens.length > 0) || (item.dietary_tags && item.dietary_tags.length > 0)) && (
                        <TouchableOpacity
                            style={[styles.viewDetailsButton, { borderColor: theme.colors.primary }]}
                            onPress={() => {
                                setSelectedMenuItem(item);
                                setIsNutritionalModalVisible(true);
                            }}
                        >
                            <Ionicons name="nutrition" size={16} color={theme.colors.primary} />
                            <Text style={[styles.viewDetailsText, { color: theme.colors.primary }]}>
                                View Nutritional Info
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>
                );
            })}
        </View>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={[styles.loadingText, { color: theme.colors.textSecondary }]}>
                    Loading menu...
                </Text>
            </View>
        );
    }

    // In BottomSheet, render in ScrollView (parent handles outer scroll)
    // Outside BottomSheet, use FlatList
    if (useBottomSheet) {
        return (
            <>
                <ScrollView showsVerticalScrollIndicator={false}>
                    {renderHeader()}
                    {menuCategories.map((category) => (
                        <View key={category.id}>
                            {renderCategory({ item: category })}
                        </View>
                    ))}
                </ScrollView>
                <NutritionalInfoModal
                    item={selectedMenuItem}
                    isVisible={isNutritionalModalVisible}
                    onClose={() => {
                        setIsNutritionalModalVisible(false);
                        setSelectedMenuItem(null);
                    }}
                />
            </>
        );
    }

    return (
        <>
            <FlatList
                data={menuCategories}
                keyExtractor={(item: MenuCategoryWithItems) => item.id}
                renderItem={renderCategory}
                ListHeaderComponent={renderHeader}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                {...FLATLIST_CONFIG}
            />
            <NutritionalInfoModal
                item={selectedMenuItem}
                isVisible={isNutritionalModalVisible}
                onClose={() => {
                    setIsNutritionalModalVisible(false);
                    setSelectedMenuItem(null);
                }}
            />
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 120,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    loadingText: {
        fontSize: 16,
        marginTop: 12,
    },
    noticeCard: {
        flexDirection: 'row',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 20,
        gap: 12,
        alignItems: 'flex-start',
    },
    noticeText: {
        flex: 1,
        fontSize: 14,
        lineHeight: 20,
    },
    categorySection: {
        marginBottom: 24,
    },
    categoryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    categoryName: {
        fontSize: 20,
        fontWeight: '700',
    },
    categoryDescription: {
        fontSize: 14,
        marginBottom: 12,
        lineHeight: 20,
    },
    menuItem: {
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
        borderWidth: 1,
    },
    itemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 8,
    },
    itemTitleRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginRight: 12,
    },
    itemName: {
        fontSize: 16,
        fontWeight: '600',
        flex: 1,
    },
    itemPrice: {
        fontSize: 18,
        fontWeight: '700',
    },
    itemDescription: {
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 8,
    },
    popularBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    popularText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '600',
    },
    itemDetails: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    detailBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    detailText: {
        fontSize: 12,
    },
    dietaryTags: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 4,
    },
    dietaryTag: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1,
    },
    dietaryTagText: {
        fontSize: 11,
        fontWeight: '600',
    },
    calorieContainer: {
        marginTop: 8,
        alignSelf: 'flex-start',
    },
    allergenContainer: {
        marginTop: 8,
    },
    viewDetailsButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 12,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
    },
    viewDetailsText: {
        fontSize: 13,
        fontWeight: '600',
    },
    variantSelector: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#E0E0E0',
    },
    variantLabel: {
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 8,
    },
    variantOptions: {
        flexDirection: 'row',
        gap: 8,
    },
    variantOption: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1.5,
        marginRight: 8,
        minWidth: 80,
        alignItems: 'center',
    },
    variantOptionText: {
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 2,
    },
    variantPrice: {
        fontSize: 12,
        fontWeight: '500',
    },
});
