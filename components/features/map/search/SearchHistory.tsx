import EmptyState from "@/components/common/EmptyState";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SEARCH_HORIZONTAL_INSET, SEARCH_OVERLAY_TOP } from "./layout";

interface SearchHistoryProps {
  history: string[];
  onItemPress: (query: string) => void;
  onRemoveItem: (query: string) => void;
  onClearAll: () => void;
}

export default function SearchHistory({
  history,
  onItemPress,
  onRemoveItem,
  onClearAll,
}: SearchHistoryProps) {
  const { theme } = useTheme();

  const renderHistoryItem = ({
    item,
    index,
  }: {
    item: string;
    index: number;
  }) => (
    <SimplePressable
      key={`${item}-${index}`}
      style={[styles.item, { borderBottomColor: theme.colors.border }]}
      onPress={() => onItemPress(item)}
    >
      <View style={styles.left}>
        <Ionicons
          name="time-outline"
          size={18}
          color={theme.colors.textSecondary}
        />
        <Text style={[styles.text, { color: theme.colors.text }]}>{item}</Text>
      </View>
      <SimplePressable
        onPress={(e) => {
          e.stopPropagation();
          onRemoveItem(item);
        }}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="close" size={18} color={theme.colors.textSecondary} />
      </SimplePressable>
    </SimplePressable>
  );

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
        <Text style={[styles.title, { color: theme.colors.textSecondary }]}>
          Recent Searches
        </Text>
        <SimplePressable onPress={onClearAll}>
          <Text style={[styles.clearButton, { color: theme.colors.primary }]}>
            Clear all
          </Text>
        </SimplePressable>
      </View>
      <FlashList
        data={history}
        renderItem={renderHistoryItem}
        keyExtractor={(item, index) => `${item}-${index}`}
        style={styles.list}
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            variant="empty"
            compact
            title="No Recent Searches"
            description="Your search history will appear here. Start exploring your favorite food spots!"
          />
        }
        keyboardShouldPersistTaps="handled"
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
    maxHeight: 400,
    zIndex: 999,
    elevation: 5,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "transparent",
  },
  title: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  clearButton: {
    fontSize: 12,
    fontWeight: "600",
  },
  list: {
    maxHeight: 340,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  text: {
    fontSize: 14,
  },
});
