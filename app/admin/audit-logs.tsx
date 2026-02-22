import EmptyStateView from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { AnimatedCard } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { DesignTokens } from "@/constants/designTokens";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { getAuditLogs } from "@/services/adminService";
import { type RealtimePayload } from "@/services/realtimeSync";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { FLATLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type AuditLogEntry = {
  id: string;
  admin_user_id: string;
  action_type: string;
  target_type: string;
  target_id: string;
  old_values: unknown;
  new_values: unknown;
  notes: string | null;
  created_at: string;
};

type GroupedLogs = {
  title: string;
  data: AuditLogEntry[];
};

export default function AuditLogsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [groupedLogs, setGroupedLogs] = useState<GroupedLogs[]>([]);

  const groupLogsByDate = useCallback((data: AuditLogEntry[]) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const groups: { [key: string]: AuditLogEntry[] } = {
      Today: [],
      Yesterday: [],
      "This Week": [],
      Older: [],
    };

    data.forEach((log) => {
      const logDate = new Date(log.created_at);
      const logDay = new Date(
        logDate.getFullYear(),
        logDate.getMonth(),
        logDate.getDate(),
      );

      if (logDay.getTime() === today.getTime()) {
        groups.Today.push(log);
      } else if (logDay.getTime() === yesterday.getTime()) {
        groups.Yesterday.push(log);
      } else if (logDay >= lastWeek) {
        groups["This Week"].push(log);
      } else {
        groups.Older.push(log);
      }
    });

    const grouped: GroupedLogs[] = Object.entries(groups)
      .filter(([_, entries]) => entries.length > 0)
      .map(([title, entries]) => ({ title, data: entries }));

    setGroupedLogs(grouped);
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const data = await getAuditLogs(100);
      setLogs(data);
    } catch (error) {
      logger.error("[AuditLogs] Error loading logs:", error);
      showAlert({
        title: "Error",
        message: "Failed to load audit logs",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [showAlert]);

  useEffect(() => {
    groupLogsByDate(logs);
  }, [groupLogsByDate, logs]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useFocusEffect(
    useCallback(() => {
      loadLogs();
    }, [loadLogs]),
  );

  const handleRealtimeLogEvent = useCallback((payload: RealtimePayload) => {
    const row = (payload.new ?? payload.old) as AuditLogEntry | null;
    if (!row?.id) return;

    setLogs((previous) => {
      if (payload.eventType === "DELETE") {
        return previous.filter((entry) => entry.id !== row.id);
      }

      if (payload.eventType === "UPDATE") {
        return previous.map((entry) => (entry.id === row.id ? { ...entry, ...row } : entry));
      }

      const withoutExisting = previous.filter((entry) => entry.id !== row.id);
      const next = [row, ...withoutExisting];
      return next.slice(0, 100);
    });
  }, []);

  useRealtimeRefresh({
    tables: ["admin_audit_logs"],
    subscriptions: [{ table: "admin_audit_logs" }],
    onRefresh: () => {},
    onEvent: handleRealtimeLogEvent,
    shouldRefresh: () => false,
  });

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadLogs();
  };

  const getActionIcon = (actionType: string) => {
    if (actionType.includes("approve")) return "checkmark-circle";
    if (actionType.includes("reject")) return "close-circle";
    if (actionType.includes("delete")) return "trash";
    if (actionType.includes("update") || actionType.includes("edit"))
      return "create";
    if (actionType.includes("create") || actionType.includes("add"))
      return "add-circle";
    return "document-text";
  };

  const getActionColor = (actionType: string) => {
    if (actionType.includes("approve")) return theme.colors.success;
    if (actionType.includes("reject")) return theme.colors.error;
    if (actionType.includes("delete")) return theme.colors.purple;
    if (actionType.includes("update") || actionType.includes("edit"))
      return theme.colors.info;
    if (actionType.includes("create") || actionType.includes("add"))
      return theme.colors.teal;
    return theme.colors.textSecondary;
  };

  const formatActionType = (actionType: string) => {
    return actionType
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const formatTargetType = (targetType: string) => {
    return targetType
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  const renderLogItem = ({ item }: { item: AuditLogEntry }) => {
    const actionColor = getActionColor(item.action_type);
    const actionIcon = getActionIcon(item.action_type);
    const hasNotes = typeof item.notes === "string" && item.notes.trim().length > 0;
    const hasOldValues = item.old_values !== null && item.old_values !== undefined;
    const hasNewValues = item.new_values !== null && item.new_values !== undefined;
    const hasChangeValues = hasOldValues || hasNewValues;

    return (
      <View
        style={[
          styles.logCard,
          { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
        ]}
      >
        <View style={styles.logHeader}>
          <View
            style={[
              styles.actionIconContainer,
              { backgroundColor: actionColor + "20" },
            ]}
          >
            <Ionicons
              name={actionIcon as keyof typeof Ionicons.glyphMap}
              size={20}
              color={actionColor}
            />
          </View>
          <View style={styles.logHeaderText}>
            <Text style={[styles.actionText, { color: theme.colors.text }]}>
              {formatActionType(item.action_type)}
            </Text>
            <Text
              style={[styles.timeText, { color: theme.colors.textSecondary }]}
            >
              {new Date(item.created_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              })}
            </Text>
          </View>
        </View>

        <View style={styles.logDetails}>
          <View style={styles.detailRow}>
            <Ionicons
              name="bookmark-outline"
              size={14}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.detailText, { color: theme.colors.textSecondary }]}
            >
              Target: {formatTargetType(item.target_type)}
            </Text>
          </View>

          {hasNotes ? (
            <View style={styles.detailRow}>
              <Ionicons
                name="information-circle-outline"
                size={14}
                color={theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.detailText,
                  { color: theme.colors.textSecondary },
                ]}
                >
                  {item.notes}
                </Text>
              </View>
          ) : null}

          {hasChangeValues ? (
            <View
              style={[
                styles.changesBox,
                { backgroundColor: theme.colors.background },
              ]}
            >
              {hasOldValues ? (
                <Text
                  style={[
                    styles.changeText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Old:{" "}
                  {String(JSON.stringify(item.old_values) || "").substring(
                    0,
                    50,
                  )}
                  ...
                </Text>
              ) : null}
              {hasNewValues ? (
                <Text
                  style={[
                    styles.changeText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  New:{" "}
                  {String(JSON.stringify(item.new_values) || "").substring(
                    0,
                    50,
                  )}
                  ...
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const renderSectionHeader = ({ section }: { section: GroupedLogs }) => (
    <View
      style={[
        styles.sectionHeader,
        { backgroundColor: theme.colors.background },
      ]}
    >
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
        {section.title}
      </Text>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
        edges={["top"]}
      >
        <PageHeader
          title="Audit Logs"
          subtitle="Admin Activity Timeline"
          align="center"
          onBackPress={() => router.back()}
          containerStyle={{
            ...theme.shadows.sm,
            paddingHorizontal: DesignTokens.spacing.base,
            paddingVertical: DesignTokens.spacing.md,
          }}
        />
        <AdminListSkeleton />
        {AlertComponent}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      <PageHeader
        title="Audit Logs"
        subtitle="Admin Activity Timeline"
        align="center"
        onBackPress={() => router.back()}
        containerStyle={{
          ...theme.shadows.sm,
          paddingHorizontal: DesignTokens.spacing.base,
          paddingVertical: DesignTokens.spacing.md,
        }}
      />

      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.primary }]}>
            {logs.length}
          </Text>
          <Text
            style={[styles.statLabel, { color: theme.colors.textSecondary }]}
          >
            Total Actions
          </Text>
        </View>
      </View>

      {logs.length === 0 ? (
        <EmptyStateView
          variant="empty"
          icon="document-text-outline"
          title="No audit logs"
          description="Admin actions will appear here when performed."
          compact
        />
      ) : (
        <FlatList
          data={groupedLogs}
          renderItem={({ item: section }) => (
            <View>
              {renderSectionHeader({ section })}
              {section.data.map((log, index) => (
                <AnimatedCard
                  key={log.id}
                  delayIndex={index % 5}
                  style={styles.logItemContainer}
                >
                  {renderLogItem({ item: log })}
                </AnimatedCard>
              ))}
            </View>
          )}
          keyExtractor={(item) => item.title}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.primary}
            />
          }
          {...FLATLIST_CONFIG}
        />
      )}

      {AlertComponent}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.md,
  },
  backButton: {
    width: DesignTokens.spacing["2xl"] + DesignTokens.spacing.xs,
    height: DesignTokens.spacing["2xl"] + DesignTokens.spacing.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  statsBar: {
    flexDirection: "row",
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.md,
    justifyContent: "center",
  },
  statItem: { alignItems: "center", paddingHorizontal: DesignTokens.spacing.lg },
  statValue: { fontSize: DesignTokens.typography.fontSize["2xl"], fontWeight: "bold" },
  statLabel: {
    fontSize: DesignTokens.typography.fontSize.xs,
    marginTop: DesignTokens.spacing.xs,
  },
  listContent: { padding: DesignTokens.spacing.base },
  sectionHeader: {
    paddingVertical: DesignTokens.spacing.sm,
    paddingHorizontal: DesignTokens.spacing.xs,
    marginBottom: DesignTokens.spacing.sm,
  },
  sectionTitle: { fontSize: DesignTokens.typography.fontSize.base, fontWeight: "bold" },
  logItemContainer: { marginBottom: DesignTokens.spacing.sm },
  logCard: {
    borderRadius: DesignTokens.radius.md,
    padding: DesignTokens.spacing.base,
  },
  logHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: DesignTokens.spacing.md,
  },
  actionIconContainer: {
    width: DesignTokens.spacing["2xl"] + DesignTokens.spacing.xs,
    height: DesignTokens.spacing["2xl"] + DesignTokens.spacing.xs,
    borderRadius: DesignTokens.radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  logHeaderText: {
    flex: 1,
    marginLeft: DesignTokens.spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  actionText: { fontSize: DesignTokens.typography.fontSize.base, fontWeight: "600" },
  timeText: { fontSize: DesignTokens.typography.fontSize.sm },
  logDetails: { gap: DesignTokens.spacing.sm },
  detailRow: { flexDirection: "row", alignItems: "flex-start", gap: DesignTokens.spacing.sm },
  detailText: { fontSize: DesignTokens.typography.fontSize.sm, flex: 1 },
  changesBox: {
    padding: DesignTokens.spacing.md,
    borderRadius: DesignTokens.radius.sm,
    marginTop: DesignTokens.spacing.xs,
  },
  changeText: {
    fontSize: DesignTokens.typography.fontSize.xs,
    marginBottom: DesignTokens.spacing.xs,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: DesignTokens.spacing["2xl"],
  },
  emptyTitle: {
    marginTop: DesignTokens.spacing.base,
    marginBottom: DesignTokens.spacing.sm,
  },
  emptyText: {
    fontSize: DesignTokens.typography.fontSize.base,
    textAlign: "center",
  },
});

