import { SimplePressable } from "@/components/ui/ThemedPressable";
import { GeocodingFeature } from "@/services/mapboxGeocoding";
import { SearchResult } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useMemo } from "react";
import { Dimensions, ScrollView, StyleSheet, Text, View } from "react-native";
import SuggestionItem from "./SuggestionItem";

interface SearchSuggestionsProps {
  suggestions: SearchResult[];
  geocodeResults: GeocodingFeature[];
  budget: string;
  displayLimit: number;
  onSuggestionPress: (result: SearchResult) => void;
  onPlaceSelect: (place: GeocodingFeature) => void;
  onLoadMore: () => void;
}

// Define a union type for our list items
type SearchListItem = 
  | { type: "suggestion"; data: SearchResult }
  | { type: "header"; title: string; icon: keyof typeof Ionicons.glyphMap }
  | { type: "place"; data: GeocodingFeature }
  | { type: "loadMore" };

export default function SearchSuggestions({
  suggestions,
  geocodeResults,
  budget,
  displayLimit,
  onSuggestionPress,
  onPlaceSelect,
  onLoadMore,
}: SearchSuggestionsProps) {
  const { theme } = useTheme();
  const isBudgetSearch = /^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim());

  // Memoize the combined data list
  const listData = useMemo(() => {
    const items: SearchListItem[] = [];

    // 1. Suggestions
    suggestions.slice(0, displayLimit).forEach((s) => {
      items.push({ type: "suggestion", data: s });
    });

    // 2. Load More Button (if needed)
    if (suggestions.length > displayLimit) {
      items.push({ type: "loadMore" });
    }

    // 3. Geocoding Results (with header)
    if (geocodeResults.length > 0) {
      items.push({ type: "header", title: "Places", icon: "location" });
      geocodeResults.forEach((p) => {
        items.push({ type: "place", data: p });
      });
    }

    return items;
  }, [suggestions, displayLimit, geocodeResults]);

  const renderItem = useCallback(({ item, index }: { item: SearchListItem; index: number }) => {
    if (item.type === "suggestion") {
      return (
        <SuggestionItem
          result={item.data}
          onPress={onSuggestionPress}
          isFirst={index === 0}
        />
      );
    }

    if (item.type === "place") {
      return (
        <SimplePressable
          style={[
            styles.suggestionItem,
            { borderBottomColor: theme.colors.border },
          ]}
          onPress={() => onPlaceSelect(item.data)}
        >
          <View
            style={[
              styles.suggestionIcon,
              { backgroundColor: theme.colors.info + "15" },
            ]}
          >
            <Ionicons
              name={
                item.data.place_type.includes("poi")
                  ? "business"
                  : item.data.place_type.includes("address")
                    ? "home"
                    : "location"
              }
              size={18}
              color={theme.colors.info}
            />
          </View>
          <View style={styles.suggestionContent}>
            <Text
              style={[styles.suggestionName, { color: theme.colors.text }]}
              numberOfLines={1}
            >
              {item.data.text}
            </Text>
            <Text
              style={[styles.restaurantName, { color: theme.colors.textSecondary }]}
              numberOfLines={2}
            >
              {item.data.place_name}
            </Text>
          </View>
          <Ionicons name="navigate" size={18} color={theme.colors.info} />
        </SimplePressable>
      );
    }

    if (item.type === "header") {
      return (
        <View
          style={[
            styles.resultsHeader,
            {
              borderBottomColor: theme.colors.border,
              marginTop: 8, // Add spacing before places section
            },
          ]}
        >
          <View style={styles.resultsHeaderLeft}>
            <Ionicons name={item.icon} size={16} color={theme.colors.info} />
            <Text
              style={[styles.resultsHeaderTitle, { color: theme.colors.text }]}
            >
              {item.title}
            </Text>
          </View>
        </View>
      );
    }

    if (item.type === "loadMore") {
      return (
        <SimplePressable
          style={[styles.loadMoreButton, { borderColor: theme.colors.border }]}
          onPress={onLoadMore}
        >
          <Ionicons name="chevron-down" size={18} color={theme.colors.primary} />
          <Text style={[styles.loadMoreText, { color: theme.colors.primary }]}>
            Show more ({suggestions.length - displayLimit} remaining)
          </Text>
        </SimplePressable>
      );
    }

    return null;
  }, [onSuggestionPress, onPlaceSelect, onLoadMore, theme, suggestions.length, displayLimit]);

  const keyExtractor = useCallback((item: SearchListItem, index: number) => {
    if (item.type === "suggestion") {
       const id = item.data.restaurant?.id || item.data.menuItem?.id || item.data.serviceItem?.id || `no-id-${index}`;
       return `suggestion-${item.data.type}-${id}-${index}`;
    }
    if (item.type === "place") return `place-${item.data.id || index}`;
    if (item.type === "header") return `header-${item.title}`;
    if (item.type === "loadMore") return "load-more-btn";
    return `item-${index}`;
  }, []);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: 1.5,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.15,
          shadowRadius: 16,
          elevation: 10,
        },
      ]}
    >
      {/* Search results header - Keep fixed at top */}
      <View
        style={[
          styles.resultsHeader,
          { borderBottomColor: theme.colors.border },
        ]}
      >
        <View style={styles.resultsHeaderLeft}>
          <Ionicons
            name={isBudgetSearch ? "wallet-outline" : "search"}
            size={16}
            color={theme.colors.primary}
          />
          <Text
            style={[styles.resultsHeaderTitle, { color: theme.colors.text }]}
          >
            {isBudgetSearch
              ? `Meals within ₱${budget.replace("₱", "")}`
              : `Results for "${budget}"`}
          </Text>
        </View>
        <View
          style={[
            styles.resultsCountBadge,
            { backgroundColor: theme.colors.primary + "15" },
          ]}
        >
          <Text
            style={[styles.resultsCountText, { color: theme.colors.primary }]}
          >
            {suggestions.length}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={true}
        persistentScrollbar={true}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
      >
        {listData.map((item, index) => {
          if (item.type === "suggestion") {
            return (
              <SuggestionItem
                key={`suggestion-${index}`}
                result={item.data}
                onPress={onSuggestionPress}
                isFirst={index === 0}
              />
            );
          }

          if (item.type === "place") {
            return (
              <SimplePressable
                key={`place-${index}`}
                style={[
                  styles.suggestionItem,
                  { borderBottomColor: theme.colors.border },
                ]}
                onPress={() => onPlaceSelect(item.data)}
              >
                <View
                  style={[
                    styles.suggestionIcon,
                    { backgroundColor: theme.colors.info + "15" },
                  ]}
                >
                  <Ionicons
                    name={
                      item.data.place_type.includes("poi")
                        ? "business"
                        : item.data.place_type.includes("address")
                          ? "home"
                          : "location"
                    }
                    size={18}
                    color={theme.colors.info}
                  />
                </View>
                <View style={styles.suggestionContent}>
                  <Text
                    style={[styles.suggestionName, { color: theme.colors.text }]}
                    numberOfLines={1}
                  >
                    {item.data.text}
                  </Text>
                  <Text
                    style={[styles.restaurantName, { color: theme.colors.textSecondary }]}
                    numberOfLines={2}
                  >
                    {item.data.place_name}
                  </Text>
                </View>
                <Ionicons name="navigate" size={18} color={theme.colors.info} />
              </SimplePressable>
            );
          }

          if (item.type === "header") {
            return (
              <View
                key={`header-${index}`}
                style={[
                  styles.resultsHeader,
                  {
                    borderBottomColor: theme.colors.border,
                    marginTop: 8,
                  },
                ]}
              >
                <View style={styles.resultsHeaderLeft}>
                  <Ionicons name={item.icon} size={16} color={theme.colors.info} />
                  <Text
                    style={[styles.resultsHeaderTitle, { color: theme.colors.text }]}
                  >
                    {item.title}
                  </Text>
                </View>
              </View>
            );
          }

          if (item.type === "loadMore") {
            return (
              <SimplePressable
                key="load-more"
                style={[styles.loadMoreButton, { borderColor: theme.colors.border }]}
                onPress={onLoadMore}
              >
                <Ionicons name="chevron-down" size={18} color={theme.colors.primary} />
                <Text style={[styles.loadMoreText, { color: theme.colors.primary }]}>
                  Show more ({suggestions.length - displayLimit} remaining)
                </Text>
              </SimplePressable>
            );
          }

          return null;
        })}
      </ScrollView>
    </View>
  );
}


const { height: SCREEN_HEIGHT } = Dimensions.get("window");

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 110,
    left: 16,
    right: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    maxHeight: SCREEN_HEIGHT * 0.5,
    zIndex: 9999,
    elevation: 8,
    overflow: "hidden", // CRITICAL: Keep results inside the box
  },
  list: {
    flex: 1,
    overflow: "hidden",
  },
  listContent: {
    paddingBottom: 20, // Add more padding at bottom for easier scrolling
  },
  footer: {
    paddingBottom: 16,
  },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  resultsHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  resultsHeaderTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  resultsCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  resultsCountText: {
    fontSize: 12,
    fontWeight: "700",
  },
  loadMoreButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginHorizontal: 12,
    marginVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    gap: 8,
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: "600",
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  suggestionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestionContent: {
    flex: 1,
    gap: 2,
  },
  suggestionName: {
    fontSize: 15,
    fontWeight: "600",
  },
  restaurantName: {
    fontSize: 12,
  },
});
