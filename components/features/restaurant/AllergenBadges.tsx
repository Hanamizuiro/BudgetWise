import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface AllergenBadgesProps {
    allergens: string[] | null;
    compact?: boolean;
}

// Allergen icon mapping
const ALLERGEN_ICONS: { [key: string]: keyof typeof Ionicons.glyphMap } = {
    peanuts: 'warning',
    tree_nuts: 'warning',
    nuts: 'warning',
    milk: 'warning',
    eggs: 'warning',
    fish: 'fish',
    shellfish: 'warning',
    soy: 'warning',
    wheat: 'nutrition',
    sesame: 'warning',
    gluten: 'nutrition',
};

// Allergen display names
const ALLERGEN_LABELS: { [key: string]: string } = {
    peanuts: 'Peanuts',
    tree_nuts: 'Tree Nuts',
    nuts: 'Nuts',
    milk: 'Dairy',
    eggs: 'Eggs',
    fish: 'Fish',
    shellfish: 'Shellfish',
    soy: 'Soy',
    wheat: 'Wheat',
    sesame: 'Sesame',
    gluten: 'Gluten',
};

export const AllergenBadges: React.FC<AllergenBadgesProps> = ({ 
    allergens, 
    compact = false 
}) => {
    const { theme } = useTheme();

    if (!allergens || allergens.length === 0) {
        return null;
    }

    return (
        <View style={styles.container}>
            {allergens.map((allergen, index) => {
                const normalizedAllergen = allergen.toLowerCase().replace(/\s+/g, '_');
                const icon = ALLERGEN_ICONS[normalizedAllergen] || 'alert-circle';
                const label = ALLERGEN_LABELS[normalizedAllergen] || allergen;

                return (
                    <View
                        key={index}
                        style={[
                            styles.badge,
                            compact ? styles.badgeCompact : styles.badgeRegular,
                            { 
                                backgroundColor: '#FFF3E0', // Light orange background
                                borderColor: '#FF9800', // Orange border
                            },
                        ]}
                    >
                        <Ionicons 
                            name={icon} 
                            size={compact ? 12 : 14} 
                            color="#F57C00" // Darker orange
                        />
                        <Text 
                            style={[
                                styles.badgeText,
                                compact ? styles.badgeTextCompact : styles.badgeTextRegular,
                                { color: '#E65100' } // Deep orange text
                            ]}
                        >
                            {label}
                        </Text>
                    </View>
                );
            })}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 0.5,
        borderRadius: 8,
    },
    badgeRegular: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        gap: 4,
    },
    badgeCompact: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        gap: 3,
    },
    badgeText: {
        fontWeight: '600',
        letterSpacing: -0.2,
    },
    badgeTextRegular: {
        fontSize: 11,
    },
    badgeTextCompact: {
        fontSize: 10,
    },
});
