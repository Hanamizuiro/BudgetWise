import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SEARCH_HORIZONTAL_INSET, SEARCH_OVERLAY_TOP } from "./layout";

interface ServiceCategory {
  id: string;
  label: string;
  icon: string;
}

interface ServiceCategoryFiltersProps {
  onCategoryPress: (category: string) => void;
}

const SERVICE_CATEGORIES: ServiceCategory[] = [
  { id: "printing", label: "Printing", icon: "print-outline" },
  { id: "photocopy", label: "Photocopy", icon: "copy-outline" },
  { id: "laundry", label: "Laundry", icon: "shirt-outline" },
  { id: "souvenir", label: "Souvenir", icon: "gift-outline" },
  { id: "school_supplies", label: "Supplies", icon: "pencil-outline" },
];

export default function ServiceCategoryFilters({
  onCategoryPress,
}: ServiceCategoryFiltersProps) {
  const { theme } = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[
        styles.container,
        { backgroundColor: theme.colors.surface + "E0" },
      ]}
      contentContainerStyle={styles.content}
    >
      {SERVICE_CATEGORIES.map((category) => (
        <SimplePressable
          key={category.id}
          style={[
            styles.chip,
            {
              backgroundColor: theme.colors.primary + "15",
              borderColor: theme.colors.primary + "30",
            },
          ]}
          onPress={() => onCategoryPress(category.label)}
        >
          <Ionicons
            name={category.icon as keyof typeof Ionicons.glyphMap}
            size={14}
            color={theme.colors.primary}
          />
          <Text style={[styles.text, { color: theme.colors.primary }]}>
            {category.label}
          </Text>
        </SimplePressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: SEARCH_OVERLAY_TOP,
    left: SEARCH_HORIZONTAL_INSET,
    right: SEARCH_HORIZONTAL_INSET,
    maxHeight: 50,
    borderRadius: 16,
    zIndex: 997,
  },
  content: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 8,
    flexDirection: "row",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  text: {
    fontSize: 12,
    fontWeight: "600",
  },
});
