import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { getAuditLogs } from "@/services/adminService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { FLATLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
  old_values: any;
  new_values: any;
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

  const loadLogs = useCallback(async () => {
    try {
      const data = await getAuditLogs(100);
      setLogs(data);
      groupLogsByDate(data);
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
    loadLogs();
  }, [loadLogs]);

  useFocusEffect(
    useCallback(() => {
      loadLogs();
    }, [loadLogs]),
  );

  useRealtimeRefresh({
    tables: ["admin_audit_logs"],
    onRefresh: () => {
      logger.log("[AuditLogs] Real-time event detected, reloading logs...");
      loadLogs();
    },
  });

  const groupLogsByDate = (data: AuditLogEntry[]) => {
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
      .filter(([_, data]) => data.length > 0)
      .map(([title, data]) => ({ title, data }));

    setGroupedLogs(grouped);
  };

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
            <Ionicons name={actionIcon as any} size={20} color={actionColor} />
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

          {item.notes && (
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
          )}

          {(item.old_values || item.new_values) && (
            <View
              style={[
                styles.changesBox,
                { backgroundColor: theme.colors.background },
              ]}
            >
              {item.old_values && (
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
              )}
              {item.new_values && (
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
              )}
            </View>
          )}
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
        <View
          style={[
            styles.header,
            { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
          ]}
        >
          <SimplePressable
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
          </SimplePressable>
          <ThemedText variant="title" weight="bold">
            Audit Logs
          </ThemedText>
          <View style={styles.backButton} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
        {AlertComponent}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={["top"]}
    >
      <View
        style={[
          styles.header,
          { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
        ]}
      >
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </SimplePressable>
        <ThemedText variant="title" weight="bold">
          Audit Logs
        </ThemedText>
        <View style={styles.backButton} />
      </View>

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
        <View style={styles.emptyContainer}>
          <Ionicons
            name="document-text-outline"
            size={80}
            color={theme.colors.textSecondary}
          />
          <ThemedText
            variant="title"
            weight="semiBold"
            style={styles.emptyTitle}
          >
            No Audit Logs
          </ThemedText>
          <Text
            style={[styles.emptyText, { color: theme.colors.textSecondary }]}
          >
            Admin actions will appear here when performed
          </Text>
        </View>
      ) : (
        <FlatList
          data={groupedLogs}
          renderItem={({ item: section }) => (
            <View>
              {renderSectionHeader({ section })}
              {section.data.map((log) => (
                <View key={log.id} style={styles.logItemContainer}>
                  {renderLogItem({ item: log })}
                </View>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  statsBar: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: "center",
  },
  statItem: { alignItems: "center", paddingHorizontal: 20 },
  statValue: { fontSize: 24, fontWeight: "bold" },
  statLabel: { fontSize: 12, marginTop: 4 },
  listContent: { padding: 16 },
  sectionHeader: { paddingVertical: 8, paddingHorizontal: 4, marginBottom: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "bold" },
  logItemContainer: { marginBottom: 8 },
  logCard: { borderRadius: 12, padding: 16 },
  logHeader: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  actionIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  logHeaderText: {
    flex: 1,
    marginLeft: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  actionText: { fontSize: 16, fontWeight: "600" },
  timeText: { fontSize: 13 },
  logDetails: { gap: 8 },
  detailRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  detailText: { fontSize: 14, flex: 1 },
  changesBox: { padding: 12, borderRadius: 8, marginTop: 4 },
  changeText: { fontSize: 12, marginBottom: 4 },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  emptyTitle: { marginTop: 16, marginBottom: 8 },
  emptyText: { fontSize: 16, textAlign: "center" },
});

