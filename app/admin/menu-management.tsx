import VariantManager from '@/components/features/admin/VariantManager';
import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';
import { createMenuCategory, createMenuItem, deleteMenuCategory, deleteMenuItem, getMenuItemVariants, getRestaurantMenu, MenuCategoryWithItems, MenuItemVariant, updateMenuCategory, updateMenuItem } from '@/services/menuService';
import { subscribeToMenuCategoriesChanges, subscribeToMenuItemsChanges, subscribeToMenuItemVariantsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import { DiningSpot, getOwnedRestaurants } from '@/services/restaurantService';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { RealtimeChannel } from '@supabase/supabase-js';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function MenuManagementScreen() {
    const { theme } = useTheme();
    const router = useRouter();
    const { showAlert, AlertComponent } = useCustomAlert();
    const [restaurants, setRestaurants] = useState<DiningSpot[]>([]);
    const [selectedRestaurant, setSelectedRestaurant] = useState<DiningSpot | null>(null);
    const [menu, setMenu] = useState<MenuCategoryWithItems[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMenu, setIsLoadingMenu] = useState(false);
    
    // Real-time sync refs
    const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

    // Modals
    const [sectionModalVisible, setSectionModalVisible] = useState(false);
    const [itemModalVisible, setItemModalVisible] = useState(false);
    const [editingSection, setEditingSection] = useState<MenuCategoryWithItems | null>(null);
    const [editingItem, setEditingItem] = useState<any>(null);
    const [selectedSectionForItem, setSelectedSectionForItem] = useState<MenuCategoryWithItems | null>(null);

    // Form state for section
    const [sectionForm, setSectionForm] = useState({
        name: '',
        description: '',
    });

    // Form state for item
    const [itemForm, setItemForm] = useState({
        name: '',
        description: '',
        price: '',
        serving_size: '',
        spice_level: '0',
        is_popular: false,
        has_variants: false,
        is_available: true,
    });

    // State for managing variants
    const [itemVariants, setItemVariants] = useState<MenuItemVariant[]>([]);
    const [isLoadingVariants, setIsLoadingVariants] = useState(false);

    useEffect(() => {
        loadRestaurants();
    }, []);

    const loadRestaurants = async () => {
        const spots = await getOwnedRestaurants();
        setRestaurants(spots);
        setIsLoading(false);
    };

    const loadMenu = async (restaurant: DiningSpot) => {
        setIsLoadingMenu(true);
        try {
            const menuData = await getRestaurantMenu(restaurant.id);
            setMenu(menuData);
        } catch (error) {
            logger.error('[MenuManagement] Error loading menu for restaurant:', restaurant.id, error);
            setMenu([]);
            showAlert({
                title: 'Error Loading Menu',
                message: `Failed to load menu for "${restaurant.name}". The restaurant may have incomplete details or there may be a database issue. You can still add menu sections and items.`,
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsLoadingMenu(false);
        }
    };

    const handleSelectRestaurant = (restaurant: DiningSpot) => {
        setSelectedRestaurant(restaurant);
        loadMenu(restaurant);
    };

    // Real-time synchronization: Refresh menu when changes detected
    useEffect(() => {
        if (!selectedRestaurant) return;

        logger.log('[MenuManagement] Setting up real-time subscriptions');

        // Subscribe to menu items changes
        const menuItemsChannel = subscribeToMenuItemsChanges(async (payload) => {
            logger.log('[MenuManagement] Menu item changed, refreshing menu:', payload.eventType);
            try {
                await loadMenu(selectedRestaurant);
            } catch (error) {
                logger.error('[MenuManagement] Error refreshing menu after item change:', error);
            }
        });

        // Subscribe to menu categories changes
        const categoriesChannel = subscribeToMenuCategoriesChanges(async (payload) => {
            logger.log('[MenuManagement] Menu category changed, refreshing menu:', payload.eventType);
            try {
                await loadMenu(selectedRestaurant);
            } catch (error) {
                logger.error('[MenuManagement] Error refreshing menu after category change:', error);
            }
        });

        // Subscribe to menu item variants changes
        const variantsChannel = subscribeToMenuItemVariantsChanges(async (payload) => {
            logger.log('[MenuManagement] Menu item variant changed, refreshing menu:', payload.eventType);
            // Refresh menu when variants change
            try {
                await loadMenu(selectedRestaurant);
            } catch (error) {
                logger.error('[MenuManagement] Error refreshing menu after variant change:', error);
            }
        });

        realtimeChannelsRef.current = [menuItemsChannel, categoriesChannel, variantsChannel];

        // Cleanup subscriptions
        return () => {
            logger.log('[MenuManagement] Cleaning up real-time subscriptions');
            realtimeChannelsRef.current.forEach(channel => {
                unsubscribeChannel(channel);
            });
            realtimeChannelsRef.current = [];
        };
    }, [selectedRestaurant]);

    // ========================================================================
    // Section Management
    // ========================================================================

    const handleAddSection = () => {
        setEditingSection(null);
        setSectionForm({ name: '', description: '' });
        setSectionModalVisible(true);
    };

    const handleEditSection = (section: MenuCategoryWithItems) => {
        setEditingSection(section);
        setSectionForm({
            name: section.name,
            description: section.description || '',
        });
        setSectionModalVisible(true);
    };

    const handleSaveSection = async () => {
        if (!sectionForm.name.trim()) {
            showAlert({
                title: 'Error',
                message: 'Section name is required',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        if (!selectedRestaurant) return;

        try {
            if (editingSection) {
                // Update existing section
                await updateMenuCategory(editingSection.id, {
                    name: sectionForm.name,
                    description: sectionForm.description || undefined,
                });
                showAlert({
                    title: 'Success',
                    message: 'Section updated successfully',
                    buttons: [{ text: 'OK' }],
                });
            } else {
                // Create new section
                await createMenuCategory(
                    selectedRestaurant.id,
                    sectionForm.name,
                    sectionForm.description || undefined,
                    menu.length
                );
                showAlert({
                    title: 'Success',
                    message: 'Section created successfully',
                    buttons: [{ text: 'OK' }],
                });
            }

            setSectionModalVisible(false);
            loadMenu(selectedRestaurant);
        } catch (error) {
            logger.error('[MenuManagement] Error saving section:', error);
            showAlert({
                title: 'Error',
                message: 'An error occurred while saving section',
                buttons: [{ text: 'OK' }],
            });
        }
    };

    const handleDeleteSection = (section: MenuCategoryWithItems) => {
        showAlert({
            title: 'Delete Section',
            message: `Are you sure you want to delete "${section.name}"? All items in this section will also be deleted.`,
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteMenuCategory(section.id);
                            showAlert({
                                title: 'Success',
                                message: 'Section deleted successfully',
                                buttons: [{ text: 'OK' }],
                            });
                            if (selectedRestaurant) loadMenu(selectedRestaurant);
                        } catch (error) {
                            logger.error('[MenuManagement] Error deleting section:', error);
                            showAlert({
                                title: 'Error',
                                message: 'Failed to delete section',
                                buttons: [{ text: 'OK' }],
                            });
                        }
                    },
                },
            ],
        });
    };

    // ========================================================================
    // Item Management
    // ========================================================================

    const handleAddItem = (section: MenuCategoryWithItems) => {
        setEditingItem(null);
        setSelectedSectionForItem(section);
        setItemForm({
            name: '',
            description: '',
            price: '',
            serving_size: '',
            spice_level: '0',
            is_popular: false,
            has_variants: false,
            is_available: true,
        });
        setItemModalVisible(true);
    };

    const handleEditItem = async (item: any, section: MenuCategoryWithItems) => {
        setEditingItem(item);
        setSelectedSectionForItem(section);
        setItemForm({
            name: item.name,
            description: item.description || '',
            price: item.price.toString(),
            serving_size: item.serving_size || '',
            spice_level: (item.spice_level || 0).toString(),
            is_popular: item.is_popular,
            has_variants: item.has_variants || false,
            is_available: item.is_available !== undefined ? item.is_available : true,
        });
        
        // Load variants if the item has them
        if (item.has_variants) {
            await loadItemVariants(item.id);
        } else {
            setItemVariants([]);
        }
        
        setItemModalVisible(true);
    };

    const loadItemVariants = async (menuItemId: string) => {
        setIsLoadingVariants(true);
        try {
            const variants = await getMenuItemVariants(menuItemId);
            setItemVariants(variants);
        } catch (error) {
            logger.error('[MenuManagement] Error loading variants:', error);
            setItemVariants([]);
        } finally {
            setIsLoadingVariants(false);
        }
    };

    const handleSaveItem = async () => {
        if (!itemForm.name.trim() || (!itemForm.has_variants && !itemForm.price.trim())) {
            showAlert({
                title: 'Error',
                message: itemForm.has_variants ? 'Name is required' : 'Name and price are required',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        const price = itemForm.has_variants ? 0 : parseFloat(itemForm.price);
        if (!itemForm.has_variants && (isNaN(price) || price < 0)) {
            showAlert({
                title: 'Error',
                message: 'Invalid price',
                buttons: [{ text: 'OK' }],
            });
            return;
        }

        if (!selectedRestaurant || !selectedSectionForItem) return;

        try {
            if (editingItem) {
                // Update existing item
                await updateMenuItem(editingItem.id, {
                    name: itemForm.name,
                    description: itemForm.description || undefined,
                    price: price,
                    serving_size: itemForm.serving_size || undefined,
                    spice_level: parseInt(itemForm.spice_level) || undefined,
                    is_popular: itemForm.is_popular,
                    has_variants: itemForm.has_variants,
                    is_available: itemForm.is_available,
                });
                showAlert({
                    title: 'Success',
                    message: 'Item updated successfully',
                    buttons: [{ text: 'OK' }],
                });
            } else {
                // Create new item
                await createMenuItem(
                    selectedSectionForItem.id,
                    selectedRestaurant.id,
                    {
                        name: itemForm.name,
                        description: itemForm.description || undefined,
                        price: price,
                        serving_size: itemForm.serving_size || undefined,
                        spice_level: parseInt(itemForm.spice_level) || undefined,
                        is_popular: itemForm.is_popular,
                        is_available: itemForm.is_available,
                        display_order: selectedSectionForItem.items.length,
                    }
                );
                showAlert({
                    title: 'Success',
                    message: 'Item created successfully',
                    buttons: [{ text: 'OK' }],
                });
            }

            setItemModalVisible(false);
            loadMenu(selectedRestaurant);
        } catch (error) {
            logger.error('[MenuManagement] Error saving item:', error);
            showAlert({
                title: 'Error',
                message: 'An error occurred while saving item',
                buttons: [{ text: 'OK' }],
            });
        }
    };

    const handleDeleteItem = (item: any) => {
        showAlert({
            title: 'Delete Item',
            message: `Are you sure you want to delete "${item.name}"?`,
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteMenuItem(item.id);
                            showAlert({
                                title: 'Success',
                                message: 'Item deleted successfully',
                                buttons: [{ text: 'OK' }],
                            });
                            if (selectedRestaurant) loadMenu(selectedRestaurant);
                        } catch (error) {
                            logger.error('[MenuManagement] Error deleting item:', error);
                            showAlert({
                                title: 'Error',
                                message: 'Failed to delete item',
                                buttons: [{ text: 'OK' }],
                            });
                        }
                    },
                },
            ],
        });
    };

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: theme.colors.background }]}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
                </TouchableOpacity>
                <ThemedText variant="title">Menu Management</ThemedText>
                <View style={{ width: 40 }} />
            </View>

            {!selectedRestaurant ? (
                /* Restaurant Selection */
                <ScrollView style={styles.scrollView}>
                    <View style={styles.section}>
                        <ThemedText variant="subtitle" style={styles.sectionTitle}>
                            Select a Restaurant
                        </ThemedText>
                        {restaurants.map((restaurant) => (
                            <TouchableOpacity
                                key={restaurant.id}
                                style={[styles.restaurantCard, { backgroundColor: theme.colors.surface, ...theme.shadows.sm }]}
                                onPress={() => handleSelectRestaurant(restaurant)}
                            >
                                <View style={styles.restaurantInfo}>
                                    <Text style={[styles.restaurantName, { color: theme.colors.text }]}>
                                        {restaurant.name}
                                    </Text>
                                    {restaurant.food_category && (
                                        <Text style={[styles.restaurantCategory, { color: theme.colors.textSecondary }]}>
                                            {restaurant.food_category}
                                        </Text>
                                    )}
                                </View>
                                <Ionicons name="chevron-forward" size={24} color={theme.colors.textSecondary} />
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>
            ) : (
                /* Menu Management */
                <View style={{ flex: 1 }}>
                    {/* Selected Restaurant Header */}
                    <View style={[styles.selectedHeader, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                        <TouchableOpacity onPress={() => setSelectedRestaurant(null)}>
                            <Ionicons name="arrow-back" size={20} color={theme.colors.primary} />
                        </TouchableOpacity>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                            <Text style={[styles.selectedName, { color: theme.colors.text }]}>
                                {selectedRestaurant.name}
                            </Text>
                            <Text style={[styles.selectedSubtext, { color: theme.colors.textSecondary }]}>
                                {menu.length} sections, {menu.reduce((sum, s) => sum + s.items.length, 0)} items
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={[styles.addButton, { backgroundColor: theme.colors.primary }]}
                            onPress={handleAddSection}
                        >
                            <Ionicons name="add" size={20} color="#FFF" />
                            <Text style={styles.addButtonText}>Section</Text>
                        </TouchableOpacity>
                    </View>

                    {isLoadingMenu ? (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="large" color={theme.colors.primary} />
                        </View>
                    ) : (
                        <ScrollView style={styles.menuScroll}>
                            {menu.length === 0 ? (
                                <View style={styles.emptyState}>
                                    <Ionicons name="restaurant-outline" size={64} color={theme.colors.border} />
                                    <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
                                        No menu sections yet
                                    </Text>
                                    <Text style={[styles.emptySubtext, { color: theme.colors.textSecondary }]}>
                                        Tap the "+ Section" button to add your first menu section
                                    </Text>
                                </View>
                            ) : (
                                menu.map((section) => (
                                    <View
                                        key={section.id}
                                        style={[styles.sectionCard, { backgroundColor: theme.colors.surface, ...theme.shadows.sm }]}
                                    >
                                        {/* Section Header */}
                                        <View style={styles.sectionHeader}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.sectionName, { color: theme.colors.text }]}>
                                                    {section.name}
                                                </Text>
                                                {section.description && (
                                                    <Text style={[styles.sectionDesc, { color: theme.colors.textSecondary }]}>
                                                        {section.description}
                                                    </Text>
                                                )}
                                            </View>
                                            <View style={styles.sectionActions}>
                                                <TouchableOpacity
                                                    style={styles.iconButton}
                                                    onPress={() => handleEditSection(section)}
                                                >
                                                    <Ionicons name="create-outline" size={20} color={theme.colors.primary} />
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.iconButton}
                                                    onPress={() => handleDeleteSection(section)}
                                                >
                                                    <Ionicons name="trash-outline" size={20} color="#F44336" />
                                                </TouchableOpacity>
                                            </View>
                                        </View>

                                        {/* Items */}
                                        {section.items.length === 0 ? (
                                            <View style={styles.emptyItems}>
                                                <Text style={[styles.emptyItemsText, { color: theme.colors.textSecondary }]}>
                                                    No items in this section
                                                </Text>
                                            </View>
                                        ) : (
                                            section.items.map((item) => (
                                                <View key={item.id} style={[styles.itemCard, { borderTopColor: theme.colors.border }]}>
                                                    <View style={{ flex: 1 }}>
                                                        <View style={styles.itemHeader}>
                                                            <Text style={[styles.itemName, { color: theme.colors.text }]}>
                                                                {item.name}
                                                            </Text>
                                                            {item.is_popular && (
                                                                <View style={[styles.popularBadge, { backgroundColor: '#FFC107' }]}>
                                                                    <Ionicons name="star" size={12} color="#FFF" />
                                                                    <Text style={styles.popularText}>Popular</Text>
                                                                </View>
                                                            )}
                                                        </View>
                                                        {item.description && (
                                                            <Text style={[styles.itemDesc, { color: theme.colors.textSecondary }]}>
                                                                {item.description}
                                                            </Text>
                                                        )}
                                                        <View style={styles.itemMeta}>
                                                            <Text style={[styles.itemPrice, { color: theme.colors.primary }]}>
                                                                ₱{item.price.toFixed(2)}
                                                            </Text>
                                                            {item.serving_size && (
                                                                <Text style={[styles.itemServing, { color: theme.colors.textSecondary }]}>
                                                                    • {item.serving_size}
                                                                </Text>
                                                            )}
                                                            {item.spice_level !== null && item.spice_level > 0 && (
                                                                <Text style={styles.spiceLevel}>
                                                                    🌶️ {item.spice_level}
                                                                </Text>
                                                            )}
                                                        </View>
                                                    </View>
                                                    <View style={styles.itemActions}>
                                                        <TouchableOpacity
                                                            style={styles.iconButton}
                                                            onPress={() => handleEditItem(item, section)}
                                                        >
                                                            <Ionicons name="create-outline" size={18} color={theme.colors.primary} />
                                                        </TouchableOpacity>
                                                        <TouchableOpacity
                                                            style={styles.iconButton}
                                                            onPress={() => handleDeleteItem(item)}
                                                        >
                                                            <Ionicons name="trash-outline" size={18} color="#F44336" />
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            ))
                                        )}

                                        {/* Add Item Button */}
                                        <TouchableOpacity
                                            style={[styles.addItemButton, { borderColor: theme.colors.border }]}
                                            onPress={() => handleAddItem(section)}
                                        >
                                            <Ionicons name="add-circle-outline" size={20} color={theme.colors.primary} />
                                            <Text style={[styles.addItemText, { color: theme.colors.primary }]}>
                                                Add Item
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                ))
                            )}
                        </ScrollView>
                    )}
                </View>
            )}

            {/* Section Modal */}
            <Modal visible={sectionModalVisible} animationType="slide" presentationStyle="pageSheet">
                <View style={[styles.modalContainer, { backgroundColor: theme.colors.background }]}>
                    <View style={[styles.modalHeader, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                        <ThemedText variant="title">
                            {editingSection ? 'Edit Section' : 'New Section'}
                        </ThemedText>
                        <TouchableOpacity onPress={() => setSectionModalVisible(false)}>
                            <Ionicons name="close" size={28} color={theme.colors.text} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalContent}>
                        <ThemedText variant="subtitle" style={styles.label}>Section Name *</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={sectionForm.name}
                            onChangeText={(text) => setSectionForm({ ...sectionForm, name: text })}
                            placeholder="e.g., Appetizers, Main Course, Desserts"
                            placeholderTextColor={theme.colors.textSecondary}
                        />

                        <ThemedText variant="subtitle" style={styles.label}>Description</ThemedText>
                        <TextInput
                            style={[styles.input, styles.textArea, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={sectionForm.description}
                            onChangeText={(text) => setSectionForm({ ...sectionForm, description: text })}
                            placeholder="Optional description"
                            placeholderTextColor={theme.colors.textSecondary}
                            multiline
                            numberOfLines={3}
                        />

                        <TouchableOpacity
                            style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
                            onPress={handleSaveSection}
                        >
                            <Text style={styles.saveButtonText}>
                                {editingSection ? 'Update Section' : 'Create Section'}
                            </Text>
                        </TouchableOpacity>
                    </ScrollView>
                </View>
            </Modal>

            {/* Item Modal */}
            <Modal visible={itemModalVisible} animationType="slide" presentationStyle="pageSheet">
                <View style={[styles.modalContainer, { backgroundColor: theme.colors.background }]}>
                    <View style={[styles.modalHeader, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                        <ThemedText variant="title">
                            {editingItem ? 'Edit Item' : 'New Item'}
                        </ThemedText>
                        <TouchableOpacity onPress={() => setItemModalVisible(false)}>
                            <Ionicons name="close" size={28} color={theme.colors.text} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalContent}>
                        <ThemedText variant="subtitle" style={styles.label}>Item Name *</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={itemForm.name}
                            onChangeText={(text) => setItemForm({ ...itemForm, name: text })}
                            placeholder="e.g., Chicken Adobo"
                            placeholderTextColor={theme.colors.textSecondary}
                        />

                        <ThemedText variant="subtitle" style={styles.label}>Description</ThemedText>
                        <TextInput
                            style={[styles.input, styles.textArea, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={itemForm.description}
                            onChangeText={(text) => setItemForm({ ...itemForm, description: text })}
                            placeholder="Brief description of the dish"
                            placeholderTextColor={theme.colors.textSecondary}
                            multiline
                            numberOfLines={3}
                        />

                        <ThemedText variant="subtitle" style={styles.label}>Price (₱) *</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={itemForm.price}
                            onChangeText={(text) => setItemForm({ ...itemForm, price: text })}
                            placeholder="0.00"
                            placeholderTextColor={theme.colors.textSecondary}
                            keyboardType="decimal-pad"
                        />

                        <ThemedText variant="subtitle" style={styles.label}>Serving Size</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={itemForm.serving_size}
                            onChangeText={(text) => setItemForm({ ...itemForm, serving_size: text })}
                            placeholder="e.g., Serves 2, 250g"
                            placeholderTextColor={theme.colors.textSecondary}
                        />

                        <ThemedText variant="subtitle" style={styles.label}>Spice Level (0-5)</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={itemForm.spice_level}
                            onChangeText={(text) => setItemForm({ ...itemForm, spice_level: text })}
                            placeholder="0 = Not spicy, 5 = Very spicy"
                            placeholderTextColor={theme.colors.textSecondary}
                            keyboardType="number-pad"
                            maxLength={1}
                        />

                        <TouchableOpacity
                            style={styles.checkboxRow}
                            onPress={() => setItemForm({ ...itemForm, is_popular: !itemForm.is_popular })}
                        >
                            <View style={[styles.checkbox, { borderColor: theme.colors.border }]}>
                                {itemForm.is_popular && (
                                    <Ionicons name="checkmark" size={18} color={theme.colors.primary} />
                                )}
                            </View>
                            <Text style={[styles.checkboxLabel, { color: theme.colors.text }]}>
                                Mark as Popular Item
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.checkboxRow}
                            onPress={() => setItemForm({ ...itemForm, is_available: !itemForm.is_available })}
                        >
                            <View style={[styles.checkbox, { borderColor: theme.colors.border }]}>
                                {itemForm.is_available && (
                                    <Ionicons name="checkmark" size={18} color={theme.colors.primary} />
                                )}
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.checkboxLabel, { color: theme.colors.text }]}>
                                    Available Today
                                </Text>
                                <Text style={[styles.checkboxSubtext, { color: theme.colors.textSecondary }]}>
                                    Uncheck to hide this item from customers (sold out, seasonal, etc.)
                                </Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.checkboxRow}
                            onPress={() => {
                                const newHasVariants = !itemForm.has_variants;
                                setItemForm({ ...itemForm, has_variants: newHasVariants });
                                // Clear variants if disabling
                                if (!newHasVariants) {
                                    setItemVariants([]);
                                }
                            }}
                        >
                            <View style={[styles.checkbox, { borderColor: theme.colors.border }]}>
                                {itemForm.has_variants && (
                                    <Ionicons name="checkmark" size={18} color={theme.colors.primary} />
                                )}
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.checkboxLabel, { color: theme.colors.text }]}>
                                    Has Multiple Sizes/Variants
                                </Text>
                                <Text style={[styles.checkboxSubtext, { color: theme.colors.textSecondary }]}>
                                    Enable if this item has different sizes or variants with different prices
                                </Text>
                            </View>
                        </TouchableOpacity>

                        {/* Show VariantManager if item has variants and is being edited */}
                        {itemForm.has_variants && editingItem && (
                            <VariantManager
                                menuItemId={editingItem.id}
                                variants={itemVariants}
                                onVariantsChange={() => {
                                    loadItemVariants(editingItem.id);
                                    if (selectedRestaurant) {
                                        loadMenu(selectedRestaurant);
                                    }
                                }}
                            />
                        )}

                        {/* Show info message if has variants enabled but not saved yet */}
                        {itemForm.has_variants && !editingItem && (
                            <View style={[styles.infoBox, { backgroundColor: theme.colors.primaryLight + '20', borderColor: theme.colors.primary }]}>
                                <Ionicons name="information-circle" size={20} color={theme.colors.primary} />
                                <Text style={[styles.infoText, { color: theme.colors.text }]}>
                                    Save the item first, then you can add size variants
                                </Text>
                            </View>
                        )}

                        <TouchableOpacity
                            style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
                            onPress={handleSaveItem}
                        >
                            <Text style={styles.saveButtonText}>
                                {editingItem ? 'Update Item' : 'Create Item'}
                            </Text>
                        </TouchableOpacity>
                    </ScrollView>
                </View>
            </Modal>

            {/* Alert Component - Required for showAlert to work */}
            {AlertComponent}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    backButton: { padding: 8 },
    scrollView: { flex: 1 },
    section: { padding: 20 },
    sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
    restaurantCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
    },
    restaurantInfo: { flex: 1 },
    restaurantName: { fontSize: 16, fontWeight: '600', marginBottom: 4 },
    restaurantCategory: { fontSize: 14 },
    selectedHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    selectedName: { fontSize: 16, fontWeight: 'bold' },
    selectedSubtext: { fontSize: 13, marginTop: 2 },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        gap: 4,
    },
    addButtonText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
    menuScroll: { flex: 1, padding: 16 },
    emptyState: { alignItems: 'center', paddingVertical: 60 },
    emptyText: { fontSize: 18, fontWeight: '600', marginTop: 16 },
    emptySubtext: { fontSize: 14, marginTop: 8, textAlign: 'center', paddingHorizontal: 40 },
    sectionCard: {
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    sectionName: { fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
    sectionDesc: { fontSize: 14 },
    sectionActions: { flexDirection: 'row', gap: 8 },
    iconButton: { padding: 8 },
    emptyItems: { paddingVertical: 20, alignItems: 'center' },
    emptyItemsText: { fontSize: 14 },
    itemCard: {
        flexDirection: 'row',
        paddingTop: 12,
        paddingBottom: 12,
        borderTopWidth: 1,
    },
    itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
    itemName: { fontSize: 16, fontWeight: '600' },
    popularBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 10,
        gap: 2,
    },
    popularText: { fontSize: 10, fontWeight: 'bold', color: '#FFF' },
    itemDesc: { fontSize: 14, marginBottom: 6 },
    itemMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    itemPrice: { fontSize: 16, fontWeight: 'bold' },
    itemServing: { fontSize: 13 },
    spiceLevel: { fontSize: 13 },
    itemActions: { flexDirection: 'row', gap: 4 },
    addItemButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        marginTop: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderStyle: 'dashed',
        gap: 6,
    },
    addItemText: { fontSize: 14, fontWeight: '600' },
    modalContainer: { flex: 1 },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    modalScroll: { flex: 1 },
    modalContent: { padding: 20 },
    label: { marginBottom: 8, marginTop: 16 },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 16,
    },
    textArea: { height: 80, textAlignVertical: 'top' },
    checkboxRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 16,
        gap: 12,
    },
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: 4,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxLabel: { fontSize: 16 },
    checkboxSubtext: { 
        fontSize: 13, 
        marginTop: 4,
        lineHeight: 18,
    },
    infoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        marginTop: 16,
        gap: 8,
    },
    infoText: {
        fontSize: 14,
        flex: 1,
        lineHeight: 20,
    },
    saveButton: {
        marginTop: 24,
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});
