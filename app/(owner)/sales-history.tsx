/**
 * Sales History Screen
 * View historical sales data with date picker and PDF export
 */

import { useCustomAlert } from '@/components/ui/CustomAlert';
import { ThemedText } from '@/components/ui/ThemedComponents';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
    DailySummary,
    getSalesHistory,
    getSalesReport,
    SalesReport,
} from '@/services/salesService';
import { getOwnerStatus, getUserSubmissions, SpotSubmission } from '@/services/spotSubmissionService';
import { haptics } from '@/utils/haptics';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { safePush } from '@/utils/router';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Date helpers
const formatDate = (date: string): string => {
    const d = new Date(date);
    return d.toLocaleDateString('en-PH', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });
};

const formatFullDate = (date: string): string => {
    const d = new Date(date);
    return d.toLocaleDateString('en-PH', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
};

export default function SalesHistoryScreen() {
    const { user } = useAuth();
    const { theme } = useTheme();
    const colors = theme.colors;
    const router = useRouter();
    const { showAlert, AlertComponent } = useCustomAlert();

    // State
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [restaurant, setRestaurant] = useState<SpotSubmission | null>(null);
    const [salesHistory, setSalesHistory] = useState<DailySummary[]>([]);
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [selectedReport, setSelectedReport] = useState<SalesReport | null>(null);
    const [isLoadingReport, setIsLoadingReport] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [dateRange, setDateRange] = useState<7 | 14 | 30>(7);

    // Calculate totals for the period
    const periodTotals = useMemo(() => {
        const total = salesHistory.reduce(
            (acc, day) => ({
                revenue: acc.revenue + day.totalRevenue,
                transactions: acc.transactions + day.totalTransactions,
                items: acc.items + day.totalItemsSold,
            }),
            { revenue: 0, transactions: 0, items: 0 }
        );
        return total;
    }, [salesHistory]);

    // Load restaurant and history
    const loadData = useCallback(async () => {
        if (!user) return;

        try {
            // Get owner status
            const ownerStatus = await getOwnerStatus(user.id);
            if (!ownerStatus || ownerStatus.verification_status !== 'approved') {
                router.back();
                return;
            }

            // Get approved submissions
            const submissions = await getUserSubmissions(ownerStatus.id);
            const approved = submissions.filter(s => s.submission_status === 'approved');

            if (approved.length === 0) {
                router.back();
                return;
            }

            const selectedRestaurant = approved[0];
            setRestaurant(selectedRestaurant);

            const restaurantId = selectedRestaurant.dining_spot_id || selectedRestaurant.restaurant_id;

            if (restaurantId) {
                const history = await getSalesHistory(restaurantId, dateRange);
                setSalesHistory(history);
            }
        } catch (error) {
            logger.error('[SalesHistory] Error loading data:', error);
            showAlert({
                title: 'Error',
                message: 'Failed to load sales history.',
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [user, router, dateRange, showAlert]);

    // Initial load
    useEffect(() => {
        loadData();
    }, [loadData]);

    // Load detailed report for a date
    const loadDayReport = async (date: string) => {
        const restaurantId = restaurant?.dining_spot_id || restaurant?.restaurant_id;
        if (!restaurantId) return;

        setSelectedDate(date);
        setIsLoadingReport(true);

        try {
            const report = await getSalesReport(
                restaurantId,
                restaurant?.name || 'Restaurant',
                date
            );
            setSelectedReport(report);
        } catch (error) {
            logger.error('[SalesHistory] Error loading report:', error);
            showAlert({
                title: 'Error',
                message: 'Failed to load daily report.',
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsLoadingReport(false);
        }
    };

    // Generate PDF HTML
    const generatePdfHtml = (report: SalesReport): string => {
        const { summary, hourlyBreakdown, topSellers, transactions, date, diningSpotName } = report;

        // Group transactions by hour for chart-like display
        const hourlyRows = hourlyBreakdown
            .map(
                h =>
                    `<tr>
            <td>${h.hour.toString().padStart(2, '0')}:00</td>
            <td>${h.transactionCount}</td>
            <td>₱${h.revenue.toFixed(2)}</td>
          </tr>`
            )
            .join('');

        const topSellersRows = topSellers
            .slice(0, 10)
            .map(
                (item, index) =>
                    `<tr>
            <td>${index + 1}</td>
            <td>${item.menuItemName}</td>
            <td>${item.totalQuantity}</td>
            <td>₱${item.totalRevenue.toFixed(2)}</td>
          </tr>`
            )
            .join('');

        const transactionRows = transactions
            .map(
                tx =>
                    `<tr>
            <td>${new Date(tx.soldAt).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</td>
            <td>${tx.items.map(i => `${i.quantity}x ${i.menuItemName}`).join(', ')}</td>
            <td>₱${tx.totalAmount.toFixed(2)}</td>
          </tr>`
            )
            .join('');

        return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Sales Report - ${formatFullDate(date)}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; color: #333; }
          h1 { color: #2196F3; margin-bottom: 5px; }
          h2 { color: #666; margin-top: 30px; border-bottom: 2px solid #2196F3; padding-bottom: 5px; }
          .subtitle { color: #666; margin-bottom: 30px; }
          .summary-grid { display: flex; gap: 20px; margin-bottom: 30px; flex-wrap: wrap; }
          .summary-card { 
            background: #f5f5f5; 
            padding: 15px 20px; 
            border-radius: 8px; 
            min-width: 120px;
            text-align: center;
          }
          .summary-value { font-size: 24px; font-weight: bold; color: #2196F3; }
          .summary-label { font-size: 12px; color: #666; margin-top: 5px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          th { background: #2196F3; color: white; padding: 10px; text-align: left; }
          td { padding: 10px; border-bottom: 1px solid #ddd; }
          tr:hover { background: #f9f9f9; }
          .footer { margin-top: 40px; text-align: center; color: #999; font-size: 12px; }
        </style>
      </head>
      <body>
        <h1>📊 Daily Sales Report</h1>
        <p class="subtitle">${diningSpotName} • ${formatFullDate(date)}</p>
        
        <div class="summary-grid">
          <div class="summary-card">
            <div class="summary-value">₱${summary.totalRevenue.toFixed(2)}</div>
            <div class="summary-label">Total Revenue</div>
          </div>
          <div class="summary-card">
            <div class="summary-value">${summary.totalTransactions}</div>
            <div class="summary-label">Transactions</div>
          </div>
          <div class="summary-card">
            <div class="summary-value">${summary.totalItemsSold}</div>
            <div class="summary-label">Items Sold</div>
          </div>
          <div class="summary-card">
            <div class="summary-value">₱${summary.averageOrderValue.toFixed(2)}</div>
            <div class="summary-label">Avg Order</div>
          </div>
        </div>
        
        ${
            topSellers.length > 0
                ? `
        <h2>🏆 Top Sellers</h2>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th>Qty Sold</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody>
            ${topSellersRows}
          </tbody>
        </table>
        `
                : ''
        }
        
        ${
            hourlyBreakdown.length > 0
                ? `
        <h2>⏰ Hourly Breakdown</h2>
        <table>
          <thead>
            <tr>
              <th>Hour</th>
              <th>Transactions</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody>
            ${hourlyRows}
          </tbody>
        </table>
        `
                : ''
        }
        
        ${
            transactions.length > 0
                ? `
        <h2>📝 All Transactions</h2>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Items</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${transactionRows}
          </tbody>
        </table>
        `
                : ''
        }
        
        <div class="footer">
          Generated on ${new Date().toLocaleString('en-PH')} • BudgetWise Sales Report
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

            if (Platform.OS === 'web') {
                // Web: Open in new tab
                window.open(uri, '_blank');
            } else {
                // Mobile: Share
                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(uri, {
                        mimeType: 'application/pdf',
                        dialogTitle: `Sales Report - ${selectedReport.date}`,
                        UTI: 'com.adobe.pdf',
                    });
                } else {
                    showAlert({
                        title: 'PDF Saved',
                        message: `Report saved to: ${uri}`,
                        buttons: [{ text: 'OK' }],
                    });
                }
            }

            haptics.success();
        } catch (error) {
            logger.error('[SalesHistory] Error exporting PDF:', error);
            haptics.error();
            showAlert({
                title: 'Export Failed',
                message: 'Failed to generate PDF. Please try again.',
                buttons: [{ text: 'OK' }],
            });
        } finally {
            setIsExporting(false);
        }
    };

    // Render day item
    const renderDayItem = ({ item }: { item: DailySummary }) => {
        const isSelected = selectedDate === item.date;
        const isToday = item.date === new Date().toISOString().split('T')[0];

        return (
            <TouchableOpacity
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
                        style={{ color: isSelected ? 'white' : colors.text }}
                    >
                        {formatDate(item.date)}
                    </ThemedText>
                    {isToday && (
                        <View style={[styles.todayBadge, { backgroundColor: isSelected ? 'white' : colors.primary }]}>
                            <Text style={[styles.todayBadgeText, { color: isSelected ? colors.primary : 'white' }]}>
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
                            style={{ color: isSelected ? 'white' : colors.primary }}
                        >
                            ₱{item.totalRevenue.toFixed(0)}
                        </ThemedText>
                        <ThemedText
                            variant="small"
                            style={{ color: isSelected ? 'rgba(255,255,255,0.8)' : colors.textSecondary }}
                        >
                            Revenue
                        </ThemedText>
                    </View>
                    <View style={styles.dayStatDivider} />
                    <View style={styles.dayStat}>
                        <ThemedText
                            variant="body"
                            weight="bold"
                            style={{ color: isSelected ? 'white' : colors.text }}
                        >
                            {item.totalTransactions}
                        </ThemedText>
                        <ThemedText
                            variant="small"
                            style={{ color: isSelected ? 'rgba(255,255,255,0.8)' : colors.textSecondary }}
                        >
                            Sales
                        </ThemedText>
                    </View>
                    <View style={styles.dayStatDivider} />
                    <View style={styles.dayStat}>
                        <ThemedText
                            variant="body"
                            weight="bold"
                            style={{ color: isSelected ? 'white' : colors.text }}
                        >
                            {item.totalItemsSold}
                        </ThemedText>
                        <ThemedText
                            variant="small"
                            style={{ color: isSelected ? 'rgba(255,255,255,0.8)' : colors.textSecondary }}
                        >
                            Items
                        </ThemedText>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    if (isLoading) {
        return (
            <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {AlertComponent}

            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.headerCenter}>
                    <ThemedText variant="h4" weight="bold">Sales History</ThemedText>
                    <ThemedText variant="small" color="secondary">
                        {restaurant?.name}
                    </ThemedText>
                </View>
                <TouchableOpacity
                    onPress={() => safePush('/(owner)/sales-logger' as any)}
                    style={[styles.logButton, { backgroundColor: colors.primary }]}
                >
                    <Ionicons name="add" size={20} color="white" />
                </TouchableOpacity>
            </View>

            {/* Date range selector */}
            <View style={styles.dateRangeRow}>
                {([7, 14, 30] as const).map(days => (
                    <TouchableOpacity
                        key={days}
                        style={[
                            styles.dateRangeOption,
                            {
                                backgroundColor: dateRange === days ? colors.primary : colors.surface,
                                borderColor: colors.border,
                            },
                        ]}
                        onPress={() => setDateRange(days)}
                    >
                        <Text
                            style={[
                                styles.dateRangeText,
                                { color: dateRange === days ? 'white' : colors.text },
                            ]}
                        >
                            {days} days
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Period totals */}
            <View style={[styles.periodSummary, { backgroundColor: colors.surface }]}>
                <View style={styles.periodStat}>
                    <ThemedText variant="h3" weight="bold" style={{ color: colors.primary }}>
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
                keyExtractor={item => item.date}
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
                    <View style={styles.emptyState}>
                        <Ionicons name="receipt-outline" size={64} color={colors.textSecondary} />
                        <ThemedText variant="body" color="secondary" style={{ marginTop: 16, textAlign: 'center' }}>
                            No sales recorded yet.{'\n'}Start logging sales to see your history!
                        </ThemedText>
                        <TouchableOpacity
                            style={[styles.startButton, { backgroundColor: colors.primary }]}
                            onPress={() => safePush('/(owner)/sales-logger' as any)}
                        >
                            <Text style={styles.startButtonText}>Log First Sale</Text>
                        </TouchableOpacity>
                    </View>
                }
                {...FLATLIST_CONFIG}
            />

            {/* Day detail panel */}
            {selectedDate && (
                <View style={[styles.detailPanel, { backgroundColor: colors.surface }]}>
                    <View style={styles.detailHeader}>
                        <View>
                            <ThemedText variant="body" weight="bold">
                                {formatFullDate(selectedDate)}
                            </ThemedText>
                            {selectedReport && (
                                <ThemedText variant="small" color="secondary">
                                    ₱{selectedReport.summary.totalRevenue.toFixed(2)} • {selectedReport.summary.totalTransactions} sales
                                </ThemedText>
                            )}
                        </View>
                        <View style={styles.detailActions}>
                            <TouchableOpacity
                                style={[styles.exportButton, { backgroundColor: colors.primary }]}
                                onPress={handleExportPdf}
                                disabled={isExporting || !selectedReport}
                            >
                                {isExporting ? (
                                    <ActivityIndicator size="small" color="white" />
                                ) : (
                                    <>
                                        <Ionicons name="download" size={18} color="white" />
                                        <Text style={styles.exportButtonText}>PDF</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.closeButton}
                                onPress={() => {
                                    setSelectedDate(null);
                                    setSelectedReport(null);
                                }}
                            >
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {isLoadingReport ? (
                        <View style={styles.loadingReport}>
                            <ActivityIndicator size="small" color={colors.primary} />
                            <ThemedText variant="small" color="secondary" style={{ marginTop: 8 }}>
                                Loading report...
                            </ThemedText>
                        </View>
                    ) : selectedReport ? (
                        <ScrollView style={styles.detailContent} showsVerticalScrollIndicator={false}>
                            {/* Top sellers */}
                            {selectedReport.topSellers.length > 0 && (
                                <View style={styles.detailSection}>
                                    <ThemedText variant="body" weight="semiBold" style={{ marginBottom: 8 }}>
                                        🏆 Top Sellers
                                    </ThemedText>
                                    {selectedReport.topSellers.slice(0, 5).map((item, index) => (
                                        <View
                                            key={item.menuItemName}
                                            style={[styles.topSellerItem, { backgroundColor: colors.background }]}
                                        >
                                            <View style={styles.topSellerRank}>
                                                <Text style={styles.rankText}>{index + 1}</Text>
                                            </View>
                                            <View style={styles.topSellerInfo}>
                                                <ThemedText variant="small" weight="semiBold">
                                                    {item.menuItemName}
                                                </ThemedText>
                                                <ThemedText variant="small" color="secondary">
                                                    {item.totalQuantity} sold • ₱{item.totalRevenue.toFixed(0)}
                                                </ThemedText>
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </ScrollView>
                    ) : null}
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    backButton: { padding: 4 },
    headerCenter: { flex: 1, marginLeft: 12 },
    logButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    dateRangeRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 8,
    },
    dateRangeOption: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
    },
    dateRangeText: { fontSize: 13, fontWeight: '600' },
    periodSummary: {
        flexDirection: 'row',
        marginHorizontal: 16,
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
    },
    periodStat: { flex: 1, alignItems: 'center' },
    periodDivider: { width: 1, backgroundColor: '#E0E0E0' },
    daysList: { padding: 16, paddingBottom: 300 },
    dayCard: {
        padding: 16,
        borderRadius: 12,
        marginBottom: 12,
        borderWidth: 1,
    },
    dayHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    todayBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 4,
    },
    todayBadgeText: { fontSize: 10, fontWeight: 'bold' },
    dayStats: { flexDirection: 'row', alignItems: 'center' },
    dayStat: { flex: 1, alignItems: 'center' },
    dayStatDivider: { width: 1, height: 30, backgroundColor: 'rgba(0,0,0,0.1)' },
    emptyState: { alignItems: 'center', paddingVertical: 60 },
    startButton: {
        marginTop: 20,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
    },
    startButtonText: { color: 'white', fontWeight: '600' },
    detailPanel: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        maxHeight: '50%',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 10,
    },
    detailHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    detailActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    exportButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
    },
    exportButtonText: { color: 'white', fontWeight: '600', fontSize: 13 },
    closeButton: { padding: 4 },
    loadingReport: { alignItems: 'center', paddingVertical: 40 },
    detailContent: { flex: 1 },
    detailSection: { marginBottom: 16 },
    topSellerItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        borderRadius: 8,
        marginBottom: 6,
    },
    topSellerRank: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#FFB300',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    rankText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    topSellerInfo: { flex: 1 },
});
