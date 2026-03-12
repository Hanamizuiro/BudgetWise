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
  memo,
  useCallback,
  useDeferredValue,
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
import SearchSuggestionsSkeleton from "./search/SearchSuggestionsSkeleton";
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
  onToggleSuggestions?: (visible: boolean) => void; // Callback when suggestions visibility changes
  dismissOverlaySignal?: number; // Increment to force-close search overlays from parent (map tap)
}

function SearchBar({
  budget,
  onBudgetChange,
  allSpots,
  onRestaurantSelect,
  userLocation,
  maxBudget,
  onFilterPress,
  onLocationSelect,
  onToggleSuggestions,
  dismissOverlaySignal = 0,
}: SearchBarProps) {
  const PAGE_SIZE = 15;
  const SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;
  const SEARCH_CACHE_MAX_ENTRIES = 30;
  const { searchHistory, addToHistory, removeFromHistory, clearHistory } =
    useSearch();
  const { activeLayerMode, showCampusServices } = useMapLayerStore();
  const { activeFilters } = useSearchStore();
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [geocodeResults, setGeocodeResults] = useState<GeocodingFeature[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [noResults, setNoResults] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(15);
  const [hasMoreResults, setHasMoreResults] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const deferredBudget = useDeferredValue(budget);
  const isLoadingMoreRef = useRef(false);
  const latestSearchRequestIdRef = useRef(0);
  const allSpotsById = useMemo(() => {
    const mapped = new Map<string, UnifiedSpot>();
    allSpots.forEach((spot) => {
      mapped.set(spot.id, spot);
    });
    return mapped;
  }, [allSpots]);
  const searchCacheRef = useRef(
    new Map<
      string,
      {
        createdAt: number;
        suggestions: SearchResult[];
        geocodeResults: GeocodingFeature[];
        hasMoreResults: boolean;
      }
    >(),
  );

  const getSearchResultKey = useCallback((result: SearchResult): string => {
    if (result.type === "menu_item" && result.menuItem) {
      return `menu_item:${result.menuItem.id}`;
    }
    if (result.type === "service_item" && result.serviceItem) {
      return `service_item:${result.serviceItem.id}`;
    }
    if (result.restaurant?.id) {
      return `restaurant:${result.restaurant.id}`;
    }
    return `unknown:${result.type}:${result.relevanceScore}`;
  }, []);

  const appendUniqueResults = useCallback(
    (prev: SearchResult[], incoming: SearchResult[]) => {
      if (incoming.length === 0) return prev;
      const seen = new Set(prev.map(getSearchResultKey));
      const uniqueIncoming = incoming.filter((item) => {
        const key = getSearchResultKey(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return uniqueIncoming.length > 0 ? [...prev, ...uniqueIncoming] : prev;
    },
    [getSearchResultKey],
  );

  const getSearchCacheKey = useCallback(
    (query: string) => {
      const normalizedQuery = query.trim().toLowerCase();
      const userKey = userLocation
        ? `${userLocation.latitude.toFixed(3)},${userLocation.longitude.toFixed(3)}`
        : "no-location";
      return `${activeLayerMode}|${showCampusServices ? "svc-on" : "svc-off"}|${maxBudget ?? "none"}|${userKey}|${normalizedQuery}`;
    },
    [activeLayerMode, showCampusServices, maxBudget, userLocation],
  );

  const getCachedSearch = useCallback(
    (cacheKey: string) => {
      const entry = searchCacheRef.current.get(cacheKey);
      if (!entry) return null;
      if (Date.now() - entry.createdAt > SEARCH_CACHE_TTL_MS) {
        searchCacheRef.current.delete(cacheKey);
        return null;
      }
      return entry;
    },
    [SEARCH_CACHE_TTL_MS],
  );

  const setCachedSearch = useCallback(
    (
      cacheKey: string,
      nextEntry: {
        suggestions: SearchResult[];
        geocodeResults: GeocodingFeature[];
        hasMoreResults: boolean;
      },
    ) => {
      if (searchCacheRef.current.size >= SEARCH_CACHE_MAX_ENTRIES) {
        const oldestKey = searchCacheRef.current.keys().next().value;
        if (oldestKey) {
          searchCacheRef.current.delete(oldestKey);
        }
      }
      searchCacheRef.current.set(cacheKey, {
        ...nextEntry,
        createdAt: Date.now(),
      });
    },
    [SEARCH_CACHE_MAX_ENTRIES],
  );

  // Notify parent when any search overlay (suggestions, history, or no results) is visible
  useEffect(() => {
    onToggleSuggestions?.(
      showSuggestions ||
        showHistory ||
        (noResults && deferredBudget.trim().length > 0) ||
        (isSearching && deferredBudget.trim().length > 0),
    );
  }, [
    showSuggestions,
    showHistory,
    noResults,
    isSearching,
    deferredBudget,
    onToggleSuggestions,
  ]);

  // Force-close overlays when parent requests dismissal (e.g., tapping empty map).
  useEffect(() => {
    setShowSuggestions(false);
    setShowHistory(false);
    setNoResults(false);
    Keyboard.dismiss();
    inputRef.current?.blur();
  }, [dismissOverlaySignal]);

  // Count active filters for badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (activeFilters.dietary && activeFilters.dietary.length > 0) {
      count += activeFilters.dietary.length;
    }
    if (activeFilters.categories && activeFilters.categories.length > 0) {
      count += activeFilters.categories.length;
    }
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

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      setIsKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setIsKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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
          ? allSpots.filter((spot) => spot.spot_type === "dining")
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
    async (query: string, offset: number = 0) => {
      const isLoadMore = offset > 0;
      const requestId = ++latestSearchRequestIdRef.current;

      if (!query.trim()) {
        latestSearchRequestIdRef.current = requestId;
        setSuggestions([]);
        setGeocodeResults([]);
        setShowSuggestions(false);
        setIsSearching(false);
        setNoResults(false);
        setDisplayLimit(PAGE_SIZE);
        setHasMoreResults(false);
        return;
      }

      if (!isLoadMore) {
        setIsSearching(true);
        setNoResults(false);
      }

      try {
        const trimmedQuery = query.trim();
        const cacheKey = getSearchCacheKey(trimmedQuery);

        if (!isLoadMore) {
          const cached = getCachedSearch(cacheKey);
          if (cached) {
            if (requestId !== latestSearchRequestIdRef.current) return;
            setSuggestions(cached.suggestions);
            setGeocodeResults(cached.geocodeResults);
            setShowSuggestions(
              cached.suggestions.length > 0 || cached.geocodeResults.length > 0,
            );
            setNoResults(
              cached.suggestions.length === 0 &&
                cached.geocodeResults.length === 0,
            );
            setDisplayLimit(PAGE_SIZE);
            setHasMoreResults(cached.hasMoreResults);
            setIsSearching(false);
            return;
          }
        }

        // Services-only mode: keyword search for service spots
        if (activeLayerMode === "services") {
          logger.log("[SearchBar] Services mode search:", trimmedQuery);

          // Local search as fallback/supplement
          const storeResults =
            offset === 0 ? performServiceSearch(trimmedQuery) : [];

          const serviceItemResults = await searchWithMenuItems(
            trimmedQuery,
            undefined,
            userLocation,
            100,
            PAGE_SIZE,
            offset,
            "services",
          );

          // Combine: prioritize API results (sorted Items > Spots) THEN local matches
          // We filter storeResults to avoid duplicates if they appear in API results
          const apiIds = new Set(
            serviceItemResults.map(
              (r) => r.restaurant?.id || r.serviceItem?.spotId,
            ),
          );
          const uniqueStoreResults = storeResults.filter(
            (r) => !apiIds.has(r.restaurant?.id),
          );

          const combinedResults =
            offset === 0
              ? [...serviceItemResults, ...uniqueStoreResults]
              : serviceItemResults;

          if (requestId !== latestSearchRequestIdRef.current) return;
          setSuggestions((prev) =>
            isLoadMore
              ? appendUniqueResults(prev, combinedResults)
              : combinedResults,
          );

          if (offset === 0) {
            setGeocodeResults([]);
            setShowSuggestions(combinedResults.length > 0);
            setNoResults(combinedResults.length === 0);
            setCachedSearch(cacheKey, {
              suggestions: combinedResults,
              geocodeResults: [],
              hasMoreResults: serviceItemResults.length >= PAGE_SIZE,
            });
          }

          setHasMoreResults(serviceItemResults.length >= PAGE_SIZE);
          setIsSearching(false);
          return;
        }

        // Check if the query is just a budget number (e.g., "100", "50", "₱200", "50 pesos")
        const budgetOnlyMatch = trimmedQuery.match(
          /^[₱]?(\d+(?:\.\d{1,2})?)(\s*(pesos?|php))?$/i,
        );
        const isBudgetOnlySearch = budgetOnlyMatch !== null;

        let results: SearchResult[] = [];
        let places: GeocodingFeature[] = [];

        if (isBudgetOnlySearch) {
          // User entered just a budget amount - search for meals within that budget
          const budgetAmount = parseFloat(budgetOnlyMatch![1]);

          results = await searchByBudget(
            budgetAmount,
            userLocation,
            PAGE_SIZE,
            showCampusServices,
            offset, // Pass offset
          );
        } else {
          // Regular search with optional budget extracted from query
          const budgetMatch = trimmedQuery.match(/(\d+(?:\.\d{1,2})?)/);
          const searchBudget = budgetMatch
            ? parseFloat(budgetMatch[1])
            : maxBudget;

          const textQuery = trimmedQuery
            .replace(/[₱]?\d+(?:\.\d{1,2})?/g, "")
            .trim();

          results = await searchWithMenuItems(
            textQuery || trimmedQuery,
            searchBudget,
            userLocation,
            100,
            PAGE_SIZE,
            offset, // Pass offset
            activeLayerMode,
          );

          // Only search places on first page
          if (offset === 0 && !isLoadMore) {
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
                  places = geocodeResult.data.slice(0, 3);
                  setGeocodeResults(places);
                } else {
                  setGeocodeResults([]);
                }
              } catch (geoError) {
                logger.warn("[SearchBar] Geocoding failed:", geoError);
                setGeocodeResults([]);
              }
            } else {
              // Clear stale place suggestions when query is not location-like.
              setGeocodeResults([]);
            }
          }
        }

        // Local fallback only on first page and if no API results
        if (
          offset === 0 &&
          results.length === 0 &&
          !isBudgetOnlySearch &&
          places.length === 0
        ) {
          logger.log(
            "[SearchBar] API returned no results, trying local search",
          );
          results = performLocalSearch(query);
        }

        if (requestId !== latestSearchRequestIdRef.current) return;
        setSuggestions((prev) =>
          isLoadMore ? appendUniqueResults(prev, results) : results,
        );

        if (offset === 0) {
          setShowSuggestions(results.length > 0 || places.length > 0);
          setNoResults(results.length === 0 && places.length === 0);
          setDisplayLimit(PAGE_SIZE); // Reset display limit
          setCachedSearch(cacheKey, {
            suggestions: results,
            geocodeResults: places,
            hasMoreResults: results.length >= PAGE_SIZE,
          });
        }

        setHasMoreResults(results.length >= PAGE_SIZE);
      } catch (_error) {
        if (requestId !== latestSearchRequestIdRef.current) return;
        if (!isLoadMore) {
          const localResults =
            activeLayerMode === "services"
              ? performServiceSearch(query)
              : performLocalSearch(query);
          setSuggestions(localResults);
          setGeocodeResults([]);
          setShowSuggestions(localResults.length > 0);
          setNoResults(localResults.length === 0);
          setHasMoreResults(false);
        }
      } finally {
        if (requestId === latestSearchRequestIdRef.current) {
          setIsSearching(false);
        }
      }
    },
    [
      userLocation,
      maxBudget,
      activeLayerMode,
      onLocationSelect,
      performServiceSearch,
      performLocalSearch,
      showCampusServices,
      PAGE_SIZE,
      appendUniqueResults,
      getSearchCacheKey,
      getCachedSearch,
      setCachedSearch,
    ],
  );

  // Debounced search
  useEffect(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (deferredBudget.trim() === "") {
      setSuggestions([]);
      setShowSuggestions(false);
      setIsSearching(false);
      setNoResults(false);
      return () => {
        // Cleanup function for empty budget case
      };
    }

    debounceTimer.current = setTimeout(() => {
      performSearch(deferredBudget);
    }, 300); // 300ms debounce

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [deferredBudget, performSearch]);

  // Keep cache fresh when map data changes without force-refreshing user scroll state.
  useEffect(() => {
    searchCacheRef.current.clear();
  }, [allSpots]);

  // Soft-sync visible results with latest spot fields to reflect realtime map updates
  // without resetting list pagination/scroll position.
  useEffect(() => {
    if (!deferredBudget.trim()) return;

    setSuggestions((prev) => {
      let hasChanges = false;
      const next = prev.map((result): SearchResult => {
        if (!result.restaurant?.id) return result;

        const latestSpot = allSpotsById.get(result.restaurant.id);
        if (!latestSpot) return result;

        const nextRestaurant = {
          ...result.restaurant,
          ...latestSpot,
          matchReason: result.restaurant.matchReason,
        } as DiningSpot & { matchReason: string };

        if (
          nextRestaurant.name === result.restaurant.name &&
          nextRestaurant.min_price === result.restaurant.min_price &&
          nextRestaurant.average_rating === result.restaurant.average_rating &&
          nextRestaurant.is_visible === result.restaurant.is_visible
        ) {
          return result;
        }

        hasChanges = true;
        return {
          ...result,
          restaurant: nextRestaurant,
        };
      });

      return hasChanges ? next : prev;
    });
  }, [allSpotsById, deferredBudget]);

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
      // Find the full spot object to ensure we have all required fields for UnifiedSpot
      const fullSpot = allSpots.find((s) => s.id === result.restaurant!.id);
      if (fullSpot) {
        onRestaurantSelect(fullSpot);
      } else {
        // Fallback for results from API that might not be in allSpots yet
        onRestaurantSelect({
          ...result.restaurant,
          spot_type: "dining",
        } as UnifiedSpot);
      }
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
        onRestaurantSelect(restaurant, result.menuItem.id);
      }
    } else if (
      result.type === "service_item" &&
      result.serviceItem &&
      onRestaurantSelect
    ) {
      const spot = allSpots.find((s) => s.id === result.serviceItem!.spotId);
      if (spot) {
        // Pass the highlighted item ID so the map/sheet can show it prominently
        onRestaurantSelect({
          ...spot,
          _highlightedServiceItemId: result.serviceItem.id,
        } as UnifiedSpot & { _highlightedServiceItemId: string });
      }
    }

    setTimeout(() => {
      isSelectingRef.current = false;
    }, 100);
  };

  const handleLoadMore = useCallback(async () => {
    // Prevent multiple simultaneous fetches
    if (isLoadingMoreRef.current) return;

    // Reveal already-fetched hidden items first
    if (suggestions.length > displayLimit) {
      setDisplayLimit((prev) => prev + PAGE_SIZE);
      return;
    }

    // Don't fetch if backend has no more pages
    if (!hasMoreResults) return;

    isLoadingMoreRef.current = true;
    const currentCount = suggestions.length;

    try {
      await performSearch(budget, currentCount);
      // Only increase display limit after successful fetch
      setDisplayLimit((prev) => prev + PAGE_SIZE);
    } catch (error) {
      logger.error("Error loading more results", error);
    } finally {
      isLoadingMoreRef.current = false;
    }
  }, [
    suggestions.length,
    displayLimit,
    hasMoreResults,
    budget,
    performSearch,
    PAGE_SIZE,
  ]);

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
    if (value.trim()) {
      setShowHistory(false);
    }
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

    // Keep suggestions open for active queries so users can scroll like Google search.
    if (budget.trim().length > 0) {
      setShowHistory(false);
      return;
    }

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

  const handleSubmitSearch = useCallback(() => {
    const query = deferredBudget.trim();
    if (!query) return;

    // Prevent blur timing from collapsing overlay right after enter key.
    isSelectingRef.current = true;
    setShowHistory(false);
    setNoResults(false);
    setShowSuggestions(true);
    Keyboard.dismiss();
    void performSearch(query, 0);

    setTimeout(() => {
      isSelectingRef.current = false;
    }, 420);
  }, [deferredBudget, performSearch]);

  const isLikelyLocationQuery = useMemo(() => {
    const query = deferredBudget.trim().toLowerCase();
    if (!query) return false;
    return (
      /(?:street|st\.|road|rd\.|avenue|ave|building|gate|barangay|brgy|hall|library|park)/i.test(
        query,
      ) || /(?:near|beside|across|opposite|around)\b/i.test(query)
    );
  }, [deferredBudget]);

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
        onSubmitEditing={handleSubmitSearch}
      />

      {activeLayerMode === "services" &&
        !deferredBudget.trim() &&
        !showSuggestions &&
        !showHistory && (
          <ServiceCategoryFilters
            onCategoryPress={handleServiceCategoryPress}
          />
        )}

      {noResults && deferredBudget.trim().length > 0 && !isSearching ? (
        <NoResults
          query={deferredBudget}
          activeLayerMode={activeLayerMode}
          isBudgetSearch={/^[₱]?\d+(?:\.\d{1,2})?$/.test(deferredBudget.trim())}
          isLocationQuery={isLikelyLocationQuery}
        />
      ) : null}

      {isSearching && deferredBudget.trim().length > 0 && !showSuggestions ? (
        <SearchSuggestionsSkeleton />
      ) : null}

      {showHistory && searchHistory.length > 0 ? (
        <SearchHistory
          history={searchHistory}
          onItemPress={handleHistoryItemPress}
          onRemoveItem={removeFromHistory}
          onClearAll={clearHistory}
        />
      ) : null}

      {showSuggestions &&
      (suggestions.length > 0 || geocodeResults.length > 0) ? (
        <SearchSuggestions
          suggestions={suggestions}
          geocodeResults={geocodeResults}
          budget={deferredBudget}
          displayLimit={displayLimit}
          onSuggestionPress={handleSuggestionPress}
          onPlaceSelect={handlePlaceSelect}
          onLoadMore={handleLoadMore}
          keyboardVisible={isKeyboardVisible}
        />
      ) : null}
    </>
  );
}

function areSearchBarPropsEqual(
  prev: SearchBarProps,
  next: SearchBarProps,
): boolean {
  if (prev.budget !== next.budget) return false;
  if (prev.maxBudget !== next.maxBudget) return false;
  if (prev.dismissOverlaySignal !== next.dismissOverlaySignal) return false;
  if (prev.onBudgetChange !== next.onBudgetChange) return false;
  if (prev.onRestaurantSelect !== next.onRestaurantSelect) return false;
  if (prev.onFilterPress !== next.onFilterPress) return false;
  if (prev.onLocationSelect !== next.onLocationSelect) return false;
  if (prev.onToggleSuggestions !== next.onToggleSuggestions) return false;

  const prevLat = prev.userLocation?.latitude;
  const prevLng = prev.userLocation?.longitude;
  const nextLat = next.userLocation?.latitude;
  const nextLng = next.userLocation?.longitude;
  if (prevLat !== nextLat || prevLng !== nextLng) return false;

  return prev.allSpots === next.allSpots;
}

export default memo(SearchBar, areSearchBarPropsEqual);
