import { ThemedButton, ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { supabase } from '@/services/supabase';
import { logger } from '@/utils/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

type FoodCategoryOption = {
  id: string;
  label: string;
  icon?: string;
};

type FoodCategoryRow = {
  food_category: string | null;
};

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

const getCategoryIcon = (label: string) => {
  const normalized = normalizeCategoryKey(label);
  return DEFAULT_CATEGORY_ICON_MAP[normalized] ?? '🍽';
};

export default function PreferencesScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [foodCategories, setFoodCategories] = useState<FoodCategoryOption[]>(DEFAULT_FOOD_CATEGORIES);
  const [isFetchingCategories, setIsFetchingCategories] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingPreferences, setIsLoadingPreferences] = useState(false);

  // Load existing preferences if user is returning to update them
  useEffect(() => {
    const loadExistingPreferences = async () => {
      if (!user) return;
      
      setIsLoadingPreferences(true);
      try {
        const { data, error } = await supabase
          .from('user_preferences')
          .select('food_categories')
          .eq('user_id', user.id)
          .maybeSingle();

        if (error) {
          logger.error('Error loading existing preferences:', error);
          return;
        }

        if (data?.food_categories && Array.isArray(data.food_categories)) {
          setSelectedCategories(data.food_categories);
        }
      } catch (error) {
        logger.error('Error loading preferences:', error);
      } finally {
        setIsLoadingPreferences(false);
      }
    };

    loadExistingPreferences();
  }, [user]);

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

          logger.log('[Preferences] Fetched categories from database:', normalized);
          setFoodCategories(normalized);
        }
      } catch (error) {
        logger.error('Error fetching food categories:', error);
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

  const toggleCategory = (label: string) => {
    setSelectedCategories((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const markPreferencesCompleted = async (userId: string) => {
    try {
      await AsyncStorage.setItem(`preferencesCompleted:${userId}`, 'true');
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { needs_preferences: false },
      });

      if (metadataError) {
        logger.error('Error updating user metadata for preferences:', metadataError);
        throw metadataError;
      }

      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) {
        logger.error('Error refreshing session after preferences update:', refreshError);
      }
    } catch (error) {
      logger.error('Error marking preferences completed:', error);
      throw error;
    }
  };

  const persistPreferences = async (userId: string, categories: string[]) => {
    const payload = {
      user_id: userId,
      budget_ranges: [],
      food_categories: categories,
      dining_preferences: [],
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('user_preferences')
      .upsert(payload, { onConflict: 'user_id' });

    if (error) {
      logger.error('Error saving preferences:', error);
      throw error;
    }
  };

  const completeSurvey = async (categories: string[]) => {
    if (!user) {
      router.replace('/(tabs)/ForYou' as any);
      return;
    }

    setIsSaving(true);
    try {
      await persistPreferences(user.id, categories);
      await markPreferencesCompleted(user.id);
      router.replace('/(tabs)/ForYou' as any);
    } catch (error) {
      logger.error('Error completing survey:', error);
      Alert.alert('Preferences', 'We could not save your preferences. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinish = () => {
    if (selectedCategories.length === 0) {
      Alert.alert('Select Cuisines', 'Please choose at least one category to continue.');
      return;
    }

    completeSurvey(selectedCategories);
  };

  const handleSkip = () => {
    // When updating preferences, don't skip - go back instead
    if (selectedCategories.length > 0) {
      router.back();
      return;
    }
    completeSurvey([]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
          <ThemedText variant="body" style={{ color: theme.colors.textSecondary }}>
            {selectedCategories.length > 0 ? 'Cancel' : 'Skip'}
          </ThemedText>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.iconContainer}>
          <ThemedText variant="h3" weight="bold" style={{ textAlign: 'center' }}>
            {selectedCategories.length > 0 ? 'Update Your Preferences' : 'Tell Us What You Love'}
          </ThemedText>
          <ThemedText
            variant="body"
            style={{
              textAlign: 'center',
              color: theme.colors.textSecondary,
              marginTop: 12,
            }}
          >
            Pick a few cuisines so we can tailor your restaurant recommendations.
          </ThemedText>
        </View>

        {isFetchingCategories || isLoadingPreferences ? (
          <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 32 }} />
        ) : foodCategories.length === 0 ? (
          <ThemedText variant="body" style={{ textAlign: 'center', color: theme.colors.textSecondary }}>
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
                      backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                      borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                  onPress={() => toggleCategory(label)}
                  activeOpacity={0.7}
                >
                  <ThemedText variant="body" style={{ fontSize: 24, marginRight: 8 }}>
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
      </ScrollView>

      <View style={styles.footer}>
        <ThemedButton
          onPress={handleFinish}
          disabled={isSaving || selectedCategories.length === 0}
          loading={isSaving}
          fullWidth
        >
          {selectedCategories.length > 0 ? 'Save Changes' : 'Finish'}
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
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 12,
  },
  skipButton: {
    padding: 8,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  iconContainer: {
    marginTop: 12,
    marginBottom: 24,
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
    marginBottom: 10,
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
    backgroundColor: 'transparent',
  },
});
