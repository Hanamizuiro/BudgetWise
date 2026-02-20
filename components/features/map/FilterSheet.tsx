/**
 * FilterSheet Component
 *
 * Bottom sheet for advanced search filters:
 * - Rating filter (4.0+ stars)
 * - Dietary preferences (vegetarian, vegan, halal, gluten-free)
 * - Price range slider
 * - Open now toggle
 * - Category filters
 */

import { ThemedText } from "@/components/ui/ThemedComponents";
import { SearchFilters, useSearchStore } from "@/stores";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

// ============================================================================
// Types
// ============================================================================

export interface FilterSheetRef {
  open: () => void;
  close: () => void;
}

interface FilterSheetProps {
  onFiltersApplied?: (filters: SearchFilters) => void;
  onOpenChange?: (isOpen: boolean) => void;
  categoryOptions?: string[];
}

type DietaryOption = "vegetarian" | "vegan" | "gluten-free" | "halal";

interface FilterOption {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

// ============================================================================
// Constants
// ============================================================================

const DIETARY_OPTIONS: FilterOption[] = [
  { id: "vegetarian", label: "Vegetarian", icon: "leaf" },
  { id: "vegan", label: "Vegan", icon: "nutrition" },
  { id: "halal", label: "Halal", icon: "restaurant" },
  { id: "gluten-free", label: "Gluten-Free", icon: "barbell" },
];

const RATING_OPTIONS = [
  { value: 0, label: "Any" },
  { value: 3.0, label: "3.0+" },
  { value: 3.5, label: "3.5+" },
  { value: 4.0, label: "4.0+" },
  { value: 4.5, label: "4.5+" },
];

// Price range filter removed per user request - budget is handled via search input

function getCategoryIcon(category: string): keyof typeof Ionicons.glyphMap {
  const normalized = category.toLowerCase();
  if (normalized.includes("coffee") || normalized.includes("cafe")) {
    return "cafe";
  }
  if (normalized.includes("snack") || normalized.includes("dessert")) {
    return "ice-cream";
  }
  if (normalized.includes("street")) {
    return "storefront";
  }
  if (normalized.includes("fast")) {
    return "fast-food";
  }
  return "restaurant";
}

// ============================================================================
// Component
// ============================================================================

export const FilterSheet = forwardRef<FilterSheetRef, FilterSheetProps>(
  ({ onFiltersApplied, onOpenChange, categoryOptions = [] }, ref) => {
    const { theme } = useTheme();
    const bottomSheetRef = useRef<BottomSheetModal>(null);
    const snapPoints = useMemo(() => ["70%", "90%"], []);

    // Get current filters from store
    const { activeFilters, setActiveFilters, clearFilters } = useSearchStore();

    // Local state for editing (before applying)
    const [localFilters, setLocalFilters] =
      useState<SearchFilters>(activeFilters);

    // Handle sheet index changes to notify parent
    const handleSheetChange = useCallback(
      (index: number) => {
        onOpenChange?.(index >= 0);
      },
      [onOpenChange],
    );

    // Expose methods to parent
    useImperativeHandle(ref, () => ({
      open: () => {
        setLocalFilters(activeFilters); // Reset to current filters
        bottomSheetRef.current?.present(); // Use present() for BottomSheetModal
      },
      close: () => {
        bottomSheetRef.current?.dismiss(); // Use dismiss() for BottomSheetModal
      },
    }));

    // Count active filters
    const activeFilterCount = useMemo(() => {
      let count = 0;
      if (localFilters.dietary && localFilters.dietary.length > 0) {
        count += localFilters.dietary.length;
      }
      if (localFilters.categories && localFilters.categories.length > 0) {
        count += localFilters.categories.length;
      }
      if (localFilters.minRating && localFilters.minRating > 0) count++;
      if (localFilters.openNow) count++;
      return count;
    }, [localFilters]);

    const availableCategoryOptions = useMemo<FilterOption[]>(() => {
      return categoryOptions.map((category) => ({
        id: category,
        label: category,
        icon: getCategoryIcon(category),
      }));
    }, [categoryOptions]);

    // Handlers
    const handleDietaryToggle = (option: DietaryOption) => {
      haptics.light();
      setLocalFilters((prev) => {
        const current = prev.dietary || [];
        const isSelected = current.includes(option);
        return {
          ...prev,
          dietary: isSelected
            ? current.filter((d) => d !== option)
            : [...current, option],
        };
      });
    };

    const handleRatingSelect = (rating: number) => {
      haptics.light();
      setLocalFilters((prev) => ({
        ...prev,
        minRating: rating === 0 ? undefined : rating,
      }));
    };

    const handleOpenNowToggle = () => {
      haptics.light();
      setLocalFilters((prev) => ({
        ...prev,
        openNow: !prev.openNow,
      }));
    };

    const handleCategoryToggle = (category: string) => {
      haptics.light();
      setLocalFilters((prev) => {
        const current = prev.categories || [];
        const isSelected = current.includes(category);
        return {
          ...prev,
          categories: isSelected
            ? current.filter((c) => c !== category)
            : [...current, category],
        };
      });
    };

    const handleApplyFilters = () => {
      haptics.success();
      setActiveFilters(localFilters);
      onFiltersApplied?.(localFilters);
      bottomSheetRef.current?.dismiss(); // Use dismiss() for BottomSheetModal
    };

    const handleClearFilters = () => {
      haptics.light();
      setLocalFilters({});
    };

    const handleResetAll = () => {
      haptics.warning();
      setLocalFilters({});
      clearFilters();
    };

    const renderBackdrop = useCallback(
      (props: any) => (
        <BottomSheetBackdrop
          {...props}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
          opacity={0.5}
        />
      ),
      [],
    );

    return (
      <BottomSheetModal
        ref={bottomSheetRef}
        index={0}
        snapPoints={snapPoints}
        enablePanDownToClose
        onChange={handleSheetChange}
        backdropComponent={renderBackdrop}
        handleIndicatorStyle={{ backgroundColor: theme.colors.border }}
        backgroundStyle={{
          backgroundColor: theme.colors.background,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
        }}
      >
        <BottomSheetScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <ThemedText variant="h3" weight="bold">
                Filters
              </ThemedText>
              {activeFilterCount > 0 && (
                <View
                  style={[
                    styles.filterBadge,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterBadgeText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    {activeFilterCount}
                  </Text>
                </View>
              )}
            </View>
            <SimplePressable onPress={handleClearFilters}>
              <Text style={[styles.clearText, { color: theme.colors.primary }]}>
                Clear All
              </Text>
            </SimplePressable>
          </View>

          {/* Rating Filter */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="star" size={20} color={theme.colors.warning} />
              <ThemedText variant="subtitle" weight="semiBold">
                Minimum Rating
              </ThemedText>
            </View>
            <View style={styles.optionRow}>
              {RATING_OPTIONS.map((option) => {
                const isSelected =
                  (localFilters.minRating || 0) === option.value;
                return (
                  <SimplePressable
                    key={option.value}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.surface,
                        borderColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                    onPress={() => handleRatingSelect(option.value)}
                  >
                    {option.value > 0 && (
                      <Ionicons
                        name="star"
                        size={14}
                        color={
                          isSelected
                            ? theme.colors.textInverse
                            : theme.colors.warning
                        }
                      />
                    )}
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: isSelected
                            ? theme.colors.textInverse
                            : theme.colors.text,
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </SimplePressable>
                );
              })}
            </View>
          </View>

          {/* Dietary Preferences */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="leaf" size={20} color={theme.colors.success} />
              <ThemedText variant="subtitle" weight="semiBold">
                Dietary Preferences
              </ThemedText>
            </View>
            <View style={styles.optionGrid}>
              {DIETARY_OPTIONS.map((option) => {
                const isSelected = localFilters.dietary?.includes(
                  option.id as DietaryOption,
                );
                return (
                  <SimplePressable
                    key={option.id}
                    style={[
                      styles.dietaryChip,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.primary + "20"
                          : theme.colors.surface,
                        borderColor: isSelected
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                    onPress={() =>
                      handleDietaryToggle(option.id as DietaryOption)
                    }
                  >
                    <Ionicons
                      name={option.icon}
                      size={18}
                      color={
                        isSelected
                          ? theme.colors.primary
                          : theme.colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.dietaryText,
                        {
                          color: isSelected
                            ? theme.colors.primary
                            : theme.colors.text,
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={16}
                        color={theme.colors.primary}
                      />
                    )}
                  </SimplePressable>
                );
              })}
            </View>
          </View>

          {/* Open Now Toggle */}
          <View style={styles.section}>
            <SimplePressable
              style={[
                styles.toggleRow,
                {
                  backgroundColor: localFilters.openNow
                    ? theme.colors.primary + "15"
                    : theme.colors.surface,
                  borderColor: localFilters.openNow
                    ? theme.colors.primary
                    : theme.colors.border,
                },
              ]}
              onPress={handleOpenNowToggle}
            >
              <View style={styles.toggleLeft}>
                <Ionicons
                  name="time"
                  size={22}
                  color={
                    localFilters.openNow
                      ? theme.colors.primary
                      : theme.colors.textSecondary
                  }
                />
                <View>
                  <ThemedText variant="body" weight="medium">
                    Open Now
                  </ThemedText>
                  <ThemedText variant="caption" color="secondary">
                    Only show currently open spots
                  </ThemedText>
                </View>
              </View>
              <View
                style={[
                  styles.toggleIndicator,
                  {
                    backgroundColor: localFilters.openNow
                      ? theme.colors.primary
                      : theme.colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={localFilters.openNow ? "checkmark" : "close"}
                  size={14}
                  color={theme.colors.textInverse}
                />
              </View>
            </SimplePressable>
          </View>

          {/* Food Categories */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons
                name="restaurant"
                size={20}
                color={theme.colors.primary}
              />
              <ThemedText variant="subtitle" weight="semiBold">
                Categories
              </ThemedText>
            </View>
            <View style={styles.optionGrid}>
              {availableCategoryOptions.map((option) => {
                const isSelected = localFilters.categories?.includes(option.id);
                return (
                <SimplePressable
                  key={option.id}
                  style={[
                    styles.categoryChip,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.primary + "20"
                        : theme.colors.surface,
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.border,
                    },
                  ]}
                  onPress={() => handleCategoryToggle(option.id)}
                >
                  <Ionicons
                    name={option.icon}
                    size={16}
                    color={
                      isSelected
                        ? theme.colors.primary
                        : theme.colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.categoryText,
                      {
                        color: isSelected
                          ? theme.colors.primary
                          : theme.colors.text,
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </SimplePressable>
              );
              })}
            </View>
          </View>

          {/* Apply Button */}
          <View style={styles.footer}>
            <SimplePressable
              style={[styles.resetButton, { borderColor: theme.colors.border }]}
              onPress={handleResetAll}
            >
              <Ionicons name="refresh" size={20} color={theme.colors.text} />
              <Text style={[styles.resetText, { color: theme.colors.text }]}>
                Reset
              </Text>
            </SimplePressable>
            <SimplePressable
              style={[
                styles.applyButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={handleApplyFilters}
            >
              <Text
                style={[styles.applyText, { color: theme.colors.textInverse }]}
              >
                Apply Filters
                {activeFilterCount > 0 && ` (${activeFilterCount})`}
              </Text>
            </SimplePressable>
          </View>
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

FilterSheet.displayName = "FilterSheet";

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  filterBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: {
    color: "transparent",
    fontSize: 12,
    fontWeight: "700",
  },
  clearText: {
    fontSize: 14,
    fontWeight: "600",
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  optionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1.5,
    gap: 6,
    minHeight: 44,
  },
  chipText: {
    fontSize: 14,
    fontWeight: "600",
  },
  dietaryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 8,
    width: "47%",
    minHeight: 48,
  },
  dietaryText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
    minHeight: 44,
  },
  categoryText: {
    fontSize: 14,
    fontWeight: "500",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  toggleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  toggleIndicator: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  resetButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  resetText: {
    fontSize: 15,
    fontWeight: "600",
  },
  applyButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 12,
  },
  applyText: {
    color: "transparent",
    fontSize: 16,
    fontWeight: "700",
  },
});

export default FilterSheet;

