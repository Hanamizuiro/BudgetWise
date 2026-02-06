import { ForYouSkeleton } from "@/components/common/SkeletonLoader";
import StoreUpdatesModal from "@/components/features/notifications/StoreUpdatesModal";
import MenuRecommendationSectionComponent from "@/components/features/recommendations/MenuRecommendationSection";
import SpotRecommendationSectionComponent from "@/components/features/recommendations/SpotRecommendationSection";
import RestaurantDetailScreen from "@/components/features/restaurant/RestaurantDetailScreen";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import { useMenuRecommendations } from "@/hooks/useMenuRecommendations";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useStoreUpdates } from "@/hooks/useStoreUpdates";
import {
    getBudgetFriendlyMenuItems,
    getPopularMenuItems,
    getPreferenceBasedMenuItems,
    getPreferenceBasedSpots,
    getRandomMenuItems,
    getRandomSpots
} from "@/services/menuRecommendationsService";
import { MenuItem } from "@/services/menuService";
import {
    hasCompletedPreferences,
    hasSelectedPreferences,
} from "@/services/preferencesService";
import {
    subscribeToDiningSpotsChanges,
    subscribeToReviewsChanges,
    unsubscribeChannel,
} from "@/services/realtimeSync";
import { DiningSpot, getDiningSpotById } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    Modal,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View
} from "react-native";

/**
 * For You Screen - Personalized Recommendations
 *
 * Shows BOTH menu items AND stores based on user's food preferences
 * Includes sections for: For You (menus), Recommended Spots, Popular, Budget-Friendly, Discover Stores, and Random Menus
 */
const RecommendedScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<DiningSpot | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [hasPreferences, setHasPreferences] = useState<boolean>(false);
  const isMountedRef = useRef(true);
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);
  const hasCheckedPreferences = useRef(false);

  // Section Expansion State
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [sectionFullData, setSectionFullData] = useState<Record<string, any[]>>({});
  const [loadingSections, setLoadingSections] = useState<Set<string>>(new Set());

  // Function to toggle section expansion
  const handleToggleSection = useCallback(async (sectionTitle: string, sectionType: "menu" | "spot") => {
    haptics.light();
    
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionTitle)) {
        next.delete(sectionTitle);
      } else {
        next.add(sectionTitle);
      }
      return next;
    });

    // If expanding and data not present, fetch it
    const isExpanding = !expandedSections.has(sectionTitle);
    if (isExpanding && !sectionFullData[sectionTitle]) {
       setLoadingSections(prev => new Set(prev).add(sectionTitle));
       try {
          const limit = 50;
          let items: any[] = [];

          if (sectionType === "menu") {
              if (sectionTitle === "For You" && user?.id) {
                items = await getPreferenceBasedMenuItems(user.id, limit);
              } else if (sectionTitle === "Popular Picks") {
                items = await getPopularMenuItems(limit);
              } else if (sectionTitle === "Budget-Friendly") {
                items = await getBudgetFriendlyMenuItems(limit);
              } else {
                items = await getRandomMenuItems(limit);
              }
          } else {
             if (sectionTitle === "Recommended Spots" && user?.id) {
                items = await getPreferenceBasedSpots(user.id, limit);
             } else {
                items = await getRandomSpots(limit);
             }
          }
          
          setSectionFullData(prev => ({ ...prev, [sectionTitle]: items }));
       } catch (error) {
          logger.error(`[ForYou] Error fetching expanded data for ${sectionTitle}:`, error);
       } finally {
          setLoadingSections(prev => {
              const next = new Set(prev);
              next.delete(sectionTitle);
              return next;
          });
       }
    }
  }, [expandedSections, sectionFullData, user?.id]);

  // Use combined menu + spot recommendations hook
  const {
    sections: forYouSections,
    isLoading: isSectionsLoading,
    refresh: refreshSections,
  } = useMenuRecommendations(user?.id);

  // Store updates hook - shows modal when user opens app with new updates
  const {
    updates: storeUpdates,
    showModal: showUpdatesModal,
    setShowModal: setShowUpdatesModal,
  } = useStoreUpdates(user?.id ?? null);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Check preferences ONCE on mount - Industry standard pattern
  useEffect(() => {
    // Skip if already checked or no user
    if (!user?.id || hasCheckedPreferences.current) {
      return;
    }

    const checkPreferences = async () => {
      try {
        // Mark as checked immediately (prevents double-check)
        hasCheckedPreferences.current = true;

        logger.log("[ForYou] Checking if user has completed preferences");

        // Single source of truth: check database
        const hasCompletedPrefs = await hasCompletedPreferences(user.id);
        setHasPreferences(hasCompletedPrefs);

        if (!hasCompletedPrefs) {
          logger.log("[ForYou] User needs to complete preferences");

          // Navigate to preferences setup
          // Use requestAnimationFrame for smooth navigation
          requestAnimationFrame(() => {
            router.push("/(tabs)/preferences?firstTime=true");
          });
        } else {
          logger.log("[ForYou] User has completed preferences");
        }
      } catch (error) {
        logger.error("[ForYou] Error checking preferences:", error);
      }
    };

    checkPreferences();
  }, [user?.id, router]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    await refreshSections();
    setIsRefreshing(false);
  }, [refreshSections, isRefreshing]);

  // Haptic-enabled pull-to-refresh
  const { isRefreshing: isHapticRefreshing, handleRefresh: onRefresh } =
    usePullToRefresh(handleRefresh);

  // Removed handleScroll pagination logic

  // Reset visible sections when data refreshes
  useEffect(() => {
    if (forYouSections.length > 0) {
      // Logic for grid expansion state reset if needed
      // For now we keep expanded sections as is or could reset them:
      // setExpandedSections(new Set()); 
    }
  }, [forYouSections]);

  useFocusEffect(
    useCallback(() => {
      logger.log("[ForYou] Screen focused, refreshing menu recommendations");

      // Recheck if user has SELECTED preferences (for UI display only)
      if (user?.id) {
        hasSelectedPreferences(user.id).then(setHasPreferences);
      }

      // Refresh recommendations when screen comes into focus
      refreshSections();

      return () => {
        // Cleanup if needed
      };
    }, [refreshSections, user?.id]),
  );

  useEffect(() => {
    if (!user) return;
    const spotsChannel = subscribeToDiningSpotsChanges(() => refreshSections());
    const reviewsChannel = subscribeToReviewsChanges(() => refreshSections());
    realtimeChannelsRef.current = [spotsChannel, reviewsChannel];
    return () => {
      realtimeChannelsRef.current.forEach((channel) => {
        if (channel) unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, [user, refreshSections]);

  // Handle menu item press - navigate to restaurant detail
  const handleMenuItemPress = useCallback(
    async (item: MenuItem, spotId: string, _spotName: string) => {
      haptics.light();
      try {
        // Fetch the full restaurant details
        const restaurant = await getDiningSpotById(spotId);
        if (restaurant) {
          setSelectedRestaurant(restaurant);
          setDetailModalVisible(true);
        }
      } catch (error) {
        logger.error("[ForYou] Error loading restaurant:", error);
      }
    },
    [],
  );

  // Handle spot press - open restaurant detail
  const handleSpotPress = useCallback((spot: DiningSpot) => {
    haptics.light();
    setSelectedRestaurant(spot);
    setDetailModalVisible(true);
  }, []);

  // Render Handlers removed - using inline component with new props

  // Handle store update press - navigate to the restaurant
  const handleStoreUpdatePress = useCallback(
    async (update: { diningSpotId: string }) => {
      haptics.light();
      try {
        const restaurant = await getDiningSpotById(update.diningSpotId);
        if (restaurant) {
          setShowUpdatesModal(false);
          setSelectedRestaurant(restaurant);
          setDetailModalVisible(true);
        }
      } catch (error) {
        logger.error("[ForYou] Error loading restaurant from update:", error);
      }
    },
    [setShowUpdatesModal],
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <View
        style={[
          styles.emptyIconContainer,
          { backgroundColor: theme.colors.surface },
        ]}
      >
        <Ionicons
          name="restaurant-outline"
          size={48}
          color={theme.colors.primary}
        />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
        {user ? "No Recommendations Yet" : "Welcome to BudgetWise"}
      </Text>
      <Text
        style={[styles.emptyDescription, { color: theme.colors.textSecondary }]}
      >
        {user
          ? "Complete your preferences to discover personalized food spots just for you"
          : "Sign in to get personalized food spot recommendations"}
      </Text>
      {user ? (
        <SimplePressable
          style={[
            styles.preferencesButton,
            { backgroundColor: theme.colors.primary },
          ]}
          onPress={() => {
            router.push("/(tabs)/preferences?firstTime=true");
          }}
          accessibilityRole="button"
          accessibilityLabel="Set your dining preferences"
        >
          <Ionicons
            name="options"
            size={20}
            color={theme.colors.textInverse}
            style={{ marginRight: 8 }}
          />
          <Text
            style={[
              styles.preferencesButtonText,
              { color: theme.colors.textInverse },
            ]}
          >
            Set Preferences
          </Text>
        </SimplePressable>
      ) : null}
    </View>
  );

  if (isSectionsLoading && forYouSections.length === 0) {
    return <ForYouSkeleton />;
  }

  // Modified to show ALL sections initially (pagination removed)
  const visibleSections = forYouSections;

  // Render menu sections view with pagination
  const renderForYouSectionsView = () => {
    // Filter sections with data
    const filteredSections = forYouSections.filter(
      (section) => section.data.recommendations?.length > 0,
    );

    // Only show visible sections (pagination)
    const visibleSections = filteredSections; // Pagination removed

    return (
      <ScrollView
        style={styles.sectionsContainer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.sectionsContent}
        refreshControl={
          <RefreshControl
            refreshing={isHapticRefreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        }
      >
        {forYouSections.length > 0 ? (
          <>
            {visibleSections.map((section, index) => {
              const isExpanded = expandedSections.has(section.data.title);
              const isLoading = loadingSections.has(section.data.title);
              const expandedData = sectionFullData[section.data.title];

              if (section.type === "menu") {
                return (
                  <MenuRecommendationSectionComponent
                    key={`menu-${section.data.title}-${index}`}
                    section={section.data}
                    onItemPress={handleMenuItemPress}
                    isExpanded={isExpanded}
                    isLoadingExpanded={isLoading}
                    expandedData={expandedData}
                    onToggleExpand={(title) => handleToggleSection(title, "menu")}
                  />
                );
              } else {
                return (
                  <SpotRecommendationSectionComponent
                    key={`spot-${section.data.title}-${index}`}
                    section={section.data}
                    onSpotPress={handleSpotPress}
                    isExpanded={isExpanded}
                    isLoadingExpanded={isLoading}
                    expandedData={expandedData}
                    onToggleExpand={(title) => handleToggleSection(title, "spot")}
                  />
                );
              }
            })}
          </>
        ) : (
          renderEmptyState()
        )}
      </ScrollView>
    );
  };

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {/* Header with Edit Preferences and View Toggle */}
      {user ? (
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.background,
              borderBottomColor: theme.colors.border,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              {hasPreferences ? "For You" : "Discover"}
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              {hasPreferences
                ? "Based on your preferences"
                : "Menu items you might like"}
            </Text>
          </View>

          <SimplePressable
            onPress={() => {
              router.push("/(tabs)/preferences");
            }}
            style={[
              styles.editButton,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={theme.colors.primary}
            />
            <Text
              style={[styles.editButtonText, { color: theme.colors.primary }]}
            >
              Edit
            </Text>
          </SimplePressable>
        </View>
      ) : null}

      {/* For You Sections (Menus + Spots) */}
      {renderForYouSectionsView()}

      <Modal
        visible={detailModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setDetailModalVisible(false)}
      >
        {selectedRestaurant ? (
          <RestaurantDetailScreen
            spot={selectedRestaurant}
            onClose={() => {
              setDetailModalVisible(false);
              setSelectedRestaurant(null);
            }}
          />
        ) : null}
      </Modal>

      {/* Store Updates Modal - shows when owner updates prices/adds items */}
      {user && (
        <StoreUpdatesModal
          visible={showUpdatesModal}
          updates={storeUpdates}
          userId={user.id}
          onClose={() => setShowUpdatesModal(false)}
          onUpdatePress={handleStoreUpdatePress}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 24, // Wider padding
    paddingTop: 60,
    paddingBottom: 20,
    borderBottomWidth: 0, // Remove border
    // We'll use a subtle shadow instead of a hard border
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 4,
    zIndex: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  headerTitle: {
    fontSize: 34, // Larger, more editorial
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 40,
  },
  headerSubtitle: {
    fontSize: 15,
    marginTop: 6,
    opacity: 0.6,
    letterSpacing: -0.2,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 100, // Pill
    gap: 6,
    // Add Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: "700",
  },
  sectionsContainer: {
    flex: 1,
  },
  sectionsContent: {
    paddingTop: 24, // More breathing room at top
    paddingBottom: 100, // Extra padding for tab bar
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  emptyIconContainer: {
    width: 120, // Larger
    height: 120,
    borderRadius: 60,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 6,
  },
  emptyTitle: {
    fontSize: 28,
    fontWeight: "800",
    marginTop: 0,
    marginBottom: 12,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  emptyDescription: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 40,
    lineHeight: 26,
    opacity: 0.7,
  },
  preferencesButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 32,
    paddingVertical: 18,
    borderRadius: 100, // Pill
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  preferencesButtonText: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  loadMoreContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    marginBottom: 20,
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: "600",
    opacity: 0.5,
  },
});

export default RecommendedScreen;

