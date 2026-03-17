import { DashboardStatsSkeleton } from "@/components/common/SkeletonLoader";
import AnalyticsCharts from "@/components/features/dashboard/AnalyticsCharts";
import PriceHistoryCharts from "@/components/features/dashboard/PriceHistoryCharts";
import { SalesAnalytics } from "@/components/features/dashboard/SalesAnalytics";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { deleteDiningSpot } from "@/services/adminService";
import {
  Collaborator,
  generateInviteCode,
  getCollaborators,
  removeCollaborator,
} from "@/services/collaboratorService";
import { getRestaurantFavoritesCount } from "@/services/favoritesService";
import { isOnline } from "@/services/networkDetector";
import { getCachedDiningSpotsOffline } from "@/services/offlineCache";
import { getOwnerPendingPickupOrdersCount } from "@/services/ownerPickupService";
import {
  getMenuItemsStability,
  getPriceHistory,
  MenuItemStability,
  PriceHistoryRecord,
} from "@/services/priceHistoryService";
import { DiningSpot, getOwnedRestaurants } from "@/services/restaurantService";
import { getReviewStats } from "@/services/reviewsService";
import {
  getDiningSpotVisibility,
  getOwnerStatus,
  getPickupOrdersEnabled,
  getUserSubmissions,
  SpotSubmission,
  toggleDiningSpotVisibility,
  togglePickupOrdersEnabled,
} from "@/services/spotSubmissionService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import BottomSheet, {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import * as Clipboard from "expo-clipboard";
import * as Print from "expo-print";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type RestaurantStats = {
  averageRating: number;
  totalReviews: number;
  favoritesCount: number;
};

// Extended type for admin mode that can hold either SpotSubmission or DiningSpot
type RestaurantData = SpotSubmission | DiningSpot;
const getManagedRestaurantsCacheKey = (userId: string) =>
  `owner_dashboard_manageable_restaurants_v1:${userId}`;

export default function OwnerDashboardScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const colors = theme.colors;
  const router = useRouter();
  const params = useLocalSearchParams<{ adminMode?: string }>();
  const isAdminMode = params.adminMode === "true";
  const { showAlert, AlertComponent } = useCustomAlert();
  const { showToast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantData[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<RestaurantData | null>(null);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryRecord[]>([]);
  const [menuStability, setMenuStability] = useState<MenuItemStability[]>([]);
  const [loadingPriceHistory, setLoadingPriceHistory] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [isPickupEnabled, setIsPickupEnabled] = useState(true);
  const [togglingPickup, setTogglingPickup] = useState(false);
  const [restaurantStats, setRestaurantStats] =
    useState<RestaurantStats | null>(null);
  const [pendingPickupCount, setPendingPickupCount] = useState(0);

  // Collaborator state
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const isPickupCountRefreshInProgressRef = useRef(false);
  const hasPendingPickupCountRefreshRef = useRef(false);

  // Bottom sheet for price history
  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ["65%", "90%"], []);

  // Helper to get restaurant ID from either type
  const getRestaurantId = (
    restaurant: RestaurantData | null,
  ): string | null => {
    if (!restaurant) return null;
    // DiningSpot has 'id', SpotSubmission has 'dining_spot_id' or 'restaurant_id'
    if ("dining_spot_id" in restaurant && restaurant.dining_spot_id)
      return restaurant.dining_spot_id;
    if ("restaurant_id" in restaurant && restaurant.restaurant_id)
      return restaurant.restaurant_id;
    if ("id" in restaurant) return restaurant.id;
    return null;
  };

  const isRestaurantOwnedByCurrentUser = useCallback(
    (restaurant: RestaurantData | null): boolean => {
      if (!restaurant || !user) return false;
      if ("owner_id" in restaurant && typeof restaurant.owner_id === "string") {
        return restaurant.owner_id === user.id;
      }
      return true;
    },
    [user],
  );

  const canManageOwnerSettings =
    !isAdminMode && isRestaurantOwnedByCurrentUser(selectedRestaurant);
  const canManageStallOperations =
    !isAdminMode && !!getRestaurantId(selectedRestaurant);

  const loadRestaurantDetails = useCallback(
    async (restaurant: RestaurantData) => {
      const restaurantId = getRestaurantId(restaurant);
      if (!restaurantId) return;

      if (!isOnline()) {
        const fallbackRating =
          "average_rating" in restaurant &&
          typeof restaurant.average_rating === "number"
            ? restaurant.average_rating
            : 0;
        const fallbackReviews =
          "total_reviews" in restaurant &&
          typeof restaurant.total_reviews === "number"
            ? restaurant.total_reviews
            : 0;
        const fallbackVisible =
          "is_visible" in restaurant &&
          typeof restaurant.is_visible === "boolean"
            ? restaurant.is_visible
            : true;

        setIsVisible(fallbackVisible);
        setRestaurantStats({
          averageRating: fallbackRating,
          totalReviews: fallbackReviews,
          favoritesCount: 0,
        });
        setPendingPickupCount(0);
        setCollaborators([]);
        setInviteCode(null);
        return;
      }

      const shouldLoadCollaborators =
        !isAdminMode && isRestaurantOwnedByCurrentUser(restaurant);

      const [
        { isVisible: visible },
        { isEnabled: pickupEnabled },
        reviewStats,
        { count: favCount },
        pendingCount,
        collabs,
      ] = await Promise.all([
        getDiningSpotVisibility(restaurantId),
        getPickupOrdersEnabled(restaurantId),
        getReviewStats(restaurantId),
        getRestaurantFavoritesCount(restaurantId),
        getOwnerPendingPickupOrdersCount(restaurantId),
        shouldLoadCollaborators
          ? getCollaborators(restaurantId)
          : Promise.resolve<Collaborator[] | null>(null),
      ]);

      setIsVisible(visible ?? true);
      setIsPickupEnabled(pickupEnabled ?? true);
      setRestaurantStats({
        averageRating: reviewStats.average_rating,
        totalReviews: reviewStats.total_reviews,
        favoritesCount: favCount,
      });
      setPendingPickupCount(pendingCount);

      if (shouldLoadCollaborators) {
        setCollaborators(collabs ?? []);
      } else {
        setCollaborators([]);
        setInviteCode(null);
      }
    },
    [isAdminMode, isRestaurantOwnedByCurrentUser],
  );

  const refreshPendingPickupCount = useCallback(async () => {
    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return;

    if (isPickupCountRefreshInProgressRef.current) {
      hasPendingPickupCountRefreshRef.current = true;
      return;
    }

    do {
      hasPendingPickupCountRefreshRef.current = false;
      isPickupCountRefreshInProgressRef.current = true;
      try {
        const count = await getOwnerPendingPickupOrdersCount(restaurantId);
        setPendingPickupCount(count);
      } finally {
        isPickupCountRefreshInProgressRef.current = false;
      }
    } while (hasPendingPickupCountRefreshRef.current);
  }, [selectedRestaurant]);

  const pickupRealtimeSubscriptions = useMemo(() => {
    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return [];
    return [
      {
        table: "pickup_orders",
        channelName: "pickup_orders_changes",
        filter: `dining_spot_id=eq.${restaurantId}`,
      },
    ];
  }, [selectedRestaurant]);

  useDomainRealtime({
    domain: "orders",
    subscriptions: pickupRealtimeSubscriptions,
    onRefresh: refreshPendingPickupCount,
    enabled: pickupRealtimeSubscriptions.length > 0,
    bufferMs: 300,
    reconcileIntervalMs: 5000,
  });

  const salesRealtimeSubscriptions = useMemo(() => {
    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return [];
    return [
      {
        table: "sales_transactions",
        channelName: "sales_transactions_changes",
        filter: `dining_spot_id=eq.${restaurantId}`,
      },
    ];
  }, [selectedRestaurant]);

  const refreshSalesFromRealtime = useCallback(async () => {
    if (!selectedRestaurant) return;
    await loadRestaurantDetails(selectedRestaurant);
  }, [loadRestaurantDetails, selectedRestaurant]);

  useDomainRealtime({
    domain: "sales",
    subscriptions: salesRealtimeSubscriptions,
    onRefresh: refreshSalesFromRealtime,
    enabled: salesRealtimeSubscriptions.length > 0,
    bufferMs: 350,
    reconcileIntervalMs: 10000,
  });

  const loadRestaurants = useCallback(async () => {
    if (!user) return;

    try {
      // Admin mode: load all restaurants
      if (isAdminMode) {
        const allRestaurants = await getOwnedRestaurants(false, false, {
          forceRefresh: true,
        }); // false = admin sees all
        setRestaurants(allRestaurants);
        // Don't auto-select in admin mode - let them choose
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (!isOnline()) {
        const cachedSpots = await getCachedDiningSpotsOffline();
        let manageableSpotIds = new Set<string>();
        try {
          const cachedManageableRaw = await AsyncStorage.getItem(
            getManagedRestaurantsCacheKey(user.id),
          );
          if (cachedManageableRaw) {
            const cachedManageable = JSON.parse(cachedManageableRaw) as {
              id?: string;
            }[];
            manageableSpotIds = new Set(
              cachedManageable
                .map((spot) => spot.id)
                .filter(
                  (id): id is string =>
                    typeof id === "string" && id.trim().length > 0,
                ),
            );
          }
        } catch (cacheError) {
          logger.warn(
            "[OwnerDashboard] Failed reading offline manageable-stalls cache:",
            cacheError,
          );
        }

        const ownedFromCache =
          cachedSpots?.filter(
            (spot) =>
              spot.owner_id === user.id || manageableSpotIds.has(spot.id),
          ) || [];

        setRestaurants(ownedFromCache);
        if (ownedFromCache.length > 0) {
          const currentSelectedId = getRestaurantId(selectedRestaurant);
          const activeRestaurant =
            ownedFromCache.find((r) => r.id === currentSelectedId) ||
            ownedFromCache[0];
          setSelectedRestaurant(activeRestaurant);
          await loadRestaurantDetails(activeRestaurant);
        } else {
          setSelectedRestaurant(null);
          setRestaurantStats(null);
        }

        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      // Owner mode: include both owned and collaborator stores.
      const ownedRestaurants = await getOwnedRestaurants(true, true, {
        forceRefresh: true,
      });
      void AsyncStorage.setItem(
        getManagedRestaurantsCacheKey(user.id),
        JSON.stringify(ownedRestaurants),
      ).catch((cacheError) =>
        logger.warn(
          "[OwnerDashboard] Failed writing manageable-stalls cache:",
          cacheError,
        ),
      );

      if (ownedRestaurants.length > 0) {
        const currentSelectedId = getRestaurantId(selectedRestaurant);
        const activeRestaurant =
          ownedRestaurants.find((r) => r.id === currentSelectedId) ||
          ownedRestaurants[0];
        setRestaurants(ownedRestaurants);
        setSelectedRestaurant(activeRestaurant);
        await loadRestaurantDetails(activeRestaurant);

        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      // Fallback: check spot submissions for backwards compatibility
      const ownerStatus = await getOwnerStatus(user.id);
      if (!ownerStatus || ownerStatus.verification_status !== "approved") {
        setRestaurants([]);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      // Get all approved submissions for this owner
      const submissions = await getUserSubmissions(ownerStatus.id);
      const approved = submissions.filter(
        (s) => s.submission_status === "approved",
      );
      setRestaurants(approved);

      if (approved.length > 0 && !selectedRestaurant) {
        setSelectedRestaurant(approved[0]);
      }

      // Load visibility status for selected restaurant
      if (approved.length > 0) {
        await loadRestaurantDetails(approved[0]);
      }
    } catch (error) {
      logger.error("[OwnerDashboard] Error loading restaurants:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user, selectedRestaurant, isAdminMode, loadRestaurantDetails]);

  // Load restaurant details when selected in admin mode
  const handleSelectRestaurant = useCallback(
    async (restaurant: RestaurantData) => {
      setSelectedRestaurant(restaurant);
      try {
        await loadRestaurantDetails(restaurant);
      } catch (error) {
        logger.error(
          "[OwnerDashboard] Error loading restaurant details:",
          error,
        );
      }
    },
    [loadRestaurantDetails],
  );

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const restaurantRealtimeSubscriptions = useMemo(() => {
    if (!user?.id) return [];
    if (isAdminMode) {
      return [{ table: "dining_spots" }];
    }
    return [
      { table: "dining_spots", filter: `owner_id=eq.${user.id}` },
      { table: "restaurant_collaborators", filter: `user_id=eq.${user.id}` },
    ];
  }, [isAdminMode, user?.id]);

  useRealtimeRefresh({
    tables: [],
    enabled: restaurantRealtimeSubscriptions.length > 0,
    subscriptions: restaurantRealtimeSubscriptions,
    debounceMs: 280,
    reconcileIntervalMs: 12000,
    onRefresh: () => loadRestaurants(),
  });

  const handleTogglePickup = async (value: boolean) => {
    if (!canManageStallOperations) return;

    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return;

    setTogglingPickup(true);

    try {
      const result = await togglePickupOrdersEnabled(restaurantId, value);

      if (result.success) {
        setIsPickupEnabled(value);
        showToast({
          message: value
            ? "Pickup orders enabled"
            : "Pickup orders disabled",
          type: "success",
        });
        haptics.success();
      } else {
        throw new Error(result.error || "Failed to toggle pickup orders");
      }
    } catch (err) {
      logger.error("[Dashboard] Error toggling pickup orders:", err);
      showToast({
        message:
          err instanceof Error
            ? err.message
            : "Failed to toggle pickup orders",
        type: "error",
      });
      haptics.error();
    } finally {
      setTogglingPickup(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (!canManageStallOperations) {
      haptics.warning();
      showToast({
        message: "Only owners or collaborators can change visibility settings",
        type: "warning",
      });
      return;
    }

    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) {
      haptics.warning();
      showToast({
        message: "Please select a restaurant first",
        type: "warning",
      });
      return;
    }

    const newVisibility = !isVisible;
    setTogglingVisibility(true);

    const { success, error } = await toggleDiningSpotVisibility(
      restaurantId,
      newVisibility,
    );

    if (success) {
      setIsVisible(newVisibility);
      haptics.success();
      showToast({
        message: `Restaurant ${newVisibility ? "shown" : "hidden"} successfully`,
        type: "success",
      });
    } else {
      haptics.error();
      showToast({
        message: error || "Failed to update visibility",
        type: "error",
      });
    }

    setTogglingVisibility(false);
  };

  const handleDeleteStore = () => {
    if (!canManageOwnerSettings) {
      haptics.warning();
      showToast({
        message: "Only the store owner can delete this store",
        type: "warning",
      });
      return;
    }

    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return;

    showAlert({
      title: "Delete Store?",
      message: `This will permanently delete "${selectedRestaurant?.name}" and all associated data.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            haptics.warning();
            const success = await deleteDiningSpot(restaurantId);
            if (success) {
              haptics.success();
              showToast({
                message: `"${selectedRestaurant?.name}" has been permanently deleted`,
                type: "success",
              });
              setSelectedRestaurant(null);
              setRestaurantStats(null);
              setPriceHistory([]);
              setMenuStability([]);
              setCollaborators([]);
              setInviteCode(null);
              await loadRestaurants();
            } else {
              haptics.error();
              showToast({
                message: "Couldn't delete store. Please try again.",
                type: "error",
              });
            }
          },
        },
      ],
    });
  };

  // Collaborator handlers - invite codes remain valid until owner regenerates

  const handleGenerateInviteCode = async () => {
    if (!canManageOwnerSettings) {
      haptics.warning();
      showToast({
        message: "Only the store owner can invite team members",
        type: "warning",
      });
      return;
    }

    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return;

    setGeneratingCode(true);
    const result = await generateInviteCode(restaurantId);
    setGeneratingCode(false);

    if (result.success && result.invite_code) {
      setInviteCode(result.invite_code);
      haptics.success();
      showAlert({
        title: "Invite Code Ready! ",
        message: `Share this code with your team member:\n\n${result.invite_code}\n\nThey can join by going to Settings → Join Store.\n\nGenerate a new code anytime to invalidate this one.`,
        buttons: [{ text: "Copy & Close" }],
      });
    } else {
      haptics.error();
      showToast({
        message:
          result.error || "Couldn't generate invite code. Please try again.",
        type: "error",
      });
    }
  };

  const handleRemoveCollaborator = (collab: Collaborator) => {
    if (!canManageOwnerSettings) {
      haptics.warning();
      showToast({
        message: "Only the store owner can remove team members",
        type: "warning",
      });
      return;
    }

    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return;

    const helperName =
      collab.user_name || collab.user_email || "This team member";
    showAlert({
      title: "Remove Team Member?",
      message: `${helperName} will no longer be able to access or manage this store. They can be re-invited later if needed.`,
      buttons: [
        { text: "Keep", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            const result = await removeCollaborator(collab.id, restaurantId);
            if (result.success) {
              haptics.success();
              setCollaborators((prev) =>
                prev.filter((c) => c.id !== collab.id),
              );
              showToast({
                message: `${helperName} has been removed from the team`,
                type: "success",
              });
            } else {
              haptics.error();
              showToast({
                message:
                  result.error ||
                  "Couldn't remove team member. Please try again.",
                type: "error",
              });
            }
          },
        },
      ],
    });
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadRestaurants();
  };

  const handleViewPriceHistory = async () => {
    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) {
      haptics.warning();
      showToast({
        message: "Please select a restaurant first",
        type: "warning",
      });
      return;
    }

    setLoadingPriceHistory(true);
    const [history, stability] = await Promise.all([
      getPriceHistory(restaurantId),
      getMenuItemsStability(restaurantId),
    ]);
    setPriceHistory(history);
    setMenuStability(stability);
    setLoadingPriceHistory(false);

    if (stability.length === 0) {
      haptics.warning();
      showToast({
        message: "No menu items found for this restaurant.",
        type: "info",
      });
    } else {
      bottomSheetRef.current?.expand();
    }
  };

  const handleExportPriceHistory = async () => {
    if (menuStability.length === 0) return;

    try {
      const html = generatePriceHistoryPdfHtml();
      const { uri } = await Print.printToFileAsync({
        html,
        base64: false,
      });

      if (Platform.OS === "web") {
        window.open(uri, "_blank");
      } else {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, {
            mimeType: "application/pdf",
            dialogTitle: `Price History - ${selectedRestaurant?.name}`,
            UTI: "com.adobe.pdf",
          });
        } else {
          showToast({
            message: "PDF saved successfully",
            type: "success",
          });
        }
      }
      haptics.success();
    } catch (error) {
      logger.error("[OwnerDashboard] Error exporting:", error);
      haptics.error();
      showToast({
        message: "Failed to export. Please try again.",
        type: "error",
      });
    }
  };

  const generatePriceHistoryPdfHtml = (): string => {
    const eateryName = selectedRestaurant?.name || "Stall";
    const currentDate = new Date().toLocaleDateString("en-PH", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    // Stability stats
    const stableItems = menuStability.filter((m) => m.status === "stable");
    const changedItems = menuStability.filter((m) => m.status === "changed");
    const volatileItems = menuStability.filter((m) => m.status === "volatile");

    // Group by item for the chart - calculate net change from oldest to newest price
    const itemChanges = priceHistory.reduce(
      (acc, record) => {
        if (!acc[record.menu_item_name]) {
          acc[record.menu_item_name] = {
            name: record.menu_item_name,
            changes: [],
            oldestPrice: record.old_price,
            newestPrice: record.new_price,
            oldestDate: record.changed_at,
            newestDate: record.changed_at,
          };
        }
        acc[record.menu_item_name].changes.push(record);

        // Track oldest and newest prices based on date
        const recordDate = new Date(record.changed_at).getTime();
        const currentOldest = new Date(
          acc[record.menu_item_name].oldestDate,
        ).getTime();
        const currentNewest = new Date(
          acc[record.menu_item_name].newestDate,
        ).getTime();

        if (recordDate < currentOldest) {
          acc[record.menu_item_name].oldestPrice = record.old_price;
          acc[record.menu_item_name].oldestDate = record.changed_at;
        }
        if (recordDate >= currentNewest) {
          acc[record.menu_item_name].newestPrice = record.new_price;
          acc[record.menu_item_name].newestDate = record.changed_at;
        }

        return acc;
      },
      {} as Record<
        string,
        {
          name: string;
          changes: PriceHistoryRecord[];
          oldestPrice: number;
          newestPrice: number;
          oldestDate: string;
          newestDate: string;
        }
      >,
    );

    // Calculate net change as newest price - oldest price
    const itemSummary = Object.values(itemChanges).map((item) => ({
      ...item,
      totalChange: item.newestPrice - item.oldestPrice,
    }));
    const maxChange = Math.max(
      ...itemSummary.map((i) => Math.abs(i.totalChange)),
      1,
    );

    // Generate bar chart for items
    const chartBars = itemSummary
      .slice(0, 8)
      .map((item) => {
        const barWidth = (Math.abs(item.totalChange) / maxChange) * 100;
        const isIncrease = item.totalChange > 0;
        const barColor = isIncrease ? "#EF4444" : "#22C55E";
        const shortName =
          item.name.length > 15
            ? item.name.substring(0, 15) + "..."
            : item.name;
        return `
        <div class="chart-row">
          <div class="chart-label">${shortName}</div>
          <div class="chart-bar-container">
            <div class="chart-bar" style="width: ${barWidth}%; background: ${barColor};"></div>
          </div>
          <div class="chart-value" style="color: ${barColor};">
            ${isIncrease ? "+" : ""}₱${item.totalChange.toFixed(2)}
          </div>
        </div>
      `;
      })
      .join("");

    // Generate SVG line graphs for each menu item showing price trends over time
    const generateLineGraphs = () => {
      const colors = [
        "#4F46E5",
        "#10B981",
        "#F59E0B",
        "#EF4444",
        "#8B5CF6",
        "#EC4899",
        "#06B6D4",
        "#84CC16",
      ];

      // Get all items with multiple changes for trend visualization
      const itemsWithHistory = Object.values(itemChanges)
        .filter((item) => item.changes.length >= 1)
        .slice(0, 8); // Limit to 8 items for readability

      if (itemsWithHistory.length === 0) return "";

      // SVG dimensions
      const svgWidth = 700;
      const svgHeight = 300;
      const padding = { top: 30, right: 100, bottom: 50, left: 60 };
      const chartWidth = svgWidth - padding.left - padding.right;
      const chartHeight = svgHeight - padding.top - padding.bottom;

      // Find global min/max for price scale
      const allPrices: number[] = [];
      const allDates: Date[] = [];
      itemsWithHistory.forEach((item) => {
        // Add initial price point
        allPrices.push(item.oldestPrice);
        allDates.push(new Date(item.oldestDate));
        item.changes.forEach((change) => {
          allPrices.push(change.new_price);
          allDates.push(new Date(change.changed_at));
        });
      });

      const minPrice = Math.min(...allPrices) * 0.9;
      const maxPrice = Math.max(...allPrices) * 1.1;
      const minDate = Math.min(...allDates.map((d) => d.getTime()));
      const maxDate = Math.max(...allDates.map((d) => d.getTime()));
      const dateRange = maxDate - minDate || 1;

      // Helper functions
      const scaleY = (price: number) =>
        padding.top +
        chartHeight -
        ((price - minPrice) / (maxPrice - minPrice)) * chartHeight;
      const scaleX = (date: Date) =>
        padding.left + ((date.getTime() - minDate) / dateRange) * chartWidth;

      // Generate grid lines and axis labels
      const yAxisLabels: string[] = [];
      const gridLines: string[] = [];
      const numYTicks = 5;
      for (let i = 0; i <= numYTicks; i++) {
        const price = minPrice + ((maxPrice - minPrice) * i) / numYTicks;
        const y = scaleY(price);
        yAxisLabels.push(
          `<text x="${padding.left - 8}" y="${y + 4}" text-anchor="end" font-size="9" fill="#6B7280">₱${price.toFixed(0)}</text>`,
        );
        gridLines.push(
          `<line x1="${padding.left}" y1="${y}" x2="${svgWidth - padding.right}" y2="${y}" stroke="#E5E7EB" stroke-dasharray="3,3"/>`,
        );
      }

      // X-axis date labels
      const xAxisLabels: string[] = [];
      const numXTicks = Math.min(
        6,
        Math.ceil(dateRange / (24 * 60 * 60 * 1000)),
      );
      for (let i = 0; i <= numXTicks; i++) {
        const timestamp = minDate + (dateRange * i) / numXTicks;
        const date = new Date(timestamp);
        const x = scaleX(date);
        const dateStr = date.toLocaleDateString("en-PH", {
          month: "short",
          day: "numeric",
        });
        xAxisLabels.push(
          `<text x="${x}" y="${svgHeight - padding.bottom + 20}" text-anchor="middle" font-size="9" fill="#6B7280">${dateStr}</text>`,
        );
      }

      // Generate lines for each item
      const lines: string[] = [];
      const legends: string[] = [];

      itemsWithHistory.forEach((item, idx) => {
        const color = colors[idx % colors.length];
        const shortName =
          item.name.length > 12
            ? item.name.substring(0, 12) + "..."
            : item.name;

        // Build price history points sorted by date
        const pricePoints: { date: Date; price: number }[] = [];

        // Sort changes by date
        const sortedChanges = [...item.changes].sort(
          (a, b) =>
            new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime(),
        );

        // Add initial point (old_price from first change)
        if (sortedChanges.length > 0) {
          pricePoints.push({
            date: new Date(sortedChanges[0].changed_at),
            price: sortedChanges[0].old_price,
          });
        }

        // Add all change points
        sortedChanges.forEach((change) => {
          pricePoints.push({
            date: new Date(change.changed_at),
            price: change.new_price,
          });
        });

        // Create path
        if (pricePoints.length >= 1) {
          const pathPoints = pricePoints
            .map((p, i) => {
              const x = scaleX(p.date);
              const y = scaleY(p.price);
              return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
            })
            .join(" ");

          lines.push(
            `<path d="${pathPoints}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
          );

          // Add dots at each data point
          pricePoints.forEach((p) => {
            const x = scaleX(p.date);
            const y = scaleY(p.price);
            lines.push(
              `<circle cx="${x}" cy="${y}" r="4" fill="${color}" stroke="white" stroke-width="1.5"/>`,
            );
          });
        }

        // Legend
        const legendY = padding.top + idx * 20;
        legends.push(`
          <rect x="${svgWidth - padding.right + 10}" y="${legendY}" width="12" height="12" fill="${color}" rx="2"/>
          <text x="${svgWidth - padding.right + 28}" y="${legendY + 10}" font-size="9" fill="#374151">${shortName}</text>
        `);
      });

      return `
        <div class="line-chart-section">
          <div class="chart-title">Price Trend Over Time</div>
          <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
            <!-- Grid lines -->
            ${gridLines.join("")}
            
            <!-- Axes -->
            <line x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${svgHeight - padding.bottom}" stroke="#9CA3AF" stroke-width="1"/>
            <line x1="${padding.left}" y1="${svgHeight - padding.bottom}" x2="${svgWidth - padding.right}" y2="${svgHeight - padding.bottom}" stroke="#9CA3AF" stroke-width="1"/>
            
            <!-- Y-axis labels -->
            ${yAxisLabels.join("")}
            
            <!-- X-axis labels -->
            ${xAxisLabels.join("")}
            
            <!-- Axis titles -->
            <text x="${padding.left - 40}" y="${svgHeight / 2}" transform="rotate(-90, ${padding.left - 40}, ${svgHeight / 2})" text-anchor="middle" font-size="10" fill="#374151" font-weight="600">Price (₱)</text>
            <text x="${padding.left + chartWidth / 2}" y="${svgHeight - 8}" text-anchor="middle" font-size="10" fill="#374151" font-weight="600">Date</text>
            
            <!-- Data lines -->
            ${lines.join("")}
            
            <!-- Legend -->
            ${legends.join("")}
          </svg>
        </div>
      `;
    };

    const lineGraphHtml = generateLineGraphs();

    // Generate stability table rows for all menu items
    const stabilityRows = menuStability
      .map((item, idx) => {
        const statusClass = item.status;
        const statusLabel =
          item.status === "stable"
            ? "Stable"
            : item.status === "changed"
              ? "Changed"
              : "Volatile";
        const lastChange = item.last_change_date
          ? new Date(item.last_change_date).toLocaleDateString("en-PH", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : "—";
        const changeInfo =
          item.change_count > 0
            ? `${item.total_change_percent >= 0 ? "+" : ""}${item.total_change_percent.toFixed(1)}%`
            : "—";
        const changeColor =
          item.total_change_percent > 0
            ? "#DC2626"
            : item.total_change_percent < 0
              ? "#16A34A"
              : "#666";

        return `
          <tr>
            <td class="text-center">${idx + 1}</td>
            <td>${item.name}</td>
            <td class="text-right">₱${item.current_price.toFixed(2)}</td>
            <td class="text-center"><span class="status-badge ${statusClass}">${statusLabel}</span></td>
            <td class="text-center">${item.change_count}</td>
            <td class="text-right" style="color: ${changeColor}; font-weight: 500;">${changeInfo}</td>
            <td>${lastChange}</td>
          </tr>
        `;
      })
      .join("");

    // Generate price change history table rows
    let rowNum = 0;
    const historyRows = priceHistory
      .map((record) => {
        rowNum++;
        const date = new Date(record.changed_at).toLocaleDateString("en-PH", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        const changeColor = record.price_change >= 0 ? "#DC2626" : "#16A34A";
        const changeIcon = record.price_change >= 0 ? "+" : "";
        return `
          <tr>
            <td class="text-center">${rowNum}</td>
            <td>${record.menu_item_name}</td>
            <td class="text-right">₱${record.old_price.toFixed(2)}</td>
            <td class="text-right">₱${record.new_price.toFixed(2)}</td>
            <td class="text-right" style="color: ${changeColor}; font-weight: 600;">
              ${changeIcon}₱${Math.abs(record.price_change).toFixed(2)}
            </td>
            <td class="text-right" style="color: ${changeColor}; font-weight: 600;">
              ${changeIcon}${record.price_change_percent.toFixed(1)}%
            </td>
            <td>${date}</td>
          </tr>
        `;
      })
      .join("");

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Price History Report - ${eateryName}</title>
        <style>
          @page {
            margin: 24mm 18mm;
          }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { 
            font-family: Arial, sans-serif; 
            color: #333; 
            background: #fff;
            font-size: 12px;
          }
          
          h1 {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 6px;
            color: #1a1a1a;
            text-transform: uppercase;
          }
          
          .subtitle {
            font-size: 10px;
            color: #666;
            font-style: italic;
            margin-bottom: 20px;
          }
          
          .header-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 20px;
          }
          
          .info-section {
            display: flex;
            gap: 30px;
          }
          
          .info-item {
            margin-bottom: 10px;
          }
          
          .info-item label {
            font-size: 9px;
            color: #666;
            text-transform: uppercase;
            display: block;
            margin-bottom: 2px;
          }
          
          .info-item .value {
            font-size: 12px;
            border: 1px solid #ccc;
            padding: 5px 10px;
            display: inline-block;
            min-width: 100px;
            background: #fff;
          }
          
          .totals-section {
            text-align: right;
          }
          
          .total-row {
            display: flex;
            justify-content: flex-end;
            gap: 15px;
            margin-bottom: 3px;
          }
          
          .total-label {
            font-size: 10px;
            color: #666;
            text-transform: uppercase;
          }
          
          .total-value {
            font-size: 12px;
            font-weight: bold;
            min-width: 50px;
            text-align: right;
          }
          
          .total-value.increase { color: #DC2626; }
          .total-value.decrease { color: #22C55E; }
          .total-value.stable { color: #22C55E; }
          .total-value.changed { color: #F59E0B; }
          .total-value.volatile { color: #DC2626; }
          
          .status-badge {
            display: inline-block;
            padding: 3px 8px;
            border-radius: 12px;
            font-size: 9px;
            font-weight: 600;
            text-transform: uppercase;
          }
          
          .status-badge.stable {
            background: #DCFCE7;
            color: #166534;
          }
          
          .status-badge.changed {
            background: #FEF3C7;
            color: #92400E;
          }
          
          .status-badge.volatile {
            background: #FEE2E2;
            color: #991B1B;
          }
          
          .section-title {
            font-size: 12px;
            font-weight: 600;
            color: #374151;
            margin: 25px 0 10px 0;
            padding-bottom: 5px;
            border-bottom: 2px solid #E5E7EB;
            text-transform: uppercase;
          }
          
          .chart-section {
            margin: 20px 0;
            padding: 15px;
            background: #f8f9fa;
            border-radius: 8px;
            border: 1px solid #e5e7eb;
          }
          
          .line-chart-section {
            margin: 25px 0;
            padding: 20px;
            background: #ffffff;
            border-radius: 8px;
            border: 1px solid #e5e7eb;
            page-break-inside: avoid;
          }
          
          .chart-title {
            font-size: 11px;
            font-weight: 600;
            color: #374151;
            margin-bottom: 12px;
            text-transform: uppercase;
          }
          
          .chart-row {
            display: flex;
            align-items: center;
            margin-bottom: 8px;
            gap: 10px;
          }
          
          .chart-label {
            width: 100px;
            font-size: 10px;
            color: #4b5563;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          
          .chart-bar-container {
            flex: 1;
            height: 16px;
            background: #e5e7eb;
            border-radius: 4px;
            overflow: hidden;
          }
          
          .chart-bar {
            height: 100%;
            border-radius: 4px;
            transition: width 0.3s;
          }
          
          .chart-value {
            width: 70px;
            font-size: 10px;
            font-weight: 600;
            text-align: right;
          }
          
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-top: 15px;
            font-size: 10px;
            page-break-inside: auto;
          }
          
          th { 
            background: #c9daf8;
            color: #333; 
            padding: 8px 6px; 
            text-align: left; 
            font-weight: 600;
            border: 1px solid #a4c2f4;
            font-size: 9px;
            text-transform: uppercase;
          }
          
          td { 
            padding: 6px; 
            border: 1px solid #ddd; 
            vertical-align: middle;
          }
          
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
          tr { page-break-inside: avoid; page-break-after: auto; }
          
          tr:nth-child(even) { background: #f8f9fa; }
          
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          
          .footer {
            margin-top: 25px;
            padding-top: 10px;
            border-top: 1px solid #ddd;
            font-size: 9px;
            color: #999;
            text-align: center;
          }
        </style>
      </head>
      <body>
        <h1>PRICE HISTORY REPORT</h1>
        <p class="subtitle">Track all menu price changes and adjustments over time.</p>
        
        <div class="header-row">
          <div class="info-section">
            <div class="info-item">
              <label>Store Name</label>
              <div class="value">${eateryName}</div>
            </div>
            <div class="info-item">
              <label>Report Date</label>
              <div class="value">${currentDate}</div>
            </div>
          </div>
          
          <div class="totals-section">
            <div class="total-row">
              <span class="total-label">Total Items</span>
              <span class="total-value">${menuStability.length}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Stable</span>
              <span class="total-value stable">${stableItems.length}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Changed</span>
              <span class="total-value changed">${changedItems.length}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Volatile</span>
              <span class="total-value volatile">${volatileItems.length}</span>
            </div>
          </div>
        </div>
        
        ${
          itemSummary.length > 0
            ? `
        <div class="chart-section">
          <div class="chart-title">Price Change by Item (Net Change)</div>
          ${chartBars}
        </div>
        `
            : ""
        }
        
        ${lineGraphHtml}
        
        <h3 class="section-title">Menu Items Stability Overview</h3>
        <table>
          <thead>
            <tr>
              <th style="width: 35px;" class="text-center">No.</th>
              <th>Item Name</th>
              <th style="width: 80px;" class="text-right">Current Price</th>
              <th style="width: 80px;" class="text-center">Status</th>
              <th style="width: 55px;" class="text-center">Changes</th>
              <th style="width: 70px;" class="text-right">Net Change</th>
              <th style="width: 80px;">Last Changed</th>
            </tr>
          </thead>
          <tbody>
            ${stabilityRows || '<tr><td colspan="7" style="text-align: center; padding: 20px; color: #999;">No menu items found</td></tr>'}
          </tbody>
        </table>
        
        ${
          priceHistory.length > 0
            ? `
        <h3 class="section-title">Price Change History</h3>
        <table>
          <thead>
            <tr>
              <th style="width: 35px;" class="text-center">No.</th>
              <th>Item Name</th>
              <th style="width: 70px;" class="text-right">Old Price</th>
              <th style="width: 70px;" class="text-right">New Price</th>
              <th style="width: 70px;" class="text-right">Change</th>
              <th style="width: 55px;" class="text-right">%</th>
              <th style="width: 80px;">Date</th>
            </tr>
          </thead>
          <tbody>
            ${historyRows}
          </tbody>
        </table>
        `
            : ""
        }
        
        <div class="footer">
          Generated by BudgetWise on ${new Date().toLocaleString("en-PH")}
        </div>
      </body>
      </html>
    `;
  };

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.5}
      />
    ),
    [],
  );

  if (isLoading) {
    return (
      <SafeAreaView
        style={[
          styles.loadingContainer,
          { backgroundColor: colors.background },
        ]}
        edges={["top", "left", "right"]}
      >
        <DashboardStatsSkeleton />
      </SafeAreaView>
    );
  }

  // Admin mode: Show restaurant selection if no restaurant selected
  if (isAdminMode && !selectedRestaurant) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={
          isAdminMode
            ? ["top", "left", "right", "bottom"]
            : ["top", "left", "right"]
        }
      >
        {AlertComponent}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <SimplePressable
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </SimplePressable>
          <View style={{ flex: 1, alignItems: "center" }}>
            <ThemedText variant="h3" weight="bold">
              Select Restaurant
            </ThemedText>
          </View>
          <View style={styles.backButton} />
        </View>
        <ScrollView style={styles.content}>
          <ThemedText
            variant="body"
            color="secondary"
            style={{ marginBottom: 16 }}
          >
            Select a restaurant to manage as admin
          </ThemedText>
          {restaurants.map((restaurant) => (
            <SimplePressable
              key={restaurant.id}
              style={[
                styles.restaurantCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={() => handleSelectRestaurant(restaurant)}
            >
              <View style={styles.restaurantInfo}>
                <Ionicons name="storefront" size={24} color={colors.primary} />
                <View style={styles.restaurantDetails}>
                  <ThemedText variant="body" weight="bold">
                    {restaurant.name}
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    {restaurant.address}
                  </ThemedText>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.textSecondary}
              />
            </SimplePressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (restaurants.length === 0) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={
          isAdminMode
            ? ["top", "left", "right", "bottom"]
            : ["top", "left", "right"]
        }
      >
        {AlertComponent}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <ThemedText variant="h3" weight="bold">
            {isAdminMode ? "Dashboard" : "Dashboard"}
          </ThemedText>
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons
            name="storefront-outline"
            size={80}
            color={colors.textSecondary}
          />
          <ThemedText variant="h4" weight="bold" style={styles.emptyTitle}>
            No Approved Stalls
          </ThemedText>
          <ThemedText variant="body" color="secondary" style={styles.emptyText}>
            {isAdminMode
              ? "No approved stalls are available yet. Approve submissions to populate this dashboard."
              : "You don't have any approved stall yet. Submit a stall to get started!"}
          </ThemedText>
          {!isAdminMode ? (
            <SimplePressable
              style={[styles.submitButton, { backgroundColor: colors.primary }]}
              onPress={() => safePush("/submit-spot")}
            >
              <Ionicons
                name="add-circle-outline"
                size={24}
                color={colors.textInverse}
              />
              <Text
                style={[styles.submitButtonText, { color: colors.textInverse }]}
              >
                Pop-Up Stall Application
              </Text>
            </SimplePressable>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={
        isAdminMode
          ? ["top", "left", "right", "bottom"]
          : ["top", "left", "right"]
      }
    >
      {AlertComponent}

      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <ThemedText variant="h3" weight="bold">
          {isAdminMode ? "Dashboard" : "Dashboard"}
        </ThemedText>
      </View>

      <ScrollView
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* Restaurant Selector - Only show for admin or when owner has multiple restaurants */}
        {isAdminMode || restaurants.length > 1 ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.sectionLabel}
            >
              Selected Restaurant
            </ThemedText>
            <View style={styles.restaurantSelector}>
              <View style={styles.restaurantInfo}>
                <Ionicons name="storefront" size={24} color={colors.primary} />
                <View style={styles.restaurantDetails}>
                  <ThemedText variant="body" weight="bold">
                    {selectedRestaurant?.name}
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    {selectedRestaurant?.address}
                  </ThemedText>
                </View>
              </View>
              {/* Admin mode: show change button, Owner mode: show swap if multiple */}
              {isAdminMode ? (
                <SimplePressable onPress={() => setSelectedRestaurant(null)}>
                  <Ionicons
                    name="swap-horizontal"
                    size={24}
                    color={colors.primary}
                  />
                </SimplePressable>
              ) : restaurants.length > 1 ? (
                <SimplePressable
                  onPress={() => {
                    const currentIndex = restaurants.findIndex(
                      (r) => r.id === selectedRestaurant?.id,
                    );
                    const nextIndex = (currentIndex + 1) % restaurants.length;
                    setSelectedRestaurant(restaurants[nextIndex]);
                  }}
                >
                  <Ionicons
                    name="swap-horizontal"
                    size={24}
                    color={colors.primary}
                  />
                </SimplePressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Visibility Toggle - Owner Only */}
        {canManageStallOperations ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.sectionLabel}
            >
              Store Visibility
            </ThemedText>
            <View
              style={[
                styles.visibilityContainer,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.visibilityLeft}>
                <Ionicons
                  name={isVisible ? "eye" : "eye-off"}
                  size={24}
                  color={isVisible ? colors.primary : colors.textSecondary}
                />
                <View style={styles.visibilityTextContainer}>
                  <ThemedText variant="body" weight="semiBold">
                    {isVisible ? "Visible to Users" : "Hidden from Users"}
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    {isVisible
                      ? "Your store is visible on the map"
                      : "Your store is hidden from the map"}
                  </ThemedText>
                </View>
              </View>
              {togglingVisibility ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Switch
                  value={isVisible}
                  onValueChange={handleToggleVisibility}
                  trackColor={{ false: "#767577", true: colors.primary + "80" }}
                  thumbColor={isVisible ? colors.primary : "#f4f3f4"}
                />
              )}
            </View>
            {!isVisible && (
              <View
                style={[
                  styles.warningBanner,
                  { backgroundColor: "#FFF3E0", borderColor: "#FF9800" },
                ]}
              >
                <Ionicons name="warning" size={20} color="#FF9800" />
                <ThemedText
                  variant="small"
                  style={{ color: "#FF9800", flex: 1 }}
                >
                  Your stall is currently hidden and will not appear in search
                  results
                </ThemedText>
              </View>
            )}
          </View>
        ) : null}

        {/* Pickup Orders Settings - Owner Only */}
        {canManageStallOperations ? (
          <View style={[styles.card, { backgroundColor: colors.surface, marginTop: -16 }]}>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.sectionLabel}
            >
              Order Features
            </ThemedText>
            <View
              style={[
                styles.visibilityContainer,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.visibilityLeft}>
                <Ionicons
                  name={isPickupEnabled ? "bag-check-outline" : "bag-remove-outline"}
                  size={24}
                  color={isPickupEnabled ? colors.primary : colors.textSecondary}
                />
                <View style={styles.visibilityTextContainer}>
                  <ThemedText variant="body" weight="semiBold">
                    {isPickupEnabled ? "Pickup Available" : "Pickup Disabled"}
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    {isPickupEnabled
                      ? "Customers can place pickup orders"
                      : "Pickup ordering is turned off"}
                  </ThemedText>
                </View>
              </View>
              {togglingPickup ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Switch
                  value={isPickupEnabled}
                  onValueChange={handleTogglePickup}
                  trackColor={{ false: "#767577", true: colors.primary + "80" }}
                  thumbColor={isPickupEnabled ? colors.primary : "#f4f3f4"}
                />
              )}
            </View>
            {!isPickupEnabled && (
              <View
                style={[
                  styles.warningBanner,
                  { backgroundColor: "#FFF3E0", borderColor: "#FF9800" },
                ]}
              >
                <Ionicons name="information-circle" size={20} color="#FF9800" />
                <ThemedText
                  variant="small"
                  style={{ color: "#FF9800", flex: 1 }}
                >
                  Customers cannot place new pickup orders until re-enabled.
                </ThemedText>
              </View>
            )}
          </View>
        ) : null}

        {/* Quick Actions */}
        <View style={styles.actionsGrid}>
          <SimplePressable
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => {
              const restaurantId = getRestaurantId(selectedRestaurant);
              if (isAdminMode && restaurantId) {
                safePush({
                  pathname: "/(owner)/sales-logger",
                  params: {
                    adminMode: "true",
                    restaurantId,
                  },
                });
              } else {
                safePush("/(owner)/sales-logger");
              }
            }}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: "#E8F5E9" },
              ]}
            >
              <Ionicons name="receipt" size={28} color="#4CAF50" />
            </View>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.actionTitle}
            >
              Log Sales
            </ThemedText>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.actionSubtitle}
            >
              Tap to record sales
            </ThemedText>
          </SimplePressable>

          <SimplePressable
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => {
              const restaurantId = getRestaurantId(selectedRestaurant);
              if (isAdminMode && restaurantId) {
                safePush({
                  pathname: "/(owner)/sales-history",
                  params: {
                    adminMode: "true",
                    restaurantId,
                  },
                });
              } else {
                safePush("/(owner)/sales-history");
              }
            }}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: "#FFF3E0" },
              ]}
            >
              <Ionicons name="bar-chart" size={28} color="#FF9800" />
            </View>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.actionTitle}
            >
              Sales Reports
            </ThemedText>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.actionSubtitle}
            >
              History & PDF export
            </ThemedText>
          </SimplePressable>

          <SimplePressable
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => {
              const restaurantId = getRestaurantId(selectedRestaurant);
              if (isAdminMode && restaurantId) {
                safePush({
                  pathname: "/(owner)/pickup-orders",
                  params: { adminMode: "true", restaurantId },
                });
              } else {
                safePush("/(owner)/pickup-orders");
              }
            }}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: "#E8F5E9" },
              ]}
            >
              <Ionicons name="bag-check-outline" size={28} color="#2E7D32" />
              {pendingPickupCount > 0 ? (
                <View
                  style={[
                    styles.actionBadge,
                    { backgroundColor: colors.error },
                  ]}
                >
                  <Text
                    style={[
                      styles.actionBadgeText,
                      { color: colors.textInverse },
                    ]}
                  >
                    {pendingPickupCount > 99 ? "99+" : pendingPickupCount}
                  </Text>
                </View>
              ) : null}
            </View>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.actionTitle}
            >
              Pickup Queue
            </ThemedText>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.actionSubtitle}
            >
              Accept, deny, and complete quickly
            </ThemedText>
          </SimplePressable>

          <SimplePressable
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => {
              const restaurantId = getRestaurantId(selectedRestaurant);
              if (isAdminMode && restaurantId) {
                safePush({
                  pathname: "/(owner)/visit-feedback",
                  params: {
                    adminMode: "true",
                    restaurantId,
                  },
                });
              } else {
                safePush("/(owner)/visit-feedback");
              }
            }}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: "#E8EAF6" },
              ]}
            >
              <Ionicons name="chatbubbles" size={28} color="#3F51B5" />
            </View>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.actionTitle}
            >
              Visit Feedback
            </ThemedText>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.actionSubtitle}
            >
              Survey insights
            </ThemedText>
          </SimplePressable>

          <SimplePressable
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => safePush("/(owner)/menu-management")}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: "#E3F2FD" },
              ]}
            >
              <Ionicons name="restaurant" size={28} color="#2196F3" />
            </View>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.actionTitle}
            >
              Manage Menu
            </ThemedText>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.actionSubtitle}
            >
              Edit items & prices
            </ThemedText>
          </SimplePressable>

          <SimplePressable
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={handleViewPriceHistory}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: "#FCE4EC" },
              ]}
            >
              <Ionicons name="trending-up" size={28} color="#E91E63" />
            </View>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={styles.actionTitle}
            >
              Price History
            </ThemedText>
            <ThemedText
              variant="small"
              color="secondary"
              style={styles.actionSubtitle}
            >
              View & export changes
            </ThemedText>
          </SimplePressable>

          {canManageStallOperations ? (
            <SimplePressable
              style={[styles.actionCard, { backgroundColor: colors.surface }]}
              onPress={() => safePush("/(owner)/edit-restaurant")}
            >
              <View
                style={[
                  styles.actionIconContainer,
                  { backgroundColor: "#F3E5F5" },
                ]}
              >
                <Ionicons name="create" size={28} color="#9C27B0" />
              </View>
              <ThemedText
                variant="body"
                weight="semiBold"
                style={styles.actionTitle}
              >
                Edit Info
              </ThemedText>
              <ThemedText
                variant="small"
                color="secondary"
                style={styles.actionSubtitle}
              >
                Store details
              </ThemedText>
            </SimplePressable>
          ) : null}

          {/* Delete Store Button - Only for owners (not admin mode) */}
          {canManageOwnerSettings ? (
            <SimplePressable
              style={[styles.actionCard, { backgroundColor: colors.surface }]}
              onPress={handleDeleteStore}
            >
              <View
                style={[
                  styles.actionIconContainer,
                  { backgroundColor: "#FFEBEE" },
                ]}
              >
                <Ionicons name="trash" size={28} color="#F44336" />
              </View>
              <ThemedText
                variant="body"
                weight="semiBold"
                style={styles.actionTitle}
              >
                Delete Store
              </ThemedText>
              <ThemedText
                variant="small"
                color="secondary"
                style={styles.actionSubtitle}
              >
                Remove permanently
              </ThemedText>
            </SimplePressable>
          ) : null}
        </View>

        {/* Collaborators Section - Only for owners */}
        {canManageOwnerSettings && selectedRestaurant ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <View style={styles.collaboratorHeader}>
              <ThemedText
                variant="body"
                weight="semiBold"
                style={styles.sectionLabel}
              >
                Team Members
              </ThemedText>
              <SimplePressable
                style={[
                  styles.inviteButton,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleGenerateInviteCode}
                disabled={generatingCode}
              >
                {generatingCode ? (
                  <ActivityIndicator size="small" color={colors.textInverse} />
                ) : (
                  <>
                    <Ionicons
                      name="person-add"
                      size={16}
                      color={colors.textInverse}
                    />
                    <Text
                      style={[
                        styles.inviteButtonText,
                        { color: colors.textInverse },
                      ]}
                    >
                      Invite
                    </Text>
                  </>
                )}
              </SimplePressable>
            </View>

            {inviteCode ? (
              <View
                style={[
                  styles.inviteCodeBox,
                  { backgroundColor: colors.background },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <ThemedText variant="small" color="secondary">
                    Invite Code
                  </ThemedText>
                  <ThemedText
                    variant="h4"
                    weight="bold"
                    style={{ letterSpacing: 2 }}
                  >
                    {inviteCode}
                  </ThemedText>
                </View>
                <SimplePressable
                  onPress={async () => {
                    if (!inviteCode) return;
                    haptics.light();
                    await Clipboard.setStringAsync(inviteCode);
                    showToast({
                      message: "Invite code copied",
                      type: "success",
                      action: {
                        label: "Share",
                        onPress: async () => {
                          try {
                            await Share.share({
                              message:
                                "Join my store team on BudgetWise.\n\n" +
                                `Invite code: ${inviteCode}\n\n` +
                                "Open the app and go to Settings -> Join Store.",
                            });
                          } catch (error) {
                            logger.error(
                              "[Dashboard] Failed to share invite code:",
                              error,
                            );
                            showToast({
                              message: "Couldn't open share sheet",
                              type: "error",
                            });
                          }
                        },
                      },
                    });
                  }}
                >
                  <Ionicons
                    name="copy-outline"
                    size={24}
                    color={colors.primary}
                  />
                </SimplePressable>
              </View>
            ) : null}

            {collaborators.length === 0 ? (
              <View style={styles.emptyCollaborators}>
                <Ionicons
                  name="people-outline"
                  size={40}
                  color={colors.textSecondary}
                />
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={{ marginTop: 8, textAlign: "center" }}
                >
                  No collaborators yet.{"\n"}Invite someone to help manage your
                  store.
                </ThemedText>
              </View>
            ) : (
              <View style={styles.collaboratorsList}>
                {collaborators.map((collab) => (
                  <View
                    key={collab.id}
                    style={[
                      styles.collaboratorItem,
                      { borderColor: colors.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.collaboratorAvatar,
                        { backgroundColor: colors.primary },
                      ]}
                    >
                      <Text
                        style={{
                          color: colors.textInverse,
                          fontWeight: "600",
                        }}
                      >
                        {(collab.user_name ||
                          collab.user_email ||
                          "?")[0].toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <ThemedText variant="body" weight="semiBold">
                        {collab.user_name || "Collaborator"}
                      </ThemedText>
                      {collab.user_email ? (
                        <ThemedText variant="small" color="secondary">
                          {collab.user_email}
                        </ThemedText>
                      ) : null}
                    </View>
                    <SimplePressable
                      onPress={() => handleRemoveCollaborator(collab)}
                      style={styles.removeCollaboratorBtn}
                    >
                      <Ionicons name="close-circle" size={24} color="#F44336" />
                    </SimplePressable>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* Sales Analytics */}
        {selectedRestaurant ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <SalesAnalytics
              diningSpotId={getRestaurantId(selectedRestaurant) || ""}
            />
          </View>
        ) : null}

        {/* Analytics Dashboard - Views & Engagement */}
        {selectedRestaurant && getRestaurantId(selectedRestaurant) ? (
          <View style={styles.analyticsSection}>
            <AnalyticsCharts
              spotId={getRestaurantId(selectedRestaurant) || ""}
            />
          </View>
        ) : null}

        {/* Restaurant Stats */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <ThemedText
            variant="body"
            weight="semiBold"
            style={styles.sectionLabel}
          >
            Restaurant Performance
          </ThemedText>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Ionicons name="star" size={24} color="#FFB300" />
              <ThemedText variant="h4" weight="bold" style={styles.statValue}>
                {restaurantStats?.averageRating
                  ? restaurantStats.averageRating.toFixed(1)
                  : "-"}
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Rating
              </ThemedText>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Ionicons name="chatbubbles" size={24} color="#2196F3" />
              <ThemedText variant="h4" weight="bold" style={styles.statValue}>
                {restaurantStats?.totalReviews ?? "-"}
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Reviews
              </ThemedText>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Ionicons name="heart" size={24} color="#F44336" />
              <ThemedText variant="h4" weight="bold" style={styles.statValue}>
                {restaurantStats?.favoritesCount ?? "-"}
              </ThemedText>
              <ThemedText variant="small" color="secondary">
                Favorites
              </ThemedText>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Price History Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <View style={styles.sheetHeader}>
          <ThemedText variant="h4" weight="bold">
            Price History
          </ThemedText>
          <SimplePressable
            onPress={handleExportPriceHistory}
            style={[styles.exportButton, { backgroundColor: colors.primary }]}
          >
            <Ionicons
              name="share-outline"
              size={20}
              color={colors.textInverse}
            />
            <Text
              style={[styles.exportButtonText, { color: colors.textInverse }]}
            >
              Export
            </Text>
          </SimplePressable>
        </View>

        <BottomSheetScrollView style={styles.sheetContent}>
          {loadingPriceHistory ? (
            <View style={styles.loadingSection}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : priceHistory.length === 0 ? (
            <View style={styles.emptySection}>
              <Ionicons
                name="document-text-outline"
                size={48}
                color={colors.textSecondary}
              />
              <ThemedText
                variant="body"
                color="secondary"
                style={styles.emptySheetText}
              >
                No price changes recorded yet
              </ThemedText>
            </View>
          ) : (
            <>
              {/* Interactive Charts Section */}
              <PriceHistoryCharts priceHistory={priceHistory} />

              {/* Price History List */}
              <ThemedText
                variant="body"
                weight="semiBold"
                style={styles.historyListTitle}
              >
                Change History
              </ThemedText>
              {priceHistory.map((record) => (
                <View
                  key={record.id}
                  style={[
                    styles.historyCard,
                    { backgroundColor: colors.background },
                  ]}
                >
                  <View style={styles.historyHeader}>
                    <ThemedText
                      variant="body"
                      weight="semiBold"
                      style={styles.itemName}
                    >
                      {record.menu_item_name}
                    </ThemedText>
                    <View
                      style={[
                        styles.changeBadge,
                        {
                          backgroundColor:
                            record.price_change >= 0 ? "#FFEBEE" : "#E8F5E9",
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          record.price_change >= 0
                            ? "trending-up"
                            : "trending-down"
                        }
                        size={14}
                        color={record.price_change >= 0 ? "#D32F2F" : "#4CAF50"}
                      />
                      <Text
                        style={[
                          styles.changeText,
                          {
                            color:
                              record.price_change >= 0 ? "#D32F2F" : "#4CAF50",
                          },
                        ]}
                      >
                        {record.price_change >= 0 ? "+" : ""}
                        {record.price_change_percent.toFixed(1)}%
                      </Text>
                    </View>
                  </View>
                  <View style={styles.priceRow}>
                    <ThemedText variant="small" color="secondary">
                      ₱{record.old_price.toFixed(2)}
                    </ThemedText>
                    <Ionicons
                      name="arrow-forward"
                      size={14}
                      color={colors.textSecondary}
                    />
                    <ThemedText variant="body" weight="semiBold">
                      ₱{record.new_price.toFixed(2)}
                    </ThemedText>
                  </View>
                  <ThemedText
                    variant="small"
                    color="secondary"
                    style={styles.timestamp}
                  >
                    {new Date(record.changed_at).toLocaleString()}
                    {record.changed_by_email
                      ? ` • ${record.changed_by_email}`
                      : null}
                  </ThemedText>
                </View>
              ))}
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: { padding: 4, width: 32 },
  content: { padding: 20 },
  card: { borderRadius: 20, padding: 20, marginBottom: 20 },
  analyticsSection: { marginBottom: 20 },
  sectionLabel: { marginBottom: 14, fontSize: 16 },
  restaurantSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  restaurantInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
  },
  restaurantDetails: { flex: 1 },
  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    marginBottom: 20,
  },
  actionCard: {
    flex: 1,
    minWidth: "47%",
    padding: 18,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  actionIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    position: "relative",
  },
  actionBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: "white",
  },
  actionBadgeText: {
    color: "transparent",
    fontSize: 10,
    fontWeight: "800",
  },
  actionTitle: { textAlign: "center", marginBottom: 6 },
  actionSubtitle: { textAlign: "center", opacity: 0.7 },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  statItem: { alignItems: "center", gap: 8 },
  statValue: { marginTop: 4 },
  statDivider: { width: 1, height: 60, backgroundColor: "#E0E0E0" },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  emptyTitle: { marginTop: 16, marginBottom: 8, textAlign: "center" },
  emptyText: { textAlign: "center", marginBottom: 24, lineHeight: 22 },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  submitButtonText: { color: "transparent", fontSize: 16, fontWeight: "600" },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  exportButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  exportButtonText: { color: "transparent", fontSize: 14, fontWeight: "600" },
  sheetContent: { paddingHorizontal: 24, paddingTop: 16 },
  loadingSection: { paddingVertical: 40, alignItems: "center" },
  emptySection: { paddingVertical: 40, alignItems: "center" },
  emptySheetText: { marginTop: 12, textAlign: "center" },
  historyCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  itemName: { flex: 1, marginRight: 12 },
  changeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  changeText: { fontSize: 12, fontWeight: "600" },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  timestamp: { marginTop: 4 },
  historyListTitle: {
    marginTop: 8,
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  visibilityContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  visibilityLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  visibilityTextContainer: {
    flex: 1,
  },
  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
  },
  restaurantCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  // Collaborator styles
  collaboratorHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  inviteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  inviteButtonText: {
    color: "transparent",
    fontSize: 14,
    fontWeight: "600",
  },
  inviteCodeBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  emptyCollaborators: {
    alignItems: "center",
    paddingVertical: 24,
  },
  collaboratorsList: {
    gap: 8,
  },
  collaboratorItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  collaboratorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  removeCollaboratorBtn: {
    padding: 4,
  },
});
