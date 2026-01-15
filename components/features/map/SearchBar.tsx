import { useSearch } from "@/contexts/SearchContext";
import { useTheme } from "@/contexts/ThemeContext";
import {
    DiningSpot,
    searchByBudget,
    SearchResult,
    searchWithMenuItems,
} from "@/services/restaurantService";
import { DiningSpotWithHighlight } from "@/types";
import { buttonA11yProps, searchInputA11yProps } from "@/utils/accessibility";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

interface SearchBarProps {
  budget: string;
  onBudgetChange: (value: string) => void;
  allSpots: DiningSpot[]; // All available dining spots for suggestions
  onRestaurantSelect?: (spot: DiningSpot, menuItemId?: string) => void; // Callback when restaurant is selected
  userLocation?: { latitude: number; longitude: number }; // User location for distance calculation
  maxBudget?: number; // Maximum budget for filtering
}

export default function SearchBar({
  budget,
  onBudgetChange,
  allSpots,
  onRestaurantSelect,
  userLocation,
  maxBudget,
}: SearchBarProps) {
  const { theme } = useTheme();
  const { searchHistory, addToHistory, removeFromHistory, clearHistory } =
    useSearch();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [noResults, setNoResults] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<TextInput>(null);
  const isSelectingRef = useRef(false); // Prevent blur from hiding suggestions during selection

  /**
   * Local fallback search using allSpots when API search fails or returns no results
   */
  const performLocalSearch = useCallback(
    (query: string): SearchResult[] => {
      const searchTerm = query.toLowerCase().trim();
      if (!searchTerm) return [];

      const results: SearchResult[] = [];

      for (const spot of allSpots) {
        let relevanceScore = 0;
        const matchReasons: string[] = [];

        // Name matching (highest priority)
        const nameLower = spot.name.toLowerCase();
        if (nameLower === searchTerm) {
          relevanceScore += 100;
          matchReasons.push("Exact match");
        } else if (nameLower.includes(searchTerm)) {
          relevanceScore += 60;
          matchReasons.push("Name match");
        } else if (
          nameLower.split(" ").some((word) => word.startsWith(searchTerm))
        ) {
          relevanceScore += 40;
          matchReasons.push("Name match");
        }

        // Category matching
        if (spot.food_category?.toLowerCase().includes(searchTerm)) {
          relevanceScore += 35;
          matchReasons.push(`${spot.food_category} cuisine`);
        }

        // Address/location matching (lower priority - don't show just location matches)
        if (spot.address?.toLowerCase().includes(searchTerm)) {
          relevanceScore += 15;
          matchReasons.push("Location match");
        }

        // Description matching
        if (spot.description?.toLowerCase().includes(searchTerm)) {
          relevanceScore += 10;
          matchReasons.push("In description");
        }

        // Rating boost (only if there's already a match)
        if (
          relevanceScore > 0 &&
          spot.average_rating &&
          spot.average_rating >= 4.0
        ) {
          relevanceScore += spot.average_rating * 2;
        }

        // Only include results with meaningful relevance (at least name/category match)
        if (relevanceScore >= 20) {
          results.push({
            type: "restaurant" as const,
            relevanceScore,
            restaurant: {
              ...spot,
              matchReason: matchReasons.join(" • "),
            },
          });
        }
      }

      // Sort by relevance
      results.sort((a, b) => b.relevanceScore - a.relevanceScore);

      return results.slice(0, 8);
    },
    [allSpots]
  );

  // Enhanced search with debouncing
  const performSearch = useCallback(
    async (query: string) => {
      if (!query.trim()) {
        setSuggestions([]);
        setShowSuggestions(false);
        setIsSearching(false);
        setNoResults(false);
        return;
      }

      setIsSearching(true);
      setNoResults(false);

      try {
        const trimmedQuery = query.trim();

        // Check if the query is just a budget number (e.g., "100", "50", "₱200")
        const budgetOnlyMatch = trimmedQuery.match(/^[₱]?(\d+(?:\.\d{1,2})?)$/);
        const isBudgetOnlySearch = budgetOnlyMatch !== null;

        let results: SearchResult[] = [];

        if (isBudgetOnlySearch) {
          // User entered just a budget amount - search for meals within that budget
          const budgetAmount = parseFloat(budgetOnlyMatch![1]);
          logger.log("[SearchBar] Budget-only search:", budgetAmount);

          results = await searchByBudget(
            budgetAmount,
            userLocation,
            30 // More results for budget search
          );
        } else {
          // Regular search with optional budget extracted from query
          // Extract budget from query if it contains numbers (e.g., "chicken 100" -> budget=100)
          const budgetMatch = trimmedQuery.match(/(\d+(?:\.\d{1,2})?)/);
          const searchBudget = budgetMatch
            ? parseFloat(budgetMatch[1])
            : maxBudget;

          // Remove the number from query for text search
          const textQuery = trimmedQuery
            .replace(/[₱]?\d+(?:\.\d{1,2})?/g, "")
            .trim();

          // Use enhanced search with menu items
          results = await searchWithMenuItems(
            textQuery || trimmedQuery, // Use original if no text remains
            searchBudget,
            userLocation,
            100, // 100km max distance for much wider search
            20 // More suggestions
          );
        }

        // If API search returns no results, try local search as fallback
        if (results.length === 0 && !isBudgetOnlySearch) {
          logger.log(
            "[SearchBar] API returned no results, trying local search"
          );
          results = performLocalSearch(query);
        }

        setSuggestions(results);
        setShowSuggestions(results.length > 0);
        setNoResults(results.length === 0);
      } catch (error) {
        logger.error("[SearchBar] Search error:", error);
        // Fallback to local search on error
        const localResults = performLocalSearch(query);
        setSuggestions(localResults);
        setShowSuggestions(localResults.length > 0);
        setNoResults(localResults.length === 0);
      } finally {
        setIsSearching(false);
      }
    },
    [allSpots, userLocation, maxBudget, performLocalSearch]
  );

  // Debounced search
  useEffect(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (budget.trim() === "") {
      setSuggestions([]);
      setShowSuggestions(false);
      setIsSearching(false);
      setNoResults(false);
      return () => {
        // Cleanup function for empty budget case
      };
    }

    debounceTimer.current = setTimeout(() => {
      performSearch(budget);
    }, 300); // 300ms debounce

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [budget, performSearch]);

  const handleSuggestionPress = async (result: SearchResult) => {
    isSelectingRef.current = true;
    setShowSuggestions(false);
    setShowHistory(false);
    setNoResults(false);
    Keyboard.dismiss();

    // Add to history
    if (budget.trim()) {
      await addToHistory(budget.trim());
    }

    onBudgetChange(""); // Clear search

    if (
      result.type === "restaurant" &&
      result.restaurant &&
      onRestaurantSelect
    ) {
      onRestaurantSelect(result.restaurant);
    } else if (
      result.type === "menu_item" &&
      result.menuItem &&
      onRestaurantSelect
    ) {
      // Find the restaurant for this menu item
      const restaurant = allSpots.find(
        (spot) => spot.id === result.menuItem!.restaurantId
      );
      if (restaurant) {
        // Pass menu item ID for deep linking
        onRestaurantSelect(restaurant, result.menuItem.id);
      }
    } else if (
      result.type === "service_item" &&
      result.serviceItem &&
      onRestaurantSelect
    ) {
      const spot = allSpots.find((s) => s.id === result.serviceItem!.spotId);
      if (spot) {
        // Create extended spot with highlighted service item for deep linking
        const spotWithHighlight: DiningSpotWithHighlight = {
          ...spot,
          _highlightedServiceItemId: result.serviceItem.id,
        };
        onRestaurantSelect(spotWithHighlight);
      }
    }

    setTimeout(() => {
      isSelectingRef.current = false;
    }, 100);
  };

  const handleHistoryItemPress = (query: string) => {
    isSelectingRef.current = true;
    onBudgetChange(query);
    setShowHistory(false);
    inputRef.current?.focus();
    setTimeout(() => {
      isSelectingRef.current = false;
    }, 100);
  };

  const handleBudgetChange = (value: string) => {
    onBudgetChange(value);
    setNoResults(false);
    // Show history when input is cleared
    if (!value.trim() && searchHistory.length > 0 && isFocused) {
      setShowHistory(true);
      setShowSuggestions(false);
    }
  };

  const handleFocus = () => {
    setIsFocused(true);
    if (!budget.trim() && searchHistory.length > 0) {
      setShowHistory(true);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    // Delay hiding to allow taps on suggestions
    setTimeout(() => {
      if (!isSelectingRef.current) {
        setShowHistory(false);
        // Keep suggestions visible a bit longer for better UX
        setTimeout(() => {
          if (!isSelectingRef.current) {
            setShowSuggestions(false);
          }
        }, 150);
      }
    }, 200);
  };

  const handleClearSearch = () => {
    onBudgetChange("");
    setShowSuggestions(false);
    setNoResults(false);
    setSuggestions([]);
    inputRef.current?.focus();
  };

  return (
    <>
      {/* Search Bar Container */}
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.colors.surface,
            borderWidth: isFocused ? 2 : 0,
            borderColor: theme.colors.primary,
            ...theme.shadows.md,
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
        <TextInput
          ref={inputRef}
          style={[styles.budgetInput, { color: theme.colors.text }]}
          placeholder="Enter your budget or search food"
          placeholderTextColor={theme.colors.textSecondary}
          value={budget}
          onChangeText={handleBudgetChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          keyboardType="default"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          {...searchInputA11yProps("Enter your budget or search food")}
        />
        {isSearching && (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        )}
        {budget.length > 0 && !isSearching && (
          <TouchableOpacity
            onPress={handleClearSearch}
            style={styles.clearButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            {...buttonA11yProps("Clear search", "Clears the current search text")}
          >
            <Ionicons
              name="close-circle"
              size={22}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        )}
      </View>

      {/* No Results Message */}
      {noResults && budget.trim().length > 0 && !isSearching && (
        <View
          style={[
            styles.suggestionsContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              ...theme.shadows.lg,
            },
          ]}
        >
          <View style={styles.noResultsContainer}>
            <Ionicons
              name="search-outline"
              size={32}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[
                styles.noResultsText,
                { color: theme.colors.textSecondary },
              ]}
            >
              {/^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())
                ? `No meals found within ₱${budget.replace("₱", "")} budget`
                : `No results found for "${budget}"`}
            </Text>
            <Text
              style={[
                styles.noResultsHint,
                { color: theme.colors.textSecondary },
              ]}
            >
              {/^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())
                ? "Try a higher budget or search for specific dishes"
                : "Try searching for store's names, food, or enter a budget (e.g. 100)"}
            </Text>
          </View>
        </View>
      )}

      {/* Search History Dropdown */}
      {showHistory && searchHistory.length > 0 && (
        <View
          style={[
            styles.suggestionsContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              ...theme.shadows.lg,
            },
          ]}
        >
          <View style={styles.historyHeader}>
            <Text
              style={[
                styles.historyTitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              Recent Searches
            </Text>
            <TouchableOpacity onPress={clearHistory}>
              <Text
                style={[styles.clearButton, { color: theme.colors.primary }]}
              >
                Clear all
              </Text>
            </TouchableOpacity>
          </View>
          {searchHistory.map((query, index) => (
            <TouchableOpacity
              key={`${query}-${index}`}
              style={[
                styles.suggestionItem,
                { borderBottomColor: theme.colors.border },
              ]}
              onPress={() => handleHistoryItemPress(query)}
              activeOpacity={0.7}
            >
              <View style={styles.suggestionLeft}>
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={theme.colors.textSecondary}
                />
                <Text
                  style={[styles.historyText, { color: theme.colors.text }]}
                >
                  {query}
                </Text>
              </View>
              <TouchableOpacity
                onPress={(e) => {
                  e.stopPropagation();
                  removeFromHistory(query);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name="close"
                  size={18}
                  color={theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Suggestions Dropdown */}
      {showSuggestions && suggestions.length > 0 && (
        <View
          style={[
            styles.suggestionsContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              ...theme.shadows.lg,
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
                name={
                  /^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())
                    ? "wallet-outline"
                    : "search"
                }
                size={16}
                color={theme.colors.primary}
              />
              <Text
                style={[
                  styles.resultsHeaderTitle,
                  { color: theme.colors.text },
                ]}
              >
                {/^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())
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
                style={[
                  styles.resultsCountText,
                  { color: theme.colors.primary },
                ]}
              >
                {suggestions.length}
              </Text>
            </View>
          </View>
          <ScrollView
            style={styles.suggestionsList}
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled={true}
            decelerationRate="normal"
            scrollEventThrottle={16}
            bounces={true}
            overScrollMode="always"
          >
            {suggestions.map((result, index) => {
              const isRestaurant = result.type === "restaurant";
              const isMenuItem = result.type === "menu_item";
              const isServiceItem = result.type === "service_item";

              const item = isRestaurant
                ? result.restaurant
                : isMenuItem
                  ? result.menuItem
                  : result.serviceItem;
              if (!item) return null;

              return (
                <TouchableOpacity
                  key={`${result.type}-${item.id || index}`}
                  style={[
                    styles.suggestionItem,
                    {
                      borderBottomColor: theme.colors.border,
                      backgroundColor:
                        index === 0
                          ? theme.colors.primary + "08"
                          : "transparent",
                    },
                  ]}
                  onPress={() => handleSuggestionPress(result)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.suggestionIcon,
                      {
                        backgroundColor: isRestaurant
                          ? theme.colors.primary + "15"
                          : isMenuItem
                            ? theme.colors.accent + "15"
                            : theme.colors.info + "15",
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        isRestaurant
                          ? "storefront"
                          : isMenuItem
                            ? "fast-food"
                            : "cube-outline"
                      }
                      size={18}
                      color={
                        isRestaurant
                          ? theme.colors.primary
                          : isMenuItem
                            ? theme.colors.accent
                            : theme.colors.info
                      }
                    />
                  </View>
                  <View style={styles.suggestionContent}>
                    <View style={styles.suggestionHeader}>
                      <Text
                        style={[
                          styles.suggestionName,
                          { color: theme.colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                    </View>
                    {isMenuItem && result.menuItem && (
                      <Text
                        style={[
                          styles.restaurantName,
                          { color: theme.colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        at {result.menuItem.restaurantName}
                      </Text>
                    )}
                    {isServiceItem && result.serviceItem && (
                      <Text
                        style={[
                          styles.restaurantName,
                          { color: theme.colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        at {result.serviceItem.spotName}
                      </Text>
                    )}
                    <View style={styles.suggestionMeta}>
                      {isMenuItem && result.menuItem && (
                        <Text
                          style={[
                            styles.priceText,
                            { color: theme.colors.primary },
                          ]}
                        >
                          ₱{result.menuItem.price}
                        </Text>
                      )}
                      {isServiceItem && result.serviceItem && result.serviceItem.price !== null && (
                        <Text
                          style={[
                            styles.priceText,
                            { color: theme.colors.primary },
                          ]}
                        >
                          ₱{result.serviceItem.price}
                        </Text>
                      )}
                      {isMenuItem && result.menuItem?.calories && (
                        <Text
                          style={[
                            styles.calorieText,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {result.menuItem.calories} cal
                        </Text>
                      )}
                      {isServiceItem && result.serviceItem?.category && (
                        <Text
                          style={[
                            styles.calorieText,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {result.serviceItem.category}
                        </Text>
                      )}
                      {isRestaurant &&
                        result.restaurant?.price_range_text &&
                        result.restaurant?.spot_type !== "campus_service" && (
                        <Text
                          style={[
                            styles.priceRangeText,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {result.restaurant.price_range_text}
                        </Text>
                      )}
                      {result.distanceText && (
                        <View style={styles.distanceContainer}>
                          <Ionicons
                            name="location"
                            size={12}
                            color={theme.colors.textSecondary}
                          />
                          <Text
                            style={[
                              styles.distanceText,
                              { color: theme.colors.textSecondary },
                            ]}
                          >
                            {result.distanceText}
                          </Text>
                        </View>
                      )}
                    </View>
                    {item.matchReason && (
                      <Text
                        style={[
                          styles.matchReason,
                          { color: theme.colors.textTertiary },
                        ]}
                        numberOfLines={1}
                      >
                        {item.matchReason}
                      </Text>
                    )}
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={theme.colors.textSecondary}
                  />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 60,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
    zIndex: 1000,
    elevation: 5,
  },
  searchIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  budgetInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  clearButton: {
    padding: 4,
  },
  suggestionsContainer: {
    position: "absolute",
    top: 125,
    left: 16,
    right: 16,
    borderRadius: 16,
    borderWidth: 1,
    maxHeight: 400,
    zIndex: 999,
    elevation: 4,
    overflow: "hidden",
  },
  suggestionsList: {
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
  suggestionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  suggestionTextContainer: {
    flex: 1,
    gap: 3,
  },
  suggestionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  suggestionName: {
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 9,
    fontWeight: "700",
    color: "#fff",
    letterSpacing: 0.5,
  },
  restaurantName: {
    fontSize: 12,
  },
  suggestionMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 2,
  },
  priceText: {
    fontSize: 14,
    fontWeight: "700",
  },
  calorieText: {
    fontSize: 12,
  },
  priceRangeText: {
    fontSize: 12,
  },
  distanceContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  distanceText: {
    fontSize: 11,
  },
  metaText: {
    fontSize: 12,
  },
  matchReason: {
    fontSize: 11,
    marginTop: 2,
  },
  tagsContainer: {
    flexDirection: "row",
    gap: 4,
    marginTop: 2,
  },
  tag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tagText: {
    fontSize: 10,
    fontWeight: "500",
  },
  suggestionPrice: {
    fontSize: 13,
  },
  filtersContainer: {
    position: "absolute",
    top: 115,
    left: 20,
    right: 20,
    zIndex: 998,
    paddingVertical: 8,
    borderRadius: 8,
  },
  filtersContent: {
    gap: 8,
    paddingHorizontal: 4,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
  },
  historyTitle: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  clearHistoryButton: {
    fontSize: 12,
    fontWeight: "600",
  },
  historyText: {
    fontSize: 14,
  },
  affordableBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  affordableBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  noResultsContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    paddingHorizontal: 24,
    gap: 8,
  },
  noResultsText: {
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 12,
  },
  noResultsHint: {
    fontSize: 13,
    textAlign: "center",
    opacity: 0.8,
    lineHeight: 18,
  },
  budgetSearchHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  budgetSearchTitle: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  budgetSearchCount: {
    fontSize: 12,
    fontWeight: "500",
  },
});
