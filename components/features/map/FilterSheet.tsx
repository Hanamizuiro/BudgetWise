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
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { SearchFilters, useSearchStore } from "@/stores";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import BottomSheet, {
  BottomSheetBackdrop,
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
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

// ============================================================================
// Types
// ============================================================================

export interface FilterSheetRef {
  open: () => void;
  close: () => void;
}

interface FilterSheetProps {
  onFiltersApplied?: (filters: SearchFilters) => void;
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

const PRICE_RANGES = [
  { min: 0, max: 50, label: "₱0-50" },
  { min: 0, max: 100, label: "₱0-100" },
  { min: 0, max: 200, label: "₱0-200" },
  { min: 0, max: 500, label: "Any" },
];

const CATEGORY_OPTIONS: FilterOption[] = [
  { id: "Filipino", label: "Filipino", icon: "restaurant" },
  { id: "Fast Food", label: "Fast Food", icon: "fast-food" },
  { id: "Coffee", label: "Coffee", icon: "cafe" },
  { id: "Snacks", label: "Snacks", icon: "ice-cream" },
  { id: "Rice Meals", label: "Rice Meals", icon: "restaurant" },
  { id: "Street Food", label: "Street Food", icon: "storefront" },
];

// ============================================================================
// Component
// ============================================================================

export const FilterSheet = forwardRef<FilterSheetRef, FilterSheetProps>(
  ({ onFiltersApplied }, ref) => {
    const { theme } = useTheme();
    const bottomSheetRef = useRef<BottomSheet>(null);
    const snapPoints = useMemo(() => ["70%", "90%"], []);

    // Get current filters from store
    const { activeFilters, setActiveFilters, clearFilters } = useSearchStore();

    // Local state for editing (before applying)
    const [localFilters, setLocalFilters] =
      useState<SearchFilters>(activeFilters);

    // Expose methods to parent
    useImperativeHandle(ref, () => ({
      open: () => {
        setLocalFilters(activeFilters); // Reset to current filters
        bottomSheetRef.current?.expand();
      },
      close: () => {
        bottomSheetRef.current?.close();
      },
    }));

    // Count active filters
    const activeFilterCount = useMemo(() => {
      let count = 0;
      if (localFilters.dietary && localFilters.dietary.length > 0) count++;
      if (localFilters.minRating && localFilters.minRating > 0) count++;
      if (localFilters.priceRange && localFilters.priceRange.max < 500) count++;
      if (localFilters.openNow) count++;
      return count;
    }, [localFilters]);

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

    const handlePriceRangeSelect = (range: { min: number; max: number }) => {
      haptics.light();
      setLocalFilters((prev) => ({
        ...prev,
        priceRange: range.max >= 500 ? undefined : range,
      }));
    };

    const handleOpenNowToggle = () => {
      haptics.light();
      setLocalFilters((prev) => ({
        ...prev,
        openNow: !prev.openNow,
      }));
    };

    const handleApplyFilters = () => {
      haptics.success();
      setActiveFilters(localFilters);
      onFiltersApplied?.(localFilters);
      bottomSheetRef.current?.close();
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
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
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
                  <Text style={styles.filterBadgeText}>
                    {activeFilterCount}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={handleClearFilters}>
              <Text style={[styles.clearText, { color: theme.colors.primary }]}>
                Clear All
              </Text>
            </TouchableOpacity>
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
                  <TouchableOpacity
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
                        color={isSelected ? "#fff" : theme.colors.warning}
                      />
                    )}
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: isSelected ? "#fff" : theme.colors.text,
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Price Range Filter */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="wallet" size={20} color={theme.colors.success} />
              <ThemedText variant="subtitle" weight="semiBold">
                Price Range
              </ThemedText>
            </View>
            <View style={styles.optionRow}>
              {PRICE_RANGES.map((range) => {
                const isSelected =
                  localFilters.priceRange?.max === range.max ||
                  (!localFilters.priceRange && range.max >= 500);
                return (
                  <TouchableOpacity
                    key={range.label}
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
                    onPress={() => handlePriceRangeSelect(range)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: isSelected ? "#fff" : theme.colors.text,
                        },
                      ]}
                    >
                      {range.label}
                    </Text>
                  </TouchableOpacity>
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
                  <TouchableOpacity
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
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Open Now Toggle */}
          <View style={styles.section}>
            <TouchableOpacity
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
                  color="#fff"
                />
              </View>
            </TouchableOpacity>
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
              {CATEGORY_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.id}
                  style={[
                    styles.categoryChip,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={option.icon}
                    size={16}
                    color={theme.colors.textSecondary}
                  />
                  <Text
                    style={[styles.categoryText, { color: theme.colors.text }]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Apply Button */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.resetButton, { borderColor: theme.colors.border }]}
              onPress={handleResetAll}
            >
              <Ionicons name="refresh" size={20} color={theme.colors.text} />
              <Text style={[styles.resetText, { color: theme.colors.text }]}>
                Reset
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.applyButton,
                { backgroundColor: theme.colors.primary },
              ]}
              onPress={handleApplyFilters}
            >
              <Text style={styles.applyText}>
                Apply Filters
                {activeFilterCount > 0 && ` (${activeFilterCount})`}
              </Text>
            </TouchableOpacity>
          </View>
        </BottomSheetScrollView>
      </BottomSheet>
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
    color: "#fff",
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
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  chipText: {
    fontSize: 14,
    fontWeight: "500",
  },
  dietaryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
    width: "48%",
  },
  dietaryText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  categoryText: {
    fontSize: 13,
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
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
});

export default FilterSheet;
