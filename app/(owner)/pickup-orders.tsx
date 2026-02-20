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
import { formatPickupSchedule } from "@/utils/pickupDateTime";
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
type ActionTone = "success" | "danger" | "primary";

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
  const params = useLocalSearchParams<{
    adminMode?: string;
    restaurantId?: string;
    focusOrderId?: string;
  }>();
  const isAdminMode = params.adminMode === "true";

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeActionKey, setActiveActionKey] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [orders, setOrders] = useState<OwnerPickupOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [ownerNotesDrafts, setOwnerNotesDrafts] = useState<Record<string, string>>(
    {},
  );
  const pickupOrdersChannelRef = useRef<RealtimeChannel | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const orderPositionsRef = useRef<Record<string, number>>({});
  const isRealtimeRefreshInProgressRef = useRef(false);
  const hasPendingRealtimeRefreshRef = useRef(false);
  const statusColors: Record<PickupOrderStatus, string> = useMemo(
    () => ({
      pending: colors.warning || "#FF9800",
      accepted: colors.info || colors.primary,
      ready: colors.primaryDark || colors.primary,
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

  const getActionKey = useCallback(
    (orderId: string, action: string) => `${orderId}:${action}`,
    [],
  );

  const isActionLoading = useCallback(
    (orderId: string, action: string) =>
      activeActionKey === getActionKey(orderId, action),
    [activeActionKey, getActionKey],
  );

  const focusedOrderId =
    typeof params.focusOrderId === "string" ? params.focusOrderId : undefined;

  useEffect(() => {
    if (!focusedOrderId || orders.length === 0) return;
    const orderExists = orders.some((order) => order.id === focusedOrderId);
    if (!orderExists) return;

    const y = orderPositionsRef.current[focusedOrderId];
    if (typeof y !== "number") return;

    const timer = setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: Math.max(y - 18, 0), animated: true });
    }, 180);

    return () => clearTimeout(timer);
  }, [focusedOrderId, orders]);

  const applyOrderUpdate = async (orderId: string, payload: {
    status?: PickupOrderStatus;
    ownerNotes?: string;
    actionKey?: string;
  }) => {
    const actionKey = getActionKey(orderId, payload.actionKey || "update");
    setActiveActionKey(actionKey);
    const result = await updateOwnerPickupOrder({
      orderId,
      status: payload.status,
      ownerNotes: payload.ownerNotes,
    });
    setActiveActionKey(null);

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
    const accepting = isActionLoading(order.id, "accept");
    const denying = isActionLoading(order.id, "deny");
    const markingReady = isActionLoading(order.id, "ready");
    const markingCompleted = isActionLoading(order.id, "completed");

    const getActionTone = (tone: ActionTone) => {
      if (tone === "success") {
        return {
          background: colors.success || "#43A047",
          border: colors.successDark || colors.success || "#2E7D32",
        };
      }
      if (tone === "danger") {
        return {
          background: colors.error || "#E53935",
          border: colors.errorDark || colors.error || "#C62828",
        };
      }
      return {
        background: colors.primary,
        border: colors.primaryDark || colors.primary,
      };
    };

    if (order.status === "pending") {
      const acceptTone = getActionTone("success");
      const denyTone = getActionTone("danger");
      return (
        <View style={styles.actionsRow}>
          <SimplePressable
            style={[
              styles.actionBtnPremium,
              {
                backgroundColor: acceptTone.background,
                borderColor: acceptTone.border,
                opacity: accepting ? 0.7 : 1,
              },
            ]}
            onPress={() =>
              applyOrderUpdate(order.id, {
                status: "accepted",
                actionKey: "accept",
              })
            }
            disabled={accepting}
          >
            <Ionicons name="checkmark-circle-outline" size={16} color={theme.colors.textInverse} />
            <Text style={styles.actionBtnText}>{accepting ? "Accepting..." : "Accept"}</Text>
          </SimplePressable>
          <SimplePressable
            style={[
              styles.actionBtnPremium,
              {
                backgroundColor: denyTone.background,
                borderColor: denyTone.border,
                opacity: denying ? 0.7 : 1,
              },
            ]}
            onPress={() =>
              applyOrderUpdate(order.id, {
                status: "denied",
                actionKey: "deny",
              })
            }
            disabled={denying}
          >
            <Ionicons name="close-circle-outline" size={16} color={theme.colors.textInverse} />
            <Text style={styles.actionBtnText}>{denying ? "Denying..." : "Deny"}</Text>
          </SimplePressable>
        </View>
      );
    }

    if (order.status === "accepted") {
      const readyTone = getActionTone("primary");
      return (
        <View style={styles.actionsRow}>
          <SimplePressable
            style={[
              styles.actionBtnPremiumWide,
              {
                backgroundColor: readyTone.background,
                borderColor: readyTone.border,
                opacity: markingReady ? 0.7 : 1,
              },
            ]}
            onPress={() =>
              applyOrderUpdate(order.id, {
                status: "ready",
                actionKey: "ready",
              })
            }
            disabled={markingReady}
          >
            <Ionicons name="time-outline" size={16} color={theme.colors.textInverse} />
            <Text style={styles.actionBtnText}>
              {markingReady ? "Updating..." : "Mark Ready"}
            </Text>
          </SimplePressable>
        </View>
      );
    }

    if (order.status === "ready") {
      const completeTone = getActionTone("success");
      return (
        <View style={styles.actionsRow}>
          <SimplePressable
            style={[
              styles.actionBtnPremiumWide,
              {
                backgroundColor: completeTone.background,
                borderColor: completeTone.border,
                opacity: markingCompleted ? 0.7 : 1,
              },
            ]}
            onPress={() =>
              applyOrderUpdate(order.id, {
                status: "completed",
                actionKey: "completed",
              })
            }
            disabled={markingCompleted}
          >
            <Ionicons name="checkmark-done-outline" size={16} color={theme.colors.textInverse} />
            <Text style={styles.actionBtnText}>
              {markingCompleted ? "Updating..." : "Mark Completed"}
            </Text>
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
        ref={scrollViewRef}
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
                    backgroundColor: isActive ? colors.primary : colors.surface,
                  },
                ]}
                onPress={() => setStatusFilter(filter)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: isActive ? colors.textInverse : colors.textSecondary },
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
            const isNoteSaving = isActionLoading(order.id, "note");
            const noteDraft = ownerNotesDrafts[order.id] || "";
            const originalNote = order.owner_notes || "";
            const hasUnsavedNoteChanges =
              noteDraft.trim() !== originalNote.trim();
            const createdAt = format(new Date(order.created_at), "MMM d, h:mm a");

            return (
              <View
                key={order.id}
                onLayout={(event) => {
                  orderPositionsRef.current[order.id] = event.nativeEvent.layout.y;
                }}
                style={[
                  styles.orderCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    shadowColor: colors.shadow || "#000",
                    shadowOpacity: theme.isDark ? 0.2 : 0.06,
                  },
                  focusedOrderId === order.id && styles.focusedOrderCard,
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
                  Pickup: {formatPickupSchedule(order.pickup_date, order.pickup_time)}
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
                  value={noteDraft}
                  onChangeText={(text) =>
                    setOwnerNotesDrafts((prev) => ({ ...prev, [order.id]: text }))
                  }
                  placeholder="Add owner note"
                  placeholderTextColor={colors.textSecondary}
                  multiline
                />
                {hasUnsavedNoteChanges ? (
                  <Text style={[styles.unsavedNoteText, { color: colors.warning || colors.primary }]}>
                    Unsaved owner note changes
                  </Text>
                ) : null}

                <View style={styles.actionsRow}>
                  <SimplePressable
                    style={[
                      styles.actionBtnPremiumWide,
                      {
                        backgroundColor: colors.primary,
                        borderColor: colors.primaryDark || colors.primary,
                        opacity: isNoteSaving ? 0.7 : 1,
                      },
                    ]}
                    onPress={() =>
                      hasUnsavedNoteChanges
                        ? applyOrderUpdate(order.id, {
                            ownerNotes: noteDraft,
                            actionKey: "note",
                          })
                        : undefined
                    }
                    disabled={isNoteSaving || !hasUnsavedNoteChanges}
                  >
                    <Ionicons name="document-text-outline" size={16} color={theme.colors.textInverse} />
                    <Text style={styles.actionBtnText}>
                      {isNoteSaving ? "Saving..." : "Save Note"}
                    </Text>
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
    focusedOrderCard: {
      borderColor: theme.colors.primary,
      borderWidth: 2,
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
    unsavedNoteText: {
      marginTop: 6,
      fontSize: 12,
      fontWeight: "600",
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
    actionBtnPremium: {
      flex: 1,
      borderRadius: 12,
      borderWidth: 1,
      paddingVertical: 11,
      paddingHorizontal: 10,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 6,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: theme.isDark ? 0.24 : 0.1,
      shadowRadius: 6,
      elevation: 2,
    },
    actionBtnPremiumWide: {
      flex: 1,
      borderRadius: 12,
      borderWidth: 1,
      paddingVertical: 11,
      paddingHorizontal: 12,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 6,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: theme.isDark ? 0.24 : 0.1,
      shadowRadius: 6,
      elevation: 2,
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
