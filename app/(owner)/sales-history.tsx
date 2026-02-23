/**
 * Sales History Screen
 * View historical sales data with date picker and PDF export
 */

import EmptyState from "@/components/common/EmptyState";
import { SalesHistorySkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import { AnimatedCard, AnimatedTabTransition } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { checkIsAdmin } from "@/services/adminService";
import {
  DiningSpot,
  getDiningSpotById,
  getOwnedRestaurants,
} from "@/services/restaurantService";
import {
  DailySummary,
  deleteTransaction,
  getSalesHistory,
  getSalesReport,
  Sale,
  SalesReport,
} from "@/services/salesService";
import {
  getOwnerStatus,
  getUserSubmissions,
  SpotSubmission,
} from "@/services/spotSubmissionService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { parseDate } from "@/utils/date";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLATLIST_CONFIG } from "@/utils/performance";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { format } from "date-fns";
import * as Print from "expo-print";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

// Date helpers using centralized date utilities
const formatDate = (date: string): string => {
  return format(parseDate(date), "EEE, MMM d");
};

const formatFullDate = (date: string): string => {
  return format(parseDate(date), "EEEE, MMMM d, yyyy");
};

// Extended type that can hold either SpotSubmission or DiningSpot
type RestaurantData = SpotSubmission | DiningSpot;

export default function SalesHistoryScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width <= DesignTokens.density.compactWidth;
  const colors = theme.colors;
  const styles = useMemo(
    () => createStyles(theme, isCompact, insets.bottom),
    [insets.bottom, isCompact, theme],
  );
  const router = useRouter();
  const params = useLocalSearchParams<{
    adminMode?: string;
    restaurantId?: string;
  }>();
  const isAdminMode = params.adminMode === "true";
  const { showAlert, AlertComponent } = useCustomAlert();

  // State
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [salesHistory, setSalesHistory] = useState<DailySummary[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<SalesReport | null>(
    null,
  );
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dateRange, setDateRange] = useState<7 | 14 | 30>(7);
  const [isDeletingTransaction, setIsDeletingTransaction] = useState<
    string | null
  >(null);
  const isRealtimeRefreshInProgressRef = React.useRef(false);
  const hasPendingRealtimeRefreshRef = React.useRef(false);
  const selectedDateRef = React.useRef<string | null>(null);

  // Calculate totals for the period
  const periodTotals = useMemo(() => {
    const total = salesHistory.reduce(
      (acc, day) => ({
        revenue: acc.revenue + day.totalRevenue,
        transactions: acc.transactions + day.totalTransactions,
        items: acc.items + day.totalItemsSold,
      }),
      { revenue: 0, transactions: 0, items: 0 },
    );
    return total;
  }, [salesHistory]);

  // Helper to get restaurant ID from either type
  const getRestaurantId = (rest: RestaurantData | null): string | null => {
    if (!rest) return null;
    // DiningSpot has 'id', SpotSubmission has 'dining_spot_id' or 'restaurant_id'
    if ("dining_spot_id" in rest && rest.dining_spot_id)
      return rest.dining_spot_id;
    if ("restaurant_id" in rest && rest.restaurant_id)
      return rest.restaurant_id;
    if ("id" in rest) return rest.id;
    return null;
  };

  // Load restaurant and history
  const loadData = useCallback(async () => {
    if (!user) return;

    try {
      // Admin mode: verify admin and load restaurant by ID
      if (isAdminMode && params.restaurantId) {
        const isAdmin = await checkIsAdmin(user.id);
        if (!isAdmin) {
          showAlert({
            title: "Access Denied",
            message: "You do not have admin privileges.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        // Load restaurant directly by ID
        const diningSpot = await getDiningSpotById(params.restaurantId);
        if (!diningSpot) {
          showAlert({
            title: "Error",
            message: "Store not found.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        setRestaurant(diningSpot);

        const history = await getSalesHistory(params.restaurantId, dateRange);
        setSalesHistory(history);
      } else {
        // Owner mode: first try to load owned restaurants directly
        const ownedRestaurants = await getOwnedRestaurants(true, true, {
          forceRefresh: true,
        });

        if (ownedRestaurants.length > 0) {
          const selectedRestaurant = ownedRestaurants[0];
          setRestaurant(selectedRestaurant);

          const restaurantId = selectedRestaurant.id;
          const history = await getSalesHistory(restaurantId, dateRange);
          setSalesHistory(history);

          setIsLoading(false);
          setIsRefreshing(false);
          return;
        }

        // Fallback: check owner status via spot submissions
        const ownerStatus = await getOwnerStatus(user.id);
        if (!ownerStatus || ownerStatus.verification_status !== "approved") {
          router.back();
          return;
        }

        // Get approved submissions
        const submissions = await getUserSubmissions(ownerStatus.id);
        const approved = submissions.filter(
          (s) => s.submission_status === "approved",
        );

        if (approved.length === 0) {
          router.back();
          return;
        }

        const selectedRestaurant = approved[0];
        setRestaurant(selectedRestaurant);

        const restaurantId =
          selectedRestaurant.dining_spot_id || selectedRestaurant.restaurant_id;

        if (restaurantId) {
          const history = await getSalesHistory(restaurantId, dateRange);
          setSalesHistory(history);
        }
      }
    } catch (error) {
      logger.error("[SalesHistory] Error loading data:", error);
      showAlert({
        title: "Error",
        message: "Failed to load sales history.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user, router, dateRange, showAlert, isAdminMode, params.restaurantId]);

  // Initial load
  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  // Load detailed report for a date
  const loadDayReport = useCallback(async (date: string) => {
    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId) return;

    setSelectedDate(date);
    setIsLoadingReport(true);

    try {
      const report = await getSalesReport(
        restaurantId,
        restaurant?.name || "Store",
        date,
      );
      setSelectedReport(report);
    } catch (error) {
      logger.error("[SalesHistory] Error loading report:", error);
      showAlert({
        title: "Error",
        message: "Failed to load daily report.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoadingReport(false);
    }
  }, [restaurant, showAlert]);

  const refreshFromRealtime = useCallback(async () => {
    if (isRealtimeRefreshInProgressRef.current) {
      hasPendingRealtimeRefreshRef.current = true;
      return;
    }

    do {
      hasPendingRealtimeRefreshRef.current = false;
      isRealtimeRefreshInProgressRef.current = true;
      await loadData();
      if (selectedDateRef.current) {
        await loadDayReport(selectedDateRef.current);
      }
      isRealtimeRefreshInProgressRef.current = false;
    } while (hasPendingRealtimeRefreshRef.current);
  }, [loadData, loadDayReport]);

  const salesRealtimeSubscriptions = useMemo(
    () => {
      const restaurantId = getRestaurantId(restaurant);
      if (!restaurantId) return [];
      return [
        {
          table: "sales_transactions",
          channelName: "sales_transactions_changes",
          filter: `dining_spot_id=eq.${restaurantId}`,
        },
      ];
    },
    [restaurant],
  );

  useDomainRealtime({
    domain: "sales",
    subscriptions: salesRealtimeSubscriptions,
    onRefresh: refreshFromRealtime,
    enabled: salesRealtimeSubscriptions.length > 0,
    bufferMs: 350,
  });

  // Delete a transaction from the log (for corrections)
  const handleDeleteTransaction = async (transaction: Sale) => {
    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId) return;

    // Use the server id if available, otherwise use localId
    const transactionId = transaction.id || transaction.localId;
    // It's a local transaction if it hasn't been synced or has no server id
    const isLocal = !transaction.synced || !transaction.id;

    showAlert({
      title: "Delete Transaction",
      message: `Are you sure you want to delete this sale of ₱${transaction.totalAmount.toFixed(2)}? This action cannot be undone.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsDeletingTransaction(transactionId);
            try {
              const { success, error } = await deleteTransaction(
                restaurantId,
                transactionId,
                isLocal,
              );

              if (success) {
                haptics.success();
                // Reload the report to reflect changes
                if (selectedDate) {
                  await loadDayReport(selectedDate);
                }
                // Also refresh the main list
                loadData();
              } else {
                haptics.error();
                showAlert({
                  title: "Error",
                  message: error || "Failed to delete transaction",
                  buttons: [{ text: "OK" }],
                });
              }
            } catch (err) {
              haptics.error();
              logger.error("[SalesHistory] Delete error:", err);
              showAlert({
                title: "Error",
                message: "An unexpected error occurred",
                buttons: [{ text: "OK" }],
              });
            } finally {
              setIsDeletingTransaction(null);
            }
          },
        },
      ],
    });
  };

  // Generate PDF HTML - Clean table-based design
  const generatePdfHtml = (report: SalesReport): string => {
    const { summary, transactions, date, diningSpotName } = report;

    // Generate transaction rows - one row per item in each transaction
    let rowNumber = 0;
    const transactionRows = transactions
      .flatMap((tx) =>
        tx.items.map((item) => {
          rowNumber++;
          const itemTotal = (item.unitPrice || 0) * item.quantity;
          return `<tr>
            <td class="text-center">${rowNumber}</td>
            <td>${item.menuItemName}</td>
            <td class="text-right">₱${(item.unitPrice || 0).toFixed(2)}</td>
            <td class="text-center">${item.quantity}</td>
            <td class="text-right">₱${itemTotal.toFixed(2)}</td>
          </tr>`;
        }),
      )
      .join("");

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Daily Sales Report - ${formatFullDate(date)}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { 
            font-family: Arial, sans-serif; 
            padding: 30px; 
            color: ${colors.text}; 
            background: ${colors.background};
            font-size: 12px;
          }
          
          h1 {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 6px;
            color: ${colors.text};
            text-transform: uppercase;
          }
          
          .subtitle {
            font-size: 10px;
            color: ${colors.textSecondary};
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
            color: ${colors.textSecondary};
            text-transform: uppercase;
            display: block;
            margin-bottom: 2px;
          }
          
          .info-item .value {
            font-size: 12px;
            border: 1px solid ${colors.border};
            padding: 5px 10px;
            display: inline-block;
            min-width: 100px;
            background: ${colors.background};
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
            color: ${colors.textSecondary};
            text-transform: uppercase;
          }
          
          .total-value {
            font-size: 12px;
            font-weight: bold;
            min-width: 70px;
            text-align: right;
          }
          
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-top: 15px;
            font-size: 10px;
          }
          
          th { 
            background: ${colors.infoBackground};
            color: ${colors.text}; 
            padding: 8px 6px; 
            text-align: left; 
            font-weight: 600;
            border: 1px solid ${colors.info};
            font-size: 9px;
            text-transform: uppercase;
          }
          
          td { 
            padding: 6px; 
            border: 1px solid ${colors.border}; 
            vertical-align: middle;
          }
          
          tr:nth-child(even) { background: ${colors.backgroundSecondary}; }
          
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          
          .footer {
            margin-top: 25px;
            padding-top: 10px;
            border-top: 1px solid ${colors.border};
            font-size: 9px;
            color: ${colors.textTertiary};
            text-align: center;
          }
        </style>
      </head>
      <body>
        <h1>DAILY SALES REPORT</h1>
        <p class="subtitle">Sales transactions and summary for the selected date.</p>
        
        <div class="header-row">
          <div class="info-section">
            <div class="info-item">
              <label>Store Name</label>
              <div class="value">${diningSpotName}</div>
            </div>
            <div class="info-item">
              <label>Date</label>
              <div class="value">${formatFullDate(date)}</div>
            </div>
          </div>
          
          <div class="totals-section">
            <div class="total-row">
              <span class="total-label">Sales Amount</span>
              <span class="total-value">₱${summary.totalRevenue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Total Items</span>
              <span class="total-value">${summary.totalItemsSold}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Transactions</span>
              <span class="total-value">${summary.totalTransactions}</span>
            </div>
          </div>
        </div>
        
        <table>
          <thead>
            <tr>
              <th style="width: 40px;" class="text-center">No.</th>
              <th>Item Name</th>
              <th style="width: 70px;" class="text-right">Price</th>
              <th style="width: 50px;" class="text-center">Qty</th>
              <th style="width: 80px;" class="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            ${transactionRows || `<tr><td colspan="5" style="text-align: center; padding: 20px; color: ${colors.textTertiary};">No transactions for this date</td></tr>`}
          </tbody>
        </table>
        
        <div class="footer">
          Generated by BudgetWise on ${new Date().toLocaleString("en-PH")}
        </div>
      </body>
      </html>
    `;
  };

  // Export PDF
  const handleExportPdf = async () => {
    if (!selectedReport) return;

    setIsExporting(true);

    try {
      const html = generatePdfHtml(selectedReport);
      const { uri } = await Print.printToFileAsync({
        html,
        base64: false,
      });

      if (Platform.OS === "web") {
        // Web: Open in new tab
        window.open(uri, "_blank");
      } else {
        // Mobile: Share
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, {
            mimeType: "application/pdf",
            dialogTitle: `Sales Report - ${selectedReport.date}`,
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
      logger.error("[SalesHistory] Error exporting PDF:", error);
      haptics.error();
      showAlert({
        title: "Export Failed",
        message: "Failed to generate PDF. Please try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Render day item
  const renderDayItem = ({ item, index }: { item: DailySummary; index: number }) => {
    const isSelected = selectedDate === item.date;
    const isToday = item.date === new Date().toISOString().split("T")[0];

    return (
      <AnimatedCard delayIndex={index % 5}>
        <SimplePressable
          style={[
            styles.dayCard,
            {
              backgroundColor: isSelected ? colors.primary : colors.surface,
              borderColor: isToday ? colors.primary : colors.border,
              borderWidth: isToday ? 2 : 1,
            },
          ]}
          onPress={() => loadDayReport(item.date)}
        >
          <View style={styles.dayHeader}>
            <ThemedText
              variant="body"
              weight="semiBold"
              style={{ color: isSelected ? "white" : colors.text }}
            >
              {formatDate(item.date)}
            </ThemedText>
            {isToday && (
              <View
                style={[
                  styles.todayBadge,
                  { backgroundColor: isSelected ? "white" : colors.primary },
                ]}
              >
                <Text
                  style={[
                    styles.todayBadgeText,
                    { color: isSelected ? colors.primary : "white" },
                  ]}
                >
                  TODAY
                </Text>
              </View>
            )}
          </View>
          <View style={styles.dayStats}>
            <View style={styles.dayStat}>
              <ThemedText
                variant="h4"
                weight="bold"
                style={[
                  {
                    color: isSelected ? "white" : colors.primary,
                    fontSize: isCompact
                      ? DesignTokens.typography.fontSize.lg
                      : DesignTokens.typography.fontSize.xl,
                  },
                ]}
              >
                ₱{item.totalRevenue.toFixed(0)}
              </ThemedText>
              <ThemedText
                variant="small"
                style={{
                  color: isSelected
                    ? "rgba(255,255,255,0.8)"
                    : colors.textSecondary,
                }}
              >
                Revenue
              </ThemedText>
            </View>
            <View style={styles.dayStatDivider} />
            <View style={styles.dayStat}>
              <ThemedText
                variant="body"
                weight="bold"
                style={{ color: isSelected ? "white" : colors.text }}
              >
                {item.totalTransactions}
              </ThemedText>
              <ThemedText
                variant="small"
                style={{
                  color: isSelected
                    ? "rgba(255,255,255,0.8)"
                    : colors.textSecondary,
                }}
              >
                Sales
              </ThemedText>
            </View>
            <View style={styles.dayStatDivider} />
            <View style={styles.dayStat}>
              <ThemedText
                variant="body"
                weight="bold"
                style={{ color: isSelected ? "white" : colors.text }}
              >
                {item.totalItemsSold}
              </ThemedText>
              <ThemedText
                variant="small"
                style={{
                  color: isSelected
                    ? "rgba(255,255,255,0.8)"
                    : colors.textSecondary,
                }}
              >
                Items
              </ThemedText>
            </View>
          </View>
        </SimplePressable>
      </AnimatedCard>
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <SalesHistorySkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {AlertComponent}

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </SimplePressable>
        <View style={styles.headerContent}>
          <ThemedText variant="h4" weight="bold">
            Sales History
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            {restaurant?.name}
          </ThemedText>
        </View>
        <SimplePressable
          onPress={() => safePush("/(owner)/sales-logger" as any)}
          style={[styles.logButton, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="add" size={20} color="white" />
        </SimplePressable>
      </View>
      <View style={styles.syncStatusWrap}>
        <DomainSyncStatus domain="sales" />
      </View>

      {/* Date range selector */}
      <View style={styles.dateRangeRow}>
        {([7, 14, 30] as const).map((days) => (
          <SimplePressable
            key={days}
            style={[
              styles.dateRangeOption,
              {
                backgroundColor:
                  dateRange === days ? colors.primary : colors.surface,
                borderColor: colors.border,
              },
            ]}
            onPress={() => setDateRange(days)}
          >
            <Text
              style={[
                styles.dateRangeText,
                { color: dateRange === days ? "white" : colors.text },
              ]}
            >
              {days} days
            </Text>
          </SimplePressable>
        ))}
      </View>

      {/* Period totals */}
      <View style={[styles.periodSummary, { backgroundColor: colors.surface }]}>
        <View style={styles.periodStat}>
          <ThemedText
            variant="h3"
            weight="bold"
            style={{ color: colors.primary }}
          >
            ₱{periodTotals.revenue.toFixed(0)}
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            Total Revenue
          </ThemedText>
        </View>
        <View style={styles.periodDivider} />
        <View style={styles.periodStat}>
          <ThemedText variant="h4" weight="bold">
            {periodTotals.transactions}
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            Total Sales
          </ThemedText>
        </View>
        <View style={styles.periodDivider} />
        <View style={styles.periodStat}>
          <ThemedText variant="h4" weight="bold">
            {periodTotals.items}
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            Items Sold
          </ThemedText>
        </View>
      </View>

      {/* Days list */}
      <FlatList
        data={salesHistory}
        renderItem={renderDayItem}
        keyExtractor={(item) => item.date}
        contentContainerStyle={styles.daysList}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadData();
            }}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            variant="empty"
            icon="receipt-outline"
            title="No sales recorded yet"
            description="Start logging sales to view your history and day-by-day reports."
            action={{
              label: "Log First Sale",
              onPress: () => safePush("/(owner)/sales-logger" as any),
            }}
          />
        }
        {...FLATLIST_CONFIG}
      />

      {/* Day detail panel */}
      {selectedDate && (
        <AnimatedTabTransition
          style={[styles.detailPanel, { backgroundColor: colors.surface }]}
        >
          <View style={styles.detailHeader}>
            <View>
              <ThemedText variant="body" weight="bold">
                {formatFullDate(selectedDate)}
              </ThemedText>
              {selectedReport && (
                <ThemedText variant="small" color="secondary">
                  ₱{selectedReport.summary.totalRevenue.toFixed(2)} •{" "}
                  {selectedReport.summary.totalTransactions} sales
                </ThemedText>
              )}
            </View>
            <View style={styles.detailActions}>
              <SimplePressable
                style={[
                  styles.exportButton,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleExportPdf}
                disabled={isExporting || !selectedReport}
              >
                {isExporting ? (
                  <ActivityIndicator size="small" color={colors.textInverse} />
                ) : (
                  <>
                    <Ionicons
                      name="download"
                      size={18}
                      color={colors.textInverse}
                    />
                    <Text style={styles.exportButtonText}>PDF</Text>
                  </>
                )}
              </SimplePressable>
              <SimplePressable
                style={styles.closeButton}
                onPress={() => {
                  setSelectedDate(null);
                  setSelectedReport(null);
                }}
              >
                <Ionicons name="close" size={24} color={colors.text} />
              </SimplePressable>
            </View>
          </View>

          {isLoadingReport ? (
            <View style={styles.loadingReport}>
              <ActivityIndicator size="small" color={colors.primary} />
              <ThemedText
                variant="small"
                color="secondary"
                style={{ marginTop: 8 }}
              >
                Loading report...
              </ThemedText>
            </View>
          ) : selectedReport ? (
            <ScrollView
              style={styles.detailContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Top sellers */}
              {selectedReport.topSellers.length > 0 && (
                <View style={styles.detailSection}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="trophy" size={18} color={colors.accent} />
                    <ThemedText
                      variant="body"
                      weight="semiBold"
                      style={{ marginLeft: 6 }}
                    >
                      Top Sellers
                    </ThemedText>
                  </View>
                  {selectedReport.topSellers.slice(0, 5).map((item, index) => (
                    <View
                      key={item.menuItemName}
                      style={[
                        styles.topSellerItem,
                        { backgroundColor: colors.background },
                      ]}
                    >
                      <View style={styles.topSellerRank}>
                        <Text style={styles.rankText}>{index + 1}</Text>
                      </View>
                      <View style={styles.topSellerInfo}>
                        <ThemedText variant="small" weight="semiBold">
                          {item.menuItemName}
                        </ThemedText>
                        <ThemedText variant="small" color="secondary">
                          {item.totalQuantity} sold • ₱
                          {item.totalRevenue.toFixed(0)}
                        </ThemedText>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Transactions List - with delete option */}
              {selectedReport.transactions.length > 0 && (
                <View style={styles.detailSection}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="receipt" size={18} color={colors.primary} />
                    <ThemedText
                      variant="body"
                      weight="semiBold"
                      style={{ marginLeft: 6 }}
                    >
                      Transactions ({selectedReport.transactions.length})
                    </ThemedText>
                  </View>
                  {selectedReport.transactions.map((transaction, index) => {
                    const transactionId = transaction.id || transaction.localId;
                    const isDeleting = isDeletingTransaction === transactionId;

                    return (
                      <View
                        key={transactionId || index}
                        style={[
                          styles.transactionItem,
                          {
                            backgroundColor: colors.background,
                            opacity: isDeleting ? 0.5 : 1,
                          },
                        ]}
                      >
                        <View style={styles.transactionInfo}>
                          <View style={styles.transactionHeader}>
                            <ThemedText variant="small" weight="semiBold">
                              Sale #{index + 1}
                            </ThemedText>
                            <ThemedText
                              variant="body"
                              weight="bold"
                              style={{ color: colors.primary }}
                            >
                              ₱{transaction.totalAmount.toFixed(2)}
                            </ThemedText>
                          </View>
                          <ThemedText
                            variant="small"
                            color="secondary"
                            style={{ marginBottom: 4 }}
                          >
                            {transaction.itemsCount} item
                            {transaction.itemsCount !== 1 ? "s" : ""} •{" "}
                            {new Date(transaction.soldAt).toLocaleTimeString(
                              "en-PH",
                              { hour: "2-digit", minute: "2-digit", hour12: true },
                            )}
                          </ThemedText>
                          <View style={styles.transactionItems}>
                            {transaction.items
                              .slice(0, 3)
                              .map((item, itemIndex) => (
                                <ThemedText
                                  key={itemIndex}
                                  variant="small"
                                  color="secondary"
                                  style={styles.transactionItemText}
                                >
                                  • {item.menuItemName} x{item.quantity}
                                </ThemedText>
                              ))}
                            {transaction.items.length > 3 && (
                              <ThemedText
                                variant="small"
                                color="secondary"
                                style={styles.transactionItemText}
                              >
                                +{transaction.items.length - 3} more items
                              </ThemedText>
                            )}
                          </View>
                        </View>
                        <SimplePressable
                          style={styles.deleteTransactionButton}
                          onPress={() => handleDeleteTransaction(transaction)}
                          disabled={isDeleting}
                        >
                          {isDeleting ? (
                            <ActivityIndicator
                              size="small"
                              color={colors.error}
                            />
                          ) : (
                            <Ionicons
                              name="trash-outline"
                              size={20}
                              color={colors.error}
                            />
                          )}
                        </SimplePressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          ) : null}
        </AnimatedTabTransition>
      )}
    </SafeAreaView>
  );
}

const createStyles = (
  theme: { colors: Record<string, string>; shadows?: Record<string, object> },
  isCompact: boolean,
  bottomInset: number,
) =>
  StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: DesignTokens.spacing.base,
      paddingVertical: DesignTokens.spacing.sm + 4,
      borderBottomWidth: 1,
    },
    syncStatusWrap: {
      paddingHorizontal: DesignTokens.spacing.base,
      paddingTop: DesignTokens.spacing.xs + 2,
    },
    backButton: { padding: 4 },
    headerContent: { flex: 1, alignItems: "center" },
    logButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: "center",
      alignItems: "center",
    },
    dateRangeRow: {
      flexDirection: "row",
      paddingHorizontal: DesignTokens.spacing.base,
      paddingVertical: DesignTokens.spacing.sm + 4,
      gap: DesignTokens.spacing.sm,
    },
    dateRangeOption: {
      flex: 1,
      paddingVertical: DesignTokens.spacing.sm,
      borderRadius: DesignTokens.radius.sm,
      borderWidth: 1,
      alignItems: "center",
    },
    dateRangeText: { fontSize: 13, fontWeight: "600" },
    periodSummary: {
      flexDirection: "row",
      marginHorizontal: DesignTokens.spacing.base,
      padding: DesignTokens.spacing.base,
      borderRadius: DesignTokens.radius.lg,
      marginBottom: DesignTokens.spacing.sm + 4,
      ...(theme.shadows?.sm || {}),
    },
    periodStat: { flex: 1, alignItems: "center" },
    periodDivider: { width: 1, backgroundColor: theme.colors.border },
    daysList: {
      padding: DesignTokens.spacing.base,
      paddingBottom: 300 + Math.max(bottomInset, 0),
      gap: DesignTokens.spacing.sm,
    },
    dayCard: {
      padding: isCompact ? DesignTokens.spacing.md : DesignTokens.spacing.base,
      borderRadius: DesignTokens.radius.lg,
      borderWidth: 1,
      minHeight: isCompact
        ? DesignTokens.density.compactCardMinHeight
        : DesignTokens.density.comfyCardMinHeight,
    },
    dayHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    todayBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 4,
    },
    todayBadgeText: { fontSize: 10, fontWeight: "bold" },
    dayStats: { flexDirection: "row", alignItems: "center" },
    dayStat: { flex: 1, alignItems: "center" },
    dayStatDivider: {
      width: 1,
      height: 30,
      backgroundColor: theme.colors.borderLight,
    },
    detailPanel: {
      position: "absolute",
      bottom: Math.max(bottomInset, 0),
      left: 0,
      right: 0,
      maxHeight: "50%",
      borderTopLeftRadius: DesignTokens.radius.xl,
      borderTopRightRadius: DesignTokens.radius.xl,
      padding: DesignTokens.spacing.base,
      ...(theme.shadows?.xl || {}),
    },
    detailHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      marginBottom: 16,
    },
    detailActions: { flexDirection: "row", alignItems: "center", gap: 8 },
    exportButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
    },
    exportButtonText: {
      color: theme.colors.textInverse,
      fontWeight: "600",
      fontSize: 13,
    },
    closeButton: { padding: 4 },
    loadingReport: { alignItems: "center", paddingVertical: 40 },
    detailContent: { flex: 1 },
    detailSection: { marginBottom: 16 },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 8,
    },
    topSellerItem: {
      flexDirection: "row",
      alignItems: "center",
      padding: 10,
      borderRadius: 8,
      marginBottom: 6,
    },
    topSellerRank: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.colors.accent,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 10,
    },
    rankText: {
      color: theme.colors.textInverse,
      fontSize: 12,
      fontWeight: "bold",
    },
    topSellerInfo: { flex: 1 },
    transactionItem: {
      flexDirection: "row",
      alignItems: "flex-start",
      padding: 12,
      borderRadius: 8,
      marginBottom: 8,
    },
    transactionInfo: {
      flex: 1,
      marginRight: 8,
    },
    transactionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4,
    },
    transactionItems: {
      marginLeft: 8,
    },
    transactionItemText: {
      lineHeight: 18,
    },
    deleteTransactionButton: {
      padding: 8,
      marginTop: 4,
      alignSelf: "flex-start",
    },
  });

