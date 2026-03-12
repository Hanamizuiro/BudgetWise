import EmptyState from "@/components/common/EmptyState";
import { useNetworkCompat as useNetwork } from "@/stores/networkStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { StyleSheet, View } from "react-native";
import { SEARCH_HORIZONTAL_INSET, SEARCH_OVERLAY_TOP } from "./layout";

interface NoResultsProps {
  query: string;
  activeLayerMode: "food" | "services" | "both";
  isBudgetSearch: boolean;
  isLocationQuery?: boolean;
}

export default function NoResults({
  query,
  activeLayerMode,
  isBudgetSearch,
  isLocationQuery = false,
}: NoResultsProps) {
  const { theme } = useTheme();
  const { isOnline } = useNetwork();

  const getMessage = () => {
    if (!isOnline) return "Search is limited while offline";
    if (activeLayerMode === "services") {
      return `No services found for "${query}"`;
    }
    if (isBudgetSearch) {
      return `No meals found within ₱${query.replace("₱", "")}`;
    }
    if (isLocationQuery) {
      return `No nearby spots found for "${query}"`;
    }
    return `No results found for "${query}"`;
  };

  const getHint = () => {
    if (!isOnline) {
      return "Reconnect to search all stores and menu items.";
    }
    if (activeLayerMode === "services") {
      return 'Try terms like "printing", "photocopy", or "binding".';
    }
    if (isBudgetSearch) {
      return "Try a slightly higher budget or search a specific dish.";
    }
    if (isLocationQuery) {
      return "Try a broader location, or search by food/store name.";
    }
    return 'Try searching store names, dishes, or a budget like "100".';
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
      <EmptyState
        compact
        variant={isOnline ? "empty" : "offline"}
        icon={isOnline ? "search-outline" : "cloud-offline-outline"}
        title={getMessage()}
        description={getHint()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: SEARCH_OVERLAY_TOP,
    left: SEARCH_HORIZONTAL_INSET,
    right: SEARCH_HORIZONTAL_INSET,
    borderRadius: 20,
    borderWidth: 1,
    zIndex: 999,
    elevation: 5,
    overflow: "hidden",
  },
});
