import { useTheme } from '@/contexts/ThemeContext';
import { DiningSpot } from '@/services/restaurantService';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

interface SearchBarProps {
    budget: string;
    onBudgetChange: (value: string) => void;
    allSpots: DiningSpot[]; // All available dining spots for suggestions
    onRestaurantSelect?: (spot: DiningSpot) => void; // Callback when restaurant is selected
}

export default function SearchBar({ 
    budget, 
    onBudgetChange, 
    allSpots,
    onRestaurantSelect
}: SearchBarProps) {
    const { theme } = useTheme();
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [suggestions, setSuggestions] = useState<DiningSpot[]>([]);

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

