/**
 * Support Messages Screen (Admin)
 * View and manage user support requests
 */

import { EmptyState } from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { AnimatedCard } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { checkIsAdmin } from "@/services/adminService";
import {
  getAllSupportMessages,
  SupportMessage,
  updateSupportMessageStatus,
} from "@/services/supportService";
import { useRealtimeTableVersion } from "@/stores/realtimeStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type FilterType = "all" | "pending" | "in_progress" | "resolved" | "closed";
type ThemePalette = {
  colors: Record<string, string>;
};
type MessageTypeIcon = keyof typeof Ionicons.glyphMap;

const getStatusColors = (
  theme: ThemePalette,
): Record<SupportMessage["status"], string> => ({
  pending: theme.colors.warning,
  in_progress: theme.colors.info,
  resolved: theme.colors.success,
  closed: theme.colors.textTertiary,
});

const getTypeColors = (
  theme: ThemePalette,
): Record<SupportMessage["message_type"], string> => ({
  bug: theme.colors.error,
  feedback: theme.colors.accent,
  question: theme.colors.info,
});

const STATUS_LABELS: Record<SupportMessage["status"], string> = {
  pending: "Pending",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
};

const TYPE_ICONS: Record<string, string> = {
  bug: "bug",
  feedback: "chatbubble-ellipses",
  question: "help-circle",
};

export default function SupportMessagesScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const statusColors = getStatusColors(theme);
  const typeColors = getTypeColors(theme);

  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [totalMessages, setTotalMessages] = useState(0);
  const [filter, setFilter] = useState<FilterType>("all");
  const [selectedMessage, setSelectedMessage] = useState<SupportMessage | null>(
    null,
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [adminNotes, setAdminNotes] = useState("");

  const supportMessagesRealtimeVersion =
    useRealtimeTableVersion("support_messages");

  const loadMessages = useCallback(async () => {
    try {
      const statusFilter = filter === "all" ? undefined : filter;
      const result = await getAllSupportMessages({
        status: statusFilter as SupportMessage["status"] | undefined,
        pageSize: 50,
      });
      setMessages(result.data);
      setTotalMessages(result.total);
    } catch (error) {
      logger.error("[SupportMessages] Error loading messages:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filter]);

  const checkAdminAccess = useCallback(async () => {
    if (!user) {
      showAlert({
        title: "Access Denied",
        message: "Please log in to access this page",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      return;
    }

    const adminStatus = await checkIsAdmin(user.id);
    if (!adminStatus) {
      showAlert({
        title: "Access Denied",
        message: "You don't have permission to access this page",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      return;
    }

    setIsAdmin(true);
    loadMessages();
  }, [user, showAlert, router, loadMessages]);

  useEffect(() => {
    checkAdminAccess();
  }, [checkAdminAccess]);

  useFocusEffect(
    useCallback(() => {
      checkAdminAccess();
    }, [checkAdminAccess]),
  );

  useEffect(() => {
    if (isAdmin) {
      loadMessages();
    }
  }, [filter, isAdmin, loadMessages]);

  // Reload list when support messages table changes.
  useEffect(() => {
    if (supportMessagesRealtimeVersion === 0) return;
    logger.log("[SupportMessages] Real-time event detected, reloading list...");
    loadMessages();
  }, [supportMessagesRealtimeVersion, loadMessages]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadMessages();
  };

  const handleUpdateStatus = async (newStatus: SupportMessage["status"]) => {
    if (!selectedMessage) return;

    setIsProcessing(true);
    try {
      const result = await updateSupportMessageStatus(
        selectedMessage.id,
        newStatus,
        adminNotes.trim() || undefined,
      );

      if (result.success) {
        showAlert({
          title: "Success",
          message: `Status updated to ${STATUS_LABELS[newStatus]}`,
          buttons: [{ text: "OK" }],
        });
        setSelectedMessage(null);
        setAdminNotes("");
        loadMessages();
      } else {
        showAlert({
          title: "Error",
          message: result.error || "Failed to update status",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (_error) {
      showAlert({
        title: "Error",
        message: "An unexpected error occurred",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (isLoading) {
    return (
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        <AdminListSkeleton />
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
        title="Support Messages"
        subtitle={`${totalMessages} total messages`}
        align="center"
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      {/* Filter Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterContainer}
        contentContainerStyle={styles.filterContent}
      >
        {(
          [
            "all",
            "pending",
            "in_progress",
            "resolved",
            "closed",
          ] as FilterType[]
        ).map((filterOption) => (
          <SimplePressable
            key={filterOption}
            style={[
              styles.filterTab,
              {
                backgroundColor:
                  filter === filterOption
                    ? theme.colors.primary
                    : theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => setFilter(filterOption)}
          >
            <ThemedText
              variant="small"
              weight="semiBold"
              style={[
                styles.filterText,
                {
                  color:
                    filter === filterOption
                      ? theme.colors.textInverse
                      : theme.colors.text,
                },
              ]}
            >
              {filterOption === "all"
                ? "All"
                : filterOption === "in_progress"
                  ? "In Progress"
                  : filterOption.charAt(0).toUpperCase() +
                    filterOption.slice(1)}
            </ThemedText>
          </SimplePressable>
        ))}
      </ScrollView>

      {/* Messages List */}
      <ScrollView
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.colors.primary}
          />
        }
      >
        {messages.length === 0 ? (
          <EmptyState
            variant="empty"
            icon="mail-open-outline"
            title="No messages found"
            description="Support requests matching this filter will appear here."
            compact
          />
        ) : (
          messages.map((message, index) => (
            <AnimatedCard key={message.id} delayIndex={index % 8}>
              <SimplePressable
                style={[
                  styles.messageCard,
                  { backgroundColor: theme.colors.surface },
                ]}
                onPress={() => {
                  setSelectedMessage(message);
                  setAdminNotes(message.admin_notes || "");
                }}
              >
                <View style={styles.messageHeader}>
                  <View style={styles.messageType}>
                    <View
                      style={[
                        styles.typeIcon,
                        {
                          backgroundColor: `${typeColors[message.message_type]}20`,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          TYPE_ICONS[message.message_type] as MessageTypeIcon
                        }
                        size={16}
                        color={typeColors[message.message_type]}
                      />
                    </View>
                    <ThemedText
                      variant="small"
                      weight="semiBold"
                      style={[
                        styles.typeLabel,
                        { color: typeColors[message.message_type] },
                      ]}
                    >
                      {message.message_type.charAt(0).toUpperCase() +
                        message.message_type.slice(1)}
                    </ThemedText>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: `${statusColors[message.status]}20` },
                    ]}
                  >
                    <ThemedText
                      variant="small"
                      weight="semiBold"
                      style={[
                        styles.statusText,
                        { color: statusColors[message.status] },
                      ]}
                    >
                      {STATUS_LABELS[message.status]}
                    </ThemedText>
                  </View>
                </View>

                {message.subject ? (
                  <ThemedText
                    variant="body"
                    weight="semiBold"
                    style={{ marginBottom: 4 }}
                  >
                    {message.subject}
                  </ThemedText>
                ) : null}

                <ThemedText variant="small" color="secondary" numberOfLines={2}>
                  {message.message}
                </ThemedText>

                <View style={styles.messageFooter}>
                  <ThemedText variant="small" color="secondary">
                    {message.user_email}
                  </ThemedText>
                  <ThemedText variant="small" color="secondary">
                    {formatDate(message.created_at)}
                  </ThemedText>
                </View>
              </SimplePressable>
            </AnimatedCard>
          ))
        )}
      </ScrollView>

      {/* Message Detail Modal */}
      <Modal
        visible={!!selectedMessage}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedMessage(null)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <SafeAreaView
            style={[
              styles.modalContainer,
              { backgroundColor: theme.colors.background },
            ]}
          >
            {/* Modal Header */}
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.colors.border },
              ]}
            >
              <SimplePressable onPress={() => setSelectedMessage(null)}>
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </SimplePressable>
              <ThemedText variant="h4" weight="bold">
                Message Details
              </ThemedText>
              <View style={{ width: 24 }} />
            </View>

            {selectedMessage ? (
              <ScrollView style={styles.modalContent}>
                {/* Type & Status */}
                <View style={styles.detailRow}>
                  <View style={styles.messageType}>
                    <View
                      style={[
                        styles.typeIcon,
                        {
                          backgroundColor: `${typeColors[selectedMessage.message_type]}20`,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          TYPE_ICONS[
                            selectedMessage.message_type
                          ] as MessageTypeIcon
                        }
                        size={20}
                        color={typeColors[selectedMessage.message_type]}
                      />
                    </View>
                    <ThemedText
                      variant="body"
                      weight="semiBold"
                      style={[
                        styles.typeLabel,
                        {
                          color: typeColors[selectedMessage.message_type],
                          fontSize: 16,
                        },
                      ]}
                    >
                      {selectedMessage.message_type.charAt(0).toUpperCase() +
                        selectedMessage.message_type.slice(1)}
                    </ThemedText>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: `${statusColors[selectedMessage.status]}20`,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="small"
                      weight="semiBold"
                      style={[
                        styles.statusText,
                        { color: statusColors[selectedMessage.status] },
                      ]}
                    >
                      {STATUS_LABELS[selectedMessage.status]}
                    </ThemedText>
                  </View>
                </View>

                {/* User Info */}
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    color="secondary"
                    style={styles.detailLabel}
                  >
                    From
                  </ThemedText>
                  <ThemedText variant="body" weight="medium">
                    {selectedMessage.user_email}
                  </ThemedText>
                  <ThemedText
                    variant="caption"
                    color="secondary"
                    style={[styles.detailLabel, { marginTop: 12 }]}
                  >
                    Submitted
                  </ThemedText>
                  <ThemedText variant="body">
                    {formatDate(selectedMessage.created_at)}
                  </ThemedText>
                  {selectedMessage.app_version ? (
                    <>
                      <ThemedText
                        variant="caption"
                        color="secondary"
                        style={[styles.detailLabel, { marginTop: 12 }]}
                      >
                        App Version
                      </ThemedText>
                      <ThemedText variant="body">
                        {selectedMessage.app_version}
                      </ThemedText>
                    </>
                  ) : null}
                </View>

                {/* Subject */}
                {selectedMessage.subject ? (
                  <View
                    style={[
                      styles.detailCard,
                      { backgroundColor: theme.colors.surface },
                    ]}
                  >
                    <ThemedText
                      variant="caption"
                      color="secondary"
                      style={styles.detailLabel}
                    >
                      Subject
                    </ThemedText>
                    <ThemedText variant="body" weight="semiBold">
                      {selectedMessage.subject}
                    </ThemedText>
                  </View>
                ) : null}

                {/* Message */}
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    color="secondary"
                    style={styles.detailLabel}
                  >
                    Message
                  </ThemedText>
                  <ThemedText variant="body">
                    {selectedMessage.message}
                  </ThemedText>
                </View>

                {/* Admin Notes */}
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    color="secondary"
                    style={styles.detailLabel}
                  >
                    Admin Notes
                  </ThemedText>
                  <TextInput
                    style={[
                      styles.notesInput,
                      {
                        backgroundColor: theme.colors.background,
                        color: theme.colors.text,
                        borderColor: theme.colors.border,
                      },
                    ]}
                    placeholder="Add notes about this message..."
                    placeholderTextColor={theme.colors.textSecondary}
                    value={adminNotes}
                    onChangeText={setAdminNotes}
                    multiline
                    numberOfLines={3}
                  />
                </View>

                {/* Status Actions */}
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    color="secondary"
                    style={styles.detailLabel}
                  >
                    Update Status
                  </ThemedText>
                  <View style={styles.statusActions}>
                    {(
                      ["pending", "in_progress", "resolved", "closed"] as const
                    ).map((status) => (
                      <SimplePressable
                        key={status}
                        style={[
                          styles.statusButton,
                          {
                            backgroundColor:
                              selectedMessage.status === status
                                ? statusColors[status]
                                : `${statusColors[status]}20`,
                            borderColor: statusColors[status],
                          },
                        ]}
                        onPress={() => handleUpdateStatus(status)}
                        disabled={
                          isProcessing || selectedMessage.status === status
                        }
                      >
                        {isProcessing ? (
                          <ActivityIndicator
                            size="small"
                            color={statusColors[status]}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.statusButtonText,
                              {
                                color:
                                  selectedMessage.status === status
                                    ? "white"
                                    : statusColors[status],
                              },
                            ]}
                          >
                            {STATUS_LABELS[status]}
                          </Text>
                        )}
                      </SimplePressable>
                    ))}
                  </View>
                </View>
              </ScrollView>
            ) : null}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: { padding: 4 },
  headerContent: { flex: 1, alignItems: "center" },
  filterContainer: {
    maxHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: "transparent",
  },
  filterContent: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.sm,
    gap: DesignTokens.spacing.sm,
    flexDirection: "row",
  },
  filterTab: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.sm,
    borderRadius: DesignTokens.radius.full,
    borderWidth: 1,
  },
  filterText: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "600",
  },
  messagesList: { flex: 1 },
  messagesContent: {
    padding: DesignTokens.spacing.base,
    gap: DesignTokens.spacing.md,
  },
  emptyState: { alignItems: "center", paddingVertical: 60 },
  messageCard: {
    padding: DesignTokens.spacing.base,
    borderRadius: DesignTokens.radius.md,
    marginBottom: DesignTokens.spacing.md,
    minHeight: DesignTokens.density.comfyCardMinHeight,
  },
  messageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  messageType: {
    flexDirection: "row",
    alignItems: "center",
    gap: DesignTokens.spacing.xs + 2,
  },
  typeIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  typeLabel: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "600",
  },
  statusBadge: {
    paddingHorizontal: DesignTokens.spacing.sm + 2,
    paddingVertical: DesignTokens.spacing.xs,
    borderRadius: DesignTokens.radius.md,
  },
  statusText: {
    fontSize: DesignTokens.typography.fontSize.xs,
    fontWeight: "600",
  },
  messageFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: DesignTokens.spacing.md,
    paddingTop: DesignTokens.spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalContent: { flex: 1, padding: DesignTokens.spacing.base },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: DesignTokens.spacing.base,
  },
  detailCard: {
    padding: DesignTokens.spacing.base,
    borderRadius: DesignTokens.radius.md,
    marginBottom: DesignTokens.spacing.md,
  },
  detailLabel: {
    fontSize: DesignTokens.typography.fontSize.xs,
    fontWeight: "600",
    textTransform: "uppercase",
    marginBottom: DesignTokens.spacing.xs,
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: DesignTokens.radius.sm,
    padding: DesignTokens.spacing.md,
    minHeight: 80,
    textAlignVertical: "top",
    marginTop: DesignTokens.spacing.sm,
  },
  statusActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: DesignTokens.spacing.sm,
    marginTop: DesignTokens.spacing.sm,
  },
  statusButton: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.sm + 2,
    borderRadius: DesignTokens.radius.sm,
    borderWidth: 1,
    minWidth: 100,
    alignItems: "center",
  },
  statusButtonText: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "600",
  },
});
