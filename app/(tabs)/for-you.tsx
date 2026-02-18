import EmptyState from "@/components/common/EmptyState";
import { ForYouSkeleton } from "@/components/common/SkeletonLoader";
import StoreUpdatesModal from "@/components/features/notifications/StoreUpdatesModal";
import MenuRecommendationSectionComponent from "@/components/features/recommendations/MenuRecommendation";
import SpotRecommendationSectionComponent from "@/components/features/recommendations/SpotRecommendation";
import RestaurantDetailScreen from "@/components/features/restaurant/RestaurantDetailScreen";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import { useRenderProfiler } from "@/hooks/useRenderProfiler";
import { useMenuRecommendations } from "@/hooks/useMenuRecommendations";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useStoreUpdates } from "@/hooks/useStoreUpdates";
import {
    ForYouSection,
    getBudgetFriendlyMenuItems,
    getPopularMenuItems,
    getPreferenceBasedMenuItems,
    getPreferenceBasedSpots,
    getRandomMenuItems,
    getRandomSpots,
} from "@/services/menuRecommendationsService";
import { MenuItem } from "@/services/menuService";
import {
    hasCompletedPreferences,
    hasSelectedPreferences,
} from "@/services/preferencesService";
import {
    subscribeToDiningSpotsChanges,
    subscribeToMenuCategoriesChanges,
    subscribeToMenuItemVariantsChanges,
    subscribeToMenuItemsChanges,
    subscribeToReviewsChanges,
    unsubscribeChannel,
} from "@/services/realtimeSync";
import { DiningSpot, getDiningSpotById } from "@/services/restaurantService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { useNetworkCompat as useNetwork } from "@/stores/networkStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { FlashList, ListRenderItem } from "@shopify/flash-list";
import { RealtimeChannel } from "@supabase/supabase-js";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Dimensions,
    Modal,
    Platform,
    RefreshControl,
    StyleSheet,
    Text,
    View
} from "react-native";

const { width } = Dimensions.get('window');

/**
 * For You Screen - Personalized Recommendations
 *
 * Redesigned from scratch for a premium, bold, and modern aesthetic.
 */
const RecommendedScreen: React.FC = () => {
  const { theme } = useTheme();
  const { isOnline } = useNetwork();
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
  const refreshDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFocusRefreshRef = useRef(0);

  // Expanded Sections State - kept for compatibility but redesigned
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(),
  );
  const [sectionFullData, setSectionFullData] = useState<Record<string, any[]>>(
    {},
  );
  const [loadingSections, setLoadingSections] = useState<Set<string>>(
    new Set(),
  );
  const {
    sections: forYouSections,
    isLoading: isSectionsLoading,
    refresh: refreshSections,
  } = useMenuRecommendations(user?.id);
  useRenderProfiler("ForYouScreen");

  const invalidateExpandedCacheForTable = useCallback(
    (tableName?: string) => {
      if (!tableName) {
        setSectionFullData({});
        return;
      }

      const affectsMenuSections =
        tableName === "menu_items" ||
        tableName === "menu_item_variants" ||
        tableName === "menu_sections";
      const affectsSpotSections =
        tableName === "dining_spots" || tableName === "reviews";

      if (!affectsMenuSections && !affectsSpotSections) {
        return;
      }

      setSectionFullData((prev) => {
        const next = { ...prev };
        const titlesToInvalidate = new Set(
          forYouSections
            .filter((section) => {
              if (affectsMenuSections && section.type === "menu") return true;
              if (affectsSpotSections && section.type === "spot") return true;
              return false;
            })
            .map((section) => section.data.title),
        );

        let didChange = false;
        titlesToInvalidate.forEach((title) => {
          if (title in next) {
            delete next[title];
            didChange = true;
          }
        });

        return didChange ? next : prev;
      });
    },
    [forYouSections],
  );

  const handleToggleSection = useCallback(
    async (sectionTitle: string, sectionType: "menu" | "spot") => {
      haptics.light();
      // ... (Existing logic for fetching full data if needed)
       let isNowExpanding = false;
      setExpandedSections((prev) => {
        const next = new Set(prev);
        if (next.has(sectionTitle)) {
          next.delete(sectionTitle);
          isNowExpanding = false;
        } else {
          next.add(sectionTitle);
          isNowExpanding = true;
        }
        return next;
      });

      if (isNowExpanding && !sectionFullData[sectionTitle]) {
        if (!isOnline) {
          const cachedSection = forYouSections.find(
            (section) =>
              section.type === sectionType && section.data.title === sectionTitle,
          );
          if (cachedSection) {
            setSectionFullData((prev) => ({
              ...prev,
              [sectionTitle]: cachedSection.data.recommendations as any[],
            }));
          }
          return;
        }

        setLoadingSections((prev) => {
            const next = new Set(prev);
            next.add(sectionTitle);
            return next;
        });
        try {
          const limit = 50;
          let items: any[] = [];
          
          // ... (Fetch logic same as before)
           if (sectionType === "menu") {
            if (sectionTitle === "Recommended Menu" && user?.id) {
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
              if (!items || items.length === 0) {
                 // Fallback if preferences yield no results
                 items = await getRandomSpots(limit);
              }
            } else {
              items = await getRandomSpots(limit);
            }
          }

          setSectionFullData((prev) => ({ ...prev, [sectionTitle]: items }));
        } catch (error) {
          logger.error(
            `[ForYou] Error fetching expanded data for ${sectionTitle}:`,
            error,
          );
        } finally {
          setLoadingSections((prev) => {
            const next = new Set(prev);
            next.delete(sectionTitle);
            return next;
          });
        }
      }
    },
    [forYouSections, isOnline, sectionFullData, user?.id],
  );

  const handleToggleMenuSection = useCallback((title: string) => {
    handleToggleSection(title, "menu");
  }, [handleToggleSection]);

  const handleToggleSpotSection = useCallback((title: string) => {
    handleToggleSection(title, "spot");
  }, [handleToggleSection]);

  const {
    updates: storeUpdates,
    showModal: showUpdatesModal,
    setShowModal: setShowUpdatesModal,
  } = useStoreUpdates(user?.id ?? null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user?.id || hasCheckedPreferences.current) {
      return;
    }

    const checkPreferences = async () => {
      try {
        hasCheckedPreferences.current = true;
        const hasCompletedPrefs = await hasCompletedPreferences(user.id);
        setHasPreferences(hasCompletedPrefs);

        if (!hasCompletedPrefs) {
             requestAnimationFrame(() => {
            router.push("/(tabs)/preferences?firstTime=true");
          });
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

  const scheduleRefresh = useCallback(
    (delayMs = 350) => {
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
      refreshDebounceRef.current = setTimeout(() => {
        refreshSections();
      }, delayMs);
    },
    [refreshSections],
  );

  const { isRefreshing: isHapticRefreshing, handleRefresh: onRefresh } =
    usePullToRefresh(handleRefresh);

  useFocusEffect(
    useCallback(() => {
      if (user?.id) {
        hasSelectedPreferences(user.id).then(setHasPreferences);
      }
      const now = Date.now();
      // Avoid hammering the network when users switch tabs rapidly.
      if (now - lastFocusRefreshRef.current > 30_000) {
        lastFocusRefreshRef.current = now;
        scheduleRefresh(0);
      }
    }, [scheduleRefresh, user?.id]),
  );

  useEffect(() => {
    if (!user) return;
    const spotsChannel = subscribeToDiningSpotsChanges((payload) => {
      invalidateExpandedCacheForTable(payload.table);
      scheduleRefresh();
    });
    const reviewsChannel = subscribeToReviewsChanges((payload) => {
      invalidateExpandedCacheForTable(payload.table);
      scheduleRefresh();
    });
    const menuItemsChannel = subscribeToMenuItemsChanges((payload) => {
      invalidateExpandedCacheForTable(payload.table);
      scheduleRefresh();
    });
    const menuSectionsChannel = subscribeToMenuCategoriesChanges((payload) => {
      invalidateExpandedCacheForTable(payload.table);
      scheduleRefresh();
    });
    const menuVariantsChannel = subscribeToMenuItemVariantsChanges((payload) => {
      invalidateExpandedCacheForTable(payload.table);
      scheduleRefresh();
    });
    realtimeChannelsRef.current = [
      spotsChannel,
      reviewsChannel,
      menuItemsChannel,
      menuSectionsChannel,
      menuVariantsChannel,
    ];
    return () => {
      realtimeChannelsRef.current.forEach((channel) => {
        if (channel) unsubscribeChannel(channel);
      });
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
      realtimeChannelsRef.current = [];
    };
  }, [invalidateExpandedCacheForTable, scheduleRefresh, user]);

  const handleMenuItemPress = useCallback(
    async (item: MenuItem, spotId: string, _spotName: string) => {
      haptics.light();
      try {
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

  const handleSpotPress = useCallback((spot: DiningSpot) => {
    haptics.light();
    setSelectedRestaurant(spot);
    setDetailModalVisible(true);
  }, []);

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

  // Modern Header Component - Adopted from old-foryou.ts editorial style
  const headerComponent = useMemo(
    () => (
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.background,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.headerContent}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              {hasPreferences ? "For You" : "Discover"}
            </Text>
            <Text
              style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}
            >
              {hasPreferences
                ? "Based on your preferences"
                : "Explore local favorites"}
            </Text>
          </View>
          {user ? (
            <SimplePressable
              onPress={() => router.push("/(tabs)/preferences")}
              style={[styles.editButton, { backgroundColor: theme.colors.surface }]}
            >
              <Ionicons
                name="options-outline"
                size={20}
                color={theme.colors.primary}
              />
              <Text style={[styles.editButtonText, { color: theme.colors.primary }]}>
                Edit
              </Text>
            </SimplePressable>
          ) : null}
        </View>
      </View>
    ),
    [hasPreferences, router, theme.colors, user],
  );

  const renderSectionItem: ListRenderItem<ForYouSection> = useCallback(({ item }) => {
    const isExpanded = expandedSections.has(item.data.title);
    const isLoading = loadingSections.has(item.data.title);
    const expandedData = sectionFullData[item.data.title];

    return item.type === "menu" ? (
        <MenuRecommendationSectionComponent
            key={`menu-${item.data.title}`}
            section={item.data}
            onItemPress={handleMenuItemPress}
            isExpanded={isExpanded}
            isLoadingExpanded={isLoading}
            expandedData={expandedData}
            onToggleExpand={handleToggleMenuSection}
        />
    ) : (
        <SpotRecommendationSectionComponent
            key={`spot-${item.data.title}`}
            section={item.data}
            onSpotPress={handleSpotPress}
            isExpanded={isExpanded}
            isLoadingExpanded={isLoading}
            expandedData={expandedData}
            onToggleExpand={handleToggleSpotSection}
        />
    );
  }, [expandedSections, loadingSections, sectionFullData, handleMenuItemPress, handleToggleMenuSection, handleSpotPress, handleToggleSpotSection]);

  // Filter out empty sections
  const visibleSections = useMemo(
    () =>
      forYouSections.filter((section) => section.data.recommendations?.length > 0),
    [forYouSections],
  );

  const sectionKeyExtractor = useCallback(
    (item: ForYouSection) => `${item.type}-${item.data.title}`,
    [],
  );

  if (isSectionsLoading && forYouSections.length === 0) {
    return <ForYouSkeleton />;
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <FlashList
        data={visibleSections}
        renderItem={renderSectionItem}
        estimatedItemSize={200}
        drawDistance={700}
        keyExtractor={sectionKeyExtractor}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={headerComponent}
        ListEmptyComponent={
            <EmptyState
                icon="restaurant-outline"
                title={user ? "No Recommendations Yet" : "Welcome to BudgetWise"}
                description={
                    user
                    ? "Complete your preferences to discover personalized food spots just for you"
                    : "Sign in to get personalized food spot recommendations"
                }
                action={
                    user
                    ? {
                        label: "Set Preferences",
                        onPress: () => router.push("/(tabs)/preferences?firstTime=true"),
                        icon: "options",
                        }
                    : undefined
                }
            />
        }
        refreshControl={
            <RefreshControl
                refreshing={isHapticRefreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
                progressViewOffset={Platform.OS === 'ios' ? 40 : 0}
            />
        }
      />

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
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'ios' ? 70 : 50,
    paddingBottom: 8,
    zIndex: 100,
    borderBottomWidth: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 4,
  },
  headerContent: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
  },
  headerTitle: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 40,
  },
  headerSubtitle: {
    fontSize: 15,
    fontWeight: "500",
    opacity: 0.6,
    marginTop: 6,
    letterSpacing: -0.2,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 100,
    gap: 6,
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
  listContent: {
    paddingTop: 0,
    paddingBottom: 100, // Tab bar padding
  },
});

export default RecommendedScreen;
