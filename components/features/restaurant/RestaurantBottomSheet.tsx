import ReportModalComponent from "@/components/common/ReportModal";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import MenuTab from "@/components/features/restaurant/tabs/MenuTab";
import OverviewTab from "@/components/features/restaurant/tabs/OverviewTab";
import ReviewsTab from "@/components/features/restaurant/tabs/ReviewsTab";
import ServiceItemsTab from "@/components/features/restaurant/tabs/ServiceItemsTab";
import VisitedSurveyModal from "@/components/features/restaurant/VisitedSurveyModal";
import ReviewForm from "@/components/features/reviews/ReviewForm";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { AnimatedTabTransition } from "@/components/ui/motion";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useJsThreadStallProfiler } from "@/hooks/useJsThreadStallProfiler";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useRenderProfiler } from "@/hooks/useRenderProfiler";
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
import {
  CampusServiceWithHighlight,
  DiningSpotWithHighlight,
  Review,
  UnifiedSpot,
  UnifiedSpotWithHighlight,
} from "@/types";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useRouter } from "expo-router";
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  View,
} from "react-native";

// Constants for collapsing header
const _IMAGE_MAX_HEIGHT = 180;

interface RestaurantBottomSheetProps {
  spot: UnifiedSpotWithHighlight | null;
  onGetDirections?: (spot: UnifiedSpot) => void;
  isLoadingDirections?: boolean;
  hasRoute?: boolean;
  onSpotUpdate?: (updatedSpot: UnifiedSpot) => void; // Callback to notify parent of updates
}

// Internal spot type that can be either a DiningSpot or the full UnifiedSpot
type InternalSpot = DiningSpot | UnifiedSpot | null;

type TabType = "overview" | "menu" | "reviews" | "services"; // 'discussion' commented out

function RestaurantBottomSheet({
  spot: initialSpot,
  onGetDirections,
  isLoadingDirections = false,
  hasRoute = false,
  onSpotUpdate,
}: RestaurantBottomSheetProps) {
  const { theme } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const [isDirectionsPending, setIsDirectionsPending] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("overview");
  const [reviewFormVisible, setReviewFormVisible] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [visitedModalVisible, setVisitedModalVisible] = useState(false);
  const [hasVisitedFeedback, setHasVisitedFeedback] = useState(false);
  const [hasVisitedIntent, setHasVisitedIntent] = useState(false);
  const [canPlacePickupOrder, setCanPlacePickupOrder] = useState(false);
  const [hasAssignedOwnerForPickup, setHasAssignedOwnerForPickup] =
    useState(false);
  const lastTrackedSpotIdRef = useRef<string | null>(null);
  const visitedAccent = theme.colors.success || theme.colors.primary;
  const visitedOnAccent = theme.isDark ? "#052E16" : "#FFFFFF";
  const isVisitedActive = hasVisitedFeedback || hasVisitedIntent;
  const elevatedCardStyle = {
    borderColor: theme.colors.border,
    shadowColor: theme.colors.shadow || "#000",
    shadowOpacity: theme.isDark ? 0.26 : 0.08,
  };
  const [spot, setSpot] = useState<InternalSpot>(initialSpot);
  const highlightedMenuItemId =
    initialSpot &&
    "spot_type" in initialSpot &&
    initialSpot.spot_type === "dining"
      ? (initialSpot as DiningSpotWithHighlight)._highlightedMenuItemId
      : undefined;

  const highlightedServiceItemId =
    initialSpot &&
    "spot_type" in initialSpot &&
    initialSpot.spot_type === "campus_service"
      ? (initialSpot as CampusServiceWithHighlight)._highlightedServiceItemId
      : undefined;

  useRenderProfiler("RestaurantBottomSheet", 8, {
    spotId: spot?.id ?? null,
    activeTab,
    reviewFormVisible,
    isLoadingDirections,
    hasRoute,
  });
  useJsThreadStallProfiler("RestaurantBottomSheet");

  // Track component mount state to prevent state updates after unmount
  const isMountedRef = useRef(true);

  // Cleanup mounted ref on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Safe state setter that checks mount state
  const safeSetSpot = useCallback(
    (spotOrUpdater: InternalSpot | ((prev: InternalSpot) => InternalSpot)) => {
      if (isMountedRef.current) {
        setSpot(spotOrUpdater);
      }
    },
    [],
  );

  // Auto-switch to menu tab if menu item is highlighted
  useEffect(() => {
    if (highlightedMenuItemId) {
      setActiveTab("menu");
    }
  }, [highlightedMenuItemId]);

  useEffect(() => {
    if (isLoadingDirections) {
      setIsDirectionsPending(true);
      return;
    }

    setIsDirectionsPending(false);
  }, [isLoadingDirections]);

  // Auto-switch to services tab if a campus service item is highlighted
  useEffect(() => {
    const isCampusService = spot && "service_category" in spot;
    if (
      highlightedServiceItemId &&
      isCampusService &&
      (spot as DiningSpot & { has_items?: boolean }).has_items
    ) {
      setActiveTab("services");
    }
  }, [highlightedServiceItemId, spot]);

  // Real-time sync refs
  const isSpotRefreshInProgressRef = useRef(false);
  const hasPendingSpotRefreshRef = useRef(false);
  const pendingPreferLivePriceRef = useRef(false);
  const menuItemIdsRef = useRef<Set<string>>(new Set());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bottomSheetRef = useRef<any>(null); // Ref for scrolling
  const [tabContentY, setTabContentY] = useState(0);

  const spotId = spot?.id;

  const refreshSpotData = useCallback(
    async (preferLivePrice = false) => {
      if (!spotId || !isMountedRef.current) return;

      const freshSpot = await getDiningSpotById(spotId);
      if (!freshSpot || !isMountedRef.current) return;

      let nextSpot: DiningSpot = freshSpot;

      if (preferLivePrice) {
        const [livePriceRange, menuItemIds] = await Promise.all([
          getDiningSpotLivePriceRange(spotId),
          getDiningSpotMenuItemIds(spotId),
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

      safeSetSpot(nextSpot);
      if (onSpotUpdate) {
        onSpotUpdate({ ...nextSpot, spot_type: "dining" });
      }
    },
    [spotId, onSpotUpdate, safeSetSpot],
  );

  useEffect(() => {
    if (!spotId || !spot || "service_category" in spot) {
      menuItemIdsRef.current = new Set();
      return;
    }

    let active = true;
    const loadMenuItemIds = async () => {
      const ids = await getDiningSpotMenuItemIds(spotId);
      if (!active) return;
      menuItemIdsRef.current = new Set(ids);
    };

    void loadMenuItemIds();
    return () => {
      active = false;
    };
  }, [spotId, spot]);

  const refreshMyVisitedState = useCallback(async () => {
    if (!user || !spotId) return;
    const existing = await getMyLatestVisitFeedback(user.id, spotId);
    if (isMountedRef.current) {
      setHasVisitedFeedback(!!existing);
    }
  }, [user, spotId]);

  const refreshSpotDataFromRealtime = useCallback(
    async (preferLivePrice = false) => {
      pendingPreferLivePriceRef.current =
        pendingPreferLivePriceRef.current || preferLivePrice;

      if (isSpotRefreshInProgressRef.current) {
        hasPendingSpotRefreshRef.current = true;
        return;
      }

      do {
        hasPendingSpotRefreshRef.current = false;
        isSpotRefreshInProgressRef.current = true;

        const nextPreferLivePrice = pendingPreferLivePriceRef.current;
        pendingPreferLivePriceRef.current = false;

        await refreshSpotData(nextPreferLivePrice);
        isSpotRefreshInProgressRef.current = false;
      } while (hasPendingSpotRefreshRef.current);
    },
    [refreshSpotData],
  );

  // Update local spot when initialSpot changes
  useEffect(() => {
    if (!initialSpot) return;
    safeSetSpot((prevSpot) => {
      if (!prevSpot || prevSpot.id !== initialSpot.id) {
        logger.log(
          "[RestaurantBottomSheet] Updating spot from props:",
          initialSpot.id,
        );
        return initialSpot;
      }

      // Prefer stable field comparisons over deep stringify to avoid JS thread cost.
      const hasMeaningfulChange =
        prevSpot.updated_at !== initialSpot.updated_at ||
        prevSpot.name !== initialSpot.name ||
        prevSpot.description !== initialSpot.description ||
        prevSpot.address !== initialSpot.address ||
        ("food_category" in prevSpot ? prevSpot.food_category : undefined) !==
          ("food_category" in initialSpot
            ? initialSpot.food_category
            : undefined) ||
        prevSpot.average_rating !== initialSpot.average_rating ||
        prevSpot.total_reviews !== initialSpot.total_reviews ||
        prevSpot.min_price !== initialSpot.min_price ||
        prevSpot.max_price !== initialSpot.max_price ||
        prevSpot.image_url !== initialSpot.image_url ||
        prevSpot.logo_image !== initialSpot.logo_image ||
        prevSpot.phone !== initialSpot.phone ||
        prevSpot.email !== initialSpot.email ||
        prevSpot.website !== initialSpot.website ||
        prevSpot.hours !== initialSpot.hours ||
        ("foodpanda_url" in prevSpot ? prevSpot.foodpanda_url : undefined) !==
          ("foodpanda_url" in initialSpot
            ? initialSpot.foodpanda_url
            : undefined) ||
        prevSpot.accepts_gcash !== initialSpot.accepts_gcash;

      return hasMeaningfulChange ? initialSpot : prevSpot;
    });
  }, [initialSpot, safeSetSpot]);

  const handleRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      if (!isMountedRef.current || !spotId) return;

      if (payload.table === "dining_spots") {
        logger.log(
          "[RestaurantBottomSheet] Spot updated, refreshing data:",
          payload.eventType,
        );
        return;
      }

      if (payload.table === "reviews") {
        logger.log(
          "[RestaurantBottomSheet] Review changed, refreshing spot ratings:",
          payload.eventType,
        );
        return;
      }

      if (
        payload.table === "menu_items" ||
        payload.table === "menu_sections" ||
        payload.table === "menu_item_variants"
      ) {
        logger.log(
          "[RestaurantBottomSheet] Menu changed, refreshing spot data:",
          payload.eventType,
        );
        pendingPreferLivePriceRef.current = true;
        return;
      }

      if (payload.table === "campus_services") {
        const campusService = (payload.new || payload.old) as Record<
          string,
          unknown
        > | null;
        safeSetSpot((prev) =>
          prev ? { ...prev, ...(campusService as object) } : prev,
        );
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
    [refreshMyVisitedState, safeSetSpot, spotId, user?.id],
  );

  const shouldRefreshFromRealtime = useCallback(
    (payload: RealtimePayload) => {
      if (!spotId) return false;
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
          serviceItem?.dining_spot_id === spotId ||
          serviceItem?.campus_service_id === spotId
        );
      }
      if (payload.table === "menu_item_variants") {
        if (spot && "service_category" in spot) return false;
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
    [spot, spotId],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!spotId,
    debounceMs: 260,
    subscriptions: spotId
      ? [
          { table: "dining_spots", filter: `id=eq.${spotId}` },
          { table: "reviews", filter: `dining_spot_id=eq.${spotId}` },
          { table: "service_items" },
          { table: "campus_services", filter: `id=eq.${spotId}` },
          { table: "visit_feedback", filter: `dining_spot_id=eq.${spotId}` },
        ]
      : [],
    onEvent: handleRealtimeEvent,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      const nextPreferLivePrice = pendingPreferLivePriceRef.current;
      pendingPreferLivePriceRef.current = false;
      void refreshSpotDataFromRealtime(nextPreferLivePrice);
    },
  });

  useDomainRealtime({
    domain: "menu",
    enabled: !!spotId,
    bufferMs: 260,
    subscriptions: spotId
      ? [
          { table: "menu_items", filter: `dining_spot_id=eq.${spotId}` },
          { table: "menu_sections", filter: `dining_spot_id=eq.${spotId}` },
          { table: "menu_item_variants" },
        ]
      : [],
    onEvent: handleRealtimeEvent,
    shouldRefresh: shouldRefreshFromRealtime,
    onRefresh: () => {
      const nextPreferLivePrice = pendingPreferLivePriceRef.current;
      pendingPreferLivePriceRef.current = false;
      void refreshSpotDataFromRealtime(nextPreferLivePrice);
    },
  });

  useEffect(() => {
    refreshMyVisitedState();
  }, [refreshMyVisitedState]);

  useEffect(() => {
    setHasVisitedIntent(false);
  }, [spotId]);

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

    loadPickupEligibility();
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let active = true;

    const resolveOwnerAssignment = async () => {
      if (!spot || "service_category" in spot) {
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

      // Some map/search payloads omit owner_id; verify against source of truth.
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
    void trackSpotView(spot.id, "map");
  }, [spot?.id]);

  const favorite = spot ? isFavorite(spot.id) : false;

  const handleOpenFoodPanda = async () => {
    if (!spot) return;
    // Check if spot has foodpanda_url (only DiningSpots have it)
    if (!("foodpanda_url" in spot) || !spot.foodpanda_url) return;

    const normalized = spot.foodpanda_url.startsWith("http")
      ? spot.foodpanda_url
      : `https://${spot.foodpanda_url}`;

    try {
      const canOpen = await Linking.canOpenURL(normalized);
      if (canOpen) {
        await Linking.openURL(normalized);
      }
    } catch (error) {
      logger.error(
        "[RestaurantBottomSheet] Failed to open Foodpanda link:",
        error,
      );
    }
  };

  const handleToggleFavorite = async () => {
    if (!spot) return;
    setIsTogglingFavorite(true);
    try {
      // Ensure spot has spot_type before toggling favorite
      const unifiedSpot: UnifiedSpot =
        "spot_type" in spot
          ? (spot as UnifiedSpot)
          : { ...spot, spot_type: "dining" as const };

      await toggleFavorite(unifiedSpot);
      // Silent success - no alert needed
    } catch (error) {
      logger.error("[RestaurantBottomSheet] Error toggling favorite:", error);
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  const isPickupDisabledByOwnerRef = useRef(false);

  const handlePickupPress = () => {
    if (!spot || "service_category" in spot) return;
    const currentSpot = spot;

    const openPickupIfAllowed = async () => {
      let ownerId =
        "owner_id" in currentSpot && typeof currentSpot.owner_id === "string"
          ? currentSpot.owner_id.trim()
          : "";

      // Some map/search payloads omit owner_id; verify against source of truth.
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

      router.push({
        pathname: "/pickup-kiosk",
        params: { spotId: currentSpot.id, spotName: currentSpot.name },
      });
    };

    void openPickupIfAllowed();
  };

  const handleReviewSuccess = () => {
    // Real-time subscription will handle updating ratings automatically
    // Just close the form and switch to reviews tab
    setEditingReview(null);
    setReviewFormVisible(false);
    setActiveTab("reviews");
  };

  const handleWriteReview = (existingReview?: Review) => {
    setEditingReview(existingReview || null);
    setReviewFormVisible(true);
  };

  // Callback for MenuTab to scroll the bottom sheet to a specific Y offset
  const handleScrollTo = useCallback(
    (y: number) => {
      // Scroll to tabContentY + itemY - offset (header height approx)
      if (bottomSheetRef.current) {
        bottomSheetRef.current.scrollTo({
          y: Math.max(tabContentY + y - 12, 0),
          animated: true,
        });
      }
    },
    [tabContentY],
  );

  const renderActiveTabContent = (currentSpot: Exclude<InternalSpot, null>) => {
    if (activeTab === "overview") {
      return <OverviewTab spot={currentSpot} />;
    }

    if (activeTab === "menu") {
      return (
        <MenuTab
          restaurantId={currentSpot.id}
          highlightedItemId={highlightedMenuItemId}
          scrollEnabled={false}
          onScrollTo={handleScrollTo}
          useBottomSheet={true}
        />
      );
    }

    if (activeTab === "reviews") {
      return (
        <ReviewsTab
          restaurantId={currentSpot.id}
          onWriteReview={handleWriteReview}
          spotType={
            "service_category" in currentSpot ? "campus_service" : "dining"
          }
        />
      );
    }

    if (activeTab === "services") {
      return (
        <ServiceItemsTab
          diningSpotId={currentSpot.id}
          useBottomSheet={true}
          isAdmin={false}
          highlightedItemId={highlightedServiceItemId}
          onScrollTo={handleScrollTo}
        />
      );
    }

    return null;
  };

  // Reordered: Overview, Menu, Reviews (Discussion commented out - no functionality yet)
  const allTabs: { id: TabType; label: string; icon: string }[] = useMemo(
    () => [
      { id: "overview", label: "Overview", icon: "information-circle-outline" },
      { id: "menu", label: "Menu", icon: "restaurant-outline" },
      { id: "reviews", label: "Reviews", icon: "star-outline" },
      // { id: 'discussion', label: 'Discussion', icon: 'chatbubbles-outline' },
    ],
    [],
  );

  // Filter tabs based on spot type
  // Campus services: show overview + services tab (if has_items is true) + reviews
  // Dining spots: show all tabs
  const tabs = useMemo(() => {
    if (!spot) return allTabs;
    const isCampusService = "service_category" in spot;
    if (isCampusService) {
      const hasItems =
        (spot as DiningSpot & { has_items?: boolean }).has_items ?? true;
      return [
        {
          id: "overview" as TabType,
          label: "Overview",
          icon: "information-circle-outline",
        },
        ...(hasItems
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
      ];
    }

    return allTabs;
  }, [spot, allTabs]);

  // If the current active tab isn't available for this spot (e.g. Services disabled),
  // force-switch back to Overview so the services content can't remain visible.
  useEffect(() => {
    if (!spot) return;
    const isActiveTabValid = tabs.some((t) => t.id === activeTab);
    if (!isActiveTabValid) {
      setActiveTab("overview");
    }
  }, [tabs, activeTab, spot]);

  if (!spot) {
    return null;
  }

  return (
    <>
      <BottomSheetScrollView
        ref={bottomSheetRef}
        style={{ backgroundColor: theme.colors.surface }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleContainer}>
            <View style={styles.headerTopRow}>
              <View style={styles.headerTitleTextWrap}>
                <Text
                  style={[styles.name, { color: theme.colors.text }]}
                  numberOfLines={3}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {spot.name}
                </Text>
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

            {/* Verification Badge */}
            <View
              style={[
                styles.verificationBadge,
                { backgroundColor: theme.colors.primary },
              ]}
            >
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
            <View style={styles.syncStatusRow}>
              <DomainSyncStatus domain="menu" />
            </View>
          </View>

          {/* Action Row - Card Style */}
          <View style={styles.actionRow}>
            {/* Favorite Button */}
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

            {/* Visited Button */}
            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface },
                elevatedCardStyle,
                isVisitedActive && {
                  backgroundColor: visitedAccent,
                  borderColor: visitedAccent,
                  borderWidth: 1.5,
                },
              ]}
              onPress={() => {
                setHasVisitedIntent(true);
                setVisitedModalVisible(true);
              }}
            >
              <Ionicons
                name={
                  isVisitedActive
                    ? "checkmark-circle"
                    : "checkmark-circle-outline"
                }
                size={20}
                color={
                  isVisitedActive ? visitedOnAccent : theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.actionLabel,
                  {
                    color: isVisitedActive
                      ? visitedOnAccent
                      : theme.colors.textSecondary,
                  },
                ]}
                numberOfLines={1}
              >
                Visited
              </Text>
            </SimplePressable>

            {/* Directions Button */}
            {onGetDirections != null && spot != null && (
              <SimplePressable
                style={[
                  styles.actionCard,
                  { backgroundColor: theme.colors.surface },
                  elevatedCardStyle,
                  hasRoute && {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.primary,
                  },
                ]}
                onPress={() => {
                  setIsDirectionsPending(true);
                  const unifiedSpot: UnifiedSpot =
                    "spot_type" in spot
                      ? (spot as UnifiedSpot)
                      : { ...spot, spot_type: "dining" as const };
                  onGetDirections(unifiedSpot);
                }}
                disabled={isLoadingDirections || isDirectionsPending}
              >
                {isLoadingDirections || isDirectionsPending ? (
                  <ActivityIndicator
                    size="small"
                    color={
                      hasRoute ? theme.colors.textInverse : theme.colors.primary
                    }
                  />
                ) : (
                  <Ionicons
                    name={hasRoute ? "navigate" : "navigate-outline"}
                    size={20}
                    color={
                      hasRoute
                        ? theme.colors.textInverse
                        : theme.colors.textSecondary
                    }
                  />
                )}
                <Text
                  style={[
                    styles.actionLabel,
                    {
                      color: hasRoute
                        ? theme.colors.textInverse
                        : theme.colors.textSecondary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  Directions
                </Text>
              </SimplePressable>
            )}

            {/* Pickup Button */}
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

            {/* Foodpanda Button */}
            {"foodpanda_url" in spot && spot.foodpanda_url ? (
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

        {/* Tab Bar */}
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

        {/* Tab Content */}
        <View
          style={styles.tabContent}
          onLayout={(event) => {
            setTabContentY(event.nativeEvent.layout.y);
          }}
        >
          <AnimatedTabTransition key={activeTab} style={styles.tabPanel}>
            {renderActiveTabContent(spot)}
          </AnimatedTabTransition>
        </View>
      </BottomSheetScrollView>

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
        spotType={"service_category" in spot ? "campus_service" : "dining"}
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
    </>
  );
}

function areRestaurantBottomSheetPropsEqual(
  prev: RestaurantBottomSheetProps,
  next: RestaurantBottomSheetProps,
): boolean {
  if (prev.isLoadingDirections !== next.isLoadingDirections) return false;
  if (prev.hasRoute !== next.hasRoute) return false;
  if (prev.onGetDirections !== next.onGetDirections) return false;
  if (prev.onSpotUpdate !== next.onSpotUpdate) return false;

  if (prev.spot === next.spot) return true;
  if (!prev.spot || !next.spot) return prev.spot === next.spot;

  return (
    prev.spot.id === next.spot.id &&
    prev.spot.updated_at === next.spot.updated_at &&
    prev.spot.average_rating === next.spot.average_rating &&
    prev.spot.total_reviews === next.spot.total_reviews &&
    prev.spot.min_price === next.spot.min_price &&
    prev.spot.max_price === next.spot.max_price &&
    prev.spot.is_visible === next.spot.is_visible
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24, // More breathing room
    paddingBottom: 50,
  },
  tabContent: {
    minHeight: 400,
  },
  tabPanel: {
    minHeight: 400,
  },
  header: {
    flexDirection: "column",
    alignItems: "flex-start",
    marginBottom: 24,
    paddingTop: 12,
    gap: 20,
  },
  headerTitleContainer: {
    width: "100%",
    marginBottom: 0,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  headerTitleTextWrap: {
    flex: 1,
  },
  syncStatusRow: {
    marginTop: 4,
  },
  name: {
    fontSize: 32,
    fontWeight: "800",
    lineHeight: 38,
    letterSpacing: -1,
    marginBottom: 8,
  },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
    marginTop: 4,
  },
  verificationBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 100, // Pill
    gap: 6,
    // Add shadow to badge for pop
    shadowColor: "transparent",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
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
    // Soft, premium shadow
    shadowColor: "transparent",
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
  // Removed foodpandaButton style as it's now integrated or handled conditionally
  tabBar: {
    flexDirection: "row",
    marginBottom: 24,
    marginTop: 8,
    // Background color handled in JSX via style prop to use theme
    borderRadius: 100,
    padding: 4,
    marginHorizontal: 0,
    overflow: "visible",
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 6,
    marginHorizontal: 2,
    borderRadius: 100,
    zIndex: 1,
  },
  // We'll need to modify the component to apply conditional styling for 'activeTab'
  // to give it a white background + shadow (segmented control style)
  tabLabel: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
});

export default memo(RestaurantBottomSheet, areRestaurantBottomSheetPropsEqual);
