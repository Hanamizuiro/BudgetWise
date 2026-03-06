import EmptyState from "@/components/common/EmptyState";
import ReportModal from "@/components/common/ReportModal";
import { OwnerPickupOrdersSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import DomainSyncStatus from "@/components/features/realtime/DomainSyncStatus";
import { PageHeader } from "@/components/ui/PageHeader";
import { AnimatedCard } from "@/components/ui/motion";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useToast } from "@/components/ui/Toast";
import { DesignTokens, MotionTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { useDomainRealtime } from "@/hooks/useDomainRealtime";
import { useRealtimePresenceTyping } from "@/hooks/useRealtimePresenceTyping";
import { checkIsAdmin } from "@/services/adminService";
import { subscribeToNetworkChanges } from "@/services/networkDetector";
import {
  type OwnerInlineOrderAlert,
  subscribeToOwnerInlineOrderAlerts,
} from "@/services/ownerLiveAlertService";
import {
  getOwnerPickupOrders,
  hasOwnerPickupMisconductReport,
  getPendingOwnerPickupUpdatesCount,
  type OwnerPickupMisconductCategory,
  OwnerPickupOrder,
  PickupOrderStatus,
  submitOwnerPickupMisconductReport,
  syncPendingOwnerPickupUpdates,
  updateOwnerPickupOrder,
} from "@/services/ownerPickupService";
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
import { formatPickupSchedule } from "@/utils/pickupDateTime";
import { Ionicons } from "@expo/vector-icons";
import { format } from "date-fns";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

type RestaurantData = SpotSubmission | DiningSpot;
type StatusFilter = PickupOrderStatus | "all";
type ActionTone = "success" | "danger" | "primary";
type PickupReportPreset = {
  category: OwnerPickupMisconductCategory;
  title: string;
  description: string;
};

const PICKUP_REPORT_PRESETS: PickupReportPreset[] = [
  {
    category: "pickup_no_show",
    title: "Report No-show",
    description: "Customer ordered but did not arrive for pickup.",
  },
  {
    category: "pickup_abusive_behavior",
    title: "Report Abusive Behavior",
    description:
      "Customer was hostile, threatening, or inappropriate during pickup.",
  },
  {
    category: "pickup_fraudulent_order",
    title: "Report Fraudulent Order",
    description: "Order seems fake, abusive, or made in bad faith.",
  },
  {
    category: "pickup_other_misconduct",
    title: "Other Misconduct",
    description:
      "Another pickup-related issue that should be reviewed by admins.",
  },
];

const STATUS_FILTER_ROWS: StatusFilter[][] = [
  ["all", "pending", "accepted", "ready"],
  ["completed", "denied", "cancelled"],
];

function formatProgramSection(order: OwnerPickupOrder): string[] {
  const detailTokens: string[] = [];
  const program = order.program?.trim();
  const section = order.section?.trim();

  if (program) {
    detailTokens.push(`Program: ${program}`);
  }
  if (section) {
    detailTokens.push(`Section: ${section}`);
  }

  return detailTokens;
}

function getRestaurantId(rest: RestaurantData | null): string | null {
  if (!rest) return null;
  if ("dining_spot_id" in rest && rest.dining_spot_id)
    return rest.dining_spot_id;
  if ("restaurant_id" in rest && rest.restaurant_id) return rest.restaurant_id;
  if ("id" in rest) return rest.id;
  return null;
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

export default function OwnerPickupOrdersScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isCompact = width <= DesignTokens.density.compactWidth;
  const colors = theme.colors;
  const styles = useMemo(
    () => createStyles(theme, isCompact),
    [theme, isCompact],
  );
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
  const [inlineOrderAlert, setInlineOrderAlert] =
    useState<OwnerInlineOrderAlert | null>(null);
  const [ownerNotesDrafts, setOwnerNotesDrafts] = useState<
    Record<string, string>
  >({});
  const [reportingOrderId, setReportingOrderId] = useState<string | null>(null);
  const [reportedOrderIds, setReportedOrderIds] = useState<
    Record<string, boolean>
  >({});
  const [selectedReportOrder, setSelectedReportOrder] =
    useState<OwnerPickupOrder | null>(null);
  const [pendingOfflineUpdatesCount, setPendingOfflineUpdatesCount] =
    useState(0);
  const scrollViewRef = useRef<ScrollView>(null);
  const orderPositionsRef = useRef<Record<string, number>>({});
  const isRealtimeRefreshInProgressRef = useRef(false);
  const hasPendingRealtimeRefreshRef = useRef(false);
  const typingStopTimersRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const inlineAlertHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const activeRestaurantId = getRestaurantId(restaurant);
  const userDisplayName =
    (typeof user?.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    (typeof user?.email === "string" ? user.email.split("@")[0] : null) ||
    "Manager";
  const {
    isConnected: liveChannelConnected,
    onlineCount,
    typingByTarget,
    sendTyping,
  } = useRealtimePresenceTyping({
    roomId: activeRestaurantId
      ? `owner-pickup-notes:${activeRestaurantId}`
      : null,
    userId: user?.id,
    userName: userDisplayName,
  });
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
      const reportChecks = await Promise.all(
        data.map(
          async (order) =>
            [order.id, await hasOwnerPickupMisconductReport(order.id)] as const,
        ),
      );
      setReportedOrderIds(
        reportChecks.reduce<Record<string, boolean>>(
          (acc, [orderId, hasReport]) => {
            if (hasReport) {
              acc[orderId] = true;
            }
            return acc;
          },
          {},
        ),
      );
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
        const ownedRestaurants = await getOwnedRestaurants(true, true, {
          forceRefresh: true,
        });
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
          const approved = submissions.find(
            (s) => s.submission_status === "approved",
          );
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
        message: "Error: Failed to load pickup queue.",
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

  useEffect(() => {
    const syncPendingOnReconnect = async () => {
      const pending = await getPendingOwnerPickupUpdatesCount();
      setPendingOfflineUpdatesCount(pending);
      if (pending === 0) return;

      const result = await syncPendingOwnerPickupUpdates();
      setPendingOfflineUpdatesCount(result.remaining);
      if (result.synced > 0) {
        showToast({
          message: `Synced ${result.synced} offline pickup update${result.synced === 1 ? "" : "s"}.`,
          type: "success",
        });
        await loadOrders(restaurant, statusFilter);
      }
      if (result.conflicts > 0) {
        showToast({
          message: `${result.conflicts} offline update${result.conflicts === 1 ? "" : "s"} skipped due to newer terminal status on server.`,
          type: "error",
        });
      }
    };

    const unsubscribe = subscribeToNetworkChanges((status) => {
      if (status === "online") {
        void syncPendingOnReconnect();
      }
    });

    void syncPendingOnReconnect();

    return () => {
      unsubscribe();
    };
  }, [loadOrders, restaurant, showToast, statusFilter]);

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

  const visibleOrderIds = useMemo(() => {
    return new Set(orders.map((order) => order.id));
  }, [orders]);

  const pickupRealtimeSubscriptions = useMemo(() => {
    if (!activeRestaurantId) return [];
    return [
      {
        table: "pickup_orders",
        channelName: "pickup_orders_changes",
        filter: `dining_spot_id=eq.${activeRestaurantId}`,
      },
      {
        table: "pickup_order_items",
        channelName: "pickup_order_items_changes",
      },
    ];
  }, [activeRestaurantId]);

  const clearTypingTimer = useCallback((orderId: string) => {
    const timer = typingStopTimersRef.current[orderId];
    if (timer) {
      clearTimeout(timer);
      delete typingStopTimersRef.current[orderId];
    }
  }, []);

  const handleOwnerNotesChange = useCallback(
    (orderId: string, text: string) => {
      setOwnerNotesDrafts((prev) => ({
        ...prev,
        [orderId]: text,
      }));

      sendTyping({ targetId: orderId, isTyping: true });
      clearTypingTimer(orderId);
      typingStopTimersRef.current[orderId] = setTimeout(() => {
        sendTyping({ targetId: orderId, isTyping: false });
        delete typingStopTimersRef.current[orderId];
      }, 1800);
    },
    [clearTypingTimer, sendTyping],
  );

  const handleOwnerNotesBlur = useCallback(
    (orderId: string) => {
      clearTypingTimer(orderId);
      sendTyping({ targetId: orderId, isTyping: false });
    },
    [clearTypingTimer, sendTyping],
  );

  useEffect(() => {
    return () => {
      const timers = Object.values(typingStopTimersRef.current);
      timers.forEach((timer) => clearTimeout(timer));
      typingStopTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToOwnerInlineOrderAlerts((alert) => {
      setInlineOrderAlert(alert);

      if (inlineAlertHideTimerRef.current) {
        clearTimeout(inlineAlertHideTimerRef.current);
      }
      inlineAlertHideTimerRef.current = setTimeout(() => {
        setInlineOrderAlert(null);
        inlineAlertHideTimerRef.current = null;
      }, 4200);
    });

    return () => {
      unsubscribe();
      if (inlineAlertHideTimerRef.current) {
        clearTimeout(inlineAlertHideTimerRef.current);
        inlineAlertHideTimerRef.current = null;
      }
    };
  }, []);

  const handleInlineAlertPress = useCallback(() => {
    const focusOrderId = inlineOrderAlert?.focusOrderId;
    setInlineOrderAlert(null);
    if (inlineAlertHideTimerRef.current) {
      clearTimeout(inlineAlertHideTimerRef.current);
      inlineAlertHideTimerRef.current = null;
    }

    if (focusOrderId) {
      const y = orderPositionsRef.current[focusOrderId];
      if (typeof y === "number") {
        scrollViewRef.current?.scrollTo({
          y: Math.max(y - 18, 0),
          animated: true,
        });
        return;
      }
    }

    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, [inlineOrderAlert]);

  useDomainRealtime({
    domain: "orders",
    subscriptions: pickupRealtimeSubscriptions,
    onRefresh: refreshOrdersFromRealtime,
    shouldRefresh: (payload) => {
      if (payload.table !== "pickup_order_items") return true;
      const orderId = getOrderIdFromPickupItemRealtimeRow(payload);
      if (!orderId) return false;
      return visibleOrderIds.has(orderId);
    },
    enabled: pickupRealtimeSubscriptions.length > 0,
    bufferMs: 300,
    reconcileIntervalMs: 5000,
  });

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
      scrollViewRef.current?.scrollTo({
        y: Math.max(y - 18, 0),
        animated: true,
      });
    }, 180);

    return () => clearTimeout(timer);
  }, [focusedOrderId, orders]);

  const applyOrderUpdate = async (
    orderId: string,
    payload: {
      status?: PickupOrderStatus;
      ownerNotes?: string;
      actionKey?: string;
    },
  ) => {
    const actionKey = getActionKey(orderId, payload.actionKey || "update");
    let previousOrdersSnapshot: OwnerPickupOrder[] = [];

    setOrders((prev) => {
      previousOrdersSnapshot = prev;
      const next = prev
        .map((order) => {
          if (order.id !== orderId) return order;

          return {
            ...order,
            status: payload.status ?? order.status,
            owner_notes:
              typeof payload.ownerNotes === "string"
                ? payload.ownerNotes.trim() || null
                : order.owner_notes,
          };
        })
        .filter((order) => {
          if (statusFilter === "all") return true;
          return order.status === statusFilter;
        });

      return next;
    });

    if (typeof payload.ownerNotes === "string") {
      const nextNote = payload.ownerNotes;
      setOwnerNotesDrafts((prev) => ({ ...prev, [orderId]: nextNote }));
    }

    setActiveActionKey(actionKey);
    const result = await updateOwnerPickupOrder({
      orderId,
      status: payload.status,
      ownerNotes: payload.ownerNotes,
    });
    setActiveActionKey(null);

    if (!result.success) {
      setOrders(previousOrdersSnapshot);
      showToast({
        message: `Update failed: ${result.message || "Could not update pickup order."}`,
        type: "error",
      });
      return;
    }

    showToast({
      message:
        result.message && result.message.includes("Saved offline")
          ? result.message
          : "Pickup order updated.",
      type: "success",
    });

    if (result.message?.includes("Saved offline")) {
      const pending = await getPendingOwnerPickupUpdatesCount();
      setPendingOfflineUpdatesCount(pending);
      return;
    }

    void loadOrders(restaurant, statusFilter);
  };

  const handleReportMisconduct = useCallback(
    async (order: OwnerPickupOrder, preset: PickupReportPreset) => {
      if (!order.user_id) {
        showToast({
          message: "This customer account cannot be reported from this order.",
          type: "error",
        });
        return;
      }

      setReportingOrderId(order.id);
      const result = await submitOwnerPickupMisconductReport({
        order,
        restaurantName: restaurant?.name ?? null,
        category: preset.category,
        description: `${preset.title}: ${preset.description}`,
      });
      setReportingOrderId(null);

      if (!result.success) {
        showToast({
          message: result.message || "Could not submit misconduct report.",
          type: "error",
        });
        return;
      }

      setReportedOrderIds((prev) => ({ ...prev, [order.id]: true }));
      showToast({
        message: result.message || "Report submitted for admin review.",
        type: "success",
      });
    },
    [restaurant, showToast],
  );

  const reportModalAllowedCategories = useMemo(
    () => PICKUP_REPORT_PRESETS.map((preset) => preset.category),
    [],
  );

  const renderActionButtons = (order: OwnerPickupOrder, noteDraft: string) => {
    const accepting = isActionLoading(order.id, "accept");
    const denying = isActionLoading(order.id, "deny");
    const markingReady = isActionLoading(order.id, "ready");
    const markingCompleted = isActionLoading(order.id, "completed");
    const isReporting = reportingOrderId === order.id;
    const canReportCustomer =
      !!order.user_id &&
      (order.status === "denied" ||
        order.status === "cancelled" ||
        order.status === "completed" ||
        order.status === "ready");
    const hasReported = !!reportedOrderIds[order.id];

    const getActionTone = (tone: ActionTone) => {
      if (tone === "success") {
        return {
          background: colors.success || "#43A047",
          border: colors.success || "#2E7D32",
        };
      }
      if (tone === "danger") {
        return {
          background: colors.error || "#E53935",
          border: colors.error || "#C62828",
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
        <>
          <View style={styles.actionsRow}>
            <SimplePressable
              testID="owner-pickup-action-accept"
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
                  ownerNotes: noteDraft,
                  actionKey: "accept",
                })
              }
              disabled={accepting}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={16}
                color={theme.colors.textInverse}
              />
              <Text style={styles.actionBtnText}>
                {accepting ? "Accepting..." : "Accept"}
              </Text>
            </SimplePressable>
            <SimplePressable
              testID="owner-pickup-action-deny"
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
                  ownerNotes: noteDraft,
                  actionKey: "deny",
                })
              }
              disabled={denying}
            >
              <Ionicons
                name="close-circle-outline"
                size={16}
                color={theme.colors.textInverse}
              />
              <Text style={styles.actionBtnText}>
                {denying ? "Denying..." : "Deny"}
              </Text>
            </SimplePressable>
          </View>
          {renderReportActions()}
        </>
      );
    }

    if (order.status === "accepted") {
      const readyTone = getActionTone("primary");
      return (
        <>
          <View style={styles.actionsRow}>
            <SimplePressable
              testID="owner-pickup-action-ready"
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
                  ownerNotes: noteDraft,
                  actionKey: "ready",
                })
              }
              disabled={markingReady}
            >
              <Ionicons
                name="time-outline"
                size={16}
                color={theme.colors.textInverse}
              />
              <Text style={styles.actionBtnText}>
                {markingReady ? "Updating..." : "Mark Ready"}
              </Text>
            </SimplePressable>
          </View>
          {renderReportActions()}
        </>
      );
    }

    if (order.status === "ready") {
      const completeTone = getActionTone("success");
      return (
        <>
          <View style={styles.actionsRow}>
            <SimplePressable
              testID="owner-pickup-action-completed"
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
                  ownerNotes: noteDraft,
                  actionKey: "completed",
                })
              }
              disabled={markingCompleted}
            >
              <Ionicons
                name="checkmark-done-outline"
                size={16}
                color={theme.colors.textInverse}
              />
              <Text style={styles.actionBtnText}>
                {markingCompleted ? "Updating..." : "Mark Completed"}
              </Text>
            </SimplePressable>
          </View>
          {renderReportActions()}
        </>
      );
    }

    return renderReportActions();

    function renderReportActions() {
      if (!canReportCustomer) {
        return null;
      }

      return (
        <View style={styles.reportActionsWrap}>
          <Text
            style={[styles.reportActionsLabel, { color: colors.textSecondary }]}
          >
            Report customer misconduct
          </Text>
          <View style={styles.reportActionsGrid}>
            <SimplePressable
              style={[
                styles.reportPrimaryButton,
                {
                  borderColor: hasReported
                    ? colors.success || colors.primary
                    : colors.error,
                  backgroundColor: hasReported
                    ? theme.isDark
                      ? "rgba(76,175,80,0.12)"
                      : "rgba(76,175,80,0.08)"
                    : theme.isDark
                      ? "rgba(244,67,54,0.12)"
                      : "rgba(244,67,54,0.08)",
                  opacity: isReporting || hasReported ? 0.75 : 1,
                },
              ]}
              onPress={() => setSelectedReportOrder(order)}
              disabled={isReporting || hasReported}
            >
              <Ionicons
                name={hasReported ? "checkmark-circle" : "flag-outline"}
                size={15}
                color={
                  hasReported ? colors.success || colors.primary : colors.error
                }
              />
              <Text
                style={[
                  styles.reportPrimaryButtonText,
                  {
                    color: hasReported
                      ? colors.success || colors.primary
                      : colors.error,
                  },
                ]}
                numberOfLines={1}
              >
                {hasReported
                  ? "Misconduct Report Submitted"
                  : isReporting
                    ? "Submitting..."
                    : "Report customer misconduct"}
              </Text>
            </SimplePressable>
          </View>
          <Text
            style={[styles.reportActionsHint, { color: colors.textSecondary }]}
          >
            Use this for pickup no-shows, abusive behavior, or fraudulent
            orders.
          </Text>
        </View>
      );
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <OwnerPickupOrdersSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <PageHeader title="Pickup Orders" align="center" />
      <View style={styles.syncStatusRow}>
        <DomainSyncStatus domain="orders" />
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
        {pendingOfflineUpdatesCount > 0 ? (
          <View
            style={[styles.offlineSyncBanner, { borderColor: colors.border }]}
          >
            <Ionicons
              name="cloud-offline-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text
              style={[
                styles.offlineSyncBannerText,
                { color: colors.textSecondary },
              ]}
            >
              {pendingOfflineUpdatesCount} pickup update
              {pendingOfflineUpdatesCount === 1 ? "" : "s"} waiting to sync
            </Text>
          </View>
        ) : null}

        <View style={styles.filtersWrap}>
          {STATUS_FILTER_ROWS.map((row, rowIndex) => (
            <View
              key={`owner-pickup-filter-row-${rowIndex}`}
              style={styles.filtersRow}
            >
              {row.map((filter, filterIndex) => {
                const isActive = statusFilter === filter;
                const isLastInRow = filterIndex === row.length - 1;

                return (
                  <SimplePressable
                    key={filter}
                    testID={`owner-pickup-filter-${filter}`}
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

        <View
          style={[styles.livePresenceBanner, { borderColor: colors.border }]}
        >
          <View style={styles.livePresenceLeft}>
            <Ionicons
              name={liveChannelConnected ? "radio" : "sync-outline"}
              size={14}
              color={
                liveChannelConnected ? colors.success : colors.textSecondary
              }
            />
            <Text
              style={[styles.livePresenceText, { color: colors.textSecondary }]}
            >
              {liveChannelConnected
                ? `${onlineCount} collaborator${onlineCount === 1 ? "" : "s"} online`
                : "Connecting live channel..."}
            </Text>
          </View>
        </View>

        {inlineOrderAlert ? (
          <Animated.View
            entering={FadeInDown.duration(MotionTokens.duration.normal)
              .springify()
              .damping(MotionTokens.spring.damping)
              .stiffness(MotionTokens.spring.stiffness)}
            exiting={FadeOutUp.duration(MotionTokens.duration.fast)}
          >
            <SimplePressable
              style={[
                styles.inlineOrderAlertBanner,
                { borderColor: colors.primary + "55" },
              ]}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                handleInlineAlertPress();
              }}
              testID="owner-pickup-inline-alert"
            >
              <View style={styles.inlineOrderAlertLeft}>
                <View
                  style={[styles.pulseDot, { backgroundColor: colors.primary }]}
                />
                <Ionicons
                  name="bag-check-outline"
                  size={15}
                  color={colors.primary}
                />
                <Text
                  style={[
                    styles.inlineOrderAlertText,
                    { color: colors.primary },
                  ]}
                  numberOfLines={1}
                >
                  {inlineOrderAlert.message}
                </Text>
              </View>
              <View style={styles.inlineAlertAction}>
                <Text
                  style={[
                    styles.inlineOrderAlertActionText,
                    { color: colors.primary },
                  ]}
                >
                  View
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={12}
                  color={colors.primary}
                />
              </View>
            </SimplePressable>
          </Animated.View>
        ) : null}

        {orders.length === 0 ? (
          <EmptyState
            variant="empty"
            icon="receipt-outline"
            title="No pickup orders"
            description="Orders with this status will appear here."
            compact
          />
        ) : (
          orders.map((order, index) => {
            const statusColor = statusColors[order.status];
            const noteDraft = ownerNotesDrafts[order.id] || "";
            const typingNames = typingByTarget[order.id] || [];
            const programSectionTokens = formatProgramSection(order);
            const createdAt = format(
              new Date(order.created_at),
              "MMM d, h:mm a",
            );

            return (
              <View
                key={order.id}
                onLayout={(event) => {
                  orderPositionsRef.current[order.id] =
                    event.nativeEvent.layout.y;
                }}
              >
                <AnimatedCard
                  delayIndex={index}
                  style={[
                    styles.orderCard,
                    {
                      backgroundColor: theme.isDark
                        ? "rgba(17,24,39,0.94)"
                        : colors.surface,
                      borderColor: theme.isDark
                        ? "rgba(255,255,255,0.06)"
                        : colors.border,
                      ...theme.shadows.sm,
                    },
                    focusedOrderId === order.id && styles.focusedOrderCard,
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
                        Created {createdAt}
                      </Text>
                      <Text
                        style={[
                          styles.orderCustomerName,
                          { color: colors.text },
                        ]}
                      >
                        Customer:{" "}
                        {order.customer_name?.trim()
                          ? order.customer_name
                          : "Customer"}
                      </Text>
                      {programSectionTokens.length > 0 ? (
                        <View style={styles.customerDetailsRow}>
                          {programSectionTokens.map((token) => (
                            <View
                              key={`${order.id}-${token}`}
                              style={[
                                styles.customerDetailPill,
                                {
                                  backgroundColor: theme.isDark
                                    ? "rgba(255,255,255,0.06)"
                                    : "rgba(0,0,0,0.04)",
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.customerDetailPillText,
                                  { color: colors.textSecondary },
                                ]}
                              >
                                {token}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                    <View
                      testID={`owner-pickup-status-${order.status}`}
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: statusColor + "16",
                          borderColor: statusColor + "2E",
                        },
                      ]}
                    >
                      <Text style={[styles.statusText, { color: statusColor }]}>
                        {order.status.toUpperCase()}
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
                    <Text
                      style={[styles.customerNotes, { color: colors.text }]}
                    >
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

                  <TextInput
                    style={[
                      styles.ownerNotesInput,
                      { borderColor: colors.border, color: colors.text },
                    ]}
                    value={noteDraft}
                    onChangeText={(text) =>
                      handleOwnerNotesChange(order.id, text)
                    }
                    onBlur={() => handleOwnerNotesBlur(order.id)}
                    placeholder="Add note"
                    placeholderTextColor={colors.textSecondary}
                    multiline
                  />
                  {typingNames.length > 0 ? (
                    <View style={styles.typingIndicatorRow}>
                      <Ionicons
                        name="ellipsis-horizontal-circle-outline"
                        size={14}
                        color={colors.primary}
                      />
                      <Text
                        style={[
                          styles.typingIndicatorText,
                          { color: colors.primary },
                        ]}
                      >
                        {typingNames.length === 1
                          ? `${typingNames[0]} is editing notes...`
                          : `${typingNames.length} collaborators are editing notes...`}
                      </Text>
                    </View>
                  ) : null}
                  {renderActionButtons(order, noteDraft)}
                </AnimatedCard>
              </View>
            );
          })
        )}
      </ScrollView>

      <ReportModal
        visible={!!selectedReportOrder}
        onClose={() => setSelectedReportOrder(null)}
        targetType="user"
        targetId={selectedReportOrder?.user_id || ""}
        targetName={
          selectedReportOrder?.customer_name?.trim()
            ? `Customer: ${selectedReportOrder.customer_name}`
            : "Pickup customer"
        }
        metadata={
          selectedReportOrder
            ? {
                source: "pickup_owner_report",
                pickupOrderId: selectedReportOrder.id,
                pickupOrderStatus: selectedReportOrder.status,
                diningSpotId: selectedReportOrder.dining_spot_id,
                restaurantName: restaurant?.name ?? null,
                customerName: selectedReportOrder.customer_name?.trim() || null,
                pickupDate: selectedReportOrder.pickup_date,
                pickupTime: selectedReportOrder.pickup_time,
                totalAmount: Number(selectedReportOrder.total_amount) || 0,
                itemsCount: Number(selectedReportOrder.items_count) || 0,
              }
            : undefined
        }
        allowedCategories={reportModalAllowedCategories}
        titleOverride="Report Pickup Misconduct"
        promptOverride="What happened during this pickup order?"
        submitButtonLabel="Submit Misconduct Report"
        successTitle="Report Submitted"
        successMessage="Thanks. Admins will review this pickup misconduct report."
        onSubmitted={() => {
          if (!selectedReportOrder) return;
          setReportedOrderIds((prev) => ({
            ...prev,
            [selectedReportOrder.id]: true,
          }));
          setSelectedReportOrder(null);
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (
  theme: ReturnType<typeof useTheme>["theme"],
  isCompact: boolean,
) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: {
      padding: DesignTokens.spacing.base,
      paddingBottom: DesignTokens.spacing.xl + DesignTokens.spacing.xs,
    },
    syncStatusRow: {
      paddingHorizontal: DesignTokens.spacing.base,
      paddingTop: DesignTokens.spacing.xs,
    },
    filtersWrap: {
      marginBottom: DesignTokens.spacing.base,
      gap: DesignTokens.spacing.sm,
    },
    filtersRow: {
      flexDirection: "row",
      alignItems: "stretch",
    },
    filterChipSpacing: {
      marginRight: DesignTokens.spacing.sm,
    },
    offlineSyncBanner: {
      borderWidth: 1,
      borderRadius: DesignTokens.radius.md,
      paddingVertical: DesignTokens.spacing.sm,
      paddingHorizontal: DesignTokens.spacing.sm + 2,
      marginBottom: DesignTokens.spacing.sm,
      flexDirection: "row",
      alignItems: "center",
      gap: DesignTokens.spacing.xs + 2,
      backgroundColor: theme.isDark
        ? "rgba(255,255,255,0.04)"
        : "rgba(0,0,0,0.02)",
    },
    offlineSyncBannerText: {
      fontSize: 12,
      fontWeight: "600",
    },
    filterChip: {
      flex: 1,
      minHeight: isCompact ? 42 : 44,
      borderWidth: 1,
      borderRadius: DesignTokens.radius.full,
      paddingHorizontal: DesignTokens.spacing.sm + 4,
      paddingVertical: DesignTokens.spacing.sm - 1,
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
    livePresenceBanner: {
      borderWidth: 1,
      borderRadius: DesignTokens.radius.md,
      paddingVertical: DesignTokens.spacing.xs + 2,
      paddingHorizontal: DesignTokens.spacing.sm + 2,
      marginBottom: DesignTokens.spacing.sm,
      backgroundColor: theme.isDark
        ? "rgba(255,255,255,0.03)"
        : "rgba(0,0,0,0.015)",
    },
    livePresenceLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: DesignTokens.spacing.xs + 2,
    },
    livePresenceText: {
      fontSize: 12,
      fontWeight: "600",
    },
    inlineOrderAlertBanner: {
      borderWidth: 1,
      borderRadius: DesignTokens.radius.lg,
      paddingVertical: DesignTokens.spacing.sm + 2,
      paddingHorizontal: DesignTokens.spacing.md,
      marginBottom: DesignTokens.spacing.sm,
      backgroundColor: theme.isDark
        ? "rgba(76,175,80,0.13)"
        : "rgba(76,175,80,0.08)",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: DesignTokens.spacing.sm,
    },
    inlineOrderAlertLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: DesignTokens.spacing.xs + 2,
      flex: 1,
    },
    inlineOrderAlertText: {
      fontSize: 12.5,
      fontWeight: "700",
      flexShrink: 1,
    },
    inlineAlertAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
    },
    inlineOrderAlertActionText: {
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.2,
    },
    pulseDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      opacity: 0.85,
    },
    orderCard: {
      borderRadius: DesignTokens.radius.xl + 2,
      padding: isCompact ? 14 : 16,
      marginBottom: DesignTokens.spacing.sm + 2,
      borderWidth: 1,
      borderColor: "transparent",
      minHeight: isCompact ? 0 : undefined,
    },
    focusedOrderCard: {
      borderColor: theme.colors.primary,
      borderWidth: 2,
    },
    orderTopRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      marginBottom: DesignTokens.spacing.sm,
      gap: DesignTokens.spacing.sm,
    },
    orderId: {
      fontSize: 14,
      fontWeight: "800",
    },
    orderMeta: {
      fontSize: 12,
      marginBottom: 4,
    },
    orderCustomerName: {
      fontSize: 12.5,
      fontWeight: "700",
      marginTop: 0,
      marginBottom: 6,
    },
    customerDetailsRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: DesignTokens.spacing.xs + 2,
      marginBottom: DesignTokens.spacing.xs,
    },
    customerDetailPill: {
      borderWidth: 1,
      borderRadius: DesignTokens.radius.full,
      paddingHorizontal: DesignTokens.spacing.sm - 1,
      paddingVertical: 4,
    },
    customerDetailPillText: {
      fontSize: 10.5,
      fontWeight: "700",
    },
    statusPill: {
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    statusText: {
      fontSize: 10.5,
      fontWeight: "800",
      letterSpacing: 0.35,
    },
    customerNotes: {
      marginTop: 4,
      fontSize: 12.5,
      fontWeight: "500",
    },
    itemsWrap: {
      marginTop: DesignTokens.spacing.sm,
      marginBottom: DesignTokens.spacing.sm,
      gap: DesignTokens.spacing.xs + 1,
    },
    itemRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: DesignTokens.spacing.sm + 2,
    },
    itemText: {
      fontSize: 12.5,
      flex: 1,
    },
    ownerNotesInput: {
      marginTop: DesignTokens.spacing.xs + 2,
      borderWidth: 1,
      borderRadius: DesignTokens.radius.lg,
      paddingHorizontal: DesignTokens.spacing.sm + 6,
      paddingVertical: DesignTokens.spacing.sm,
      minHeight: isCompact ? 50 : 56,
      textAlignVertical: "top",
      fontSize: 12.5,
      backgroundColor: theme.isDark
        ? "rgba(255,255,255,0.05)"
        : "rgba(0,0,0,0.02)",
    },
    typingIndicatorRow: {
      marginTop: DesignTokens.spacing.xs + 2,
      marginBottom: DesignTokens.spacing.xs,
      flexDirection: "row",
      alignItems: "center",
      gap: DesignTokens.spacing.xs,
    },
    typingIndicatorText: {
      fontSize: 12,
      fontWeight: "600",
    },
    actionsRow: {
      flexDirection: "row",
      gap: DesignTokens.spacing.sm + 2,
      marginTop: DesignTokens.spacing.sm,
    },
    actionBtnPremium: {
      flex: 1,
      borderRadius: DesignTokens.radius.lg,
      borderWidth: 1,
      paddingVertical: DesignTokens.spacing.sm + 3,
      paddingHorizontal: DesignTokens.spacing.sm + 6,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: DesignTokens.spacing.xs + 2,
      ...theme.shadows.sm,
    },
    actionBtnPremiumWide: {
      flex: 1,
      borderRadius: DesignTokens.radius.lg,
      borderWidth: 1,
      paddingVertical: DesignTokens.spacing.sm + 3,
      paddingHorizontal: DesignTokens.spacing.sm + 6,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: DesignTokens.spacing.xs + 2,
      ...theme.shadows.sm,
    },
    actionBtnText: {
      color: theme.colors.textInverse,
      fontWeight: "800",
      fontSize: 11.5,
      letterSpacing: 0.2,
    },
    reportActionsWrap: {
      marginTop: DesignTokens.spacing.sm,
      borderWidth: 1,
      borderRadius: DesignTokens.radius.lg,
      borderColor: theme.colors.border,
      padding: DesignTokens.spacing.sm,
      gap: DesignTokens.spacing.xs + 2,
      backgroundColor: theme.isDark
        ? "rgba(255,255,255,0.03)"
        : "rgba(0,0,0,0.015)",
    },
    reportActionsLabel: {
      fontSize: 11.5,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.3,
    },
    reportActionsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: DesignTokens.spacing.xs + 2,
    },
    reportActionChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderWidth: 1,
      borderRadius: DesignTokens.radius.full,
      paddingHorizontal: DesignTokens.spacing.sm,
      paddingVertical: 7,
      minHeight: 34,
    },
    reportActionChipText: {
      fontSize: 11,
      fontWeight: "700",
    },
    reportPrimaryButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      borderWidth: 1,
      borderRadius: DesignTokens.radius.lg,
      paddingHorizontal: DesignTokens.spacing.md,
      paddingVertical: DesignTokens.spacing.sm + 2,
      minHeight: 42,
      flex: 1,
    },
    reportPrimaryButtonText: {
      fontSize: 11.5,
      fontWeight: "800",
      textAlign: "center",
    },
    reportActionsHint: {
      fontSize: 11,
      lineHeight: 16,
    },
  });
