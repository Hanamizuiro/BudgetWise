import OptimizedImage from "@/components/common/OptimizedImage";
import { SchoolYearBadge } from "@/components/common/SchoolYearBadge";
import MenuTab from "@/components/features/restaurant/tabs/MenuTab";
import OverviewTab from "@/components/features/restaurant/tabs/OverviewTab";
import ReviewsTab from "@/components/features/restaurant/tabs/ReviewsTab";
import ServiceItemsTab from "@/components/features/restaurant/tabs/ServiceItemsTab";
import ReviewForm from "@/components/features/reviews/ReviewForm";
import { TIMING } from "@/constants/config";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useMapFocus } from "@/contexts/MapFocusContext";
import {
  subscribeToDiningSpotsChanges,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import { DiningSpot, getDiningSpotById } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { navigateToTab } from "@/utils/router";
import { isValidImageUrl } from "@/utils/validation";
import { Ionicons } from "@expo/vector-icons";
import { RealtimeChannel } from "@supabase/supabase-js";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Header animation constants
const HEADER_MAX_HEIGHT = 280;
const HEADER_MIN_HEIGHT = 120;
const HEADER_SCROLL_DISTANCE = HEADER_MAX_HEIGHT - HEADER_MIN_HEIGHT;

interface RestaurantDetailScreenProps {
  spot: DiningSpot;
  onClose: () => void;
  onSpotUpdate?: (updatedSpot: DiningSpot) => void; // Callback to notify parent of updates
  onLocateOnMap?: () => void;
  initialTab?: TabType; // Initial tab to open
  highlightedMenuItemId?: string; // Menu item to highlight
}

type TabType = "overview" | "menu" | "reviews" | "services";

export default function RestaurantDetailScreen({
  spot: initialSpot,
  onClose,
  onSpotUpdate,
  onLocateOnMap,
  initialTab = "overview",
  highlightedMenuItemId,
}: RestaurantDetailScreenProps) {
  const { theme } = useTheme();
  const { focusOnSpot } = useMapFocus();
  const insets = useSafeAreaInsets();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [reviewFormVisible, setReviewFormVisible] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editingReview, setEditingReview] = useState<any>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [spot, setSpot] = useState<DiningSpot>(initialSpot);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

  // Refs for async safety
  const isMountedRef = useRef(true);
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

  // Scroll animation
  const scrollY = useRef(new Animated.Value(0)).current;

  // Animated header height based on scroll
  const headerHeight = scrollY.interpolate({
    inputRange: [0, HEADER_SCROLL_DISTANCE],
    outputRange: [HEADER_MAX_HEIGHT, HEADER_MIN_HEIGHT],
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
    { useNativeDriver: false },
  );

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

  // Real-time synchronization: Refresh spot when admin updates it
  useEffect(() => {
    logger.log(
      "[RestaurantDetailScreen] Setting up real-time subscription for spot:",
      spot.id,
    );

    // Subscribe to dining spots changes
    const diningSpotsChannel = subscribeToDiningSpotsChanges(
      async (payload) => {
        const updatedSpotData = payload.new as DiningSpot;

        // Only refresh if this is the spot we're viewing
        if (updatedSpotData && updatedSpotData.id === spot.id) {
          logger.log(
            "[RestaurantDetailScreen] Spot updated, refreshing data:",
            payload.eventType,
          );

          // Fetch fresh data
          const freshSpot = await getDiningSpotById(spot.id);
          if (freshSpot && isMountedRef.current) {
            setSpot(freshSpot);

            // Notify parent
            if (onSpotUpdate) {
              onSpotUpdate(freshSpot);
            }
          }
        }
      },
    );

    realtimeChannelsRef.current = [diningSpotsChannel];

    // Cleanup subscriptions
    return () => {
      logger.log(
        "[RestaurantDetailScreen] Cleaning up real-time subscriptions",
      );
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, [spot.id, onSpotUpdate]);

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

  const handleToggleFavorite = async () => {
    setIsTogglingFavorite(true);
    try {
      await toggleFavorite(spot);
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

  const handleReviewSuccess = async () => {
    // Wait a bit for database trigger to complete
    await new Promise((resolve) => setTimeout(resolve, TIMING.ANIMATION_LONG));

    // Refresh spot data - only update rating fields to preserve other data
    const updatedSpot = await getDiningSpotById(spot.id);
    if (updatedSpot) {
      // Create updated spot with preserved data
      const newSpot = {
        ...spot,
        average_rating: updatedSpot.average_rating,
        total_reviews: updatedSpot.total_reviews,
      };

      // Update local state
      setSpot(newSpot);

      // Notify parent component of the update
      if (onSpotUpdate) {
        onSpotUpdate(newSpot);
      }
    }

    // Trigger reviews list refresh
    setRefreshKey((prev) => prev + 1);

    setEditingReview(null);
    setActiveTab("reviews");
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleWriteReview = (existingReview?: any) => {
    setEditingReview(existingReview || null);
    setReviewFormVisible(true);
  };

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
        ...((spot as any).has_items
          ? [
              {
                id: "services" as TabType,
                label: "Services",
                icon: "list-outline",
              },
            ]
          : []),
      ]
    : allTabs;

  const favorite = isFavorite(spot.id);

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {/* Hero Image Header - Animated */}
      <Animated.View style={[styles.heroContainer, { height: headerHeight }]}>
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
                ? spot.image_url!
                : require("@/assets/images/logo-bg.png")
            }
            style={styles.heroImage}
            contentFit="cover"
            fallbackIcon="restaurant"
          />
        </Animated.View>

        {/* Back Button */}
        <TouchableOpacity
          onPress={onClose}
          style={[
            styles.backButton,
            theme.shadows.sm,
            { top: insets.top + 12 },
          ]}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={theme.colors.textInverse}
          />
        </TouchableOpacity>
      </Animated.View>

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
            {/* School Year Verification Badge - shows price validity */}
            {!isCampusService && (
              <View style={styles.verificationBadge}>
                <SchoolYearBadge variant="compact" size="small" showInfo />
              </View>
            )}
          </View>
          <View style={styles.headerActions}>
            {spot.foodpanda_url && (
              <TouchableOpacity
                style={[
                  styles.actionButton,
                  styles.foodpandaButton,
                  theme.shadows.sm,
                ]}
                onPress={handleOpenFoodPanda}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="fast-food"
                  size={20}
                  color={theme.colors.textInverse}
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[
                styles.actionButton,
                { backgroundColor: theme.colors.surface },
                theme.shadows.sm,
              ]}
              onPress={handleToggleFavorite}
              disabled={isTogglingFavorite}
              activeOpacity={0.7}
            >
              {isTogglingFavorite ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Ionicons
                  name={favorite ? "heart" : "heart-outline"}
                  size={22}
                  color={favorite ? "#FF4444" : theme.colors.textSecondary}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={[styles.tabBar, { borderBottomColor: theme.colors.border }]}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[
                styles.tab,
                isActive && { borderBottomColor: theme.colors.primary },
              ]}
              onPress={() => setActiveTab(tab.id)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={tab.icon as keyof typeof Ionicons.glyphMap}
                size={18}
                color={
                  isActive ? theme.colors.primary : theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: theme.colors.textSecondary },
                  isActive && { color: theme.colors.primary },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Tab Content - Scrollable with animation */}
      <Animated.ScrollView
        style={styles.tabContent}
        contentContainerStyle={styles.tabContentInner}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "overview" && (
          <OverviewTab spot={spot} useBottomSheet={false} />
        )}
        {activeTab === "menu" && (
          <MenuTab
            restaurantId={spot.id}
            useBottomSheet={false}
            highlightedItemId={highlightedMenuItemId}
          />
        )}
        {activeTab === "reviews" && (
          <ReviewsTab
            restaurantId={spot.id}
            onWriteReview={handleWriteReview}
            useBottomSheet={false}
            refreshTrigger={refreshKey}
          />
        )}
        {activeTab === "services" && (
          <ServiceItemsTab
            diningSpotId={spot.id}
            useBottomSheet={false}
            isAdmin={false}
          />
        )}
      </Animated.ScrollView>

      {/* Floating Locate Button */}
      <View
        style={[
          styles.floatingButtonContainer,
          { paddingBottom: insets.bottom + 16 },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.floatingLocateButton,
            { backgroundColor: theme.colors.primary },
            theme.shadows.lg,
          ]}
          onPress={handleNavigate}
          activeOpacity={0.9}
        >
          <Ionicons
            name="navigate"
            size={20}
            color={theme.colors.textInverse}
          />
          <Text
            style={[
              styles.floatingButtonText,
              { color: theme.colors.textInverse },
            ]}
          >
            Locate on Map
          </Text>
        </TouchableOpacity>
      </View>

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // Hero Image Section
  heroContainer: {
    position: "relative",
    width: "100%",
    overflow: "hidden",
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
  backButton: {
    position: "absolute",
    top: 0,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailsWrapper: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 16,
  },
  detailHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  titleContainer: {
    flex: 1,
    marginRight: 12,
  },
  detailTitle: {
    fontSize: 28,
    fontWeight: "bold",
  },
  verificationBadge: {
    marginTop: 8,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  actionButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  foodpandaButton: {
    backgroundColor: "#D70F64",
  },
  detailMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 12,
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
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: 1,
    marginHorizontal: 20,
    marginBottom: 8,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 6,
  },
  tabContent: {
    flex: 1,
  },
  tabContentInner: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  floatingButtonContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: "transparent",
  },
  floatingLocateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 28,
    paddingHorizontal: 24,
  },
  floatingButtonText: {
    marginLeft: 10,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});
