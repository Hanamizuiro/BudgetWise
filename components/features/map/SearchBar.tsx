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
import type { UnifiedSpot } from "@/types";
import { logger } from "@/utils/logger";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Keyboard, TextInput } from "react-native";
import NoResults from "./search/NoResults";
import SearchHistory from "./search/SearchHistory";
import SearchInput from "./search/SearchInput";
import SearchSuggestions from "./search/SearchSuggestions";
import ServiceCategoryFilters from "./search/ServiceCategoryFilters";

interface SearchBarProps {
  budget: string;
  onBudgetChange: (value: string) => void;
  allSpots: UnifiedSpot[]; // All available spots (dining + campus services) for suggestions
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
  const { searchHistory, addToHistory, removeFromHistory, clearHistory } =
    useSearch();
  const { activeLayerMode } = useMapLayerStore();
  const { activeFilters } = useSearchStore();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [geocodeResults, setGeocodeResults] = useState<GeocodingFeature[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [noResults, setNoResults] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(15);
  const [_hasMoreResults, setHasMoreResults] = useState(false);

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

      // Filter spots based on active layer mode
      const spotsToSearch =
        activeLayerMode === "food"
          ? allSpots.filter(
              (spot) => !("service_category" in spot && spot.service_category),
            )
          : allSpots;

      for (const spot of spotsToSearch) {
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

        // Category matching (only for dining spots)
        const foodCategory =
          "food_category" in spot ? spot.food_category : null;
        if (foodCategory?.toLowerCase().includes(searchTerm)) {
          relevanceScore += 35;
          matchReasons.push(`${foodCategory} cuisine`);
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
            } as DiningSpot & { matchReason: string },
          });
        }
      }

      // Sort by relevance
      results.sort((a, b) => b.relevanceScore - a.relevanceScore);

      return results.slice(0, 8);
    },
    [allSpots, activeLayerMode],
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
        (spot): spot is UnifiedSpot & { service_category: string } =>
          "service_category" in spot && !!spot.service_category,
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
        const categories = spot.service_category.toLowerCase();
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
            } as DiningSpot & { matchReason: string },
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

          const serviceItemResults = (
            await searchWithMenuItems(
              trimmedQuery,
              undefined,
              userLocation,
              100,
              50,
              true,
            )
          ).filter((result) => result.type === "service_item");

          const storeResults = performServiceSearch(trimmedQuery);
          const combinedResults = [...serviceItemResults, ...storeResults];

          setSuggestions(combinedResults);
          setGeocodeResults([]);
          setShowSuggestions(combinedResults.length > 0);
          setNoResults(combinedResults.length === 0);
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

          // In food mode (which this block is after services early-return),
          // don't include services in budget search
          const includeServices = false;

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

          // In food mode, don't include services
          const includeServices = false;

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
      } catch (_error) {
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
      userLocation,
      maxBudget,
      displayLimit,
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
      onRestaurantSelect({
        ...result.restaurant,
        spot_type: "dining",
      } as UnifiedSpot);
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
        onRestaurantSelect(restaurant, result.menuItem.id);
      }
    } else if (
      result.type === "service_item" &&
      result.serviceItem &&
      onRestaurantSelect
    ) {
      const spot = allSpots.find((s) => s.id === result.serviceItem!.spotId);
      if (spot) {
        onRestaurantSelect(spot);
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

  const handleServiceCategoryPress = (category: string) => {
    onBudgetChange(category);
    inputRef.current?.focus();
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

    if (place.text) {
      await addToHistory(place.text);
    }

    onBudgetChange("");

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

  return (
    <>
      <SearchInput
        value={budget}
        onChangeText={handleBudgetChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClear={handleClearSearch}
        placeholder={searchConfig.placeholder}
        keyboardType={searchConfig.keyboardType}
        isSearching={isSearching}
        isFocused={isFocused}
        inputRef={inputRef}
        showFilterButton={!!onFilterPress}
        onFilterPress={onFilterPress}
        activeFilterCount={activeFilterCount}
        activeLayerMode={activeLayerMode}
      />

      {activeLayerMode === "services" &&
        !budget.trim() &&
        !showSuggestions &&
        !showHistory && (
          <ServiceCategoryFilters
            onCategoryPress={handleServiceCategoryPress}
          />
        )}

      {noResults && budget.trim().length > 0 && !isSearching ? (
        <NoResults
          query={budget}
          activeLayerMode={activeLayerMode}
          isBudgetSearch={/^[₱]?\d+(?:\.\d{1,2})?$/.test(budget.trim())}
        />
      ) : null}

      {showHistory && searchHistory.length > 0 ? (
        <SearchHistory
          history={searchHistory}
          onItemPress={handleHistoryItemPress}
          onRemoveItem={removeFromHistory}
          onClearAll={clearHistory}
        />
      ) : null}

      {showSuggestions && suggestions.length > 0 ? (
        <SearchSuggestions
          suggestions={suggestions}
          geocodeResults={geocodeResults}
          budget={budget}
          displayLimit={displayLimit}
          onSuggestionPress={handleSuggestionPress}
          onPlaceSelect={handlePlaceSelect}
          onLoadMore={handleLoadMore}
        />
      ) : null}
    </>
  );
}
