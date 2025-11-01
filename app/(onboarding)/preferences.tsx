import { ThemedButton, ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { supabase } from '@/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

type BudgetOption = {
    id: number;
    label: string;
    range: string;
    icon: keyof typeof Ionicons.glyphMap;
};

type FoodCategoryOption = {
    id: string;
    label: string;
    icon?: string;
};

type DiningPreferenceOption = {
    id: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
};

const BUDGET_RANGES: BudgetOption[] = [
    { id: 1, label: 'Budget', range: '₱100-200', icon: 'cash-outline' },
    { id: 2, label: 'Moderate', range: '₱200-400', icon: 'wallet-outline' },
    { id: 3, label: 'Upscale', range: '₱500-1000', icon: 'restaurant-outline' },
    { id: 4, label: 'Fine Dining', range: '₱1000+', icon: 'wine-outline' },
];

const DEFAULT_CATEGORY_ICON_MAP: Record<string, string> = {
    filipino: '🇵🇭',
    'fast food': '🍔',
    cafe: '☕',
    'street food': '🍢',
    asian: '🍜',
    western: '🥩',
    desserts: '🍰',
    seafood: '🦐',
    vegetarian: '🥗',
    bakery: '🥖',
};

const DEFAULT_FOOD_CATEGORIES: FoodCategoryOption[] = [
    { id: 'filipino', label: 'Filipino', icon: DEFAULT_CATEGORY_ICON_MAP.filipino },
    { id: 'fast-food', label: 'Fast Food', icon: DEFAULT_CATEGORY_ICON_MAP['fast food'] },
    { id: 'cafe', label: 'Cafe', icon: DEFAULT_CATEGORY_ICON_MAP.cafe },
    { id: 'street-food', label: 'Street Food', icon: DEFAULT_CATEGORY_ICON_MAP['street food'] },
    { id: 'asian', label: 'Asian', icon: DEFAULT_CATEGORY_ICON_MAP.asian },
    { id: 'western', label: 'Western', icon: DEFAULT_CATEGORY_ICON_MAP.western },
    { id: 'desserts', label: 'Desserts', icon: DEFAULT_CATEGORY_ICON_MAP.desserts },
    { id: 'seafood', label: 'Seafood', icon: DEFAULT_CATEGORY_ICON_MAP.seafood },
    { id: 'vegetarian', label: 'Vegetarian', icon: DEFAULT_CATEGORY_ICON_MAP.vegetarian },
    { id: 'bakery', label: 'Bakery', icon: DEFAULT_CATEGORY_ICON_MAP.bakery },
];

const normalizeCategoryKey = (label: string) => label.trim().toLowerCase();

const buildCategoryId = (label: string) =>
    normalizeCategoryKey(label).replace(/[^a-z0-9]+/g, '-');

const getCategoryIcon = (label: string) =>
    DEFAULT_CATEGORY_ICON_MAP[normalizeCategoryKey(label)] ?? '🍽️';

type FoodCategoryRow = {
    food_category: string | null;
};

const DINING_PREFERENCES: DiningPreferenceOption[] = [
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
    const [foodCategories, setFoodCategories] = useState<FoodCategoryOption[]>(DEFAULT_FOOD_CATEGORIES);
    const [isFetchingCategories, setIsFetchingCategories] = useState(false);

    // User preferences
    const [selectedBudgets, setSelectedBudgets] = useState<number[]>([]);
    const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
    const [selectedDiningPrefs, setSelectedDiningPrefs] = useState<string[]>([]);

    useEffect(() => {
        let isMounted = true;

        const fetchFoodCategories = async () => {
            setIsFetchingCategories(true);
            try {
                const { data, error } = await supabase
                    .from('dining_spots')
                    .select('food_category');

                if (error) {
                    throw error;
                }

                const rows = (data as FoodCategoryRow[] | null) ?? [];

                const labels = rows
                    .map((row) => row.food_category?.trim() ?? '')
                    .filter(Boolean);

                const uniqueLabels = Array.from(new Set(labels));

                if (isMounted && uniqueLabels.length > 0) {
                    const normalized = uniqueLabels
                        .sort((a, b) => a.localeCompare(b))
                        .map((label) => ({
                            id: buildCategoryId(label),
                            label,
                            icon: getCategoryIcon(label),
                        }));

                    setFoodCategories(normalized);
                }
            } catch (error) {
                console.error('Error fetching food categories:', error);
            } finally {
                if (isMounted) {
                    setIsFetchingCategories(false);
                }
            }
        };

        fetchFoodCategories();

        return () => {
            isMounted = false;
        };
    }, []);

    const toggleBudget = (id: number) => {
        setSelectedBudgets(prev =>
            prev.includes(id) ? prev.filter(b => b !== id) : [...prev, id]
        );
    };

    const toggleCategory = (label: string) => {
        setSelectedCategories(prev =>
            prev.includes(label) ? prev.filter(c => c !== label) : [...prev, label]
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

    const markPreferencesCompleted = async (userId: string) => {
        try {
            await AsyncStorage.setItem(`preferencesCompleted:${userId}`, 'true');
        } catch (error) {
            console.error('Error marking preferences completed:', error);
        }
    };

    const persistPreferences = async (
        userId: string,
        budgets: number[],
        categories: string[],
        diningPrefs: string[]
    ) => {
        const payload = {
            user_id: userId,
            budget_ranges: budgets,
            food_categories: categories,
            dining_preferences: diningPrefs,
            updated_at: new Date().toISOString(),
        };

        const { error } = await supabase
            .from('user_preferences')
            .upsert(payload, { onConflict: 'user_id' });

        if (error) {
            console.error('Error saving preferences:', error);
        }
    };

    const completeSurvey = async (
        budgets: number[],
        categories: string[],
        diningPrefs: string[]
    ) => {
        if (!user) {
            router.replace('/(tabs)');
            return;
        }

        setIsLoading(true);
        try {
            await persistPreferences(user.id, budgets, categories, diningPrefs);
            await markPreferencesCompleted(user.id);
        } catch (error) {
            console.error('Error completing survey:', error);
        } finally {
            setIsLoading(false);
            router.replace('/(tabs)');
        }
    };

    const handleSkip = () => {
        completeSurvey([], [], []);
    };

    const handleBack = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
        }
    };

    const handleFinish = async () => {
        completeSurvey(selectedBudgets, selectedCategories, selectedDiningPrefs);
    };

    const renderStepContent = () => {
        switch (currentStep) {
            case 1:
                return (
                    <View style={styles.stepContent}>
                        <View style={styles.iconContainer}>
                            <Ionicons name="wallet" size={64} color={theme.colors.primary} />
                        </View>
                        <ThemedText
                            variant="h3"
                            weight="bold"
                            style={{ textAlign: 'center', marginBottom: 12 }}
                        >
                            What&apos;s Your Budget?
                        </ThemedText>
                        <ThemedText
                            variant="body"
                            style={{
                                ...styles.stepDescription,
                                color: theme.colors.textSecondary,
                            }}
                        >
                            Select the price ranges you&apos;re comfortable with. You can choose multiple options.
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
                                        <Ionicons name={budget.icon} size={32} color={theme.colors.primary} />
                                        <ThemedText variant="body" weight="semiBold" style={styles.optionLabel}>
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
                        <ThemedText
                            variant="h3"
                            weight="bold"
                            style={{ textAlign: 'center', marginBottom: 12 }}
                        >
                            Favorite Cuisines?
                        </ThemedText>
                        <ThemedText
                            variant="body"
                            style={{
                                ...styles.stepDescription,
                                color: theme.colors.textSecondary,
                            }}
                        >
                            Let us know what you love to eat. We&apos;ll recommend restaurants based on your taste.
                        </ThemedText>

                        {isFetchingCategories ? (
                            <ActivityIndicator size="large" color={theme.colors.primary} />
                        ) : foodCategories.length === 0 ? (
                            <ThemedText
                                variant="body"
                                style={{ textAlign: 'center', color: theme.colors.textSecondary }}
                            >
                                We don&apos;t have categories to show yet. Check back soon!
                            </ThemedText>
                        ) : (
                            <View style={styles.categoriesGrid}>
                                {foodCategories.map((category) => {
                                    const label = category.label;
                                    const isSelected = selectedCategories.includes(label);
                                    const categoryIcon = category.icon ?? getCategoryIcon(label);

                                    return (
                                        <TouchableOpacity
                                            key={category.id}
                                            style={[
                                                styles.categoryChip,
                                                {
                                                    backgroundColor: isSelected
                                                        ? theme.colors.primary
                                                        : theme.colors.surface,
                                                    borderColor: isSelected
                                                        ? theme.colors.primary
                                                        : theme.colors.border,
                                                },
                                            ]}
                                            onPress={() => toggleCategory(label)}
                                            activeOpacity={0.7}
                                        >
                                            <ThemedText
                                                variant="body"
                                                style={{ fontSize: 24, marginRight: 8 }}
                                            >
                                                {categoryIcon}
                                            </ThemedText>
                                            <ThemedText
                                                variant="body"
                                                style={{
                                                    ...styles.categoryLabel,
                                                    color: isSelected ? '#FFF' : theme.colors.text,
                                                }}
                                            >
                                                {label}
                                            </ThemedText>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                );

            case 3:
                return (
                    <View style={styles.stepContent}>
                        <View style={styles.iconContainer}>
                            <Ionicons name="options" size={64} color={theme.colors.primary} />
                        </View>
                        <ThemedText
                            variant="h3"
                            weight="bold"
                            style={{ textAlign: 'center', marginBottom: 12 }}
                        >
                            Dining Preferences
                        </ThemedText>
                        <ThemedText
                            variant="body"
                            style={{
                                ...styles.stepDescription,
                                color: theme.colors.textSecondary,
                            }}
                        >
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
                                        <Ionicons name={pref.icon} size={40} color={theme.colors.primary} />
                                        <ThemedText variant="body" weight="semiBold" style={styles.optionLabel}>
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
                    onPress={handleNext}
                    disabled={isLoading}
                    loading={isLoading}
                    style={styles.nextButton}
                    rightIcon={
                        !isLoading ? (
                            <Ionicons
                                name={currentStep === 3 ? 'checkmark' : 'arrow-forward'}
                                size={20}
                                color="#FFF"
                            />
                        ) : undefined
                    }
                    fullWidth
                >
                    {currentStep === 3 ? 'Get Started' : 'Next'}
                </ThemedButton>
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
