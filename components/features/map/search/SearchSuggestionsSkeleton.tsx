import { Skeleton } from "@/components/ui/Skeleton";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import React from "react";
import { StyleSheet, View } from "react-native";
import { SEARCH_HORIZONTAL_INSET, SEARCH_OVERLAY_TOP } from "./layout";

export default function SearchSuggestionsSkeleton() {
  const { theme } = useTheme();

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
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Skeleton width="44%" height={16} />
        <Skeleton width={28} height={20} borderRadius={10} />
      </View>
      <View style={styles.body}>
        {[0, 1, 2, 3].map((row) => (
          <View key={`search-skeleton-${row}`} style={styles.row}>
            <Skeleton width={40} height={40} borderRadius={12} />
            <View style={styles.rowText}>
              <Skeleton width="72%" height={14} style={styles.gap4} />
              <Skeleton width="54%" height={12} />
            </View>
          </View>
        ))}
      </View>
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
    overflow: "hidden",
    zIndex: 9999,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  body: {
    paddingVertical: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rowText: {
    flex: 1,
  },
  gap4: {
    marginBottom: 4,
  },
});
