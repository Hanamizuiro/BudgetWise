import ReportModal from "@/components/common/ReportModal";
import MenuTab from "@/components/features/restaurant/tabs/MenuTab";
import OverviewTab from "@/components/features/restaurant/tabs/OverviewTab";
import ReviewsTab from "@/components/features/restaurant/tabs/ReviewsTab";
import ServiceItemsTab from "@/components/features/restaurant/tabs/ServiceItemsTab";
import ReviewForm from "@/components/features/reviews/ReviewForm";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useFavorites } from "@/contexts/FavoritesContext";
import {
    subscribeToDiningSpotsChanges,
    subscribeToReviewsChanges,
    unsubscribeChannel,
} from "@/services/realtimeSync";
import { DiningSpot, getDiningSpotById } from "@/services/restaurantService";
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
import { RealtimeChannel } from "@supabase/supabase-js";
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
    Animated,
    Linking,
    StyleSheet,
    Text,
    View,
} from "react-native";

// Constants for collapsing header
const IMAGE_MAX_HEIGHT = 180;
const IMAGE_MIN_HEIGHT = 0;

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
  const { isFavorite, toggleFavorite } = useFavorites();
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const [isDirectionsPending, setIsDirectionsPending] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("overview");
  const [reviewFormVisible, setReviewFormVisible] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [reportModalVisible, setReportModalVisible] = useState(false);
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

  // Animated scroll value for collapsing header effect
  const scrollY = useRef(new Animated.Value(0)).current;

  // Animated image height - collapses from IMAGE_MAX_HEIGHT to IMAGE_MIN_HEIGHT
  const imageHeight = scrollY.interpolate({
    inputRange: [0, IMAGE_MAX_HEIGHT],
    outputRange: [IMAGE_MAX_HEIGHT, IMAGE_MIN_HEIGHT],
    extrapolate: "clamp",
  });

  // Animated image opacity - fades out as user scrolls
  const imageOpacity = scrollY.interpolate({
    inputRange: [0, IMAGE_MAX_HEIGHT * 0.7],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });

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
      (spot as any).has_items
    ) {
      setActiveTab("services");
    }
  }, [highlightedServiceItemId, spot]);

  // Real-time sync refs
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

  const spotId = spot?.id;

  // Update local spot when initialSpot changes
  useEffect(() => {
    if (initialSpot) {
      // Update if spot doesn't exist, ID changed, or any property changed
      if (
        !spot ||
        initialSpot.id !== spot.id ||
        JSON.stringify(initialSpot) !== JSON.stringify(spot)
      ) {
        logger.log(
          "[RestaurantBottomSheet] Updating spot from props:",
          initialSpot.id,
        );
        setSpot(initialSpot);
      }
    }
  }, [initialSpot, spot]);

  // Real-time synchronization: Refresh spot when admin updates it or when reviews change
  useEffect(() => {
    if (!spotId) return;

    logger.log(
      "[RestaurantBottomSheet] Setting up real-time subscriptions for spot:",
      spotId,
    );

    // Subscribe to dining spots changes
    const diningSpotsChannel = subscribeToDiningSpotsChanges(
      async (payload) => {
        // Check mount state before processing
        if (!isMountedRef.current) return;

        const updatedSpotData = payload.new as { id: string } | null;

        // Only refresh if this is the spot we're viewing
        if (updatedSpotData && updatedSpotData.id === spotId) {
          logger.log(
            "[RestaurantBottomSheet] Spot updated, refreshing data:",
            payload.eventType,
          );

          // Fetch fresh data
          const freshSpot = await getDiningSpotById(spotId);

          // Check mount state again after async operation
          if (!isMountedRef.current) return;

          if (freshSpot) {
            safeSetSpot(freshSpot);

            // Notify parent with spot_type added
            if (onSpotUpdate) {
              onSpotUpdate({ ...freshSpot, spot_type: "dining" });
            }
          }
        }
      },
    );

    // Subscribe to reviews changes
    const reviewsChannel = subscribeToReviewsChanges(async (payload) => {
      // Check mount state before processing
      if (!isMountedRef.current) return;

      const reviewData = (payload.new || payload.old) as {
        dining_spot_id: string;
      } | null;

      // Only refresh if the review is for this restaurant
      if (reviewData && reviewData.dining_spot_id === spotId) {
        logger.log(
          "[RestaurantBottomSheet] Review changed, refreshing spot ratings:",
          payload.eventType,
        );

        // Fetch fresh data to get updated ratings
        const freshSpot = await getDiningSpotById(spotId);

        // Check mount state again after async operation
        if (!isMountedRef.current) return;

        if (freshSpot) {
          // Update the spot with new ratings
          safeSetSpot(freshSpot);

          // Notify parent with spot_type added
          if (onSpotUpdate) {
            onSpotUpdate({ ...freshSpot, spot_type: "dining" });
          }
        }
      }
    });

    realtimeChannelsRef.current = [diningSpotsChannel, reviewsChannel];

    // Cleanup subscriptions
    return () => {
      logger.log("[RestaurantBottomSheet] Cleaning up real-time subscriptions");
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, [spotId, onSpotUpdate, safeSetSpot]);

  if (!spot) {
    return null;
  }

  const favorite = isFavorite(spot.id);

  const handleOpenFoodPanda = async () => {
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
      const hasItems = (spot as any).has_items ?? true;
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

  return (
    <>
      <BottomSheetScrollView
        style={{ backgroundColor: theme.colors.surface }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false },
        )}
        scrollEventThrottle={16}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text
              style={[styles.name, { color: theme.colors.text }]}
              numberOfLines={3}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {spot.name}
            </Text>
            {/* Verification Badge */}
            <View
              style={[
                styles.verificationBadge,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Ionicons name="checkmark-circle" size={14} color="#fff" />
              <Text style={styles.verificationText}>SY 25-26</Text>
            </View>
          </View>
          <View style={styles.headerButtons}>
            {/* Favorite Button */}
            <SimplePressable
              style={[
                styles.actionButton,
                { backgroundColor: theme.colors.background },
              ]}
              onPress={handleToggleFavorite}
              disabled={isTogglingFavorite}
            >
              {isTogglingFavorite ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name={favorite ? "heart" : "heart-outline"}
                  size={24}
                  color={favorite ? "#FF4444" : theme.colors.textSecondary}
                />
              )}
            </SimplePressable>
            {/* Directions Button */}
            {onGetDirections && spot ? (
              <SimplePressable
                style={[
                  styles.actionButton,
                  { backgroundColor: theme.colors.background },
                  hasRoute && { backgroundColor: theme.colors.primary },
                ]}
                onPress={() => {
                  setIsDirectionsPending(true);
                  // Ensure spot has spot_type before calling onGetDirections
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
                    color={theme.colors.primary}
                  />
                ) : (
                  <Ionicons
                    name={hasRoute ? "navigate" : "navigate-outline"}
                    size={24}
                    color={hasRoute ? "#fff" : theme.colors.primary}
                  />
                )}
              </SimplePressable>
            ) : null}
            {/* Report Button */}
            <SimplePressable
              style={[
                styles.actionButton,
                { backgroundColor: theme.colors.background },
              ]}
              onPress={() => setReportModalVisible(true)}
            >
              <Ionicons
                name="flag-outline"
                size={24}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
            {/* Foodpanda Button */}
            {"foodpanda_url" in spot && spot.foodpanda_url ? (
              <SimplePressable
                style={[styles.actionButton, styles.foodpandaButton]}
                onPress={handleOpenFoodPanda}
              >
                <Ionicons name="fast-food" size={22} color="#fff" />
              </SimplePressable>
            ) : null}
          </View>
        </View>

        {/* Tab Bar */}
        <View style={styles.tabBar}>
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <SimplePressable
                key={tab.id}
                style={[
                  styles.tab,
                  isActive && {
                    backgroundColor: theme.colors.surface,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.1,
                    shadowRadius: 3,
                    elevation: 3,
                  },
                ]}
                onPress={() => setActiveTab(tab.id)}
              >
                <Ionicons
                  name={tab.icon as any}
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
        <View style={styles.tabContent}>
          {activeTab === "overview" && (
            <OverviewTab
              spot={spot}
              imageHeight={imageHeight}
              imageOpacity={imageOpacity}
            />
          )}
          {activeTab === "menu" && (
            <MenuTab
              restaurantId={spot.id}
              highlightedItemId={highlightedMenuItemId}
            />
          )}
          {activeTab === "reviews" && (
            <ReviewsTab
              restaurantId={spot.id}
              onWriteReview={handleWriteReview}
            />
          )}
          {activeTab === "services" && (
            <ServiceItemsTab
              diningSpotId={spot.id}
              useBottomSheet={true}
              isAdmin={false}
              highlightedItemId={highlightedServiceItemId}
            />
          )}
          {/* Discussion tab commented out - no functionality yet */}
          {/* {activeTab === 'discussion' && <DiscussionTab restaurantId={spot.id} />} */}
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


      <ReportModal
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        targetType="restaurant"
        targetId={spot.id}
        targetName={spot.name}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24, // More breathing room
    paddingBottom: 150,
  },
  tabContent: {
    minHeight: 400,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 24,
    paddingTop: 12,
  },
  headerLeft: {
    flex: 1,
    marginRight: 16,
  },
  name: {
    fontSize: 32, // Much larger, editorial style
    fontWeight: "800",
    lineHeight: 38,
    letterSpacing: -1,
    color: "#000",
    marginBottom: 8,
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  verificationText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  headerButtons: {
    flexDirection: "row",
    gap: 12, // More space between buttons
  },
  actionButton: {
    width: 48, // Larger touch targets
    height: 48,
    borderRadius: 24, // Fully rounded
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
    // Soft, premium shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  foodpandaButton: {
    backgroundColor: "#D70F64",
  },
  tabBar: {
    flexDirection: "row",
    marginBottom: 24,
    marginTop: 8,
    backgroundColor: "#F3F4F6", // Light gray background for tab pill container
    borderRadius: 100,
    padding: 4,
    marginHorizontal: 0, // Align with content? No, maybe full width container
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 6,
    borderRadius: 100,
  },
  // We'll need to modify the component to apply conditional styling for 'activeTab'
  // to give it a white background + shadow (segmented control style)
  tabLabel: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
});

// Export with React.memo to prevent unnecessary re-renders (Performance Optimization)
// Only re-render when spot ID or rating changes
export default memo(RestaurantBottomSheet, (prevProps, nextProps) => {
  if (!prevProps.spot && !nextProps.spot) return true;
  if (!prevProps.spot || !nextProps.spot) return false;

  return (
    prevProps.spot.id === nextProps.spot.id &&
    prevProps.spot.average_rating === nextProps.spot.average_rating &&
    prevProps.spot.total_reviews === nextProps.spot.total_reviews &&
    prevProps.isLoadingDirections === nextProps.isLoadingDirections &&
    prevProps.hasRoute === nextProps.hasRoute
  );
});
