import OptimizedImage from "@/components/common/OptimizedImage";
import { SchoolYearBadge } from "@/components/common/SchoolYearBadge";
import MenuTab from "@/components/features/restaurant/tabs/MenuTab";
import OverviewTab from "@/components/features/restaurant/tabs/OverviewTab";
import ReviewsTab from "@/components/features/restaurant/tabs/ReviewsTab";
import ServiceItemsTab from "@/components/features/restaurant/tabs/ServiceItemsTab";
import ReviewForm from "@/components/features/reviews/ReviewForm";
import { SimplePressable } from "@/components/ui/ThemedPressable";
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

  // Animated header translateY to collapse the hero (native-driver friendly)
  const headerTranslateY = scrollY.interpolate({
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

  const handleReviewSuccess = async () => {
    // Wait for database to process the review
    await new Promise((resolve) => setTimeout(resolve, 1200));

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

    // Schedule a second refresh to catch any delayed database updates
    setTimeout(() => {
      setRefreshKey((prev) => prev + 1);
    }, 2000);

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
        ...(((spot as any).has_items ?? true)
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
      {/* Main ScrollView containing Header, Tabs, and Content */}
      <Animated.ScrollView
        style={styles.tabContent}
        contentContainerStyle={styles.tabContentInner}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[1]} // The TabBar container is at index 1
      >
        {/* Child 0: Header Content (Scrolls away) */}
        <View>
          {/* Hero Image Header - Animated with translateY for native-driver performance */}
          <Animated.View
            style={[
              styles.heroContainer,
              {
                transform: [{ translateY: headerTranslateY }],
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
                    ? spot.image_url!
                    : require("@/assets/images/logo-bg.png")
                }
                style={styles.heroImage}
                contentFit="cover"
                fallbackIcon="restaurant"
              />
            </Animated.View>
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
                {spot.foodpanda_url ? (
                  <SimplePressable
                    style={[
                      styles.actionButton,
                      styles.foodpandaButton,
                      theme.shadows.sm,
                    ]}
                    onPress={handleOpenFoodPanda}
                  >
                    <Ionicons name="fast-food" size={20} color="#fff" />
                  </SimplePressable>
                ) : null}
                <SimplePressable
                  style={[styles.actionButton]}
                  onPress={handleToggleFavorite}
                  disabled={isTogglingFavorite}
                >
                  {isTogglingFavorite ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.primary}
                    />
                  ) : (
                    <Ionicons
                      name={favorite ? "heart" : "heart-outline"}
                      size={24}
                      color={favorite ? "#FF4444" : theme.colors.textSecondary}
                    />
                  )}
                </SimplePressable>
              </View>
            </View>
          </View>
        </View>

        {/* Child 1: Tab Bar Container (Sticky) */}
        <View style={{ backgroundColor: theme.colors.background, zIndex: 10 }}>
          <View style={styles.tabBar}>
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <SimplePressable
                  key={tab.id}
                  style={[
                    styles.tab,
                    isActive && {
                      backgroundColor: "white",
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.1,
                      shadowRadius: 3,
                      elevation: 2,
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

        {/* Child 2: Tab Content (Scroll disabled for nested tabs) */}
        <View style={{ minHeight: 500 }}>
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
            />
          )}
          {activeTab === "reviews" && (
            <ReviewsTab
              restaurantId={spot.id}
              onWriteReview={handleWriteReview}
              useBottomSheet={false}
              refreshTrigger={refreshKey}
              scrollEnabled={false}
            />
          )}
          {activeTab === "services" && (
            <ServiceItemsTab
              diningSpotId={spot.id}
              useBottomSheet={false}
              isAdmin={false}
              scrollEnabled={false}
            />
          )}
        </View>
      </Animated.ScrollView>

      {/* Back Button (Fixed Absolute) */}
      <SimplePressable
        onPress={onClose}
        style={[styles.backButton, { top: insets.top + 12 }]}
      >
        <Ionicons name="arrow-back" size={24} color="#000000" />
      </SimplePressable>

      {/* Floating Locate Button */}
      <View
        style={[
          styles.floatingButtonContainer,
          { paddingBottom: insets.bottom + 16 },
        ]}
      >
        <SimplePressable
          style={[
            styles.floatingLocateButton,
            { backgroundColor: theme.colors.primary },
            theme.shadows.lg,
          ]}
          onPress={handleNavigate}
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
        </SimplePressable>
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
    height: HEADER_MAX_HEIGHT,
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
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.9)", // White with slight transparency
    alignItems: "center",
    justifyContent: "center",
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
  titleContainer: {
    flex: 1,
    marginRight: 16,
  },
  detailTitle: {
    fontSize: 32, // Large Editorial Title
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 38,
    color: "#000",
    marginBottom: 8,
  },
  verificationBadge: {
    marginTop: 0,
    marginBottom: 8,
    alignSelf: "flex-start",
    backgroundColor: "rgba(0,0,0,0.05)",
    paddingHorizontal: 12, // Pill
    paddingVertical: 6,
    borderRadius: 100,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
    // Premium Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  foodpandaButton: {
    backgroundColor: "#D70F64",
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
    backgroundColor: "#F3F4F6", // Light gray background
    borderRadius: 100,
    padding: 4,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 100,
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
