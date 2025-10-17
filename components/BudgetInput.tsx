import React from 'react';
import { TextInput, StyleSheet, View } from 'react-native';

interface BudgetInputProps {
    budget: string;
    onBudgetChange: (value: string) => void;
}

export default function BudgetInput({ budget, onBudgetChange }: BudgetInputProps) {
    return (
        <View style={styles.container}>
            <TextInput
                style={styles.input}
                placeholder="Enter your budget (e.g., 200)"
                keyboardType="numeric"
                value={budget}
                onChangeText={onBudgetChange}
                placeholderTextColor="#888"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 60,
        left: 20,
        right: 20,
        backgroundColor: 'white',
        borderRadius: 12,
        paddingHorizontal: 15,
        elevation: 5, // Shadow for Android
        shadowColor: '#000', // Shadow for iOS
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    input: {
        height: 50,
        fontSize: 16,
        color: '#333',
    },
});