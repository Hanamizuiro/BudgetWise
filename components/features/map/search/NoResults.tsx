import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { FlashList } from "@shopify/flash-list";

interface NoResultsProps {
  query: string;
  activeLayerMode: "food" | "services" | "both";
  isBudgetSearch: boolean;
}

export default function NoResults({
  query,
  activeLayerMode,
  isBudgetSearch,
}: NoResultsProps) {
  const { theme } = useTheme();

  const getMessage = () => {
    if (activeLayerMode === "services") {
      return `No services found for "${query}"`;
    }
    if (isBudgetSearch) {
      return `No meals found within ₱${query.replace("₱", "")} budget`;
    }
    return `No results found for "${query}"`;
  };

  const getHint = () => {
    if (activeLayerMode === "services") {
      return 'Try searching for specific services like "printing" or "photocopy"';
    }
    if (isBudgetSearch) {
      return "Try a higher budget or search for specific dishes";
    }
    return "Try searching for store's names, food, or enter a budget (e.g. 100)";
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          ...theme.shadows.lg,
        },
      ]}
    >
      <View style={styles.content}>
        <Ionicons
          name="search-outline"
          size={32}
          color={theme.colors.textSecondary}
        />
        <Text style={[styles.text, { color: theme.colors.textSecondary }]}>
          {getMessage()}
        </Text>
        <Text style={[styles.hint, { color: theme.colors.textSecondary }]}>
          {getHint()}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 120,
    left: 16,
    right: 16,
    borderRadius: 20,
    borderWidth: 1,
    zIndex: 999,
    elevation: 5,
    overflow: "hidden",
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    paddingHorizontal: 24,
    gap: 8,
  },
  text: {
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 12,
  },
  hint: {
    fontSize: 13,
    textAlign: "center",
    opacity: 0.8,
    lineHeight: 18,
  },
});
