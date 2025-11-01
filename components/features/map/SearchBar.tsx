import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot, SortOption } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface SearchBarProps {
    budget: string;
    onBudgetChange: (value: string) => void;
    currentSort: SortOption;
    onSortChange: (sort: SortOption) => void;
    allSpots: DiningSpot[]; // All available dining spots for suggestions
    onRestaurantSelect?: (spot: DiningSpot) => void; // Callback when restaurant is selected
}

export default function SearchBar({ 
    budget, 
    onBudgetChange, 
    currentSort, 
    onSortChange,
    allSpots,
    onRestaurantSelect
}: SearchBarProps) {
    const { theme } = useTheme();
    const [modalVisible, setModalVisible] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [suggestions, setSuggestions] = useState<DiningSpot[]>([]);

    const sortOptions: { value: SortOption; label: string; icon: string }[] = [
        { value: 'none', label: 'Show All', icon: 'list-outline' },
        { value: 'recommended', label: 'Recommended for You', icon: 'heart-outline' },
        // { value: 'closest', label: 'Closest', icon: 'navigate-outline' },
        // { value: 'highest-rated', label: 'Highest Rated', icon: 'star-outline' },
        { value: 'budget', label: 'Budget (₱100-200)', icon: 'cash-outline' },
        { value: 'moderate', label: 'Moderate (₱200-400)', icon: 'cash-outline' },
        { value: 'upscale', label: 'Upscale (₱500-1000)', icon: 'restaurant-outline' },
        { value: 'fine-dining', label: 'Fine Dining (₱1000+)', icon: 'wine-outline' },
    ];

    const currentOption = sortOptions.find(opt => opt.value === currentSort) || sortOptions[0];

    const handleSelect = (value: SortOption) => {
        onSortChange(value);
        setModalVisible(false);
    };

    // Filter suggestions based on budget input
    useEffect(() => {
        if (budget.trim() === '') {
            setSuggestions([]);
            setShowSuggestions(false);
            return;
        }

        // Check if input is a number (price search) or text (name search)
        const isNumeric = /^\d+$/.test(budget.trim());
        
        if (isNumeric) {
            const budgetNum = parseInt(budget);
            // Show restaurants where min_price <= budget
            const filtered = allSpots.filter(spot => 
                spot.min_price && spot.min_price <= budgetNum
            ).slice(0, 5); // Limit to 5 suggestions
            
            setSuggestions(filtered);
            setShowSuggestions(filtered.length > 0);
        } else {
            // Text search - filter by restaurant name
            const searchTerm = budget.toLowerCase();
            const filtered = allSpots.filter(spot =>
                spot.name.toLowerCase().includes(searchTerm) ||
                spot.food_category?.toLowerCase().includes(searchTerm)
            ).slice(0, 5);
            
            setSuggestions(filtered);
            setShowSuggestions(filtered.length > 0);
        }
    }, [budget, allSpots]);

    const handleSuggestionPress = (spot: DiningSpot) => {
        setShowSuggestions(false);
        onBudgetChange(''); // Clear search
        if (onRestaurantSelect) {
            onRestaurantSelect(spot);
        }
    };

    const handleBudgetChange = (value: string) => {
        onBudgetChange(value);
    };

    return (
        <>
            {/* Search Bar Container */}
            <View style={[styles.container, { 
                backgroundColor: theme.colors.surface,
                ...theme.shadows.md 
            }]}>
                <Ionicons name="search-outline" size={20} color={theme.colors.primary} />
                <TextInput
                    style={[styles.budgetInput, { color: theme.colors.text }]}
                    placeholder="Search by name or ₱ amount"
                    placeholderTextColor={theme.colors.textSecondary}
                    value={budget}
                    onChangeText={handleBudgetChange}
                    keyboardType="default"
                />
                {budget.length > 0 && (
                    <TouchableOpacity
                        onPress={() => {
                            onBudgetChange('');
                            setShowSuggestions(false);
                        }}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Ionicons name="close-circle" size={20} color={theme.colors.textSecondary} />
                    </TouchableOpacity>
                )}
                <TouchableOpacity
                    style={[styles.filterButton, { backgroundColor: theme.colors.background }]}
                    onPress={() => setModalVisible(true)}
                    activeOpacity={0.7}
                >
                    <Ionicons name={currentOption.icon as any} size={18} color={theme.colors.primary} />
                </TouchableOpacity>
            </View>

            {/* Suggestions Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
                <View style={[styles.suggestionsContainer, { 
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    ...theme.shadows.lg 
                }]}>
                    {suggestions.map((spot) => (
                        <TouchableOpacity
                            key={spot.id}
                            style={[styles.suggestionItem, { 
                                borderBottomColor: theme.colors.border 
                            }]}
                            onPress={() => handleSuggestionPress(spot)}
                            activeOpacity={0.7}
                        >
                            <View style={styles.suggestionLeft}>
                                <Ionicons 
                                    name="restaurant" 
                                    size={20} 
                                    color={theme.colors.primary} 
                                />
                                <View style={styles.suggestionTextContainer}>
                                    <Text style={[styles.suggestionName, { color: theme.colors.text }]} numberOfLines={1}>
                                        {spot.name}
                                    </Text>
                                    {spot.price_range_text && (
                                        <Text style={[styles.suggestionPrice, { color: theme.colors.textSecondary }]}>
                                            {spot.price_range_text}
                                        </Text>
                                    )}
                                </View>
                            </View>
                            <Ionicons 
                                name="arrow-forward" 
                                size={16} 
                                color={theme.colors.textSecondary} 
                            />
                        </TouchableOpacity>
                    ))}
                </View>
            )}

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
                                Filter by Price Range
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
        zIndex: 1000,
        elevation: 5, // For Android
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
    suggestionsContainer: {
        position: 'absolute',
        top: 120, // Below the search bar
        left: 20,
        right: 20,
        borderRadius: 12,
        borderWidth: 1,
        maxHeight: 300,
        zIndex: 999,
        elevation: 4, // For Android
    },
    suggestionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
    },
    suggestionLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    suggestionTextContainer: {
        flex: 1,
    },
    suggestionName: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 2,
    },
    suggestionPrice: {
        fontSize: 13,
    },
});

