import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { deleteDiningSpot } from "@/services/adminService";
import { getRestaurantFavoritesCount } from "@/services/favoritesService";
import {
  getPriceHistory,
  PriceHistoryRecord,
} from "@/services/priceHistoryService";
import { DiningSpot, getOwnedRestaurants } from "@/services/restaurantService";
import { getReviewStats } from "@/services/reviewsService";
import {
  getDiningSpotVisibility,
  getOwnerStatus,
  getUserSubmissions,
  SpotSubmission,
  toggleDiningSpotVisibility,
} from "@/services/spotSubmissionService";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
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
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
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

export default function OwnerDashboardScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const colors = theme.colors;
  const router = useRouter();
  const params = useLocalSearchParams<{ adminMode?: string }>();
  const isAdminMode = params.adminMode === "true";
  const { showAlert, AlertComponent } = useCustomAlert();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantData[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<RestaurantData | null>(null);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryRecord[]>([]);
  const [loadingPriceHistory, setLoadingPriceHistory] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [restaurantStats, setRestaurantStats] =
    useState<RestaurantStats | null>(null);

  // Bottom sheet for price history
  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ["65%", "90%"], []);

  // Helper to get restaurant ID from either type
  const getRestaurantId = (
    restaurant: RestaurantData | null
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

  const loadRestaurants = useCallback(async () => {
    if (!user) return;

    try {
      // Admin mode: load all restaurants
      if (isAdminMode) {
        const allRestaurants = await getOwnedRestaurants(false); // false = admin sees all
        setRestaurants(allRestaurants);
        // Don't auto-select in admin mode - let them choose
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      // Owner mode: load restaurants owned by this user (using owner_id on dining_spots)
      const ownedRestaurants = await getOwnedRestaurants(true);

      if (ownedRestaurants.length > 0) {
        setRestaurants(ownedRestaurants);

        if (!selectedRestaurant) {
          setSelectedRestaurant(ownedRestaurants[0]);
        }

        // Load visibility status for selected restaurant
        const restaurantId = ownedRestaurants[0].id;
        if (restaurantId) {
          const { isVisible: visible } =
            await getDiningSpotVisibility(restaurantId);
          setIsVisible(visible ?? true);

          // Load restaurant stats (rating, reviews, favorites)
          const reviewStats = await getReviewStats(restaurantId);
          const { count: favCount } =
            await getRestaurantFavoritesCount(restaurantId);
          setRestaurantStats({
            averageRating: reviewStats.average_rating,
            totalReviews: reviewStats.total_reviews,
            favoritesCount: favCount,
          });
        }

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
        (s) => s.submission_status === "approved"
      );
      setRestaurants(approved);

      if (approved.length > 0 && !selectedRestaurant) {
        setSelectedRestaurant(approved[0]);
      }

      // Load visibility status for selected restaurant
      if (approved.length > 0) {
        const restaurantId =
          approved[0].dining_spot_id || approved[0].restaurant_id;
        if (restaurantId) {
          const { isVisible: visible } =
            await getDiningSpotVisibility(restaurantId);
          setIsVisible(visible ?? true);

          // Load restaurant stats (rating, reviews, favorites)
          const reviewStats = await getReviewStats(restaurantId);
          const { count: favCount } =
            await getRestaurantFavoritesCount(restaurantId);
          setRestaurantStats({
            averageRating: reviewStats.average_rating,
            totalReviews: reviewStats.total_reviews,
            favoritesCount: favCount,
          });
        }
      }
    } catch (error) {
      logger.error("[OwnerDashboard] Error loading restaurants:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user, selectedRestaurant, isAdminMode]);

  // Load restaurant details when selected in admin mode
  const handleSelectRestaurant = useCallback(
    async (restaurant: RestaurantData) => {
      setSelectedRestaurant(restaurant);

      const restaurantId = getRestaurantId(restaurant);
      if (restaurantId) {
        try {
          const { isVisible: visible } =
            await getDiningSpotVisibility(restaurantId);
          setIsVisible(visible ?? true);

          const reviewStats = await getReviewStats(restaurantId);
          const { count: favCount } =
            await getRestaurantFavoritesCount(restaurantId);
          setRestaurantStats({
            averageRating: reviewStats.average_rating,
            totalReviews: reviewStats.total_reviews,
            favoritesCount: favCount,
          });
        } catch (error) {
          logger.error(
            "[OwnerDashboard] Error loading restaurant details:",
            error
          );
        }
      }
    },
    []
  );

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const handleToggleVisibility = async () => {
    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) {
      haptics.warning();
      showAlert({
        title: "No Restaurant Selected",
        message: "Please select a restaurant first",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    const newVisibility = !isVisible;
    setTogglingVisibility(true);

    const { success, error } = await toggleDiningSpotVisibility(
      restaurantId,
      newVisibility
    );

    if (success) {
      setIsVisible(newVisibility);
      haptics.success();
      showAlert({
        title: "Success",
        message: `Restaurant ${
          newVisibility ? "shown" : "hidden"
        } successfully. Changes will sync across all devices.`,
        buttons: [{ text: "OK" }],
      });
    } else {
      haptics.error();
      showAlert({
        title: "Error",
        message: error || "Failed to update visibility",
        buttons: [{ text: "OK" }],
      });
    }

    setTogglingVisibility(false);
  };

  const handleDeleteStore = () => {
    const restaurantId = getRestaurantId(selectedRestaurant);
    if (!restaurantId) return;

    showAlert({
      title: "Delete Store",
      message: `Are you sure you want to delete "${selectedRestaurant?.name}"? This action cannot be undone and all associated data (menu, reviews, sales) will be permanently removed.`,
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
              showAlert({
                title: "Store Deleted",
                message: "Your store has been permanently deleted.",
                buttons: [{ text: "OK", onPress: () => router.back() }],
              });
            } else {
              haptics.error();
              showAlert({
                title: "Error",
                message: "Failed to delete store. Please try again.",
                buttons: [{ text: "OK" }],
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
      showAlert({
        title: "No Restaurant Selected",
        message: "Please select a restaurant first",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setLoadingPriceHistory(true);
    const history = await getPriceHistory(restaurantId);
    setPriceHistory(history);
    setLoadingPriceHistory(false);

    if (history.length === 0) {
      haptics.warning();
      showAlert({
        title: "No Price Changes",
        message: "No price changes have been recorded for this restaurant yet.",
        buttons: [{ text: "OK" }],
      });
    } else {
      bottomSheetRef.current?.expand();
    }
  };

  const handleExportPriceHistory = async () => {
    if (priceHistory.length === 0) return;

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
          showAlert({
            title: "PDF Saved",
            message: `Report saved to: ${uri}`,
            buttons: [{ text: "OK" }],
          });
        }
      }
      haptics.success();
    } catch (error) {
      logger.error("[OwnerDashboard] Error exporting:", error);
      haptics.error();
      showAlert({
        title: "Export Failed",
        message: "Failed to export price history. Please try again.",
        buttons: [{ text: "OK" }],
      });
    }
  };

  const generatePriceHistoryPdfHtml = (): string => {
    const eateryName = selectedRestaurant?.name || "Eatery";
    const currentDate = new Date().toLocaleDateString("en-PH", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const totalIncreases = priceHistory.filter(
      (r) => r.price_change > 0
    ).length;
    const totalDecreases = priceHistory.filter(
      (r) => r.price_change < 0
    ).length;
    const avgChange =
      priceHistory.length > 0
        ? priceHistory.reduce((sum, r) => sum + r.price_change_percent, 0) /
          priceHistory.length
        : 0;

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
          acc[record.menu_item_name].oldestDate
        ).getTime();
        const currentNewest = new Date(
          acc[record.menu_item_name].newestDate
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
          changes: any[];
          oldestPrice: number;
          newestPrice: number;
          oldestDate: string;
          newestDate: string;
        }
      >
    );

    // Calculate net change as newest price - oldest price
    const itemSummary = Object.values(itemChanges).map((item) => ({
      ...item,
      totalChange: item.newestPrice - item.oldestPrice,
    }));
    const maxChange = Math.max(
      ...itemSummary.map((i) => Math.abs(i.totalChange)),
      1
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

    // Generate table rows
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
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { 
            font-family: Arial, sans-serif; 
            padding: 30px; 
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
          
          .chart-section {
            margin: 20px 0;
            padding: 15px;
            background: #f8f9fa;
            border-radius: 8px;
            border: 1px solid #e5e7eb;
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
              <span class="total-label">Total Changes</span>
              <span class="total-value">${priceHistory.length}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Price Increases</span>
              <span class="total-value increase">${totalIncreases}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Price Decreases</span>
              <span class="total-value decrease">${totalDecreases}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Avg. Change</span>
              <span class="total-value ${avgChange >= 0 ? "increase" : "decrease"}">${avgChange >= 0 ? "+" : ""}${avgChange.toFixed(1)}%</span>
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
            ${historyRows || '<tr><td colspan="7" style="text-align: center; padding: 20px; color: #999;">No price changes recorded</td></tr>'}
          </tbody>
        </table>
        
        <div class="footer">
          Generated by BudgetWise on ${new Date().toLocaleString("en-PH")}
        </div>
      </body>
      </html>
    `;
  };

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.5}
      />
    ),
    []
  );

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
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
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <ThemedText variant="h3" weight="bold">
            Select Restaurant
          </ThemedText>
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
            <TouchableOpacity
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
            </TouchableOpacity>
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
            Dashboard
          </ThemedText>
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons
            name="storefront-outline"
            size={80}
            color={colors.textSecondary}
          />
          <ThemedText variant="h4" weight="bold" style={styles.emptyTitle}>
            No Approved Eateries
          </ThemedText>
          <ThemedText variant="body" color="secondary" style={styles.emptyText}>
            You don't have any approved eateries yet. Submit an eatery to get
            started!
          </ThemedText>
          <TouchableOpacity
            style={[styles.submitButton, { backgroundColor: colors.primary }]}
            onPress={() => safePush("/submit-spot")}
          >
            <Ionicons name="add-circle-outline" size={24} color="white" />
            <Text style={styles.submitButtonText}>Submit Eatery</Text>
          </TouchableOpacity>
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
          {isAdminMode ? "Restaurant Dashboard" : "Dashboard"}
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
        {(isAdminMode || restaurants.length > 1) && (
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
                <TouchableOpacity onPress={() => setSelectedRestaurant(null)}>
                  <Ionicons
                    name="swap-horizontal"
                    size={24}
                    color={colors.primary}
                  />
                </TouchableOpacity>
              ) : restaurants.length > 1 ? (
                <TouchableOpacity
                  onPress={() => {
                    const currentIndex = restaurants.findIndex(
                      (r) => r.id === selectedRestaurant?.id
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
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        )}

        {/* Visibility Toggle */}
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
              <ThemedText variant="small" style={{ color: "#FF9800", flex: 1 }}>
                Your restaurant is currently hidden and won't appear in search
                results
              </ThemedText>
            </View>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.actionsGrid}>
          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => {
              const restaurantId = getRestaurantId(selectedRestaurant);
              if (isAdminMode && restaurantId) {
                safePush(
                  `/(owner)/sales-logger?adminMode=true&restaurantId=${restaurantId}` as any
                );
              } else {
                safePush("/(owner)/sales-logger" as any);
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
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => {
              const restaurantId = getRestaurantId(selectedRestaurant);
              if (isAdminMode && restaurantId) {
                safePush(
                  `/(owner)/sales-history?adminMode=true&restaurantId=${restaurantId}` as any
                );
              } else {
                safePush("/(owner)/sales-history" as any);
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
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() =>
              safePush("/admin/menu-management?ownerOnly=true" as any)
            }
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
          </TouchableOpacity>

          <TouchableOpacity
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
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: colors.surface }]}
            onPress={() => safePush("/(owner)/edit-restaurant" as any)}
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
          </TouchableOpacity>

          {/* Delete Store Button - Only for owners (not admin mode) */}
          {!isAdminMode && (
            <TouchableOpacity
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
            </TouchableOpacity>
          )}
        </View>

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
          <TouchableOpacity
            onPress={handleExportPriceHistory}
            style={[styles.exportButton, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="share-outline" size={20} color="white" />
            <Text style={styles.exportButtonText}>Export</Text>
          </TouchableOpacity>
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
            priceHistory.map((record) => (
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
                  {record.changed_by_email && ` • ${record.changed_by_email}`}
                </ThemedText>
              </View>
            ))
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
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  backButton: { padding: 4, width: 32 },
  content: { flex: 1, padding: 20 },
  card: { borderRadius: 16, padding: 20, marginBottom: 16 },
  sectionLabel: { marginBottom: 12 },
  restaurantSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  restaurantInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  restaurantDetails: { flex: 1 },
  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },
  actionCard: {
    flex: 1,
    minWidth: "47%",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  actionIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  actionTitle: { textAlign: "center", marginBottom: 4 },
  actionSubtitle: { textAlign: "center" },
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
  submitButtonText: { color: "white", fontSize: 16, fontWeight: "600" },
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
  exportButtonText: { color: "white", fontSize: 14, fontWeight: "600" },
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
});
