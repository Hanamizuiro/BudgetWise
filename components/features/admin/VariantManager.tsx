import { useCustomAlert } from '@/components/ui/CustomAlert';
import { useTheme } from '@/contexts/ThemeContext';
import {
    addMenuItemVariant,
    deleteMenuItemVariant,
    MenuItemVariant,
    setDefaultVariant,
    updateMenuItemVariant,
} from '@/services/menuService';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG_SMALL } from '@/utils/performance';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';

interface VariantManagerProps {
    menuItemId: string;
    variants: MenuItemVariant[];
    onVariantsChange: () => void;
}

export default function VariantManager({
    menuItemId,
    variants,
    onVariantsChange,
}: VariantManagerProps) {
    const { theme } = useTheme();
    const { showAlert, AlertComponent } = useCustomAlert();
    const [localVariants, setLocalVariants] = useState<MenuItemVariant[]>(variants);
    const [isAdding, setIsAdding] = useState(false);
    const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Form state
    const [variantForm, setVariantForm] = useState({
        name: '',
        price: '',
        sizeValue: '',
        isDefault: false,
    });

    // Sync local variants when prop changes
    React.useEffect(() => {
        setLocalVariants(variants);
    }, [variants]);

    const resetForm = () => {
        setVariantForm({
            name: '',
            price: '',
            sizeValue: '',
            isDefault: false,
        });
    };

    const handleAddVariant = () => {
        setIsAdding(true);
        setEditingVariantId(null);
        resetForm();
    };

    const handleEditVariant = (variant: MenuItemVariant) => {
        setEditingVariantId(variant.id);
        setIsAdding(true);
        setVariantForm({
            name: variant.name,
            price: variant.price.toString(),
            sizeValue: variant.size_value || '',
            isDefault: variant.is_default,
        });
    };

    const handleSaveVariant = async () => {
        // Validation
        if (!variantForm.name.trim()) {
            showAlert({
                title: 'Error',
                message: 'Variant name is required',
            });
            return;
        }

        const price = parseFloat(variantForm.price);
        if (isNaN(price) || price < 0) {
            showAlert({
                title: 'Error',
                message: 'Please enter a valid price',
            });
            return;
        }

        setIsSaving(true);

        try {
            if (editingVariantId) {
                // Update existing variant
                await updateMenuItemVariant(editingVariantId, {
                    name: variantForm.name.trim(),
                    price: price,
                    size_value: variantForm.sizeValue.trim() || undefined,
                    is_default: variantForm.isDefault,
                });
                showAlert({
                    title: 'Success',
                    message: 'Variant updated successfully',
                });
            } else {
                // Create new variant
                await addMenuItemVariant(menuItemId, {
                    name: variantForm.name.trim(),
                    price: price,
                    size_value: variantForm.sizeValue.trim() || undefined,
                    is_default: variantForm.isDefault,
                    sort_order: localVariants.length,
                });
                showAlert({
                    title: 'Success',
                    message: 'Variant added successfully',
                });
            }

            setIsAdding(false);
            setEditingVariantId(null);
            resetForm();
            onVariantsChange();
        } catch (error) {
            logger.error('[VariantManager] Error saving variant:', error);
            showAlert({
                title: 'Error',
                message: 'Failed to save variant. Please try again.',
            });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteVariant = (variant: MenuItemVariant) => {
        showAlert({
            title: 'Delete Variant',
            message: `Are you sure you want to delete "${variant.name}"?`,
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteMenuItemVariant(variant.id);
                            showAlert({
                                title: 'Success',
                                message: 'Variant deleted successfully',
                            });
                            onVariantsChange();
                        } catch (error) {
                            logger.error('[VariantManager] Error deleting variant:', error);
                            showAlert({
                                title: 'Error',
                                message: 'Failed to delete variant',
                            });
                        }
                    },
                },
            ],
        });
    };

    const handleSetDefault = async (variant: MenuItemVariant) => {
        try {
            await setDefaultVariant(variant.id);
            showAlert({
                title: 'Success',
                message: `"${variant.name}" is now the default variant`,
            });
            onVariantsChange();
        } catch (error) {
            logger.error('[VariantManager] Error setting default variant:', error);
            showAlert({
                title: 'Error',
                message: 'Failed to set default variant',
            });
        }
    };

    const renderVariantItem = ({ item }: { item: MenuItemVariant }) => {
        return (
            <View
                style={[
                    styles.variantItem,
                    {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.border,
                    },
                ]}
            >
                {/* Variant Info */}
                <View style={styles.variantInfo}>
                    <View style={styles.variantHeader}>
                        <Text style={[styles.variantName, { color: theme.colors.text }]}>
                            {item.name}
                            {item.size_value && (
                                <Text style={[styles.sizeValue, { color: theme.colors.textSecondary }]}>
                                    {' '}
                                    ({item.size_value})
                                </Text>
                            )}
                        </Text>
                        {item.is_default && (
                            <View style={[styles.defaultBadge, { backgroundColor: theme.colors.primary }]}>
                                <Text style={styles.defaultBadgeText}>Default</Text>
                            </View>
                        )}
                    </View>
                    <Text style={[styles.variantPrice, { color: theme.colors.primary }]}>
                        ₱{item.price.toFixed(2)}
                    </Text>
                </View>

                {/* Actions */}
                <View style={styles.variantActions}>
                    {!item.is_default && (
                        <TouchableOpacity
                            style={styles.actionButton}
                            onPress={() => handleSetDefault(item)}
                        >
                            <Ionicons name="star-outline" size={20} color={theme.colors.textSecondary} />
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleEditVariant(item)}
                    >
                        <Ionicons name="create-outline" size={20} color={theme.colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleDeleteVariant(item)}
                    >
                        <Ionicons name="trash-outline" size={20} color={theme.colors.error} />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            {AlertComponent}

            {/* Header */}
            <View style={styles.header}>
                <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Size Variants</Text>
                <TouchableOpacity
                    style={[styles.addButton, { backgroundColor: theme.colors.primary }]}
                    onPress={handleAddVariant}
                >
                    <Ionicons name="add" size={16} color="#FFF" />
                    <Text style={styles.addButtonText}>Add Variant</Text>
                </TouchableOpacity>
            </View>

            {/* Variants List */}
            {localVariants.length === 0 ? (
                <View style={styles.emptyState}>
                    <Ionicons name="resize-outline" size={48} color={theme.colors.border} />
                    <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
                        No variants yet
                    </Text>
                    <Text style={[styles.emptySubtext, { color: theme.colors.textSecondary }]}>
                        Add different sizes or variants for this item
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={localVariants}
                    renderItem={renderVariantItem}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContainer}
                    {...FLATLIST_CONFIG_SMALL}
                />
            )}

            {/* Add/Edit Form */}
            {isAdding && (
                <View
                    style={[
                        styles.formContainer,
                        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                    ]}
                >
                    <View style={styles.formHeader}>
                        <Text style={[styles.formTitle, { color: theme.colors.text }]}>
                            {editingVariantId ? 'Edit Variant' : 'Add New Variant'}
                        </Text>
                        <TouchableOpacity
                            onPress={() => {
                                setIsAdding(false);
                                setEditingVariantId(null);
                                resetForm();
                            }}
                        >
                            <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
                        </TouchableOpacity>
                    </View>

                    {/* Variant Name */}
                    <Text style={[styles.label, { color: theme.colors.text }]}>Name *</Text>
                    <TextInput
                        style={[
                            styles.input,
                            {
                                backgroundColor: theme.colors.background,
                                color: theme.colors.text,
                                borderColor: theme.colors.border,
                            },
                        ]}
                        value={variantForm.name}
                        onChangeText={(text) => setVariantForm({ ...variantForm, name: text })}
                        placeholder="e.g., Small, Regular, Large"
                        placeholderTextColor={theme.colors.textSecondary}
                    />

                    {/* Price */}
                    <Text style={[styles.label, { color: theme.colors.text }]}>Price (₱) *</Text>
                    <TextInput
                        style={[
                            styles.input,
                            {
                                backgroundColor: theme.colors.background,
                                color: theme.colors.text,
                                borderColor: theme.colors.border,
                            },
                        ]}
                        value={variantForm.price}
                        onChangeText={(text) => setVariantForm({ ...variantForm, price: text })}
                        placeholder="0.00"
                        placeholderTextColor={theme.colors.textSecondary}
                        keyboardType="decimal-pad"
                    />

                    {/* Size Value (Optional) */}
                    <Text style={[styles.label, { color: theme.colors.text }]}>
                        Size (optional)
                    </Text>
                    <TextInput
                        style={[
                            styles.input,
                            {
                                backgroundColor: theme.colors.background,
                                color: theme.colors.text,
                                borderColor: theme.colors.border,
                            },
                        ]}
                        value={variantForm.sizeValue}
                        onChangeText={(text) => setVariantForm({ ...variantForm, sizeValue: text })}
                        placeholder="e.g., 75ml, 8oz, 500g"
                        placeholderTextColor={theme.colors.textSecondary}
                    />

                    {/* Default Checkbox */}
                    <TouchableOpacity
                        style={styles.checkboxRow}
                        onPress={() =>
                            setVariantForm({ ...variantForm, isDefault: !variantForm.isDefault })
                        }
                    >
                        <View style={[styles.checkbox, { borderColor: theme.colors.border }]}>
                            {variantForm.isDefault && (
                                <Ionicons name="checkmark" size={18} color={theme.colors.primary} />
                            )}
                        </View>
                        <Text style={[styles.checkboxLabel, { color: theme.colors.text }]}>
                            Set as default variant
                        </Text>
                    </TouchableOpacity>

                    {/* Save Button */}
                    <TouchableOpacity
                        style={[
                            styles.saveButton,
                            { backgroundColor: theme.colors.primary },
                            isSaving && styles.saveButtonDisabled,
                        ]}
                        onPress={handleSaveVariant}
                        disabled={isSaving}
                    >
                        {isSaving ? (
                            <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                            <Text style={styles.saveButtonText}>
                                {editingVariantId ? 'Update Variant' : 'Add Variant'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginTop: 16,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '600',
    },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        gap: 4,
    },
    addButtonText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
    emptyState: {
        alignItems: 'center',
        paddingVertical: 40,
    },
    emptyText: {
        fontSize: 16,
        fontWeight: '600',
        marginTop: 12,
    },
    emptySubtext: {
        fontSize: 14,
        marginTop: 4,
        textAlign: 'center',
    },
    listContainer: {
        minHeight: 100,
    },
    variantItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        marginBottom: 8,
        gap: 12,
    },
    variantInfo: {
        flex: 1,
    },
    variantHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
        gap: 8,
    },
    variantName: {
        fontSize: 15,
        fontWeight: '600',
    },
    sizeValue: {
        fontSize: 14,
        fontWeight: 'normal',
    },
    variantPrice: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    defaultBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    defaultBadgeText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: 'bold',
    },
    variantActions: {
        flexDirection: 'row',
        gap: 4,
    },
    actionButton: {
        padding: 8,
    },
    formContainer: {
        marginTop: 16,
        padding: 16,
        borderRadius: 12,
        borderWidth: 1,
    },
    formHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    formTitle: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 8,
        marginTop: 12,
    },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
    },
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
    checkboxLabel: {
        fontSize: 15,
    },
    saveButton: {
        marginTop: 20,
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
    },
    saveButtonDisabled: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: '#FFF',
        fontSize: 15,
        fontWeight: 'bold',
    },
});
