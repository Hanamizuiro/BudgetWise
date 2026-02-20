/**
 * Review Sort Selector Component
 *
 * Dropdown for selecting review sort order
 */

import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { ReviewSortOption } from "@/services/reviewsService";
import { haptics } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
    TouchableWithoutFeedback,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

interface ReviewSortSelectorProps {
  value: ReviewSortOption;
  onChange: (option: ReviewSortOption) => void;
}

interface SortOptionItem {
  value: ReviewSortOption;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const SORT_OPTIONS: SortOptionItem[] = [
  { value: "newest", label: "Newest First", icon: "time-outline" },
  { value: "oldest", label: "Oldest First", icon: "calendar-outline" },
  { value: "highest_rating", label: "Highest Rating", icon: "star" },
  { value: "lowest_rating", label: "Lowest Rating", icon: "star-outline" },
  { value: "most_helpful", label: "Most Helpful", icon: "thumbs-up-outline" },
];

function ReviewSortSelector({ value, onChange }: ReviewSortSelectorProps) {
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  const currentOption =
    SORT_OPTIONS.find((opt) => opt.value === value) || SORT_OPTIONS[0];

  const handleSelect = (option: ReviewSortOption) => {
    haptics.selection();
    onChange(option);
    setIsOpen(false);
  };

  return (
    <>
      <SimplePressable
        style={[
          styles.selector,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            shadowColor: theme.colors.shadow || "#000",
            shadowOpacity: theme.isDark ? 0 : 0.1,
            elevation: theme.isDark ? 0 : 2,
          },
        ]}
        onPress={() => setIsOpen(true)}
        >
        <Ionicons
          name={currentOption.icon}
          size={16}
          color={theme.colors.primary}
        />
        <Text style={[styles.selectorText, { color: theme.colors.text }]}>
          {currentOption.label}
        </Text>
        <Ionicons
          name="chevron-down"
          size={16}
          color={theme.colors.textSecondary}
        />
      </SimplePressable>

      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setIsOpen(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View
                style={[
                  styles.modalContent,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    shadowColor: theme.colors.shadow || "#000",
                    shadowOpacity: theme.isDark ? 0 : 0.25,
                    elevation: theme.isDark ? 0 : 8,
                  },
                ]}
              >
                <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                  Sort Reviews By
                </Text>

                {SORT_OPTIONS.map((option) => (
                  <SimplePressable
                    key={option.value}
                    style={[
                      styles.option,
                      value === option.value && {
                        backgroundColor: theme.colors.primary + "15",
                      },
                    ]}
                    onPress={() => handleSelect(option.value)}
                    >
                    <Ionicons
                      name={option.icon}
                      size={20}
                      color={
                        value === option.value
                          ? theme.colors.primary
                          : theme.colors.textSecondary
                      }
                    />
                    <Text
                      style={[
                        styles.optionText,
                        { color: theme.colors.text },
                        value === option.value && {
                          color: theme.colors.primary,
                          fontWeight: "600",
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                    {value === option.value && (
                      <Ionicons
                        name="checkmark"
                        size={20}
                        color={theme.colors.primary}
                        style={styles.checkmark}
                      />
                    )}
                  </SimplePressable>
                ))}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selector: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  selectorText: {
    fontSize: 13,
    fontWeight: "500",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    gap: 12,
  },
  optionText: {
    fontSize: 15,
    flex: 1,
  },
  checkmark: {
    marginLeft: "auto",
  },
});

export default memo(ReviewSortSelector);

