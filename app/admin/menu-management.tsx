import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';
import { createMenuCategory, createMenuItem, deleteMenuCategory, deleteMenuItem, getRestaurantMenu, MenuCategoryWithItems, updateMenuCategory, updateMenuItem } from '@/services/menuService';
import { DiningSpot, getDiningSpots } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function MenuManagementScreen() {
    const { theme } = useTheme();
    const router = useRouter();
    const [restaurants, setRestaurants] = useState<DiningSpot[]>([]);
    const [selectedRestaurant, setSelectedRestaurant] = useState<DiningSpot | null>(null);
    const [menu, setMenu] = useState<MenuCategoryWithItems[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMenu, setIsLoadingMenu] = useState(false);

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
    });

    useEffect(() => {
        loadRestaurants();
    }, []);

    const loadRestaurants = async () => {
        const spots = await getDiningSpots();
        setRestaurants(spots);
        setIsLoading(false);
    };

    const loadMenu = async (restaurant: DiningSpot) => {
        setIsLoadingMenu(true);
        const menuData = await getRestaurantMenu(restaurant.id);
        setMenu(menuData);
        setIsLoadingMenu(false);
    };

    const handleSelectRestaurant = (restaurant: DiningSpot) => {
        setSelectedRestaurant(restaurant);
        loadMenu(restaurant);
    };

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
            Alert.alert('Error', 'Section name is required');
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
                Alert.alert('Success', 'Section updated successfully');
            } else {
                // Create new section
                await createMenuCategory(
                    selectedRestaurant.id,
                    sectionForm.name,
                    sectionForm.description || undefined,
                    menu.length
                );
                Alert.alert('Success', 'Section created successfully');
            }

            setSectionModalVisible(false);
            loadMenu(selectedRestaurant);
        } catch (error) {
            console.error('Error saving section:', error);
            Alert.alert('Error', 'An error occurred while saving section');
        }
    };

    const handleDeleteSection = (section: MenuCategoryWithItems) => {
        Alert.alert(
            'Delete Section',
            `Are you sure you want to delete "${section.name}"? All items in this section will also be deleted.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteMenuCategory(section.id);
                            Alert.alert('Success', 'Section deleted successfully');
                            if (selectedRestaurant) loadMenu(selectedRestaurant);
                        } catch (error) {
                            console.error('Error deleting section:', error);
                            Alert.alert('Error', 'Failed to delete section');
                        }
                    },
                },
            ]
        );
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
        });
        setItemModalVisible(true);
    };

    const handleEditItem = (item: any, section: MenuCategoryWithItems) => {
        setEditingItem(item);
        setSelectedSectionForItem(section);
        setItemForm({
            name: item.name,
            description: item.description || '',
            price: item.price.toString(),
            serving_size: item.serving_size || '',
            spice_level: (item.spice_level || 0).toString(),
            is_popular: item.is_popular,
        });
        setItemModalVisible(true);
    };

    const handleSaveItem = async () => {
        if (!itemForm.name.trim() || !itemForm.price.trim()) {
            Alert.alert('Error', 'Name and price are required');
            return;
        }

        const price = parseFloat(itemForm.price);
        if (isNaN(price) || price < 0) {
            Alert.alert('Error', 'Invalid price');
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
                });
                Alert.alert('Success', 'Item updated successfully');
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
                        display_order: selectedSectionForItem.items.length,
                    }
                );
                Alert.alert('Success', 'Item created successfully');
            }

            setItemModalVisible(false);
            loadMenu(selectedRestaurant);
        } catch (error) {
            console.error('Error saving item:', error);
            Alert.alert('Error', 'An error occurred while saving item');
        }
    };

    const handleDeleteItem = (item: any) => {
        Alert.alert(
            'Delete Item',
            `Are you sure you want to delete "${item.name}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteMenuItem(item.id);
                            Alert.alert('Success', 'Item deleted successfully');
                            if (selectedRestaurant) loadMenu(selectedRestaurant);
                        } catch (error) {
                            console.error('Error deleting item:', error);
                            Alert.alert('Error', 'Failed to delete item');
                        }
                    },
                },
            ]
        );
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
    saveButton: {
        marginTop: 24,
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});
