import { useTheme } from '@/contexts/ThemeContext';
import { SortOption } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface SearchBarProps {
    budget: string;
    onBudgetChange: (value: string) => void;
    currentSort: SortOption;
    onSortChange: (sort: SortOption) => void;
}

export default function SearchBar({ 
    budget, 
    onBudgetChange, 
    currentSort, 
    onSortChange 
}: SearchBarProps) {
    const { theme } = useTheme();
    const [modalVisible, setModalVisible] = useState(false);

    const sortOptions: { value: SortOption; label: string; icon: string }[] = [
        { value: 'none', label: 'Default', icon: 'list-outline' },
        // { value: 'closest', label: 'Closest', icon: 'navigate-outline' },
        // { value: 'highest-rated', label: 'Highest Rated', icon: 'star-outline' },
        { value: 'budget', label: 'Budget (₱100-200)', icon: 'cash-outline' },
        { value: 'moderate', label: 'Moderate (₱200-400)', icon: 'cash-outline' },
        { value: 'upscale', label: 'Upscale (₱500-1000)', icon: 'restaurant-outline' },
        { value: 'fine-dining', label: 'Fine Dining (₱1000-2000)', icon: 'wine-outline' },
    ];

    const currentOption = sortOptions.find(opt => opt.value === currentSort) || sortOptions[0];

    const handleSelect = (value: SortOption) => {
        onSortChange(value);
        setModalVisible(false);
    };

    return (
        <>
            <View style={[styles.container, { 
                backgroundColor: theme.colors.surface,
                ...theme.shadows.md 
            }]}>
                <Ionicons name="cash-outline" size={20} color={theme.colors.primary} />
                <Text style={[styles.currencySymbol, { color: theme.colors.text }]}>₱</Text>
                <TextInput
                    style={[styles.budgetInput, { color: theme.colors.text }]}
                    placeholder="Enter budget"
                    placeholderTextColor={theme.colors.textSecondary}
                    value={budget}
                    onChangeText={onBudgetChange}
                    keyboardType="numeric"
                />
                <TouchableOpacity
                    style={[styles.filterButton, { backgroundColor: theme.colors.background }]}
                    onPress={() => setModalVisible(true)}
                    activeOpacity={0.7}
                >
                    <Ionicons name={currentOption.icon as any} size={18} color={theme.colors.primary} />
                </TouchableOpacity>
            </View>

            {/* Sort Modal */}
            <Modal
                visible={modalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setModalVisible(false)}
                >
                    <View style={[styles.modalContent, { 
                        backgroundColor: theme.colors.surface,
                        ...theme.shadows.lg 
                    }]}>
                        <View style={[styles.modalHeader, { 
                            borderBottomColor: theme.colors.border 
                        }]}>
                            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                                Sort By
                            </Text>
                            <TouchableOpacity
                                onPress={() => setModalVisible(false)}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        
                        {sortOptions.map((option) => {
                            const isSelected = currentSort === option.value;
                            return (
                                <TouchableOpacity
                                    key={option.value}
                                    style={[
                                        styles.optionItem,
                                        isSelected && { backgroundColor: theme.colors.primaryLight }
                                    ]}
                                    onPress={() => handleSelect(option.value)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.optionLeft}>
                                        <Ionicons
                                            name={option.icon as any}
                                            size={24}
                                            color={isSelected ? theme.colors.primary : theme.colors.textSecondary}
                                        />
                                        <Text style={[
                                            styles.optionText,
                                            { color: isSelected ? theme.colors.text : theme.colors.text },
                                            isSelected && { fontWeight: '600' }
                                        ]}>
                                            {option.label}
                                        </Text>
                                    </View>
                                    {isSelected && (
                                        <Ionicons name="checkmark" size={24} color={theme.colors.primary} />
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </TouchableOpacity>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 60,
        left: 20,
        right: 20,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 12,
        paddingHorizontal: 15,
        paddingVertical: 5,
        gap: 10,
    },
    currencySymbol: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    budgetInput: {
        flex: 1,
        fontSize: 16,
        paddingVertical: 10,
        paddingHorizontal: 8,
    },
    filterButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        borderRadius: 16,
        width: '100%',
        maxWidth: 400,
        padding: 20,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 1,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    optionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        paddingHorizontal: 12,
        borderRadius: 12,
        marginBottom: 8,
    },
    optionLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    optionText: {
        fontSize: 16,
    },
});
