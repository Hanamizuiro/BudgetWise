import { useSearch } from "@/contexts/SearchContext";
import {
  BSU_CENTER,
  GeocodingFeature,
  searchPlaces,
} from "@/services/mapboxGeocoding";
import {
  DiningSpot,
  searchByBudget,
  SearchResult,
  searchWithMenuItems,
} from "@/services/restaurantService";
import { useMapLayerStore, useSearchStore } from "@/stores";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { UnifiedSpot } from "@/types";
import { buttonA11yProps, searchInputA11yProps } from "@/utils/accessibility";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  onRestaurantSelect?: (spot: UnifiedSpot, menuItemId?: string) => void; // Callback when restaurant or service is selected
  userLocation?: { latitude: number; longitude: number }; // User location for distance calculation
  maxBudget?: number; // Maximum budget for filtering
  onFilterPress?: () => void; // Callback when filter button is pressed
  onLocationSelect?: (location: {
    latitude: number;
    longitude: number;
    name: string;
  }) => void; // Callback when a geocoded location is selected
}

export default function SearchBar({
  budget,
  onBudgetChange,
  allSpots,
  onRestaurantSelect,
  userLocation,
  maxBudget,
  onFilterPress,
  onLocationSelect,
}: SearchBarProps) {
  const { theme } = useTheme();
  const { searchHistory, addToHistory, removeFromHistory, clearHistory } =
    useSearch();
  const { activeLayerMode, showFoodSpots, showCampusServices } =
    useMapLayerStore();
  const { activeFilters } = useSearchStore();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [geocodeResults, setGeocodeResults] = useState<GeocodingFeature[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [noResults, setNoResults] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(15); // Initial display limit for pagination
  const [hasMoreResults, setHasMoreResults] = useState(false);

  // Count active filters for badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (activeFilters.dietary && activeFilters.dietary.length > 0) count++;
    if (activeFilters.minRating && activeFilters.minRating > 0) count++;
    if (activeFilters.openNow) count++;
    return count;
  }, [activeFilters]);

  // Dynamic placeholder and behavior based on layer mode
  const searchConfig = useMemo(() => {
    // Services-only mode: keyword search for services
    if (activeLayerMode === "services") {
      return {
        placeholder: "Find service (e.g. Colored Printing)",
        keyboardType: "default" as const,
        isBudgetMode: false,
        searchHint: "Search for printing, photocopy, souvenirs...",
        noResultsHint:
          'Try searching for specific services like "printing" or "photocopy"',
      };
    }
    // Food-only or Both mode: budget/food search
    return {
      placeholder: "Enter your budget or search food",
      keyboardType: "default" as const,
      isBudgetMode: true,
      searchHint: "Search for food, restaurants, or enter a budget (e.g. 100)",
      noResultsHint:
        "Try searching for store's names, food, or enter a budget (e.g. 100)",
    };
  }, [activeLayerMode]);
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
    [allSpots],
  );

  /**
   * Local fallback search for campus services
   * Searches service categories and names for keyword matches
   */
  const performServiceSearch = useCallback(
    (query: string): SearchResult[] => {
      const searchTerm = query.toLowerCase().trim();
      if (!searchTerm) return [];

      const results: SearchResult[] = [];
      // Filter to spots that have service_category (campus services)
      const serviceSpots = allSpots.filter(
        (spot) => "service_category" in spot && spot.service_category,
      );

      for (const spot of serviceSpots) {
        let relevanceScore = 0;
        const matchReasons: string[] = [];

        // Name matching
        const nameLower = spot.name.toLowerCase();
        if (nameLower.includes(searchTerm)) {
          relevanceScore += 60;
          matchReasons.push("Name match");
        }

        // Service category matching (e.g., "printing", "photocopy")
        const categories = spot.service_category?.toLowerCase() || "";
        if (categories.includes(searchTerm)) {
          relevanceScore += 80;
          matchReasons.push("Service category");
        }

        // Description matching
        if (spot.description?.toLowerCase().includes(searchTerm)) {
          relevanceScore += 25;
          matchReasons.push("In description");
        }

        // Common service keywords mapping
        const serviceKeywords: Record<string, string[]> = {
          printing: ["print", "colored", "black and white", "b&w", "laser"],
          photocopy: ["copy", "xerox", "duplicate", "photocopy"],
          souvenir: ["gift", "merch", "merchandise", "uniform"],
          laundry: ["wash", "clean", "laundry", "dry clean"],
          school_supplies: ["supplies", "paper", "pen", "notebook", "folder"],
        };

        // Check if query matches any service keyword
        for (const [category, keywords] of Object.entries(serviceKeywords)) {
          if (
            keywords.some((kw) => searchTerm.includes(kw)) &&
            categories.includes(category)
          ) {
            relevanceScore += 50;
            matchReasons.push(`${category} service`);
            break;
          }
        }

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

      results.sort((a, b) => b.relevanceScore - a.relevanceScore);
      return results.slice(0, 10);
    },
    [allSpots],
  );

  // Enhanced search with debouncing
  const performSearch = useCallback(
    async (query: string) => {
      if (!query.trim()) {
        setSuggestions([]);
        setGeocodeResults([]);
        setShowSuggestions(false);
        setIsSearching(false);
        setNoResults(false);
        return;
      }

      setIsSearching(true);
      setNoResults(false);

      try {
        const trimmedQuery = query.trim();

        // Services-only mode: keyword search for service spots
        if (activeLayerMode === "services") {
          logger.log("[SearchBar] Services mode search:", trimmedQuery);
          const results = performServiceSearch(trimmedQuery);
          setSuggestions(results);
          setGeocodeResults([]);
          setShowSuggestions(results.length > 0);
          setNoResults(results.length === 0);
          setIsSearching(false);
          return;
        }

        // Check if the query is just a budget number (e.g., "100", "50", "₱200")
        const budgetOnlyMatch = trimmedQuery.match(/^[₱]?(\d+(?:\.\d{1,2})?)$/);
        const isBudgetOnlySearch = budgetOnlyMatch !== null;

        let results: SearchResult[] = [];
        let places: GeocodingFeature[] = [];

        if (isBudgetOnlySearch) {
          // User entered just a budget amount - search for meals within that budget
          const budgetAmount = parseFloat(budgetOnlyMatch![1]);
          logger.log("[SearchBar] Budget-only search:", budgetAmount);

          // Only include services if layer mode is "both" or "services"
          const includeServices =
            activeLayerMode === "both" || activeLayerMode === "services";

          results = await searchByBudget(
            budgetAmount,
            userLocation,
            50, // More results for budget search
            includeServices,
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

          // Only include services if layer mode is "both" or "services"
          const includeServices =
            activeLayerMode === "both" || activeLayerMode === "services";

          // Use enhanced search with menu items
          results = await searchWithMenuItems(
            textQuery || trimmedQuery, // Use original if no text remains
            searchBudget,
            userLocation,
            100, // 100km max distance for much wider search
            50, // More suggestions
            includeServices,
          );

          // Also search for places via geocoding (parallel search)
          // Only search places if query is likely a location (not just food words)
          const isLikelyLocation =
            trimmedQuery.length >= 3 &&
            !/^(food|rice|chicken|pork|beef|fish|siomai|silog|meal|ulam|drinks?|coffee|shake|fries)/i.test(
              trimmedQuery,
            );

          if (isLikelyLocation && onLocationSelect) {
            try {
              const geocodeResult = await searchPlaces(
                trimmedQuery,
                userLocation || BSU_CENTER,
              );
              if (geocodeResult.success && geocodeResult.data.length > 0) {
                places = geocodeResult.data.slice(0, 3); // Max 3 place results
                logger.log(
                  "[SearchBar] Geocoding found:",
                  places.length,
                  "places",
                );
              }
            } catch (geoError) {
              logger.warn("[SearchBar] Geocoding failed:", geoError);
            }
          }
        }

        // If API search returns no results, try local search as fallback
        if (results.length === 0 && !isBudgetOnlySearch) {
          logger.log(
            "[SearchBar] API returned no results, trying local search",
          );
          results = performLocalSearch(query);
        }

        setSuggestions(results);
        setGeocodeResults(places);
        setShowSuggestions(results.length > 0 || places.length > 0);
        setNoResults(results.length === 0 && places.length === 0);
        setHasMoreResults(results.length > displayLimit);
        setDisplayLimit(15); // Reset display limit for new search
      } catch (error) {
        logger.error("[SearchBar] Search error:", error);
        // Fallback to local search on error (use service search in services mode)
        const localResults =
          activeLayerMode === "services"
            ? performServiceSearch(query)
            : performLocalSearch(query);
        setSuggestions(localResults);
        setGeocodeResults([]);
        setShowSuggestions(localResults.length > 0);
        setNoResults(localResults.length === 0);
        setHasMoreResults(false);
      } finally {
        setIsSearching(false);
      }
    },
    [
      allSpots,
      userLocation,
      maxBudget,
      performLocalSearch,
      performServiceSearch,
      activeLayerMode,
      onLocationSelect,
    ],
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
      // Add spot_type for UnifiedSpot compatibility
      onRestaurantSelect({ ...result.restaurant, spot_type: "dining" });
    } else if (
      result.type === "menu_item" &&
      result.menuItem &&
      onRestaurantSelect
    ) {
      // Find the restaurant for this menu item
      const restaurant = allSpots.find(
        (spot) => spot.id === result.menuItem!.restaurantId,
      );
      if (restaurant) {
        // Pass menu item ID for deep linking with spot_type
        onRestaurantSelect(
          { ...restaurant, spot_type: "dining" },
          result.menuItem.id,
        );
      }
    } else if (
      result.type === "service_item" &&
      result.serviceItem &&
      onRestaurantSelect
    ) {
      const spot = allSpots.find((s) => s.id === result.serviceItem!.spotId);
      if (spot) {
        // Create extended spot with highlighted service item for deep linking
        // Note: This still passes DiningSpot since allSpots only contains dining spots
        // Campus service items would need separate handling
        onRestaurantSelect({
          ...spot,
          spot_type: "dining",
          _highlightedServiceItemId: result.serviceItem.id,
        });
      }
    }

    setTimeout(() => {
      isSelectingRef.current = false;
    }, 100);
  };

  const handleLoadMore = useCallback(() => {
    setDisplayLimit((prev) => {
      const newLimit = prev + 15;
      setHasMoreResults(suggestions.length > newLimit);
      return newLimit;
    });
  }, [suggestions.length]);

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
    setGeocodeResults([]);
    inputRef.current?.focus();
  };

  // Handle geocoded place selection
  const handlePlaceSelect = async (place: GeocodingFeature) => {
    isSelectingRef.current = true;
    setShowSuggestions(false);
    setShowHistory(false);
    setNoResults(false);
    Keyboard.dismiss();

    // Add to history
    if (place.text) {
      await addToHistory(place.text);
    }

    onBudgetChange(""); // Clear search

    // Notify parent about location selection
    if (onLocationSelect) {
      onLocationSelect({
        latitude: place.center[1],
        longitude: place.center[0],
        name: place.place_name || place.text,
      });
    }

    setTimeout(() => {
      isSelectingRef.current = false;
    }, 100);
  };

  // Service category quick filters
  const serviceCategories = [
    { id: "printing", label: "Printing", icon: "print-outline" },
    { id: "photocopy", label: "Photocopy", icon: "copy-outline" },
    { id: "laundry", label: "Laundry", icon: "shirt-outline" },
    { id: "souvenir", label: "Souvenir", icon: "gift-outline" },
    { id: "school_supplies", label: "Supplies", icon: "pencil-outline" },
  ];

  const handleServiceCategoryPress = (category: string) => {
    onBudgetChange(category);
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
          placeholder={searchConfig.placeholder}
          placeholderTextColor={theme.colors.textSecondary}
          value={budget}
          onChangeText={handleBudgetChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          keyboardType={searchConfig.keyboardType}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          {...searchInputA11yProps(searchConfig.placeholder)}
        />
        {isSearching && (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        )}
        {budget.length > 0 && !isSearching && (
          <TouchableOpacity
            onPress={handleClearSearch}
            style={styles.clearButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            {...buttonA11yProps(
              "Clear search",
              "Clears the current search text",
            )}
          >
            <Ionicons
              name="close-circle"
              size={22}
              color={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        )}
        {/* Filter Button - Only show for food mode */}
        {activeLayerMode !== "services" && onFilterPress && (
          <TouchableOpacity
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
            {activeFilterCount > 0 && (
              <View
                style={[
                  styles.filterBadge,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Service Category Quick Filters - Show when in services mode and search is empty */}
      {activeLayerMode === "services" &&
        !budget.trim() &&
        !showSuggestions &&
        !showHistory && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[
              styles.serviceCategoriesContainer,
              { backgroundColor: theme.colors.surface + "E0" },
            ]}
            contentContainerStyle={styles.serviceCategoriesContent}
          >
            {serviceCategories.map((category) => (
              <TouchableOpacity
                key={category.id}
                style={[
                  styles.serviceCategoryChip,
                  {
                    backgroundColor: theme.colors.primary + "15",
                    borderColor: theme.colors.primary + "30",
                  },
                ]}
                onPress={() => handleServiceCategoryPress(category.label)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={category.icon as any}
                  size={14}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.serviceCategoryText,
                    { color: theme.colors.primary },
                  ]}
                >
                  {category.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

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
              {activeLayerMode === "services"
                ? `No services found for "${budget}"`
                : /^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())
                  ? `No meals found within ₱${budget.replace("₱", "")} budget`
                  : `No results found for "${budget}"`}
            </Text>
            <Text
              style={[
                styles.noResultsHint,
                { color: theme.colors.textSecondary },
              ]}
            >
              {activeLayerMode === "services"
                ? searchConfig.noResultsHint
                : /^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())
                  ? "Try a higher budget or search for specific dishes"
                  : searchConfig.noResultsHint}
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
            {suggestions.slice(0, displayLimit).map((result, index) => {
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
                      {isServiceItem &&
                        result.serviceItem &&
                        result.serviceItem.price !== null && (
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
                        !("service_category" in result.restaurant) && (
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

            {/* Load More Button */}
            {suggestions.length > displayLimit && (
              <TouchableOpacity
                style={[
                  styles.loadMoreButton,
                  { borderColor: theme.colors.border },
                ]}
                onPress={handleLoadMore}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="chevron-down"
                  size={18}
                  color={theme.colors.primary}
                />
                <Text
                  style={[styles.loadMoreText, { color: theme.colors.primary }]}
                >
                  Show more ({suggestions.length - displayLimit} remaining)
                </Text>
              </TouchableOpacity>
            )}

            {/* Geocoding Results - Places/Locations */}
            {geocodeResults.length > 0 && (
              <>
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
                    <Ionicons
                      name="location"
                      size={16}
                      color={theme.colors.info}
                    />
                    <Text
                      style={[
                        styles.resultsHeaderTitle,
                        { color: theme.colors.text },
                      ]}
                    >
                      Places
                    </Text>
                  </View>
                </View>
                {geocodeResults.map((place, index) => (
                  <TouchableOpacity
                    key={`place-${place.id || index}`}
                    style={[
                      styles.suggestionItem,
                      {
                        borderBottomColor: theme.colors.border,
                      },
                    ]}
                    onPress={() => handlePlaceSelect(place)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.suggestionIcon,
                        { backgroundColor: theme.colors.info + "15" },
                      ]}
                    >
                      <Ionicons
                        name={
                          place.place_type.includes("poi")
                            ? "business"
                            : place.place_type.includes("address")
                              ? "home"
                              : "location"
                        }
                        size={18}
                        color={theme.colors.info}
                      />
                    </View>
                    <View style={styles.suggestionContent}>
                      <Text
                        style={[
                          styles.suggestionName,
                          { color: theme.colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {place.text}
                      </Text>
                      <Text
                        style={[
                          styles.restaurantName,
                          { color: theme.colors.textSecondary },
                        ]}
                        numberOfLines={2}
                      >
                        {place.place_name}
                      </Text>
                    </View>
                    <Ionicons
                      name="navigate"
                      size={18}
                      color={theme.colors.info}
                    />
                  </TouchableOpacity>
                ))}
              </>
            )}
          </ScrollView>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 56,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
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
  budgetInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  clearButton: {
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
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  suggestionsContainer: {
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
  serviceCategoriesContainer: {
    position: "absolute",
    top: 68,
    left: 20,
    right: 20,
    maxHeight: 50,
    borderRadius: 16,
    zIndex: 997,
  },
  serviceCategoriesContent: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 8,
    flexDirection: "row",
  },
  serviceCategoryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  serviceCategoryText: {
    fontSize: 12,
    fontWeight: "600",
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
});
