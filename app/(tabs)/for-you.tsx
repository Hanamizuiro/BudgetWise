import { ForYouSkeleton } from "@/components/common/SkeletonLoader";
import StoreUpdatesModal from "@/components/features/notifications/StoreUpdatesModal";
import MenuRecommendationSectionComponent from "@/components/features/recommendations/MenuRecommendationSection";
import SpotRecommendationSectionComponent from "@/components/features/recommendations/SpotRecommendationSection";
import RestaurantDetailScreen from "@/components/features/restaurant/RestaurantDetailScreen";
import { useAuth } from "@/contexts/AuthContext";
import { useMenuRecommendations } from "@/hooks/useMenuRecommendations";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useStoreUpdates } from "@/hooks/useStoreUpdates";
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
  TouchableOpacity,
  View,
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
        <TouchableOpacity
          style={[
            styles.preferencesButton,
            { backgroundColor: theme.colors.primary },
          ]}
          onPress={() => {
            router.push("/(tabs)/preferences?firstTime=true");
          }}
          activeOpacity={0.8}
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
        </TouchableOpacity>
      ) : null}
    </View>
  );

  if (isSectionsLoading && forYouSections.length === 0) {
    return <ForYouSkeleton />;
  }

  // Render menu sections view
  const renderForYouSectionsView = () => (
    <ScrollView
      style={styles.sectionsContainer}
      contentContainerStyle={styles.sectionsContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing || isHapticRefreshing}
          onRefresh={onRefresh}
          tintColor={theme.colors.primary}
          colors={[theme.colors.primary]}
        />
      }
    >
      {forYouSections.length > 0
        ? forYouSections
            .filter((section) => {
              if (section.type === "menu") {
                return section.data.recommendations?.length > 0;
              } else {
                return section.data.recommendations?.length > 0;
              }
            })
            .map((section, index) => {
              if (section.type === "menu") {
                return (
                  <MenuRecommendationSectionComponent
                    key={`menu-${section.data.title}-${index}`}
                    section={section.data}
                    onItemPress={handleMenuItemPress}
                  />
                );
              } else {
                return (
                  <SpotRecommendationSectionComponent
                    key={`spot-${section.data.title}-${index}`}
                    section={section.data}
                    onSpotPress={handleSpotPress}
                  />
                );
              }
            })
        : renderEmptyState()}
    </ScrollView>
  );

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

          <TouchableOpacity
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
          </TouchableOpacity>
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 4,
    opacity: 0.7,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    gap: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: "700",
  },
  sectionsContainer: {
    flex: 1,
  },
  sectionsContent: {
    paddingTop: 16,
    paddingBottom: 40,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  emptyIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  emptyTitle: {
    fontSize: 26,
    fontWeight: "800",
    marginTop: 20,
    marginBottom: 8,
    textAlign: "center",
  },
  emptyDescription: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 32,
    lineHeight: 24,
    opacity: 0.7,
  },
  preferencesButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 40,
    paddingVertical: 16,
    borderRadius: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  preferencesButtonText: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});

export default RecommendedScreen;
