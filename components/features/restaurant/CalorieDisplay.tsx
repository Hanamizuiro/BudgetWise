import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface CalorieDisplayProps {
    calories: number | null;
    compact?: boolean;
    showIcon?: boolean;
}

export const CalorieDisplay: React.FC<CalorieDisplayProps> = ({ 
    calories, 
    compact = false,
    showIcon = true 
}) => {
    if (calories === null || calories === undefined) {
        return null;
    }

    return (
        <View style={[styles.container, compact && styles.containerCompact]}>
            {showIcon && (
                <Ionicons 
                    name="flame" 
                    size={compact ? 14 : 16} 
                    color="#FF6B35" 
                />
            )}
            <Text style={[styles.calorieText, compact && styles.calorieTextCompact]}>
                {calories} cal
            </Text>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: '#FFF5F5',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FFCCCB',
    },
    containerCompact: {
        paddingHorizontal: 6,
        paddingVertical: 3,
        gap: 3,
    },
    calorieText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#D32F2F',
    },
    calorieTextCompact: {
        fontSize: 11,
    },
});
