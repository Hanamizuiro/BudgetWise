import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { buttonA11yProps, searchInputA11yProps } from "@/utils/accessibility";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SEARCH_HORIZONTAL_INSET,
  SEARCH_INPUT_MIN_HEIGHT,
  SEARCH_INPUT_TOP,
} from "./layout";

interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onClear: () => void;
  placeholder: string;
  keyboardType: "default" | "numeric";
  isSearching: boolean;
  isFocused: boolean;
  inputRef: React.RefObject<TextInput | null>;
  showFilterButton?: boolean;
  onFilterPress?: () => void;
  activeFilterCount?: number;
  activeLayerMode?: "food" | "services" | "both";
  onSubmitEditing?: () => void;
}

export default function SearchInput({
  value,
  onChangeText,
  onFocus,
  onBlur,
  onClear,
  placeholder,
  keyboardType,
  isSearching,
  isFocused,
  inputRef,
  showFilterButton = false,
  onFilterPress,
  activeFilterCount = 0,
  activeLayerMode = "food",
  onSubmitEditing,
}: SearchInputProps) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderWidth: isFocused ? 2 : 0,
          borderColor: theme.colors.primary,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.1,
          shadowRadius: 8,
          elevation: 5,
        },
      ]}
    >
      <View
        style={[
          styles.searchIconContainer,
          { backgroundColor: theme.colors.primary + "15" },
        ]}
      >
        <Ionicons name="search" size={18} color={theme.colors.primary} />
      </View>
      <View style={styles.inputWrapper}>
        <TextInput
          ref={inputRef}
          style={[
            styles.input,
            styles.inputWithTrailingAction,
            { color: theme.colors.text },
          ]}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textSecondary}
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          keyboardType={keyboardType}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          onSubmitEditing={onSubmitEditing}
          {...searchInputA11yProps(placeholder)}
        />
        {isSearching ? (
          <View style={styles.trailingAction} pointerEvents="none">
            <ActivityIndicator size="small" color={theme.colors.primary} />
          </View>
        ) : null}
        {value.length > 0 && !isSearching ? (
          <SimplePressable
            onPress={onClear}
            style={styles.clearButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            {...buttonA11yProps(
              "Clear search",
              "Clears the current search text",
            )}
          >
            <Ionicons
              name="close-circle"
              size={20}
              color={theme.colors.textSecondary}
            />
          </SimplePressable>
        ) : null}
      </View>
      {showFilterButton && activeLayerMode !== "services" && onFilterPress ? (
        <SimplePressable
          onPress={onFilterPress}
          style={[
            styles.filterButton,
            {
              backgroundColor:
                activeFilterCount > 0
                  ? theme.colors.primary + "20"
                  : theme.colors.background,
              borderColor:
                activeFilterCount > 0
                  ? theme.colors.primary
                  : theme.colors.border,
            },
          ]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          {...buttonA11yProps(
            "Filters",
            `Open search filters. ${activeFilterCount} filters active`,
          )}
        >
          <Ionicons
            name="options"
            size={18}
            color={
              activeFilterCount > 0
                ? theme.colors.primary
                : theme.colors.textSecondary
            }
          />
          {activeFilterCount > 0 ? (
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
          ) : null}
        </SimplePressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: SEARCH_INPUT_TOP,
    left: SEARCH_HORIZONTAL_INSET,
    right: SEARCH_HORIZONTAL_INSET,
    flexDirection: "row",
    alignItems: "center",
    minHeight: SEARCH_INPUT_MIN_HEIGHT,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    zIndex: 10000,
    elevation: 6,
  },
  searchIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    fontSize: 15,
    fontWeight: "500",
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  inputWrapper: {
    flex: 1,
    justifyContent: "center",
    position: "relative",
  },
  inputWithTrailingAction: {
    paddingRight: 34,
  },
  trailingAction: {
    position: "absolute",
    right: 4,
    alignSelf: "center",
  },
  clearButton: {
    position: "absolute",
    right: 2,
    alignSelf: "center",
    padding: 4,
  },
  filterButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    position: "relative",
  },
  filterBadge: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: {
    color: "transparent",
    fontSize: 10,
    fontWeight: "700",
  },
});
