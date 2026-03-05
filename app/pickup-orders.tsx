import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import {
  cancelMyPickupOrder,
  getMyPickupOrders,
  MyPickupOrder,
  PickupOrderStatus,
} from "@/services/pickupOrderService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { formatPickupSchedule } from "@/utils/pickupDateTime";
import { Ionicons } from "@expo/vector-icons";
import { format } from "date-fns";
import { useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

type StatusFilter = PickupOrderStatus | "all";

const STATUS_FILTER_ROWS: StatusFilter[][] = [
  ["all", "pending", "accepted", "ready"],
  ["completed", "denied", "cancelled"],
];

function normalizePickupStatus(
  status: PickupOrderStatus | string | null | undefined,
): PickupOrderStatus {
  const normalized = String(status ?? "")
    .trim()
    .toLowerCase();
  if (normalized === "pending") return "pending";
  if (normalized === "accepted") return "accepted";
  if (normalized === "ready") return "ready";
  if (normalized === "completed") return "completed";
  if (normalized === "denied") return "denied";
  if (normalized === "cancelled") return "cancelled";
  return "cancelled";
}

function getOrderIdFromPickupItemRealtimeRow(payload: {
  new: unknown;
  old: unknown;
}): string | null {
  const row = (payload.new ?? payload.old) as {
    pickup_order_id?: string | null;
  } | null;
  return row?.pickup_order_id ?? null;
}

export default function PickupOrdersScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const colors = theme.colors;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const { showToast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeCancelOrderId, setActiveCancelOrderId] = useState<string | null>(
    null,
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [orders, setOrders] = useState<MyPickupOrder[]>([]);
  const isRealtimeRefreshInProgressRef = useRef(false);
  const hasPendingRealtimeRefreshRef = useRef(false);
  const statusColors: Record<PickupOrderStatus, string> = useMemo(
    () => ({
      pending: colors.warning || "#FF9800",
      accepted: colors.info || colors.primary,
      ready: colors.purple || colors.info || "#9C27B0",
      completed: colors.success || "#4CAF50",
      denied: colors.error || "#F44336",
      cancelled: colors.textSecondary || "#9E9E9E",
    }),
    [colors],
  );

  const loadOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setIsLoading(false);
      return;
    }

    const data = await getMyPickupOrders(statusFilter);
    setOrders(data);
    setIsLoading(false);
    setIsRefreshing(false);
  }, [statusFilter, user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const refreshOrdersFromRealtime = useCallback(async () => {
    if (isRealtimeRefreshInProgressRef.current) {
      hasPendingRealtimeRefreshRef.current = true;
      return;
    }

    do {
      hasPendingRealtimeRefreshRef.current = false;
      isRealtimeRefreshInProgressRef.current = true;
      await loadOrders();
      isRealtimeRefreshInProgressRef.current = false;
    } while (hasPendingRealtimeRefreshRef.current);
  }, [loadOrders]);

  const visibleOrderIds = useMemo(() => {
    return new Set(orders.map((order) => order.id));
  }, [orders]);

  useDomainRealtime({
    domain: "orders",
    subscriptions: user?.id
      ? [
          { table: "pickup_orders", filter: `user_id=eq.${user.id}` },
          { table: "pickup_order_items" },
        ]
      : [],
    onRefresh: refreshOrdersFromRealtime,
    shouldRefresh: (payload) => {
      if (payload.table !== "pickup_order_items") return true;
      const orderId = getOrderIdFromPickupItemRealtimeRow(payload);
      if (!orderId) return false;
      return visibleOrderIds.has(orderId);
    },
    enabled: !!user?.id,
    bufferMs: 300,
    reconcileIntervalMs: 5000,
  });

  const onRefresh = async () => {
    setIsRefreshing(true);
    await loadOrders();
  };

  const canCancelOrder = useCallback((status: PickupOrderStatus) => {
    const normalizedStatus = normalizePickupStatus(status);
    return normalizedStatus === "pending" || normalizedStatus === "accepted";
  }, []);

  const handleCancelOrder = useCallback(
    async (order: MyPickupOrder) => {
      if (activeCancelOrderId || !canCancelOrder(order.status)) {
        return;
      }

      setActiveCancelOrderId(order.id);
      const result = await cancelMyPickupOrder(order.id);
      setActiveCancelOrderId(null);

      if (!result.success) {
        showToast({
          message: result.message || "Could not cancel pickup order.",
          type: "error",
        });
        return;
      }

      showToast({
        message: result.message || "Pickup order cancelled.",
        type: "success",
      });
      await loadOrders();
    },
    [activeCancelOrderId, canCancelOrder, loadOrders, showToast],
  );

  if (isLoading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Loading your pickup orders...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <SimplePressable onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </SimplePressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          My Pickup Orders
        </Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 24 + Math.max(insets.bottom, 0) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <View style={styles.filtersWrap}>
          {STATUS_FILTER_ROWS.map((row, rowIndex) => (
            <View
              key={`pickup-filter-row-${rowIndex}`}
              style={styles.filtersRow}
            >
              {row.map((filter, filterIndex) => {
                const isActive = filter === statusFilter;
                const isLastInRow = filterIndex === row.length - 1;
                return (
                  <SimplePressable
                    key={filter}
                    testID={`customer-pickup-filter-${filter}`}
                    style={[
                      styles.filterChip,
                      !isLastInRow && styles.filterChipSpacing,
                      {
                        borderColor: isActive ? colors.primary : colors.border,
                        backgroundColor: isActive
                          ? colors.primary
                          : colors.surface,
                      },
                    ]}
                    onPress={() => setStatusFilter(filter)}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.86}
                      style={[
                        styles.filterChipText,
                        {
                          color: isActive
                            ? colors.textInverse
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {filter === "all" ? "All" : filter}
                    </Text>
                  </SimplePressable>
                );
              })}
            </View>
          ))}
        </View>

        {orders.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <Ionicons
              name="bag-handle-outline"
              size={36}
              color={colors.textSecondary}
            />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No pickup orders
            </Text>
            <Text
              style={[styles.emptySubtitle, { color: colors.textSecondary }]}
            >
              Your pickup history will appear here.
            </Text>
          </View>
        ) : (
          orders.map((order) => {
            const normalizedStatus = normalizePickupStatus(order.status);
            const statusColor = statusColors[normalizedStatus];
            const createdAt = format(
              new Date(order.created_at),
              "MMM d, h:mm a",
            );
            return (
              <View
                key={order.id}
                style={[
                  styles.orderCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    shadowColor: colors.shadow || "#000",
                  },
                ]}
              >
                <View style={styles.orderTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.orderId, { color: colors.text }]}>
                      Order #{order.id.slice(0, 8)}
                    </Text>
                    <Text
                      style={[
                        styles.orderMeta,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Submitted {createdAt}
                    </Text>
                  </View>
                  <View
                    testID={`customer-pickup-status-${normalizedStatus}`}
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: statusColor + "18",
                        borderColor: statusColor + "55",
                      },
                    ]}
                  >
                    <Ionicons
                      name="time-outline"
                      size={12}
                      color={statusColor}
                    />
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {normalizedStatus.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[styles.orderMeta, { color: colors.textSecondary }]}
                >
                  Pickup:{" "}
                  {formatPickupSchedule(order.pickup_date, order.pickup_time)}
                </Text>
                <Text
                  style={[styles.orderMeta, { color: colors.textSecondary }]}
                >
                  {order.items_count} items • ₱
                  {Number(order.total_amount).toFixed(2)}
                </Text>

                {order.notes ? (
                  <Text style={[styles.notesText, { color: colors.text }]}>
                    Your note: {order.notes}
                  </Text>
                ) : null}

                {order.owner_notes ? (
                  <View
                    style={[
                      styles.ownerNoteBox,
                      { borderColor: colors.border },
                    ]}
                  >
                    <Text
                      style={[
                        styles.ownerNoteLabel,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Owner note
                    </Text>
                    <Text
                      style={[styles.ownerNoteText, { color: colors.text }]}
                    >
                      {order.owner_notes}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.itemsWrap}>
                  {order.pickup_order_items.map((item) => (
                    <View key={item.id} style={styles.itemRow}>
                      <Text style={[styles.itemText, { color: colors.text }]}>
                        {item.quantity}x {item.item_name}
                        {item.variant_name ? ` (${item.variant_name})` : ""}
                      </Text>
                      <Text
                        style={[
                          styles.itemText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        ₱{Number(item.subtotal).toFixed(2)}
                      </Text>
                    </View>
                  ))}
                </View>

                {canCancelOrder(normalizedStatus) ? (
                  <SimplePressable
                    testID="customer-pickup-action-cancel"
                    style={[
                      styles.cancelButton,
                      {
                        borderColor: colors.error,
                        backgroundColor: colors.error + "14",
                        opacity: activeCancelOrderId === order.id ? 0.75 : 1,
                      },
                    ]}
                    onPress={() =>
                      handleCancelOrder({ ...order, status: normalizedStatus })
                    }
                    disabled={activeCancelOrderId !== null}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={16}
                      color={colors.error}
                    />
                    <Text
                      style={[styles.cancelButtonText, { color: colors.error }]}
                    >
                      {activeCancelOrderId === order.id
                        ? "Cancelling..."
                        : "Cancel Order"}
                    </Text>
                  </SimplePressable>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useTheme>["theme"]) =>
  StyleSheet.create({
    container: { flex: 1 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
    },
    headerTitle: { fontSize: 18, fontWeight: "800" },
    content: { padding: 16, paddingBottom: 24 },
    loadingWrap: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: 10,
    },
    loadingText: { fontSize: 14 },
    filtersWrap: {
      marginBottom: 14,
      gap: 8,
    },
    filtersRow: {
      flexDirection: "row",
      alignItems: "stretch",
    },
    filterChipSpacing: { marginRight: 8 },
    filterChip: {
      flex: 1,
      borderWidth: 1,
      borderRadius: 999,
      minHeight: 42,
      paddingHorizontal: 12,
      paddingVertical: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: "700",
      textTransform: "capitalize",
      textAlign: "center",
      includeFontPadding: false,
    },
    emptyCard: {
      borderRadius: 14,
      padding: 22,
      alignItems: "center",
      gap: 6,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: "700",
    },
    emptySubtitle: {
      fontSize: 13,
      textAlign: "center",
    },
    orderCard: {
      borderRadius: 14,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: theme.isDark ? 0.22 : 0.08,
      shadowRadius: 10,
      elevation: 3,
    },
    orderTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
      gap: 10,
    },
    orderId: { fontSize: 15, fontWeight: "800" },
    orderMeta: { fontSize: 12, marginBottom: 2 },
    statusPill: {
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 5,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.5,
    },
    notesText: {
      marginTop: 6,
      fontSize: 13,
      fontWeight: "500",
    },
    ownerNoteBox: {
      marginTop: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
      gap: 4,
    },
    ownerNoteLabel: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    ownerNoteText: {
      fontSize: 13,
    },
    itemsWrap: {
      marginTop: 8,
      gap: 4,
    },
    itemRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    itemText: {
      fontSize: 13,
      flex: 1,
    },
    cancelButton: {
      marginTop: 10,
      borderWidth: 1,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    cancelButtonText: {
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.3,
    },
  });
