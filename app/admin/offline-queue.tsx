import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { queryClient } from "@/lib/queryClient";
import {
  FEATURE_CONFLICT_RULES,
  OWNER_PICKUP_CONFLICT_POLICY,
} from "@/services/conflictPolicies";
import { syncQueue, type SyncQueueItem } from "@/services/offlineCache";
import { checkIsAdmin } from "@/services/adminService";
import {
  clearPendingOwnerPickupUpdates,
  getPendingOwnerPickupUpdates,
  type PendingOwnerPickupUpdateSnapshot,
} from "@/services/ownerPickupService";
import {
  subscribeSyncStatus,
  triggerManualSync,
  type SyncStatusSnapshot,
} from "@/services/networkSyncManager";
import { getNormalizedEntityCacheStats } from "@/services/entityCache";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

const initialSyncStatus: SyncStatusSnapshot = {
  isSyncing: false,
  pendingCount: 0,
  conflictCount: 0,
  operationsByType: {},
};

export default function OfflineQueueInspectorScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [syncStatus, setSyncStatus] =
    useState<SyncStatusSnapshot>(initialSyncStatus);
  const [queueItems, setQueueItems] = useState<SyncQueueItem[]>([]);
  const [ownerOutboxItems, setOwnerOutboxItems] = useState<
    PendingOwnerPickupUpdateSnapshot[]
  >([]);
  const [entityStats, setEntityStats] = useState(() =>
    getNormalizedEntityCacheStats(),
  );

  const realtimeSubscriptions = useMemo(
    () => [
      { table: "pickup_orders", channelName: "pickup_orders_changes" },
      {
        table: "sales_transactions",
        channelName: "sales_transactions_changes",
      },
      {
        table: "user_notifications",
        channelName: "user_notifications_changes",
      },
    ],
    [],
  );

  const refreshQueueSnapshot = useCallback(async () => {
    const [queue, ownerOutbox] = await Promise.all([
      syncQueue.getQueue(),
      getPendingOwnerPickupUpdates(),
    ]);

    setQueueItems(queue);
    setOwnerOutboxItems(ownerOutbox);
    setEntityStats(getNormalizedEntityCacheStats());
  }, []);

  const loadSnapshot = useCallback(async () => {
    if (!user?.id) return;

    try {
      const [adminStatus] = await Promise.all([checkIsAdmin(user.id)]);

      if (!adminStatus) {
        setIsAdmin(false);
        showAlert({
          title: "Access Denied",
          message: "You do not have admin privileges.",
          buttons: [{ text: "OK", onPress: () => router.back() }],
        });
        return;
      }

      setIsAdmin(true);
      await refreshQueueSnapshot();
    } catch (error) {
      logger.error("[OfflineQueueInspector] Failed loading snapshot:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [refreshQueueSnapshot, router, showAlert, user?.id]);

  useFocusEffect(
    useCallback(() => {
      void loadSnapshot();
      const unsubscribe = subscribeSyncStatus((status) => {
        setSyncStatus(status);
        void refreshQueueSnapshot();
      });
      return () => {
        unsubscribe();
      };
    }, [loadSnapshot, refreshQueueSnapshot]),
  );

  useRealtimeRefresh({
    tables: [],
    subscriptions: realtimeSubscriptions,
    onRefresh: refreshQueueSnapshot,
    enabled: isAdmin,
    debounceMs: 350,
  });

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadSnapshot();
  }, [loadSnapshot]);

  const handleSyncNow = useCallback(async () => {
    setSyncStatus((prev) => ({ ...prev, isSyncing: true }));
    await triggerManualSync();
    await queryClient.invalidateQueries();
    await loadSnapshot();
  }, [loadSnapshot]);

  const handleClearQueues = useCallback(() => {
    showAlert({
      title: "Clear Offline Queues?",
      message:
        "This clears both the generic mutation queue and owner pickup outbox. This cannot be undone.",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            await Promise.all([
              syncQueue.clearQueue(),
              clearPendingOwnerPickupUpdates(),
            ]);
            await loadSnapshot();
          },
        },
      ],
    });
  }, [loadSnapshot, showAlert]);

  if (isLoading) {
    return (
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        {AlertComponent}
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      </ScreenLayout>
    );
  }

  if (!isAdmin) {
    return <>{AlertComponent}</>;
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      {AlertComponent}
      <PageHeader
        title="Offline Queue Inspector"
        subtitle="Outbox health, conflict policy, and retry controls"
        align="center"
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
      >
        <View style={styles.summaryRow}>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text
              style={[
                styles.summaryLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              Pending Ops
            </Text>
            <Text style={[styles.summaryValue, { color: theme.colors.text }]}>
              {syncStatus.pendingCount}
            </Text>
          </View>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text
              style={[
                styles.summaryLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              Conflicts
            </Text>
            <Text style={[styles.summaryValue, { color: theme.colors.text }]}>
              {syncStatus.conflictCount}
            </Text>
          </View>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text
              style={[
                styles.summaryLabel,
                { color: theme.colors.textSecondary },
              ]}
            >
              Sync
            </Text>
            <Text
              style={[
                styles.summaryValue,
                {
                  color: syncStatus.isSyncing
                    ? theme.colors.warning
                    : theme.colors.success,
                },
              ]}
            >
              {syncStatus.isSyncing ? "Running" : "Idle"}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <SimplePressable
            style={[
              styles.actionButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleSyncNow}
          >
            <Ionicons name="sync" size={16} color={theme.colors.textInverse} />
            <ThemedText
              style={[styles.actionText, { color: theme.colors.textInverse }]}
            >
              Sync Now
            </ThemedText>
          </SimplePressable>
          <SimplePressable
            style={[
              styles.actionButton,
              { backgroundColor: theme.colors.error },
            ]}
            onPress={handleClearQueues}
          >
            <Ionicons
              name="trash-outline"
              size={16}
              color={theme.colors.textInverse}
            />
            <ThemedText
              style={[styles.actionText, { color: theme.colors.textInverse }]}
            >
              Clear Queue
            </ThemedText>
          </SimplePressable>
        </View>

        <View
          style={[styles.section, { backgroundColor: theme.colors.surface }]}
        >
          <ThemedText variant="h3">Conflict Rules</ThemedText>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Favorites
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {FEATURE_CONFLICT_RULES.favorites}
            </Text>
          </View>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Reviews
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {FEATURE_CONFLICT_RULES.reviews}
            </Text>
          </View>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Menu
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {FEATURE_CONFLICT_RULES.menu}
            </Text>
          </View>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Sales
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {FEATURE_CONFLICT_RULES.sales}
            </Text>
          </View>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Order Status
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {FEATURE_CONFLICT_RULES.orderStatus}
            </Text>
          </View>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Order Notes
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {FEATURE_CONFLICT_RULES.orderNotes}
            </Text>
          </View>
          <View style={styles.ruleRow}>
            <Text
              style={[styles.ruleKey, { color: theme.colors.textSecondary }]}
            >
              Owner Outbox
            </Text>
            <Text style={[styles.ruleValue, { color: theme.colors.text }]}>
              {OWNER_PICKUP_CONFLICT_POLICY}
            </Text>
          </View>
        </View>

        <View
          style={[styles.section, { backgroundColor: theme.colors.surface }]}
        >
          <ThemedText variant="h3">
            Mutation Queue ({queueItems.length})
          </ThemedText>
          {queueItems.length === 0 ? (
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              No queued generic mutations.
            </Text>
          ) : (
            queueItems.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.itemRow,
                  { borderBottomColor: theme.colors.border },
                ]}
              >
                <Text style={[styles.itemTitle, { color: theme.colors.text }]}>
                  {item.operation}
                </Text>
                <Text
                  style={[
                    styles.itemMeta,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {item.status} • tries {item.retryCount}/{item.maxRetries}
                </Text>
                {item.error ? (
                  <Text
                    style={[styles.itemError, { color: theme.colors.error }]}
                  >
                    {item.error}
                  </Text>
                ) : null}
              </View>
            ))
          )}
        </View>

        <View
          style={[styles.section, { backgroundColor: theme.colors.surface }]}
        >
          <ThemedText variant="h3">
            Owner Pickup Outbox ({ownerOutboxItems.length})
          </ThemedText>
          {ownerOutboxItems.length === 0 ? (
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              No queued owner pickup updates.
            </Text>
          ) : (
            ownerOutboxItems.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.itemRow,
                  { borderBottomColor: theme.colors.border },
                ]}
              >
                <Text style={[styles.itemTitle, { color: theme.colors.text }]}>
                  {item.orderId.slice(0, 8)} • {item.status ?? "note-only"}
                </Text>
                <Text
                  style={[
                    styles.itemMeta,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  attempts {item.attempts} • next{" "}
                  {new Date(item.nextAttemptAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </Text>
                {item.lastError ? (
                  <Text
                    style={[styles.itemError, { color: theme.colors.error }]}
                  >
                    {item.lastError}
                  </Text>
                ) : null}
              </View>
            ))
          )}
        </View>

        <View
          style={[styles.section, { backgroundColor: theme.colors.surface }]}
        >
          <ThemedText variant="h3">Normalized Cache</ThemedText>
          <Text
            style={[styles.cacheStats, { color: theme.colors.textSecondary }]}
          >
            stores {entityStats.stores} • menus {entityStats.menus} • favorites
            buckets {entityStats.favoritesBuckets} • my orders buckets{" "}
            {entityStats.myOrderBuckets} • owner order buckets{" "}
            {entityStats.ownerOrderBuckets}
          </Text>
        </View>
      </ScrollView>
    </ScreenLayout>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>["theme"]) {
  return StyleSheet.create({
    container: {
      flex: 1,
    },
    loadingState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingTop: DesignTokens.spacing.base,
      paddingHorizontal: DesignTokens.spacing.base,
      paddingBottom: DesignTokens.spacing["3xl"],
      gap: DesignTokens.spacing.md,
    },
    summaryRow: {
      flexDirection: "row",
      gap: DesignTokens.spacing.sm,
    },
    summaryCard: {
      flex: 1,
      borderRadius: DesignTokens.radius.md,
      padding: DesignTokens.spacing.md,
      ...theme.shadows.sm,
    },
    summaryLabel: {
      fontSize: 12,
      fontWeight: "600",
      marginBottom: 4,
    },
    summaryValue: {
      fontSize: 18,
      fontWeight: "800",
    },
    actionsRow: {
      flexDirection: "row",
      gap: DesignTokens.spacing.sm,
    },
    actionButton: {
      flex: 1,
      borderRadius: DesignTokens.radius.sm,
      paddingVertical: DesignTokens.spacing.sm,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 8,
    },
    actionText: {
      fontSize: 13,
      fontWeight: "700",
    },
    section: {
      borderRadius: DesignTokens.radius.md,
      padding: DesignTokens.spacing.md,
      gap: DesignTokens.spacing.sm,
      ...theme.shadows.sm,
    },
    ruleRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    ruleKey: {
      fontSize: 13,
      fontWeight: "600",
    },
    ruleValue: {
      fontSize: 13,
      fontWeight: "700",
      textTransform: "capitalize",
    },
    emptyText: {
      fontSize: 13,
      lineHeight: 18,
    },
    itemRow: {
      borderBottomWidth: 1,
      paddingBottom: DesignTokens.spacing.sm,
      marginBottom: DesignTokens.spacing.sm,
    },
    itemTitle: {
      fontSize: 13,
      fontWeight: "700",
    },
    itemMeta: {
      marginTop: 2,
      fontSize: 12,
      fontWeight: "500",
    },
    itemError: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: "600",
    },
    cacheStats: {
      fontSize: 13,
      lineHeight: 19,
    },
  });
}
