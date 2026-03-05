import EmptyStateComponent from "@/components/common/EmptyState";
import { ForYouSkeleton } from "@/components/common/SkeletonLoader";
import StoreUpdatesModal from "@/components/features/notifications/StoreUpdatesModal";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import MenuRecommendationSectionComponent from "@/components/features/recommendations/MenuRecommendation";
import SpotRecommendationSectionComponent from "@/components/features/recommendations/SpotRecommendation";
import RestaurantDetailScreen from "@/components/features/restaurant/RestaurantDetailScreen";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useJsThreadStallProfiler } from "@/hooks/useJsThreadStallProfiler";
import { useMenuRecommendations } from "@/hooks/useMenuRecommendations";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { useRenderProfiler } from "@/hooks/useRenderProfiler";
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
import { trackPersonalizationEvent } from "@/services/personalizationEventsService";
import {
  hasCompletedPreferences,
  hasSelectedPreferences,
} from "@/services/preferencesService";
import { DiningSpot, getDiningSpotById } from "@/services/restaurantService";
import { useNetworkCompat as useNetwork } from "@/stores/networkStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";
import { FlashList, ListRenderItem } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import React, {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Dimensions,
  Modal,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width: _width } = Dimensions.get("window");
const FEED_DELTA_WINDOW_MS = 300;

/**
 * For You Screen - Personalized Recommendations
 *
 * Redesigned from scratch for a premium, bold, and modern aesthetic.
 */
const RecommendedScreen: React.FC = () => {
  const { theme } = useTheme();
  const { isOnline } = useNetwork();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<DiningSpot | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [hasPreferences, setHasPreferences] = useState<boolean>(false);
  const isMountedRef = useRef(true);
  const hasCheckedPreferences = useRef(false);
  const refreshDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bufferedRealtimeTablesRef = useRef<Set<string>>(new Set());
  const lastFocusRefreshRef = useRef(0);
  const impressionSessionRef = useRef(
    `foryou-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const trackedImpressionKeysRef = useRef<Set<string>>(new Set());

  // Expanded Sections State - kept for compatibility but redesigned
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(),
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
  const deferredForYouSections = useDeferredValue(forYouSections);
  useRenderProfiler("ForYouScreen", 10, {
    sections: deferredForYouSections.length,
    expanded: expandedSections.size,
    loadingExpanded: loadingSections.size,
    hasModal: detailModalVisible,
  });
  useJsThreadStallProfiler("ForYouScreen");

  const sectionTitlesByType = useMemo(() => {
    const menu = new Set<string>();
    const spot = new Set<string>();

    deferredForYouSections.forEach((section) => {
      if (section.type === "menu") {
        menu.add(section.data.title);
        return;
      }
      spot.add(section.data.title);
    });

    return { menu, spot };
  }, [deferredForYouSections]);

  const sectionsByTypeAndTitle = useMemo(() => {
    const menu = new Map<string, ForYouSection>();
    const spot = new Map<string, ForYouSection>();

    deferredForYouSections.forEach((section) => {
      if (section.type === "menu") {
        menu.set(section.data.title, section);
        return;
      }
      spot.set(section.data.title, section);
    });

    return { menu, spot };
  }, [deferredForYouSections]);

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
        const titlesToInvalidate = new Set<string>();
        if (affectsMenuSections) {
          sectionTitlesByType.menu.forEach((title) => {
            titlesToInvalidate.add(title);
          });
        }
        if (affectsSpotSections) {
          sectionTitlesByType.spot.forEach((title) => {
            titlesToInvalidate.add(title);
          });
        }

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
    [sectionTitlesByType.menu, sectionTitlesByType.spot],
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
          const cachedSection =
            sectionType === "menu"
              ? sectionsByTypeAndTitle.menu.get(sectionTitle)
              : sectionsByTypeAndTitle.spot.get(sectionTitle);
          if (cachedSection) {
            setSectionFullData((prev) => ({
              ...prev,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          let items: any[] = [];

          // ... (Fetch logic same as before)
          if (sectionType === "menu") {
            if (sectionTitle === "Best Match" && user?.id) {
              items = await getPreferenceBasedMenuItems(user.id, limit);
            } else if (sectionTitle === "Budget Picks") {
              items = await getBudgetFriendlyMenuItems(limit);
            } else if (sectionTitle === "Popular Picks") {
              items = await getPopularMenuItems(limit);
            } else {
              items = await getRandomMenuItems(limit);
            }
          } else {
            if (sectionTitle === "Quick Pickup" && user?.id) {
              items = await getPreferenceBasedSpots(user.id, limit);
              if (!items || items.length === 0) {
                // Fallback if preferences yield no results
                items = await getRandomSpots(limit);
              }
            } else if (sectionTitle === "New Stalls") {
              items = await getRandomSpots(limit);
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
    [
      isOnline,
      sectionFullData,
      sectionsByTypeAndTitle.menu,
      sectionsByTypeAndTitle.spot,
      user?.id,
    ],
  );

  const handleToggleMenuSection = useCallback(
    (title: string) => {
      handleToggleSection(title, "menu");
    },
    [handleToggleSection],
  );

  const handleToggleSpotSection = useCallback(
    (title: string) => {
      handleToggleSection(title, "spot");
    },
    [handleToggleSection],
  );

  const {
    updates: storeUpdates,
    showModal: showUpdatesModal,
    setShowModal: setShowUpdatesModal,
  } = useStoreUpdates(user?.id ?? null);

  useEffect(() => {
    isMountedRef.current = true;
    const buffered = bufferedRealtimeTablesRef.current;
    return () => {
      isMountedRef.current = false;
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
      buffered.clear();
    };
  }, []);

  useEffect(() => {
    hasCheckedPreferences.current = false;
    setHasPreferences(false);
    setExpandedSections(new Set());
    setSectionFullData({});
    setLoadingSections(new Set());
    setSelectedRestaurant(null);
    setDetailModalVisible(false);
    bufferedRealtimeTablesRef.current.clear();
    trackedImpressionKeysRef.current.clear();
    impressionSessionRef.current = `foryou-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || hasCheckedPreferences.current) {
      return;
    }

    const checkPreferences = async () => {
      try {
        const netState = await NetInfo.fetch();
        const isDefinitelyOffline =
          netState.isConnected === false ||
          netState.isInternetReachable === false;

        // Safe mode: never route to preferences while offline.
        if (isDefinitelyOffline || !isOnline) {
          return;
        }

        hasCheckedPreferences.current = true;
        const hasCompletedPrefs = await hasCompletedPreferences(user.id);
        setHasPreferences(hasCompletedPrefs);

        if (!hasCompletedPrefs) {
          requestAnimationFrame(() => {
            router.push("/(tabs)/preferences?firstTime=true");
          });
        }
      } catch (error) {
        hasCheckedPreferences.current = false;
        logger.error("[ForYou] Error checking preferences:", error);
      }
    };

    checkPreferences();
  }, [isOnline, user?.id, router]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    await refreshSections();
    setIsRefreshing(false);
  }, [refreshSections, isRefreshing]);

  const scheduleRefresh = useCallback(
    (delayMs = FEED_DELTA_WINDOW_MS) => {
      if (refreshDebounceRef.current) {
        clearTimeout(refreshDebounceRef.current);
      }
      refreshDebounceRef.current = setTimeout(() => {
        refreshSections();
      }, delayMs);
    },
    [refreshSections],
  );

  const flushBufferedRealtimeUpdates = useCallback(() => {
    const bufferedTables = Array.from(bufferedRealtimeTablesRef.current);
    bufferedRealtimeTablesRef.current.clear();
    if (bufferedTables.length > 0) {
      bufferedTables.forEach((tableName) =>
        invalidateExpandedCacheForTable(tableName),
      );
    }
    scheduleRefresh(0);
  }, [invalidateExpandedCacheForTable, scheduleRefresh]);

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

  useRealtimeRefresh({
    tables: [],
    subscriptions: user
      ? [
          { table: "dining_spots", channelName: "dining_spots_changes" },
          { table: "reviews", channelName: "reviews_changes" },
        ]
      : [],
    enabled: !!user,
    debounceMs: FEED_DELTA_WINDOW_MS,
    onEvent: (payload) => {
      if (payload.table) {
        bufferedRealtimeTablesRef.current.add(payload.table);
      }
    },
    onRefresh: flushBufferedRealtimeUpdates,
  });

  useDomainRealtime({
    domain: "menu",
    subscriptions: user
      ? [
          { table: "menu_items", channelName: "menu_items_changes" },
          { table: "menu_sections", channelName: "menu_sections_changes" },
          {
            table: "menu_item_variants",
            channelName: "menu_item_variants_changes",
          },
        ]
      : [],
    enabled: !!user,
    bufferMs: FEED_DELTA_WINDOW_MS,
    onEvent: (payload) => {
      if (payload.table) {
        bufferedRealtimeTablesRef.current.add(payload.table);
      }
    },
    onRefresh: flushBufferedRealtimeUpdates,
  });

  const handleMenuItemPress = useCallback(
    async (item: MenuItem, spotId: string, _spotName: string) => {
      haptics.light();
      if (user?.id) {
        const clickedAt = new Date().toISOString();
        void trackPersonalizationEvent({
          userId: user.id,
          eventType: "click",
          entityType: "menu_item",
          entityId: item.id,
          spotId,
          category:
            (item as Partial<{ category: string; section_name: string }>)
              .category ||
            (item as Partial<{ section_name: string }>).section_name ||
            undefined,
          eventKey: `foryou-click:menu:${user.id}:${item.id}:${clickedAt}`,
          metadata: {
            source: "for_you",
            clickedAt,
          },
        });
      }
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
    [user?.id],
  );

  const handleSpotPress = useCallback(
    (spot: DiningSpot) => {
      haptics.light();
      if (user?.id) {
        const clickedAt = new Date().toISOString();
        void trackPersonalizationEvent({
          userId: user.id,
          eventType: "click",
          entityType: "dining_spot",
          entityId: spot.id,
          category: spot.food_category || undefined,
          eventKey: `foryou-click:spot:${user.id}:${spot.id}:${clickedAt}`,
          metadata: {
            source: "for_you",
            clickedAt,
          },
        });
      }
      setSelectedRestaurant(spot);
      setDetailModalVisible(true);
    },
    [user?.id],
  );

  const _handleStoreUpdatePress = useCallback(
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
            paddingTop: Math.max(
              insets.top + 12,
              Platform.OS === "ios" ? 70 : 50,
            ),
          },
        ]}
      >
        <View style={styles.headerContent}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              For You
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                { color: theme.colors.textSecondary },
              ]}
            >
              {hasPreferences
                ? "Based on your preferences"
                : "Explore local favorites"}
            </Text>
          </View>
          {user ? (
            <SimplePressable
              onPress={() => router.push("/(tabs)/preferences")}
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
          ) : null}
        </View>
        <DomainSyncStatus domain="menu" />
      </View>
    ),
    [insets.top, router, theme.colors, user, hasPreferences],
  );

  const renderSectionItem: ListRenderItem<ForYouSection> = useCallback(
    ({ item }) => {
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
    },
    [
      expandedSections,
      loadingSections,
      sectionFullData,
      handleMenuItemPress,
      handleToggleMenuSection,
      handleSpotPress,
      handleToggleSpotSection,
    ],
  );

  // Filter out empty sections
  const visibleSections = useMemo(
    () =>
      deferredForYouSections.filter(
        (section) => section.data.recommendations?.length > 0,
      ),
    [deferredForYouSections],
  );

  useEffect(() => {
    if (!user?.id || visibleSections.length === 0) {
      return;
    }

    for (const section of visibleSections) {
      if (section.type === "menu") {
        section.data.recommendations
          .slice(0, 8)
          .forEach((recommendation, index) => {
            const itemId = recommendation.item?.id;
            if (!itemId) return;
            const eventKey = `foryou-impression:menu:${user.id}:${impressionSessionRef.current}:${section.data.title}:${itemId}`;
            if (trackedImpressionKeysRef.current.has(eventKey)) return;
            trackedImpressionKeysRef.current.add(eventKey);
            void trackPersonalizationEvent({
              userId: user.id,
              eventType: "impression",
              entityType: "menu_item",
              entityId: itemId,
              spotId: recommendation.spotId,
              category:
                (
                  recommendation.item as Partial<{
                    category: string;
                    section_name: string;
                  }>
                ).category ||
                (recommendation.item as Partial<{ section_name: string }>)
                  .section_name ||
                undefined,
              eventKey,
              metadata: {
                source: "for_you",
                section: section.data.title,
                position: index,
              },
            });
          });
      } else {
        section.data.recommendations
          .slice(0, 6)
          .forEach((recommendation, index) => {
            const spotId = recommendation.spot?.id;
            if (!spotId) return;
            const eventKey = `foryou-impression:spot:${user.id}:${impressionSessionRef.current}:${section.data.title}:${spotId}`;
            if (trackedImpressionKeysRef.current.has(eventKey)) return;
            trackedImpressionKeysRef.current.add(eventKey);
            void trackPersonalizationEvent({
              userId: user.id,
              eventType: "impression",
              entityType: "dining_spot",
              entityId: spotId,
              category: recommendation.spot.food_category || undefined,
              eventKey,
              metadata: {
                source: "for_you",
                section: section.data.title,
                position: index,
              },
            });
          });
      }
    }
  }, [user?.id, visibleSections]);

  const sectionKeyExtractor = useCallback(
    (item: ForYouSection) => `${item.type}-${item.data.title}`,
    [],
  );

  // FlashList v2 auto-measures item sizes

  const overrideItemLayout = useCallback(
    (layout: { span?: number }, _item: ForYouSection) => {
      layout.span = 1;
    },
    [],
  );

  if (isSectionsLoading && forYouSections.length === 0) {
    return <ForYouSkeleton />;
  }

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <FlashList
        data={visibleSections}
        renderItem={renderSectionItem}
        drawDistance={700}
        overrideItemLayout={overrideItemLayout}
        keyExtractor={sectionKeyExtractor}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: 100 + Math.max(insets.bottom, 0) },
        ]}
        ListHeaderComponent={headerComponent}
        ListEmptyComponent={
          <EmptyStateComponent
            icon={isOnline ? "restaurant-outline" : "cloud-offline-outline"}
            variant={isOnline ? "empty" : "offline"}
            title={
              isOnline
                ? user
                  ? "No Recommendations Yet"
                  : "Welcome to BudgetWise"
                : "You're Offline"
            }
            description={
              isOnline
                ? user
                  ? "Complete your preferences to discover personalized food spots just for you"
                  : "Sign in to get personalized food spot recommendations"
                : "Showing cached recommendations. Reconnect for fresh updates."
            }
            action={
              isOnline && user
                ? {
                    label: "Set Preferences",
                    onPress: () =>
                      router.push("/(tabs)/preferences?firstTime=true"),
                    icon: "options",
                  }
                : undefined
            }
            compact
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={isHapticRefreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
            progressBackgroundColor={theme.colors.surface}
            progressViewOffset={Platform.OS === "ios" ? insets.top + 8 : 0}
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
      {user != null && (
        <StoreUpdatesModal
          visible={showUpdatesModal}
          updates={storeUpdates}
          userId={user.id}
          onClose={() => setShowUpdatesModal(false)}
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
    paddingTop: Platform.OS === "ios" ? 70 : 50,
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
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
