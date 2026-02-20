import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { checkIsAdmin } from "@/services/adminService";
import {
  getOwnerPickupOrders,
  OwnerPickupOrder,
  PickupOrderStatus,
  updateOwnerPickupOrder,
} from "@/services/ownerPickupService";
import {
  subscribeToPickupOrdersChanges,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import {
  DiningSpot,
  getDiningSpotById,
  getOwnedRestaurants,
} from "@/services/restaurantService";
import {
  getOwnerStatus,
  getUserSubmissions,
  SpotSubmission,
} from "@/services/spotSubmissionService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { format } from "date-fns";
import { useLocalSearchParams, useRouter } from "expo-router";
import { RealtimeChannel } from "@supabase/supabase-js";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type RestaurantData = SpotSubmission | DiningSpot;
type StatusFilter = PickupOrderStatus | "all";

const STATUS_FILTERS: StatusFilter[] = [
  "all",
  "pending",
  "accepted",
  "ready",
  "completed",
  "denied",
  "cancelled",
];

function getRestaurantId(rest: RestaurantData | null): string | null {
  if (!rest) return null;
  if ("dining_spot_id" in rest && rest.dining_spot_id) return rest.dining_spot_id;
  if ("restaurant_id" in rest && rest.restaurant_id) return rest.restaurant_id;
  if ("id" in rest) return rest.id;
  return null;
}

export default function OwnerPickupOrdersScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const colors = theme.colors;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { showToast } = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ adminMode?: string; restaurantId?: string }>();
  const isAdminMode = params.adminMode === "true";

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [orders, setOrders] = useState<OwnerPickupOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [ownerNotesDrafts, setOwnerNotesDrafts] = useState<Record<string, string>>(
    {},
  );
  const pickupOrdersChannelRef = useRef<RealtimeChannel | null>(null);
  const isRealtimeRefreshInProgressRef = useRef(false);
  const hasPendingRealtimeRefreshRef = useRef(false);
  const statusColors: Record<PickupOrderStatus, string> = useMemo(
    () => ({
      pending: colors.warning || "#FF9800",
      accepted: colors.info || colors.primary,
      ready: colors.secondary || "#9C27B0",
      completed: colors.success || "#4CAF50",
      denied: colors.error || "#F44336",
      cancelled: colors.textSecondary || "#9E9E9E",
    }),
    [colors],
  );

  const loadOrders = useCallback(
    async (rest: RestaurantData | null, filter: StatusFilter) => {
      const restaurantId = getRestaurantId(rest);
      if (!restaurantId) {
        setOrders([]);
        return;
      }
      const data = await getOwnerPickupOrders({
        diningSpotId: restaurantId,
        status: filter,
      });
      setOrders(data);
      setOwnerNotesDrafts(
        data.reduce<Record<string, string>>((acc, order) => {
          acc[order.id] = order.owner_notes || "";
          return acc;
        }, {}),
      );
    },
    [],
  );

  const loadData = useCallback(async () => {
    if (!user) return;

    try {
      if (isAdminMode && params.restaurantId) {
        const isAdmin = await checkIsAdmin(user.id);
        if (!isAdmin) {
          router.back();
          return;
        }

        const diningSpot = await getDiningSpotById(params.restaurantId);
        if (!diningSpot) {
          router.back();
          return;
        }

        setRestaurant(diningSpot);
        await loadOrders(diningSpot, statusFilter);
      } else {
        const ownedRestaurants = await getOwnedRestaurants(true, true);
        if (ownedRestaurants.length > 0) {
          const selectedRestaurant = ownedRestaurants[0];
          setRestaurant(selectedRestaurant);
          await loadOrders(selectedRestaurant, statusFilter);
        } else {
          const ownerStatus = await getOwnerStatus(user.id);
          if (!ownerStatus || ownerStatus.verification_status !== "approved") {
            router.back();
            return;
          }
          const submissions = await getUserSubmissions(ownerStatus.id);
          const approved = submissions.find((s) => s.submission_status === "approved");
          if (!approved) {
            router.back();
            return;
          }
          setRestaurant(approved);
          await loadOrders(approved, statusFilter);
        }
      }
    } catch (error) {
      logger.error("[OwnerPickupOrders] Failed to load data:", error);
      showToast({
        title: "Error",
        message: "Failed to load pickup queue.",
        type: "error",
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [
    isAdminMode,
    loadOrders,
    params.restaurantId,
    router,
    showToast,
    statusFilter,
    user,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const refreshOrdersFromRealtime = useCallback(async () => {
    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId) return;

    if (isRealtimeRefreshInProgressRef.current) {
      hasPendingRealtimeRefreshRef.current = true;
      return;
    }

    do {
      hasPendingRealtimeRefreshRef.current = false;
      isRealtimeRefreshInProgressRef.current = true;
      await loadOrders(restaurant, statusFilter);
      isRealtimeRefreshInProgressRef.current = false;
    } while (hasPendingRealtimeRefreshRef.current);
  }, [restaurant, statusFilter, loadOrders]);

  useEffect(() => {
    const restaurantId = getRestaurantId(restaurant);
    if (!restaurantId) return;

    pickupOrdersChannelRef.current = subscribeToPickupOrdersChanges(
      () => {
        void refreshOrdersFromRealtime();
      },
      { diningSpotId: restaurantId },
    );

    return () => {
      void unsubscribeChannel(pickupOrdersChannelRef.current);
      pickupOrdersChannelRef.current = null;
    };
  }, [restaurant, refreshOrdersFromRealtime]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
  };

  const applyOrderUpdate = async (orderId: string, payload: {
    status?: PickupOrderStatus;
    ownerNotes?: string;
  }) => {
    setIsSaving(orderId);
    const result = await updateOwnerPickupOrder({
      orderId,
      status: payload.status,
      ownerNotes: payload.ownerNotes,
    });
    setIsSaving(null);

    if (!result.success) {
      showToast({
        title: "Update failed",
        message: result.message || "Could not update pickup order.",
        type: "error",
      });
      return;
    }

    showToast({
      title: "Updated",
      message: "Pickup order updated.",
      type: "success",
    });
    await loadOrders(restaurant, statusFilter);
  };

  const renderActionButtons = (order: OwnerPickupOrder) => {
    const loading = isSaving === order.id;

    if (order.status === "pending") {
      return (
        <View style={styles.actionsRow}>
          <SimplePressable
            style={[styles.actionBtn, { backgroundColor: colors.success || "#4CAF50" }]}
            onPress={() => applyOrderUpdate(order.id, { status: "accepted" })}
            disabled={loading}
          >
            <Text style={styles.actionBtnText}>Accept</Text>
          </SimplePressable>
          <SimplePressable
            style={[styles.actionBtn, { backgroundColor: colors.error || "#F44336" }]}
            onPress={() => applyOrderUpdate(order.id, { status: "denied" })}
            disabled={loading}
          >
            <Text style={styles.actionBtnText}>Deny</Text>
          </SimplePressable>
        </View>
      );
    }

    if (order.status === "accepted") {
      return (
        <View style={styles.actionsRow}>
          <SimplePressable
            style={[
              styles.actionBtnWide,
              { backgroundColor: colors.secondary || colors.primary },
            ]}
            onPress={() => applyOrderUpdate(order.id, { status: "ready" })}
            disabled={loading}
          >
            <Text style={styles.actionBtnText}>Mark Ready</Text>
          </SimplePressable>
        </View>
      );
    }

    if (order.status === "ready") {
      return (
        <View style={styles.actionsRow}>
          <SimplePressable
            style={[styles.actionBtnWide, { backgroundColor: colors.success || "#4CAF50" }]}
            onPress={() => applyOrderUpdate(order.id, { status: "completed" })}
            disabled={loading}
          >
            <Text style={styles.actionBtnText}>Mark Completed</Text>
          </SimplePressable>
        </View>
      );
    }

    return null;
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Loading pickup queue...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <SimplePressable onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </SimplePressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Pickup Orders</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.filtersRow}>
          {STATUS_FILTERS.map((filter) => {
            const isActive = statusFilter === filter;
            return (
              <SimplePressable
                key={filter}
                style={[
                  styles.filterChip,
                  {
                    borderColor: isActive ? colors.primary : colors.border,
                    backgroundColor: isActive ? colors.primary + "22" : colors.surface,
                  },
                ]}
                onPress={() => setStatusFilter(filter)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: isActive ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {filter === "all" ? "All" : filter}
                </Text>
              </SimplePressable>
            );
          })}
        </View>

        {orders.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
            <Ionicons name="file-tray-outline" size={36} color={colors.textSecondary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No pickup orders</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              Orders with this status will appear here.
            </Text>
          </View>
        ) : (
          orders.map((order) => {
            const statusColor = statusColors[order.status];
            const isRowSaving = isSaving === order.id;
            const createdAt = format(new Date(order.created_at), "MMM d, h:mm a");

            return (
              <View
                key={order.id}
                style={[
                  styles.orderCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    shadowColor: colors.shadow || "#000",
                    shadowOpacity: theme.isDark ? 0.2 : 0.06,
                  },
                ]}
              >
                <View style={styles.orderTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.orderId, { color: colors.text }]}>
                      Order #{order.id.slice(0, 8)}
                    </Text>
                    <Text style={[styles.orderMeta, { color: colors.textSecondary }]}>
                      Created {createdAt}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: statusColor + "22" }]}>
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {order.status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.orderMeta, { color: colors.textSecondary }]}>
                  Pickup: {order.pickup_date} at {order.pickup_time}
                </Text>
                <Text style={[styles.orderMeta, { color: colors.textSecondary }]}>
                  {order.items_count} items • ₱{Number(order.total_amount).toFixed(2)}
                </Text>

                {order.notes ? (
                  <Text style={[styles.customerNotes, { color: colors.text }]}>
                    Customer note: {order.notes}
                  </Text>
                ) : null}

                <View style={styles.itemsWrap}>
                  {order.pickup_order_items.map((item) => (
                    <View key={item.id} style={styles.itemRow}>
                      <Text style={[styles.itemText, { color: colors.text }]}>
                        {item.quantity}x {item.item_name}
                        {item.variant_name ? ` (${item.variant_name})` : ""}
                      </Text>
                      <Text style={[styles.itemText, { color: colors.textSecondary }]}>
                        ₱{Number(item.subtotal).toFixed(2)}
                      </Text>
                    </View>
                  ))}
                </View>

                <TextInput
                  style={[
                    styles.ownerNotesInput,
                    { borderColor: colors.border, color: colors.text },
                  ]}
                  value={ownerNotesDrafts[order.id] || ""}
                  onChangeText={(text) =>
                    setOwnerNotesDrafts((prev) => ({ ...prev, [order.id]: text }))
                  }
                  placeholder="Add owner note"
                  placeholderTextColor={colors.textSecondary}
                  multiline
                />

                <View style={styles.actionsRow}>
                  <SimplePressable
                    style={[
                      styles.actionBtnWide,
                      { backgroundColor: colors.primary, opacity: isRowSaving ? 0.6 : 1 },
                    ]}
                    onPress={() =>
                      applyOrderUpdate(order.id, {
                        ownerNotes: ownerNotesDrafts[order.id] || "",
                      })
                    }
                    disabled={isRowSaving}
                  >
                    <Text style={styles.actionBtnText}>Save Note</Text>
                  </SimplePressable>
                </View>

                {renderActionButtons(order)}
              </View>
            );
          })
        )}

        <SimplePressable
          style={[styles.backToDashboard, { borderColor: colors.border }]}
          onPress={() => safePush("/(owner)/dashboard")}
        >
          <Ionicons name="grid-outline" size={16} color={colors.textSecondary} />
          <Text style={[styles.backToDashboardText, { color: colors.textSecondary }]}>
            Back to Dashboard
          </Text>
        </SimplePressable>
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
    headerTitle: {
      fontSize: 18,
      fontWeight: "800",
    },
    content: {
      padding: 16,
      paddingBottom: 28,
    },
    loadingWrap: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: 10,
    },
    loadingText: {
      fontSize: 14,
    },
    filtersRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 14,
    },
    filterChip: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: "700",
      textTransform: "capitalize",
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
      shadowColor: "transparent",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 2,
      borderWidth: 1,
      borderColor: "transparent",
    },
    orderTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
      gap: 10,
    },
    orderId: {
      fontSize: 15,
      fontWeight: "800",
    },
    orderMeta: {
      fontSize: 12,
      marginBottom: 2,
    },
    statusPill: {
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    statusText: {
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.5,
    },
    customerNotes: {
      marginTop: 6,
      fontSize: 13,
      fontWeight: "500",
    },
    itemsWrap: {
      marginTop: 8,
      marginBottom: 8,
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
    ownerNotesInput: {
      marginTop: 6,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 8,
      minHeight: 56,
      textAlignVertical: "top",
      fontSize: 13,
    },
    actionsRow: {
      flexDirection: "row",
      gap: 8,
      marginTop: 8,
    },
    actionBtn: {
      flex: 1,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: "center",
    },
    actionBtnWide: {
      flex: 1,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: "center",
    },
    actionBtnText: {
      color: theme.colors.textInverse,
      fontWeight: "800",
      fontSize: 12,
      letterSpacing: 0.3,
    },
    backToDashboard: {
      marginTop: 8,
      borderWidth: 1,
      borderRadius: 10,
      paddingVertical: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    backToDashboardText: {
      fontSize: 12,
      fontWeight: "700",
    },
  });
