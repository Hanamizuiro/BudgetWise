import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { SearchResult } from "@/services/restaurantService";
import { GeocodingFeature } from "@/services/mapboxGeocoding";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { FlashList } from "@shopify/flash-list";
import { StyleSheet, Text, View } from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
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

  const renderSuggestion = ({ item, index }: { item: SearchResult; index: number }) => (
    <SuggestionItem
      result={item}
      onPress={onSuggestionPress}
      isFirst={index === 0}
    />
  );

  const renderPlaceItem = ({ item, index }: { item: GeocodingFeature; index: number }) => (
    <SimplePressable
      key={`place-${item.id || index}`}
      style={[
        styles.suggestionItem,
        {
          borderBottomColor: theme.colors.border,
        },
      ]}
      onPress={() => onPlaceSelect(item)}
    >
      <View
        style={[
          styles.suggestionIcon,
          { backgroundColor: theme.colors.info + "15" },
        ]}
      >
        <Ionicons
          name={
            item.place_type.includes("poi")
              ? "business"
              : item.place_type.includes("address")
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
          {item.text}
        </Text>
        <Text
          style={[styles.restaurantName, { color: theme.colors.textSecondary }]}
          numberOfLines={2}
        >
          {item.place_name}
        </Text>
      </View>
      <Ionicons name="navigate" size={18} color={theme.colors.info} />
    </SimplePressable>
  );

  const renderLoadMore = () => {
    if (suggestions.length <= displayLimit) return null;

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
  };

  const renderGeocodingHeader = () => {
    if (geocodeResults.length === 0) return null;

    return (
      <View
        style={[
          styles.resultsHeader,
          {
            borderBottomColor: theme.colors.border,
            marginTop: suggestions.length > 0 ? 8 : 0,
          },
        ]}
      >
        <View style={styles.resultsHeaderLeft}>
          <Ionicons name="location" size={16} color={theme.colors.info} />
          <Text
            style={[styles.resultsHeaderTitle, { color: theme.colors.text }]}
          >
            Places
          </Text>
        </View>
      </View>
    );
  };

  const displayedSuggestions = suggestions.slice(0, displayLimit);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor:
            theme.isDark
              ? "rgba(30, 30, 30, 0.92)"
              : "rgba(255, 255, 255, 0.95)",
          borderColor: theme.colors.border + "40",
          borderWidth: 1,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.2,
          shadowRadius: 20,
          elevation: 12,
        },
      ]}
    >
      {/* Search results header */}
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

      <FlashList<SearchResult>
        data={displayedSuggestions}
        renderItem={renderSuggestion}
        keyExtractor={(item, index) => `${item.type}-${item.restaurant?.id || item.menuItem?.id || item.serviceItem?.id || index}`}
        style={styles.list}
        showsVerticalScrollIndicator={true}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
        decelerationRate="normal"
        scrollEventThrottle={16}
        bounces={true}
        overScrollMode="always"
        ListFooterComponent={
          <>
            {renderLoadMore()}
            {renderGeocodingHeader()}
            {geocodeResults.length > 0 && (
              <FlashList<GeocodingFeature>
                data={geocodeResults}
                renderItem={renderPlaceItem}
                keyExtractor={(item, index) => `place-${item.id || index}`}
                scrollEnabled={false}
              />
            )}
          </>
        }
      />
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
    maxHeight: 400,
    zIndex: 999,
    elevation: 5,
    overflow: "hidden",
  },
  list: {
    maxHeight: 340,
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
