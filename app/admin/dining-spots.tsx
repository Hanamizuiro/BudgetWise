import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useTheme } from '@/contexts/ThemeContext';
import { createDiningSpot, deleteDiningSpot, updateDiningSpot } from '@/services/adminService';
import { DiningSpot, getDiningSpots } from '@/services/restaurantService';
import { toggleDiningSpotVisibility } from '@/services/spotSubmissionService';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function DiningSpotsManagementScreen() {
    const { theme } = useTheme();
    const router = useRouter();
    const { showAlert, AlertComponent } = useCustomAlert();
    const [spots, setSpots] = useState<DiningSpot[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingSpot, setEditingSpot] = useState<DiningSpot | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [visibilityStates, setVisibilityStates] = useState<Record<string, boolean>>({});
    const [togglingVisibility, setTogglingVisibility] = useState<Record<string, boolean>>({});

    // Form state
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        address: '',
        latitude: '',
        longitude: '',
        price_range: '2',
        food_category: '',
        phone: '',
        website: '',
        image_url: '',
    });

    useEffect(() => {
        loadSpots();
    }, []);

    const loadSpots = async () => {
        const allSpots = await getDiningSpots();
        setSpots(allSpots);
        setIsLoading(false);
        setIsRefreshing(false);
    };

    const handleRefresh = () => {
        setIsRefreshing(true);
        loadSpots();
    };

    const handleCreate = () => {
        setEditingSpot(null);
        setFormData({
            name: '',
            description: '',
            address: '',
            latitude: '',
            longitude: '',
            price_range: '2',
            food_category: '',
            phone: '',
            website: '',
            image_url: '',
        });
        setModalVisible(true);
    };

    const handleEdit = (spot: DiningSpot) => {
        setEditingSpot(spot);
        setFormData({
            name: spot.name,
            description: spot.description || '',
            address: spot.address || '',
            latitude: spot.latitude?.toString() || '',
            longitude: spot.longitude?.toString() || '',
            price_range: spot.price_range?.toString() || '',
            food_category: spot.food_category || '',
            phone: spot.phone || '',
            website: spot.website || '',
            image_url: spot.image_url || '',
        });
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!formData.name || !formData.address) {
            showAlert({
                title: 'Error',
                message: 'Name and address are required',
                buttons: [{ text: 'OK' }]
            });
            return;
        }

        const lat = parseFloat(formData.latitude);
        const lng = parseFloat(formData.longitude);
        if (isNaN(lat) || isNaN(lng)) {
            showAlert({
                title: 'Error',
                message: 'Invalid coordinates',
                buttons: [{ text: 'OK' }]
            });
            return;
        }

        try {
            if (editingSpot) {
                // Update existing spot
                const success = await updateDiningSpot(editingSpot.id, {
                    name: formData.name,
                    description: formData.description || null,
                    address: formData.address,
                    latitude: lat,
                    longitude: lng,
                    price_range: parseInt(formData.price_range),
                    food_category: formData.food_category || null,
                    phone: formData.phone || null,
                    website: formData.website || null,
                    image_url: formData.image_url || null,
                });

                if (success) {
                    showAlert({
                        title: 'Success',
                        message: 'Restaurant updated successfully. Changes will sync across all devices.',
                        buttons: [{ text: 'OK', onPress: () => {
                            setModalVisible(false);
                            loadSpots();
                        }}]
                    });
                } else {
                    showAlert({
                        title: 'Error',
                        message: 'Failed to update restaurant',
                        buttons: [{ text: 'OK' }]
                    });
                }
            } else {
                // Create new spot
                const newId = await createDiningSpot({
                    name: formData.name,
                    description: formData.description || null,
                    address: formData.address,
                    latitude: lat,
                    longitude: lng,
                    price_range: parseInt(formData.price_range),
                    food_category: formData.food_category || null,
                    phone: formData.phone || null,
                    website: formData.website || null,
                    image_url: formData.image_url || null,
                    logo_image: null,
                    foodpanda_url: null,
                    hours: null,
                });

                if (newId) {
                    showAlert({
                        title: 'Success',
                        message: 'Restaurant created successfully. Changes will sync across all devices.',
                        buttons: [{ text: 'OK', onPress: () => {
                            setModalVisible(false);
                            loadSpots();
                        }}]
                    });
                } else {
                    showAlert({
                        title: 'Error',
                        message: 'Failed to create restaurant',
                        buttons: [{ text: 'OK' }]
                    });
                }
            }
        } catch (error) {
            logger.error('[DiningSpots] Error saving spot:', error);
            showAlert({
                title: 'Error',
                message: 'An error occurred',
                buttons: [{ text: 'OK' }]
            });
        }
    };

    const handleToggleVisibility = async (spotId: string | null | undefined) => {
        if (!spotId) {
            showAlert({
                title: 'Error',
                message: 'Invalid restaurant ID',
                buttons: [{ text: 'OK' }]
            });
            return;
        }
        
        const currentVisibility = visibilityStates[spotId] ?? true;
        const newVisibility = !currentVisibility;
        
        setTogglingVisibility(prev => ({ ...prev, [spotId]: true }));
        
        const { success, error } = await toggleDiningSpotVisibility(spotId, newVisibility);
        
        if (success) {
            setVisibilityStates(prev => ({ ...prev, [spotId]: newVisibility }));
            showAlert({
                title: 'Success',
                message: `Restaurant ${newVisibility ? 'shown' : 'hidden'} successfully. Changes will sync across all devices.`,
                buttons: [{ text: 'OK' }]
            });
        } else {
            showAlert({
                title: 'Error',
                message: error || 'Failed to update visibility',
                buttons: [{ text: 'OK' }]
            });
        }
        
        setTogglingVisibility(prev => ({ ...prev, [spotId]: false }));
    };

        const handleDelete = (spot: DiningSpot) => {
        showAlert({
            title: 'Delete Restaurant',
            message: `Are you sure you want to delete "${spot.name}"? This action cannot be undone.`,
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await deleteDiningSpot(spot.id);
                        if (success) {
                            showAlert({
                                title: 'Success',
                                message: 'Restaurant deleted successfully. Changes will sync across all devices.',
                                buttons: [{ text: 'OK', onPress: () => loadSpots() }]
                            });
                        } else {
                            showAlert({
                                title: 'Error',
                                message: 'Failed to delete restaurant',
                                buttons: [{ text: 'OK' }]
                            });
                        }
                    },
                },
            ]
        });
    };

    const filteredSpots = spots.filter(spot =>
        spot.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        spot.food_category?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const renderSpot = ({ item }: { item: DiningSpot }) => {
        const isVisible = visibilityStates[item.id] ?? true;
        const isToggling = togglingVisibility[item.id] ?? false;
        
        return (
            <View style={[styles.spotCard, { backgroundColor: theme.colors.surface, ...theme.shadows.sm }]}>
                {item.image_url && (
                    <Image source={{ uri: item.image_url }} style={styles.spotImage} />
                )}
                <View style={styles.spotContent}>
                    <View style={styles.spotHeader}>
                        <View style={styles.spotHeaderLeft}>
                            <Text style={[styles.spotName, { color: theme.colors.text }]}>{item.name}</Text>
                            {!isVisible && (
                                <View style={[styles.hiddenBadge, { backgroundColor: theme.colors.warning }]}>
                                    <Ionicons name="eye-off" size={12} color={theme.colors.textInverse} />
                                    <Text style={styles.hiddenBadgeText}>Hidden</Text>
                                </View>
                            )}
                        </View>
                    </View>
                    {item.food_category && (
                        <Text style={[styles.spotCategory, { color: theme.colors.textSecondary }]}>
                            {item.food_category}
                        </Text>
                    )}
                    {item.address && (
                        <Text style={[styles.spotAddress, { color: theme.colors.textSecondary }]} numberOfLines={1}>
                            �� {item.address}
                        </Text>
                    )}
                    
                    <View style={[styles.visibilityContainer, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                        <View style={styles.visibilityLeft}>
                            <Ionicons 
                                name={isVisible ? "eye" : "eye-off"} 
                                size={20} 
                                color={isVisible ? theme.colors.primary : theme.colors.textSecondary} 
                            />
                            <Text style={[styles.visibilityLabel, { color: theme.colors.text }]}>
                                {isVisible ? 'Visible to users' : 'Hidden from users'}
                            </Text>
                        </View>
                        {isToggling ? (
                            <ActivityIndicator size="small" color={theme.colors.primary} />
                        ) : (
                            <Switch
                                value={isVisible}
                                onValueChange={() => handleToggleVisibility(item.id)}
                                trackColor={{ false: theme.colors.border, true: theme.colors.primary + '80' }}
                                thumbColor={isVisible ? theme.colors.primary : theme.colors.surfaceVariant}
                            />
                        )}
                    </View>
                    
                    <View style={styles.spotActions}>
                        <TouchableOpacity
                            style={[styles.actionButton, { backgroundColor: theme.colors.primary }]}
                            onPress={() => handleEdit(item)}
                        >
                            <Ionicons name="create-outline" size={18} color={theme.colors.textInverse} />
                            <Text style={[styles.actionButtonText, { color: theme.colors.textInverse }]}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.actionButton, { backgroundColor: theme.colors.error }]}
                            onPress={() => handleDelete(item)}
                        >
                            <Ionicons name="trash-outline" size={18} color={theme.colors.textInverse} />
                            <Text style={styles.actionButtonText}>Delete</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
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
            {AlertComponent}
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
                </TouchableOpacity>
                <ThemedText variant="h3" weight="bold">Manage Dining Spots</ThemedText>
                <TouchableOpacity onPress={handleCreate} style={styles.createButton}>
                    <Ionicons name="add-circle" size={28} color={theme.colors.primary} />
                </TouchableOpacity>
            </View>

            {/* Search Bar */}
            <View style={[styles.searchContainer, { backgroundColor: theme.colors.surface }]}>
                <Ionicons name="search" size={20} color={theme.colors.textSecondary} />
                <TextInput
                    style={[styles.searchInput, { color: theme.colors.text }]}
                    placeholder="Search restaurants..."
                    placeholderTextColor={theme.colors.textSecondary}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* List */}
            <FlatList
                data={filteredSpots}
                renderItem={renderSpot}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={handleRefresh}
                        colors={[theme.colors.primary]}
                        tintColor={theme.colors.primary}
                    />
                }
                {...FLATLIST_CONFIG}
            />

            {/* Edit/Create Modal */}
            <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet">
                <View style={[styles.modalContainer, { backgroundColor: theme.colors.background }]}>
                    <View style={[styles.modalHeader, { backgroundColor: theme.colors.surface, borderBottomColor: theme.colors.border }]}>
                        <ThemedText variant="title">
                            {editingSpot ? 'Edit Restaurant' : 'Create Restaurant'}
                        </ThemedText>
                        <TouchableOpacity onPress={() => setModalVisible(false)}>
                            <Ionicons name="close" size={28} color={theme.colors.text} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.formScroll} contentContainerStyle={styles.formContent}>
                        <ThemedText variant="subtitle" style={styles.formLabel}>Name *</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.name}
                            onChangeText={(text) => setFormData({ ...formData, name: text })}
                            placeholder="Restaurant name"
                            placeholderTextColor={theme.colors.textSecondary}
                        />

                        <ThemedText variant="subtitle" style={styles.formLabel}>Description</ThemedText>
                        <TextInput
                            style={[styles.input, styles.textArea, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.description}
                            onChangeText={(text) => setFormData({ ...formData, description: text })}
                            placeholder="Brief description"
                            placeholderTextColor={theme.colors.textSecondary}
                            multiline
                            numberOfLines={4}
                        />

                        <ThemedText variant="subtitle" style={styles.formLabel}>Address *</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.address}
                            onChangeText={(text) => setFormData({ ...formData, address: text })}
                            placeholder="Full address"
                            placeholderTextColor={theme.colors.textSecondary}
                        />

                        <View style={styles.row}>
                            <View style={styles.halfWidth}>
                                <ThemedText variant="subtitle" style={styles.formLabel}>Latitude *</ThemedText>
                                <TextInput
                                    style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                                    value={formData.latitude}
                                    onChangeText={(text) => setFormData({ ...formData, latitude: text })}
                                    placeholder="14.8578"
                                    placeholderTextColor={theme.colors.textSecondary}
                                    keyboardType="numeric"
                                />
                            </View>
                            <View style={styles.halfWidth}>
                                <ThemedText variant="subtitle" style={styles.formLabel}>Longitude *</ThemedText>
                                <TextInput
                                    style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                                    value={formData.longitude}
                                    onChangeText={(text) => setFormData({ ...formData, longitude: text })}
                                    placeholder="120.8136"
                                    placeholderTextColor={theme.colors.textSecondary}
                                    keyboardType="numeric"
                                />
                            </View>
                        </View>

                        <ThemedText variant="subtitle" style={styles.formLabel}>Food Category</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.food_category}
                            onChangeText={(text) => setFormData({ ...formData, food_category: text })}
                            placeholder="Filipino, Fast Food, etc."
                            placeholderTextColor={theme.colors.textSecondary}
                        />
                        <Text style={[styles.formHelperText, { color: theme.colors.textSecondary }]}>
                            Separate multiple categories with commas (e.g., "Coffee, Snacks, Desserts")
                        </Text>

                        <ThemedText variant="subtitle" style={styles.formLabel}>Phone</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.phone}
                            onChangeText={(text) => setFormData({ ...formData, phone: text })}
                            placeholder="+63 XXX XXXX XXX"
                            placeholderTextColor={theme.colors.textSecondary}
                            keyboardType="phone-pad"
                        />

                        <ThemedText variant="subtitle" style={styles.formLabel}>Website</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.website}
                            onChangeText={(text) => setFormData({ ...formData, website: text })}
                            placeholder="https://example.com"
                            placeholderTextColor={theme.colors.textSecondary}
                            keyboardType="url"
                        />

                        <ThemedText variant="subtitle" style={styles.formLabel}>Image URL</ThemedText>
                        <TextInput
                            style={[styles.input, { backgroundColor: theme.colors.surface, color: theme.colors.text, borderColor: theme.colors.border }]}
                            value={formData.image_url}
                            onChangeText={(text) => setFormData({ ...formData, image_url: text })}
                            placeholder="https://example.com/image.jpg"
                            placeholderTextColor={theme.colors.textSecondary}
                            keyboardType="url"
                        />

                        <TouchableOpacity
                            style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
                            onPress={handleSave}
                        >
                            <Text style={styles.saveButtonText}>
                                {editingSpot ? 'Update Restaurant' : 'Create Restaurant'}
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
    createButton: { padding: 8 },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        margin: 16,
        borderRadius: 12,
        gap: 12,
    },
    searchInput: { flex: 1, fontSize: 16 },
    listContent: { padding: 16 },
    spotCard: {
        borderRadius: 12,
        marginBottom: 16,
        overflow: 'hidden',
    },
    spotImage: { width: '100%', height: 150 },
    spotContent: { padding: 16 },
    spotHeader: { 
        flexDirection: 'row', 
        alignItems: 'flex-start', 
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    spotHeaderLeft: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    spotName: { fontSize: 18, fontWeight: 'bold', flexShrink: 1 },
    hiddenBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    hiddenBadgeText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '600',
    },
    spotCategory: { fontSize: 14, marginBottom: 4 },
    spotAddress: { fontSize: 13, marginBottom: 12 },
    visibilityContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        marginBottom: 12,
    },
    visibilityLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    visibilityLabel: {
        fontSize: 14,
        fontWeight: '500',
    },
    spotActions: { flexDirection: 'row', gap: 8 },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        gap: 4,
    },
    actionButtonText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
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
    formScroll: { flex: 1 },
    formContent: { padding: 20 },
    formLabel: { marginBottom: 8, marginTop: 16 },
    formHelperText: {
        fontSize: 12,
        marginTop: 4,
        marginLeft: 4,
        fontStyle: 'italic',
    },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 16,
    },
    textArea: { height: 100, textAlignVertical: 'top' },
    row: { flexDirection: 'row', gap: 12 },
    halfWidth: { flex: 1 },
    saveButton: {
        marginTop: 24,
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});


