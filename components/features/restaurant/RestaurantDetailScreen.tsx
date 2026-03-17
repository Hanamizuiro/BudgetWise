import OptimizedImage from "@/components/common/OptimizedImage";
import ReportModalComponent from "@/components/common/ReportModal";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import MenuTab from "@/components/features/restaurant/tabs/MenuTab";
import OverviewTab from "@/components/features/restaurant/tabs/OverviewTab";
import ReviewsTab from "@/components/features/restaurant/tabs/ReviewsTab";
import ServiceItemsTab from "@/components/features/restaurant/tabs/ServiceItemsTab";
import VisitedSurveyModal from "@/components/features/restaurant/VisitedSurveyModal";
import ReviewForm from "@/components/features/reviews/ReviewForm";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { TIMING } from "@/constants/config";
import { useAuth } from "@/contexts/AuthContext";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useMapFocus } from "@/contexts/MapFocusContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { trackSpotView } from "@/services/analyticsService";
import { type RealtimePayload } from "@/services/realtimeSync";
import {
  DiningSpot,
  getDiningSpotById,
  getDiningSpotLivePriceRange,
  getDiningSpotMenuItemIds,
} from "@/services/restaurantService";
import { getSchoolEmailStatus } from "@/services/schoolEmailService";
import { supabase } from "@/services/supabase";
import { getMyLatestVisitFeedback } from "@/services/visitFeedbackService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { getVersionedImageUrl } from "@/utils/image";
import { logger } from "@/utils/logger";
import { navigateToTab } from "@/utils/router";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Header animation constants
const HEADER_MAX_HEIGHT = 220;
const HEADER_MIN_HEIGHT = 120;
const HEADER_SCROLL_DISTANCE = HEADER_MAX_HEIGHT - HEADER_MIN_HEIGHT;

interface RestaurantDetailScreenProps {
  spot: DiningSpot;
  onClose: () => void;
  onSpotUpdate?: (updatedSpot: DiningSpot) => void; // Callback to notify parent of updates
  onLocateOnMap?: () => void;
  initialTab?: TabType; // Initial tab to open
  highlightedMenuItemId?: string; // Menu item to highlight
  highlightedServiceItemId?: string; // Service item to highlight
}

type TabType = "overview" | "menu" | "reviews" | "services";

export default function RestaurantDetailScreen({
  spot: initialSpot,
  onClose,
  onSpotUpdate,
  onLocateOnMap,
  initialTab = "overview",
  highlightedMenuItemId,
  highlightedServiceItemId,
}: RestaurantDetailScreenProps) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { focusOnSpot } = useMapFocus();
  const insets = useSafeAreaInsets();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [reviewFormVisible, setReviewFormVisible] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editingReview, setEditingReview] = useState<any>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [spot, setSpot] = useState<DiningSpot>(initialSpot);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [visitedModalVisible, setVisitedModalVisible] = useState(false);
  const [hasVisitedFeedback, setHasVisitedFeedback] = useState(false);
  const [canPlacePickupOrder, setCanPlacePickupOrder] = useState(false);
  const [hasAssignedOwnerForPickup, setHasAssignedOwnerForPickup] =
    useState(false);
  const lastTrackedSpotIdRef = useRef<string | null>(null);
  const visitedAccent = theme.colors.success || theme.colors.primary;
  const visitedSoftBackground =
    theme.colors.successBackground || `${visitedAccent}22`;
  const visitedOnAccent = theme.isDark ? "#052E16" : "#FFFFFF";
  const elevatedCardStyle = {
    borderColor: theme.colors.border,
    shadowColor: theme.colors.shadow || "#000",
    shadowOpacity: theme.isDark ? 0.26 : 0.08,
  };

  // Refs for async safety
  const isMountedRef = useRef(true);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scrollViewRef = useRef<any>(null);
  const tabContentYRef = useRef(0);
  const refreshWithLivePriceRef = useRef(false);
  const menuItemIdsRef = useRef<Set<string>>(new Set());

  // Scroll animation
  const scrollY = useRef(new Animated.Value(0)).current;

  // Animated header translateY to collapse the hero (native-driver friendly)
  const _headerTranslateY = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_DISTANCE],
    outputRange: [0, -HEADER_SCROLL_DISTANCE],
    extrapolate: "clamp",
  });

  // Animated image scale for parallax effect
  const imageScale = scrollY.interpolate({
    inputRange: [-100, 0, HEADER_SCROLL_DISTANCE],
    outputRange: [1.3, 1, 0.9],
    extrapolate: "clamp",
  });

  // Animated image opacity
  const imageOpacity = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_DISTANCE / 2, HEADER_SCROLL_DISTANCE],
    outputRange: [1, 0.8, 0.6],
    extrapolate: "clamp",
  });

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: true },
  );

  // Animated opacity for the sticky header title (appears after main title scrolls away)
  const headerTitleOpacity = scrollY.interpolate({
    inputRange: [HEADER_SCROLL_DISTANCE, HEADER_SCROLL_DISTANCE + 40],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  // Animated background for the header container
  const headerBgOpacity = scrollY.interpolate({
    inputRange: [HEADER_SCROLL_DISTANCE, HEADER_SCROLL_DISTANCE + 40],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Update spot when initialSpot changes (e.g., when opening modal with different restaurant)
  useEffect(() => {
    setSpot(initialSpot);

    // Fetch fresh data to ensure we have price_range_text
    const fetchFreshData = async () => {
      const updatedSpot = await getDiningSpotById(initialSpot.id);
      if (updatedSpot && isMountedRef.current) {
        setSpot(updatedSpot);
      }
    };

    fetchFreshData();
  }, [initialSpot]);

  useEffect(() => {
    let active = true;
    const loadMenuItemIds = async () => {
      const itemIds = await getDiningSpotMenuItemIds(initialSpot.id);
      if (!active) return;
      menuItemIdsRef.current = new Set(itemIds);
    };

    void loadMenuItemIds();

    return () => {
      active = false;
    };
  }, [initialSpot.id]);

  const refreshMyVisitedState = useCallback(async () => {
    if (!user?.id || !spot?.id) return;
    const existing = await getMyLatestVisitFeedback(user.id, spot.id);
    if (isMountedRef.current) {
      setHasVisitedFeedback(!!existing);
    }
  }, [user?.id, spot?.id]);

  const refreshSpotData = useCallback(
    async (includeLivePrice = false) => {
      const freshSpot = await getDiningSpotById(spot.id, { bypassCache: true });
      if (freshSpot && isMountedRef.current) {
        let nextSpot: DiningSpot = freshSpot;

        if (includeLivePrice) {
          const [livePriceRange, menuItemIds] = await Promise.all([
            getDiningSpotLivePriceRange(spot.id),
            getDiningSpotMenuItemIds(spot.id),
          ]);
          menuItemIdsRef.current = new Set(menuItemIds);
          if (livePriceRange && isMountedRef.current) {
            nextSpot = {
              ...freshSpot,
              min_price: livePriceRange.min_price,
              max_price: livePriceRange.max_price,
              price_range_text: livePriceRange.price_range_text,
            };
          }
        }

        setSpot(nextSpot);
        if (onSpotUpdate) {
          onSpotUpdate(nextSpot);
        }
      }
    },
    [onSpotUpdate, spot.id],
  );

  const handleRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      if (payload.table === "dining_spots") {
        const updatedSpotData = payload.new as DiningSpot | null;
        if (updatedSpotData && isMountedRef.current) {
          setSpot((prev) => ({ ...prev, ...updatedSpotData }));
        }
        logger.log(
          "[RestaurantDetailScreen] Spot updated, refreshing data:",
          payload.eventType,
        );
        return;
      }

      if (payload.table === "reviews") {
        logger.log(
          "[RestaurantDetailScreen] Review updated, refreshing data:",
          payload.eventType,
        );
        return;
      }

      if (
        payload.table === "menu_items" ||
        payload.table === "menu_sections" ||
        payload.table === "menu_item_variants" ||
        payload.table === "service_items"
      ) {
        refreshWithLivePriceRef.current = true;
        return;
      }

      if (payload.table === "campus_services") {
        const campusService = (payload.new || payload.old) as Record<
          string,
          unknown
        > | null;
        if (!isMountedRef.current) return;
        setSpot((prev) => ({ ...prev, ...(campusService as object) }));
        return;
      }

      if (payload.table === "visit_feedback") {
        const row = (payload.new || payload.old) as {
          user_id?: string | null;
        } | null;
        if (user?.id && row?.user_id && row.user_id !== user.id) return;
        void refreshMyVisitedState();
      }
    },
    [refreshMyVisitedState, user?.id],
  );

  const shouldRefreshFromRealtime = useCallback(
    (payload: RealtimePayload) => {
      if (
        payload.table === "campus_services" ||
        payload.table === "visit_feedback"
      ) {
        return false;
      }
      if (payload.table === "service_items") {
        const serviceItem = (payload.new || payload.old) as {
          dining_spot_id?: string | null;
          campus_service_id?: string | null;
        } | null;
        return (
          serviceItem?.dining_spot_id === spot.id ||
          serviceItem?.campus_service_id === spot.id
        );
      }
      if (payload.table === "menu_item_variants") {
        const variant = (payload.new || payload.old) as {
          menu_item_id?: string | null;
        } | null;
        if (!variant?.menu_item_id) return false;
        const menuItemIds = menuItemIdsRef.current;
        if (menuItemIds.size === 0) return true;
        return menuItemIds.has(variant.menu_item_id);
      }
      return true;
    },
    [spot.id],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!spot.id,
    debounceMs: 300,
    subscriptions: [
      { table: "dining_spots", filter: `id=eq.${spot.id}` },
      { table: "reviews", filter: `dining_spot_id=eq.${spot.id}` },
      { table: "campus_services", filter: `id=eq.${spot.id}` },
      { table: "service_items" },
      { table: "visit_feedback", filter: `dining_spot_id=eq.${spot.id}` },
    ],
    onEvent: handleRealtimeEvent,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      const includeLivePrice = refreshWithLivePriceRef.current;
      refreshWithLivePriceRef.current = false;
      void refreshSpotData(includeLivePrice);
    },
  });

  useDomainRealtime({
    domain: "menu",
    enabled: !!spot.id,
    bufferMs: 300,
    subscriptions: [
      { table: "menu_items", filter: `dining_spot_id=eq.${spot.id}` },
      { table: "menu_sections", filter: `dining_spot_id=eq.${spot.id}` },
      { table: "menu_item_variants" },
    ],
    onEvent: handleRealtimeEvent,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      const includeLivePrice = refreshWithLivePriceRef.current;
      refreshWithLivePriceRef.current = false;
      void refreshSpotData(includeLivePrice);
    },
  });

  // Refresh spot data when reviews are updated
  useEffect(() => {
    const refreshSpotData = async () => {
      const updatedSpot = await getDiningSpotById(spot.id);
      if (updatedSpot && isMountedRef.current) {
        // Only update rating-related fields, preserve all other existing data like foodpanda_url
        setSpot((prevSpot) => ({
          ...prevSpot,
          average_rating: updatedSpot.average_rating,
          total_reviews: updatedSpot.total_reviews,
        }));
      }
    };

    if (refreshKey > 0) {
      refreshSpotData();
    }
  }, [refreshKey, spot.id]);

  useEffect(() => {
    refreshMyVisitedState();
  }, [refreshMyVisitedState]);

  useEffect(() => {
    let active = true;

    const loadPickupEligibility = async () => {
      if (!user?.id) {
        if (active) setCanPlacePickupOrder(false);
        return;
      }

      const status = await getSchoolEmailStatus();
      if (active) {
        setCanPlacePickupOrder(status.canPlacePickupOrder);
      }
    };

    void loadPickupEligibility();
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let active = true;

    const resolveOwnerAssignment = async () => {
      if ("service_category" in spot) {
        if (active) setHasAssignedOwnerForPickup(false);
        return;
      }

      const isPickupDisabled =
        "pickup_orders_enabled" in spot && spot.pickup_orders_enabled === false;
      isPickupDisabledByOwnerRef.current = isPickupDisabled;

      let ownerId =
        "owner_id" in spot && typeof spot.owner_id === "string"
          ? spot.owner_id.trim()
          : "";

      if (!ownerId) {
        const { data: ownerRow } = await supabase
          .from("dining_spots")
          .select("owner_id, pickup_orders_enabled")
          .eq("id", spot.id)
          .maybeSingle();

        ownerId =
          ownerRow && typeof ownerRow.owner_id === "string"
            ? ownerRow.owner_id.trim()
            : "";

        // If the database row says pickup is disabled, set our local ref so handlePickupPress knows
        if (ownerRow && ownerRow.pickup_orders_enabled === false) {
          isPickupDisabledByOwnerRef.current = true;
        }
      }

      if (active) setHasAssignedOwnerForPickup(ownerId.length > 0);
    };

    void resolveOwnerAssignment();

    return () => {
      active = false;
    };
  }, [spot]);

  useEffect(() => {
    if (!spot?.id) return;
    if (lastTrackedSpotIdRef.current === spot.id) return;
    lastTrackedSpotIdRef.current = spot.id;
    void trackSpotView(spot.id, "direct");
  }, [spot?.id]);

  const handleToggleFavorite = async () => {
    setIsTogglingFavorite(true);
    try {
      await toggleFavorite({ ...spot, spot_type: "dining" });
    } catch (error) {
      logger.error("[RestaurantDetail] Failed to toggle favorite:", error);
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  const handleNavigate = () => {
    logger.log('[RestaurantDetail] "Locate on Map" pressed for:', {
      id: spot.id,
      name: spot.name,
      latitude: spot.latitude,
      longitude: spot.longitude,
    });

    // Ask the map to focus on this restaurant the next time it is visible
    focusOnSpot({
      spotId: spot.id,
      latitude: spot.latitude,
      longitude: spot.longitude,
      spotName: spot.name,
    });

    // Close the modal to avoid stacking multiple screens
    onClose();

    // Give the modal a moment to animate closed, then jump to the map tab
    const navigateToMapTab = () => {
      if (onLocateOnMap) {
        onLocateOnMap();
      } else {
        navigateToTab("/(tabs)/map");
      }
    };

    setTimeout(navigateToMapTab, TIMING.ANIMATION_SHORT);
  };

  const handleOpenFoodPanda = async () => {
    if (!spot.foodpanda_url) return;

    const normalized = spot.foodpanda_url.startsWith("http")
      ? spot.foodpanda_url
      : `https://${spot.foodpanda_url}`;

    try {
      const canOpen = await Linking.canOpenURL(normalized);
      if (canOpen) {
        await Linking.openURL(normalized);
      }
    } catch (error) {
      logger.error("Failed to open Foodpanda link:", error);
    }
  };

  const isPickupDisabledByOwnerRef = useRef(false);

  const handlePickupPress = () => {
    if ("service_category" in spot) return;
    const currentSpot = spot;

    const openPickupIfAllowed = async () => {
      let ownerId =
        "owner_id" in currentSpot && typeof currentSpot.owner_id === "string"
          ? currentSpot.owner_id.trim()
          : "";

      if (!ownerId) {
        const { data: ownerRow } = await supabase
          .from("dining_spots")
          .select("owner_id")
          .eq("id", currentSpot.id)
          .maybeSingle();
        ownerId =
          ownerRow && typeof ownerRow.owner_id === "string"
            ? ownerRow.owner_id.trim()
            : "";
      }

      if (!ownerId) {
        showAlert({
          title: "Pickup Unavailable",
          message:
            "This stall has no assigned owner yet, so pickup ordering is disabled.",
          icon: "storefront-outline",
          buttons: [{ text: "OK", style: "default" }],
        });
        return;
      }

      if (isPickupDisabledByOwnerRef.current) {
        showAlert({
          title: "Pickup Off",
          message: "Pickup orders are currently disabled by the stall owner.",
          icon: "bag-remove-outline",
          buttons: [{ text: "OK", style: "default" }],
        });
        return;
      }

      if (!canPlacePickupOrder) {
        showAlert({
          title: "Pickup Locked",
          message:
            "Verify or link your @ms.bulsu.edu.ph school email in Settings to place pickup orders.",
          icon: "lock-closed",
          buttons: [{ text: "OK", style: "default" }],
        });
        return;
      }

      onClose();
      setTimeout(() => {
        router.push({
          pathname: "/pickup-kiosk",
          params: { spotId: currentSpot.id, spotName: currentSpot.name },
        });
      }, TIMING.ANIMATION_SHORT);
    };

    void openPickupIfAllowed();
  };

  const handleReviewSuccess = async () => {
    // 1. Immediate UI Feedback: Close form and switch to reviews tab
    setEditingReview(null);
    setActiveTab("reviews");

    // 2. Trigger immediate reviews list refresh (to show the new review)
    setRefreshKey((prev) => prev + 1);

    // 3. Delayed Background Update: detailed spot stats (ratings count)
    // Wait for database triggers to update the materialized views/stats
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // Refresh spot data - only update rating fields to preserve other data
    const updatedSpot = await getDiningSpotById(spot.id);
    if (updatedSpot) {
      // Create updated spot with preserved data
      const newSpot = {
        ...spot,
        average_rating: updatedSpot.average_rating,
        total_reviews: updatedSpot.total_reviews,
      };

      // Update local state for ratings
      if (isMountedRef.current) {
        setSpot(newSpot);

        // Notify parent component of the update
        if (onSpotUpdate) {
          onSpotUpdate(newSpot);
        }
      }
    }

    // Schedule a final refresh to catch any delayed consistency
    if (isMountedRef.current) {
      setTimeout(() => {
        if (isMountedRef.current) {
          setRefreshKey((prev) => prev + 1);
        }
      }, 2500);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleWriteReview = (existingReview?: any) => {
    setEditingReview(existingReview || null);
    setReviewFormVisible(true);
  };

  const handleScrollTo = useCallback((y: number) => {
    // We want to scroll so the item is below the sticky header
    // Use a small delay to ensure layout is settled after tab switch
    setTimeout(() => {
      if (scrollViewRef.current) {
        // Offset for sticky header (approx height of tab bar)
        const offset = 80;
        const targetY = (tabContentYRef.current || 0) + y - offset;

        logger.log("[RestaurantDetail] Scrolling to absolute y:", targetY);
        scrollViewRef.current.scrollTo({
          y: targetY,
          animated: true,
        });
      }
    }, 100);
  }, []);

  // Define all possible tabs
  const allTabs: { id: TabType; label: string; icon: string }[] = [
    { id: "overview", label: "Overview", icon: "information-circle-outline" },
    { id: "menu", label: "Menu", icon: "restaurant-outline" },
    { id: "reviews", label: "Reviews", icon: "star-outline" },
  ];

  // Filter tabs based on spot type
  // Campus services: show overview + services tab (if has_items is true)
  // Dining spots: show all tabs
  const isCampusService = "service_category" in spot;
  const tabs = isCampusService
    ? [
        {
          id: "overview" as TabType,
          label: "Overview",
          icon: "information-circle-outline",
        },
        ...(((spot as DiningSpot & { has_items?: boolean }).has_items ?? true)
          ? [
              {
                id: "services" as TabType,
                label: "Services",
                icon: "list-outline",
              },
            ]
          : []),
        {
          id: "reviews" as TabType,
          label: "Reviews",
          icon: "star-outline",
        },
      ]
    : allTabs;

  const favorite = isFavorite(spot.id);

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {/* Main ScrollView */}
      <Animated.ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[2]} // The TabBar container is Child index 2
      >
        {/* Child 0: Hero Image section */}
        <View style={styles.heroWrapper}>
          <Animated.View
            style={[
              styles.heroContainer,
              {
                transform: [
                  {
                    translateY: scrollY.interpolate({
                      inputRange: [-HEADER_MAX_HEIGHT, 0, HEADER_MAX_HEIGHT],
                      outputRange: [
                        -HEADER_MAX_HEIGHT / 2,
                        0,
                        HEADER_MAX_HEIGHT * 0.75,
                      ],
                      extrapolate: "clamp",
                    }),
                  },
                ],
              },
            ]}
          >
            <Animated.View
              style={[
                styles.heroImageWrapper,
                {
                  transform: [{ scale: imageScale }],
                  opacity: imageOpacity,
                },
              ]}
            >
              <OptimizedImage
                source={
                  isValidImageUrl(spot.image_url)
                    ? (getVersionedImageUrl(spot.image_url, spot.updated_at) ??
                      spot.image_url!)
                    : require("@/assets/images/logo-bg.png")
                }
                style={styles.heroImage}
                contentFit="cover"
                fallbackIcon="restaurant"
                recyclingKey={`${spot.id}:${spot.updated_at || spot.image_url || "img"}`}
              />
            </Animated.View>
          </Animated.View>
        </View>

        {/* Child 1: Details wrapper */}
        <View
          style={[
            styles.detailsWrapper,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View style={styles.detailHeaderRow}>
            <View style={styles.titleContainer}>
              <Text
                style={[styles.detailTitle, { color: theme.colors.text }]}
                numberOfLines={2}
              >
                {spot.name}
              </Text>
              {!isCampusService && (
                <View style={styles.verificationBadge}>
                  <Ionicons
                    name="checkmark-circle"
                    size={14}
                    color={theme.colors.textInverse}
                  />
                  <Text
                    style={[
                      styles.verificationText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    SY 25-26
                  </Text>
                </View>
              )}
              <View style={styles.syncStatusRow}>
                <DomainSyncStatus domain="menu" />
              </View>
            </View>

            <SimplePressable
              style={[
                styles.headerIconButton,
                { backgroundColor: theme.colors.surface },
                elevatedCardStyle,
              ]}
              onPress={() => setReportModalVisible(true)}
            >
              <Ionicons
                name="flag-outline"
                size={18}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          </View>

          <View style={styles.actionRow}>
            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface },
                elevatedCardStyle,
              ]}
              onPress={handleToggleFavorite}
              disabled={isTogglingFavorite}
            >
              {isTogglingFavorite ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name={favorite ? "heart" : "heart-outline"}
                  size={20}
                  color={favorite ? "#FF4444" : theme.colors.textSecondary}
                />
              )}
              <Text
                style={[
                  styles.actionLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {favorite ? "Saved" : "Save"}
              </Text>
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface },
                elevatedCardStyle,
                hasVisitedFeedback && {
                  backgroundColor: visitedSoftBackground,
                  borderColor: visitedAccent,
                  borderWidth: 1.5,
                },
              ]}
              onPress={() => setVisitedModalVisible(true)}
            >
              <Ionicons
                name={
                  hasVisitedFeedback
                    ? "checkmark-circle"
                    : "checkmark-circle-outline"
                }
                size={20}
                color={
                  hasVisitedFeedback
                    ? visitedAccent
                    : theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.actionLabel,
                  {
                    color: hasVisitedFeedback
                      ? visitedOnAccent
                      : theme.colors.textSecondary,
                  },
                ]}
                numberOfLines={1}
              >
                Visited
              </Text>
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface },
                elevatedCardStyle,
              ]}
              onPress={handleNavigate}
            >
              <Ionicons
                name="navigate-outline"
                size={20}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.actionLabel,
                  { color: theme.colors.textSecondary },
                ]}
                numberOfLines={1}
              >
                Directions
              </Text>
            </SimplePressable>

            {"service_category" in spot ||
            !hasAssignedOwnerForPickup ||
            ("pickup_orders_enabled" in spot &&
              spot.pickup_orders_enabled === false) ? null : (
              <SimplePressable
                style={[
                  styles.actionCard,
                  { backgroundColor: theme.colors.surface },
                  elevatedCardStyle,
                ]}
                onPress={handlePickupPress}
              >
                <Ionicons
                  name="bag-handle-outline"
                  size={20}
                  color={theme.colors.textSecondary}
                />
                <Text
                  style={[
                    styles.actionLabel,
                    { color: theme.colors.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  Pickup
                </Text>
              </SimplePressable>
            )}

            {spot.foodpanda_url ? (
              <SimplePressable
                style={[
                  styles.actionCard,
                  { backgroundColor: theme.colors.surface },
                  elevatedCardStyle,
                ]}
                onPress={handleOpenFoodPanda}
              >
                <Ionicons name="fast-food-outline" size={20} color="#D70F64" />
                <Text
                  style={[styles.actionLabel, { color: "#D70F64" }]}
                  numberOfLines={1}
                >
                  Order
                </Text>
              </SimplePressable>
            ) : null}
          </View>
        </View>

        {/* Child 2: Tab Bar Container (Sticky) */}
        <View style={{ backgroundColor: theme.colors.background, zIndex: 10 }}>
          <View
            style={[
              styles.tabBar,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <SimplePressable
                  key={tab.id}
                  style={[
                    styles.tab,
                    isActive && {
                      backgroundColor: theme.colors.surface,
                      zIndex: 5,
                      shadowColor: theme.colors.shadow || "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: theme.isDark ? 0.3 : 0.14,
                      shadowRadius: 6,
                      elevation: 6,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                    },
                  ]}
                  onPress={() => setActiveTab(tab.id)}
                >
                  <Ionicons
                    name={tab.icon as keyof typeof Ionicons.glyphMap}
                    size={18}
                    color={
                      isActive ? theme.colors.text : theme.colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.tabLabel,
                      {
                        color: isActive
                          ? theme.colors.text
                          : theme.colors.textSecondary,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </SimplePressable>
              );
            })}
          </View>
        </View>

        {/* Child 3: Tab Content */}
        <View
          style={{ minHeight: 600 }}
          onLayout={(e) => {
            const y = e.nativeEvent.layout.y;
            if (y > 0) {
              tabContentYRef.current = y;
            }
          }}
        >
          {activeTab === "overview" && (
            <OverviewTab
              spot={spot}
              useBottomSheet={false}
              scrollEnabled={false}
            />
          )}
          {activeTab === "menu" && (
            <MenuTab
              restaurantId={spot.id}
              useBottomSheet={false}
              highlightedItemId={highlightedMenuItemId}
              scrollEnabled={false}
              onScrollTo={handleScrollTo}
            />
          )}
          {activeTab === "reviews" && (
            <ReviewsTab
              restaurantId={spot.id}
              onWriteReview={handleWriteReview}
              useBottomSheet={false}
              refreshTrigger={refreshKey}
              scrollEnabled={false}
              spotType={
                "service_category" in spot ? "campus_service" : "dining"
              }
            />
          )}
          {activeTab === "services" && (
            <ServiceItemsTab
              diningSpotId={spot.id}
              useBottomSheet={false}
              isAdmin={false}
              scrollEnabled={false}
              highlightedItemId={highlightedServiceItemId}
              onScrollTo={handleScrollTo}
            />
          )}
        </View>
      </Animated.ScrollView>

      {/* Floating Header (Absolute) */}
      <Animated.View
        style={[
          styles.floatingHeader,
          {
            paddingTop: insets.top,
            backgroundColor: theme.colors.surface,
            opacity: headerBgOpacity,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.floatingHeaderContent}>
          <Animated.Text
            style={[
              styles.headerTitleText,
              { color: theme.colors.text, opacity: headerTitleOpacity },
            ]}
          >
            {spot.name}
          </Animated.Text>
        </View>
      </Animated.View>

      {/* Floating Back Button (Always visible but styled differently on scroll) */}
      <SimplePressable
        onPress={onClose}
        style={[
          styles.floatingBackButton,
          {
            top: insets.top + 12,
            backgroundColor: theme.colors.background + "cc", // Semi-transparent based on theme
            borderColor: theme.colors.border,
            shadowColor: theme.colors.shadow || "#000",
            shadowOpacity: theme.isDark ? 0.34 : 0.15,
          },
          theme.shadows.md,
        ]}
      >
        <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
      </SimplePressable>

      <ReviewForm
        visible={reviewFormVisible}
        restaurantId={spot.id}
        restaurantName={spot.name}
        existingReview={editingReview}
        onClose={() => {
          setReviewFormVisible(false);
          setEditingReview(null);
        }}
        onSuccess={handleReviewSuccess}
      />

      <ReportModalComponent
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        targetType="restaurant"
        targetId={spot.id}
        targetName={spot.name}
      />

      <VisitedSurveyModal
        visible={visitedModalVisible}
        onClose={() => setVisitedModalVisible(false)}
        diningSpotId={spot.id}
        spotName={spot.name}
        spotType={"service_category" in spot ? "campus_service" : "dining"}
        onSubmitted={() => {
          setHasVisitedFeedback(true);
          refreshMyVisitedState();
        }}
      />

      {AlertComponent}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // Main Scroll View
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 120,
  },

  // Hero Image Section
  heroWrapper: {
    backgroundColor: "#000",
    height: HEADER_MAX_HEIGHT,
    overflow: "hidden",
  },
  heroContainer: {
    position: "relative",
    width: "100%",
    height: HEADER_MAX_HEIGHT,
  },
  heroImageWrapper: {
    width: "100%",
    height: "100%",
  },
  heroImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  gradientTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 100,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  gradientBottom: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 140,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  floatingHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 100,
    zIndex: 100,
    borderBottomWidth: 1,
    borderBottomColor: "transparent",
    justifyContent: "center",
  },
  floatingHeaderContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 60,
  },
  headerTitleText: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  floatingBackButton: {
    position: "absolute",
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 110,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  detailsWrapper: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
  },
  detailHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  syncStatusRow: {
    marginTop: 4,
  },
  titleContainer: {
    flex: 1,
    marginRight: 16,
  },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  detailTitle: {
    fontSize: 32, // Large Editorial Title
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 38,
    // Color handled in JSX: color: "#000", -> theme.colors.text
    marginBottom: 8,
  },
  verificationBadge: {
    marginTop: 0,
    marginBottom: 8,
    alignSelf: "flex-start",
    backgroundColor: "#43A047",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12, // Pill
    paddingVertical: 6,
    borderRadius: 100,
  },
  verificationText: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    width: "100%",
    flexWrap: "wrap",
    marginBottom: 6,
  },
  actionCard: {
    flexBasis: "22%",
    flexGrow: 1,
    minHeight: 66,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
    borderWidth: 1,
    borderColor: "transparent",
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.2,
    textAlign: "center",
  },
  detailMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 16,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    marginRight: 10,
    marginBottom: 10,
  },
  metaPillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  metaSecondaryText: {
    fontSize: 12,
    marginLeft: 4,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 4,
    marginBottom: 8,
  },
  addressText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    marginLeft: 6,
  },
  // Segmented Control Tab Bar
  tabBar: {
    flexDirection: "row",
    marginHorizontal: 24,
    marginBottom: 16,
    // Background color handled in JSX: backgroundColor: "#F3F4F6",
    borderRadius: 100,
    padding: 4,
    overflow: "visible",
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    marginHorizontal: 2,
    borderRadius: 100,
    zIndex: 1,
    // borderBottomWidth removed
  },
  tabLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 6,
    letterSpacing: 0.2,
  },
  tabContent: {
    flex: 1,
  },
  tabContentInner: {
    paddingHorizontal: 0, // Reset to 0, let items handle padding
    paddingBottom: 100,
  },
  floatingButtonContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 24,
    paddingTop: 20,
    backgroundColor: "transparent",
    alignItems: "center", // Center the button if needed, or keeping stretch
  },
  floatingLocateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    borderRadius: 100, // Fully rounded
    paddingHorizontal: 32,
    width: "100%",
    // Glow effect
    shadowColor: "#000", // or primary color
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  floatingButtonText: {
    marginLeft: 10,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});
