import { ThemedButton, ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { supabase } from '@/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

const BUDGET_RANGES = [
    { id: 1, label: 'Budget', range: '₱100-200', icon: 'cash-outline' },
    { id: 2, label: 'Moderate', range: '₱200-400', icon: 'wallet-outline' },
    { id: 3, label: 'Upscale', range: '₱500-1000', icon: 'restaurant-outline' },
    { id: 4, label: 'Fine Dining', range: '₱1000+', icon: 'wine-outline' },
];

const FOOD_CATEGORIES = [
    { id: 'filipino', label: 'Filipino', icon: '🇵🇭' },
    { id: 'fast-food', label: 'Fast Food', icon: '🍔' },
    { id: 'cafe', label: 'Café', icon: '☕' },
    { id: 'street-food', label: 'Street Food', icon: '🍢' },
    { id: 'asian', label: 'Asian', icon: '🍜' },
    { id: 'western', label: 'Western', icon: '🥩' },
    { id: 'dessert', label: 'Desserts', icon: '🍰' },
    { id: 'seafood', label: 'Seafood', icon: '🦐' },
    { id: 'vegetarian', label: 'Vegetarian', icon: '🥗' },
    { id: 'bakery', label: 'Bakery', icon: '🥖' },
];

const DINING_PREFERENCES = [
    { id: 'dine-in', label: 'Dine In', icon: 'restaurant' },
    { id: 'takeout', label: 'Takeout', icon: 'bag-handle' },
    { id: 'delivery', label: 'Delivery', icon: 'bicycle' },
];

export default function PreferencesScreen() {
    const { theme } = useTheme();
    const router = useRouter();
    const { user } = useAuth();
    const [currentStep, setCurrentStep] = useState(1);
    const [isLoading, setIsLoading] = useState(false);

    // User preferences
    const [selectedBudgets, setSelectedBudgets] = useState<number[]>([]);
    const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
    const [selectedDiningPrefs, setSelectedDiningPrefs] = useState<string[]>([]);

    const toggleBudget = (id: number) => {
        setSelectedBudgets(prev =>
            prev.includes(id) ? prev.filter(b => b !== id) : [...prev, id]
        );
    };

    const toggleCategory = (id: string) => {
        setSelectedCategories(prev =>
            prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
        );
    };

    const toggleDiningPref = (id: string) => {
        setSelectedDiningPrefs(prev =>
            prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]
        );
    };

    const handleNext = () => {
        if (currentStep === 1 && selectedBudgets.length === 0) {
            Alert.alert('Select Budget', 'Please select at least one budget range');
            return;
        }
        if (currentStep === 2 && selectedCategories.length === 0) {
            Alert.alert('Select Cuisines', 'Please select at least one food category');
            return;
        }
        if (currentStep < 3) {
            setCurrentStep(currentStep + 1);
        } else {
            handleFinish();
        }
    };

    const handleSkip = () => {
        router.replace('/(tabs)');
    };

    const handleBack = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
        }
    };

    const handleFinish = async () => {
        if (!user) {
            router.replace('/(tabs)');
            return;
        }

        setIsLoading(true);
        try {
            // Save user preferences to database
            const { error } = await supabase
                .from('user_preferences')
                .upsert({
                    user_id: user.id,
                    budget_ranges: selectedBudgets,
                    food_categories: selectedCategories,
                    dining_preferences: selectedDiningPrefs,
                    updated_at: new Date().toISOString(),
                });

            if (error) {
                console.error('Error saving preferences:', error);
                // Continue anyway, preferences are optional
            }

            // Navigate to main app
            router.replace('/(tabs)');
        } catch (error) {
            console.error('Error in handleFinish:', error);
            router.replace('/(tabs)');
        } finally {
            setIsLoading(false);
        }
    };

    const renderStepContent = () => {
        switch (currentStep) {
            case 1:
                return (
                    <View style={styles.stepContent}>
                        <View style={styles.iconContainer}>
                            <Ionicons name="wallet" size={64} color={theme.colors.primary} />
                        </View>
                        <ThemedText variant="title" style={styles.stepTitle}>
                            What's Your Budget?
                        </ThemedText>
                        <ThemedText variant="body" style={[styles.stepDescription, { color: theme.colors.textSecondary }]}>
                            Select the price ranges you're comfortable with. You can choose multiple options.
                        </ThemedText>

                        <View style={styles.optionsGrid}>
                            {BUDGET_RANGES.map((budget) => {
                                const isSelected = selectedBudgets.includes(budget.id);
                                return (
                                    <TouchableOpacity
                                        key={budget.id}
                                        style={[
                                            styles.optionCard,
                                            {
                                                backgroundColor: theme.colors.surface,
                                                borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                                                borderWidth: isSelected ? 2 : 1,
                                            },
                                        ]}
                                        onPress={() => toggleBudget(budget.id)}
                                        activeOpacity={0.7}
                                    >
                                        {isSelected && (
                                            <View style={[styles.checkmark, { backgroundColor: theme.colors.primary }]}>
                                                <Ionicons name="checkmark" size={16} color="#FFF" />
                                            </View>
                                        )}
                                        <Ionicons name={budget.icon as any} size={32} color={theme.colors.primary} />
                                        <ThemedText variant="subtitle" style={styles.optionLabel}>
                                            {budget.label}
                                        </ThemedText>
                                        <ThemedText variant="caption" style={{ color: theme.colors.textSecondary }}>
                                            {budget.range}
                                        </ThemedText>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                );

            case 2:
                return (
                    <View style={styles.stepContent}>
                        <View style={styles.iconContainer}>
                            <Ionicons name="restaurant" size={64} color={theme.colors.primary} />
                        </View>
                        <ThemedText variant="title" style={styles.stepTitle}>
                            Favorite Cuisines?
                        </ThemedText>
                        <ThemedText variant="body" style={[styles.stepDescription, { color: theme.colors.textSecondary }]}>
                            Let us know what you love to eat. We'll recommend restaurants based on your taste.
                        </ThemedText>

                        <View style={styles.categoriesGrid}>
                            {FOOD_CATEGORIES.map((category) => {
                                const isSelected = selectedCategories.includes(category.id);
                                return (
                                    <TouchableOpacity
                                        key={category.id}
                                        style={[
                                            styles.categoryChip,
                                            {
                                                backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                                                borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                                            },
                                        ]}
                                        onPress={() => toggleCategory(category.id)}
                                        activeOpacity={0.7}
                                    >
                                        <ThemedText variant="body" style={{ fontSize: 24, marginRight: 8 }}>
                                            {category.icon}
                                        </ThemedText>
                                        <ThemedText
                                            variant="body"
                                            style={[
                                                styles.categoryLabel,
                                                { color: isSelected ? '#FFF' : theme.colors.text },
                                            ]}
                                        >
                                            {category.label}
                                        </ThemedText>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                );

            case 3:
                return (
                    <View style={styles.stepContent}>
                        <View style={styles.iconContainer}>
                            <Ionicons name="options" size={64} color={theme.colors.primary} />
                        </View>
                        <ThemedText variant="title" style={styles.stepTitle}>
                            Dining Preferences
                        </ThemedText>
                        <ThemedText variant="body" style={[styles.stepDescription, { color: theme.colors.textSecondary }]}>
                            How do you prefer to enjoy your meals?
                        </ThemedText>

                        <View style={styles.optionsGrid}>
                            {DINING_PREFERENCES.map((pref) => {
                                const isSelected = selectedDiningPrefs.includes(pref.id);
                                return (
                                    <TouchableOpacity
                                        key={pref.id}
                                        style={[
                                            styles.prefCard,
                                            {
                                                backgroundColor: theme.colors.surface,
                                                borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                                                borderWidth: isSelected ? 2 : 1,
                                            },
                                        ]}
                                        onPress={() => toggleDiningPref(pref.id)}
                                        activeOpacity={0.7}
                                    >
                                        {isSelected && (
                                            <View style={[styles.checkmark, { backgroundColor: theme.colors.primary }]}>
                                                <Ionicons name="checkmark" size={16} color="#FFF" />
                                            </View>
                                        )}
                                        <Ionicons name={pref.icon as any} size={40} color={theme.colors.primary} />
                                        <ThemedText variant="subtitle" style={styles.optionLabel}>
                                            {pref.label}
                                        </ThemedText>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                );

            default:
                return null;
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={styles.header}>
                {currentStep > 1 && (
                    <TouchableOpacity onPress={handleBack} style={styles.backButton}>
                        <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
                    </TouchableOpacity>
                )}
                <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
                    <ThemedText variant="body" style={{ color: theme.colors.textSecondary }}>
                        Skip
                    </ThemedText>
                </TouchableOpacity>
            </View>

            {/* Progress Bar */}
            <View style={styles.progressContainer}>
                {[1, 2, 3].map((step) => (
                    <View
                        key={step}
                        style={[
                            styles.progressBar,
                            {
                                backgroundColor:
                                    step <= currentStep ? theme.colors.primary : theme.colors.border,
                            },
                        ]}
                    />
                ))}
            </View>

            {/* Content */}
            <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
                {renderStepContent()}
            </ScrollView>

            {/* Footer */}
            <View style={styles.footer}>
                <ThemedButton
                    title={isLoading ? 'Saving...' : currentStep === 3 ? 'Get Started' : 'Next'}
                    onPress={handleNext}
                    disabled={isLoading}
                    style={styles.nextButton}
                    icon={
                        isLoading ? (
                            <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                            <Ionicons
                                name={currentStep === 3 ? 'checkmark' : 'arrow-forward'}
                                size={20}
                                color="#FFF"
                            />
                        )
                    }
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
    },
    backButton: {
        padding: 8,
    },
    skipButton: {
        padding: 8,
    },
    progressContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        gap: 8,
        marginBottom: 20,
    },
    progressBar: {
        flex: 1,
        height: 4,
        borderRadius: 2,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    stepContent: {
        alignItems: 'center',
    },
    iconContainer: {
        marginBottom: 24,
    },
    stepTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: 12,
    },
    stepDescription: {
        fontSize: 16,
        textAlign: 'center',
        lineHeight: 24,
        marginBottom: 32,
        paddingHorizontal: 20,
    },
    optionsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        justifyContent: 'center',
        width: '100%',
    },
    optionCard: {
        width: '45%',
        aspectRatio: 1,
        borderRadius: 16,
        padding: 16,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        position: 'relative',
    },
    prefCard: {
        width: '45%',
        aspectRatio: 1.2,
        borderRadius: 16,
        padding: 16,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        position: 'relative',
    },
    checkmark: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    optionLabel: {
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'center',
    },
    categoriesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        justifyContent: 'center',
        width: '100%',
    },
    categoryChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 24,
        borderWidth: 1,
    },
    categoryLabel: {
        fontSize: 14,
        fontWeight: '500',
    },
    footer: {
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.1)',
    },
    nextButton: {
        width: '100%',
    },
});
