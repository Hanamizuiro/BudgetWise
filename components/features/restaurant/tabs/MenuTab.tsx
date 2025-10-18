import { useTheme } from '@/contexts/ThemeContext';
import { getRestaurantMenu, MenuCategoryWithItems } from '@/services/menuService';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';

interface MenuTabProps {
    restaurantId: string;
    useBottomSheet?: boolean; // Whether this is used in BottomSheet context
}

export default function MenuTab({ restaurantId, useBottomSheet = true }: MenuTabProps) {
    const { theme } = useTheme();
    const [menuCategories, setMenuCategories] = useState<MenuCategoryWithItems[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchMenu = useCallback(async () => {
        try {
            setLoading(true);
            const menu = await getRestaurantMenu(restaurantId);
            setMenuCategories(menu);
        } catch (error) {
            console.error('Error fetching menu:', error);
        } finally {
            setLoading(false);
        }
    }, [restaurantId]);

    useEffect(() => {
        fetchMenu();
    }, [fetchMenu]);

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

            {category.items.map((item) => (
                <View 
                    key={item.id} 
                    style={[styles.menuItem, { 
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border 
                    }]}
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
                            ₱{item.price.toFixed(0)}
                        </Text>
                    </View>
                    
                    {item.description && (
                        <Text style={[styles.itemDescription, { color: theme.colors.textSecondary }]}>
                            {item.description}
                        </Text>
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
                </View>
            ))}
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
            <ScrollView showsVerticalScrollIndicator={false}>
                {renderHeader()}
                {menuCategories.map((category) => (
                    <View key={category.id}>
                        {renderCategory({ item: category })}
                    </View>
                ))}
            </ScrollView>
        );
    }

    return (
        <FlatList
            data={menuCategories}
            keyExtractor={(item: MenuCategoryWithItems) => item.id}
            renderItem={renderCategory}
            ListHeaderComponent={renderHeader}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
        />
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
});
