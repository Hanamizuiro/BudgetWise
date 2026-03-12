import { EmptyState } from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { AnimatedCard, AnimatedTabTransition } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { checkIsAdmin } from "@/services/adminService";
import {
  getPendingReports,
  getReportStats,
  Report,
  REPORT_CATEGORIES,
  ReportStatus,
  ReportTargetType,
  updateReportStatus,
} from "@/services/reportService";
import { getDiningSpotById } from "@/services/restaurantService";
import { adminDeleteReview, hideReview } from "@/services/reviewsService";
import { supabase } from "@/services/supabase";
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

type FilterType = "all" | ReportTargetType;
type UserProfileLookup = {
  full_name?: string | null;
  email?: string | null;
};

export default function ReportsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [reports, setReports] = useState<Report[]>([]);
  const [totalReports, setTotalReports] = useState(0);
  const [stats, setStats] = useState<{
    pending: number;
    underReview: number;
    resolvedThisWeek: number;
  } | null>(null);
  const [filter, setFilter] = useState<FilterType>("all");
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [targetStoreName, setTargetStoreName] = useState<string | null>(null);
  const [targetUserProfile, setTargetUserProfile] = useState<{
    full_name?: string | null;
    email?: string | null;
  } | null>(null);

  const reportsRealtimeVersion = useRealtimeTableVersion("reports");

  const loadData = useCallback(async () => {
    try {
      const [reportsResult, statsResult] = await Promise.all([
        getPendingReports({
          limit: 50,
          targetType: filter === "all" ? undefined : filter,
        }),
        getReportStats(),
      ]);

      setReports(reportsResult.data);
      setTotalReports(reportsResult.total);
      setStats(statsResult);
    } catch (error) {
      logger.error("[Reports] Error loading reports:", error);
    } finally {
      setIsLoading(false);
    }
  }, [filter]);

  // Use standardized pull-to-refresh with haptic feedback
  const { isRefreshing, handleRefresh } = usePullToRefresh(loadData);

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
    loadData();
  }, [user, showAlert, router, loadData]);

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
      loadData();
    }
  }, [filter, isAdmin, loadData]);

  // Reload list when reports table changes.
  useEffect(() => {
    if (reportsRealtimeVersion === 0) return;
    logger.log("[Reports] Real-time event detected, reloading list...");
    loadData();
  }, [reportsRealtimeVersion, loadData]);

  useEffect(() => {
    let isActive = true;

    const loadTargetStoreName = async () => {
      if (selectedReport?.target_type !== "restaurant") {
        setTargetStoreName(null);
        return;
      }

      try {
        const store = await getDiningSpotById(selectedReport.target_id);
        if (isActive) {
          setTargetStoreName(store?.name || "Unknown store");
        }
      } catch {
        if (isActive) {
          setTargetStoreName("Unknown store");
        }
      }
    };

    loadTargetStoreName();

    return () => {
      isActive = false;
    };
  }, [selectedReport]);

  useEffect(() => {
    let isActive = true;

    const loadTargetUserProfile = async () => {
      if (selectedReport?.target_type !== "user") {
        setTargetUserProfile(null);
        return;
      }

      try {
        const profilesClient = supabase as typeof supabase & {
          from: (table: "users_profiles") => {
            select: (columns: string) => {
              eq: (
                column: string,
                value: string,
              ) => {
                maybeSingle: () => Promise<{
                  data: UserProfileLookup | null;
                  error: { message: string } | null;
                }>;
              };
            };
          };
        };

        const { data, error } = await profilesClient
          .from("users_profiles")
          .select("full_name,email")
          .eq("id", selectedReport.target_id)
          .maybeSingle();

        if (!isActive) return;

        if (error) {
          setTargetUserProfile({ full_name: null, email: null });
          return;
        }

        setTargetUserProfile(data ?? { full_name: null, email: null });
      } catch {
        if (isActive) {
          setTargetUserProfile({ full_name: null, email: null });
        }
      }
    };

    loadTargetUserProfile();

    return () => {
      isActive = false;
    };
  }, [selectedReport]);

  const handleResolve = async (action: "resolve" | "dismiss") => {
    if (!selectedReport) return;

    setIsProcessing(true);
    try {
      const newStatus: ReportStatus =
        action === "resolve" ? "resolved" : "dismissed";

      const result = await updateReportStatus(
        selectedReport.id,
        newStatus,
        resolutionNotes.trim() || undefined,
      );

      if (result.success) {
        showAlert({
          title: "Success",
          message: `Report ${action === "resolve" ? "resolved" : "dismissed"} successfully`,
          buttons: [{ text: "OK" }],
        });
        setSelectedReport(null);
        setResolutionNotes("");
        loadData();
      } else {
        showAlert({
          title: "Error",
          message: result.error || "Failed to update report",
          buttons: [{ text: "OK" }],
        });
      }
    } catch {
      showAlert({
        title: "Error",
        message: "An unexpected error occurred",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTakeAction = async (actionType: "hide" | "delete") => {
    if (!selectedReport) return;

    if (selectedReport.target_type !== "review") {
      showAlert({
        title: "Not Supported",
        message: "Actions are currently only supported for review reports",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    showAlert({
      title: actionType === "hide" ? "Hide Review" : "Delete Review",
      message:
        actionType === "hide"
          ? "This will hide the review from public view. It can be restored later."
          : "This will permanently delete the review. This action cannot be undone.",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: actionType === "hide" ? "Hide" : "Delete",
          style: "destructive",
          onPress: async () => {
            setIsProcessing(true);
            try {
              const reason =
                `Action taken from report: ${REPORT_CATEGORIES[selectedReport.category].label}. ${resolutionNotes}`.trim();

              let result;
              if (actionType === "hide") {
                result = await hideReview(selectedReport.target_id, reason);
              } else {
                result = await adminDeleteReview(selectedReport.target_id);
              }

              if (result.success) {
                await updateReportStatus(selectedReport.id, "resolved", reason);

                showAlert({
                  title: "Success",
                  message: `Review ${actionType === "hide" ? "hidden" : "deleted"} and report resolved`,
                  buttons: [{ text: "OK" }],
                });
                setSelectedReport(null);
                setResolutionNotes("");
                loadData();
              } else {
                showAlert({
                  title: "Error",
                  message: result.error || "Failed to process action",
                  buttons: [{ text: "OK" }],
                });
              }
            } catch {
              showAlert({
                title: "Error",
                message: "An unexpected error occurred",
                buttons: [{ text: "OK" }],
              });
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ],
    });
  };

  const getTargetTypeIcon = (
    type: ReportTargetType,
  ): keyof typeof Ionicons.glyphMap => {
    switch (type) {
      case "review":
        return "star";
      case "restaurant":
        return "restaurant";
      case "user":
        return "person";
      case "menu_item":
        return "fast-food";
      default:
        return "document";
    }
  };

  const getTargetTypeColor = (type: ReportTargetType): string => {
    switch (type) {
      case "review":
        return theme.colors.accent;
      case "restaurant":
        return theme.colors.success;
      case "user":
        return theme.colors.info;
      case "menu_item":
        return theme.colors.warning;
      default:
        return theme.colors.textTertiary;
    }
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!isAdmin || isLoading) {
    return (
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        {AlertComponent}
        <AdminListSkeleton />
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      {AlertComponent}

      <PageHeader
        title="Reports"
        subtitle="Content Moderation"
        align="center"
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
      >
        <AnimatedTabTransition>
          {/* Stats Overview */}
          {stats ? (
            <View style={styles.statsRow}>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <ThemedText
                  variant="h3"
                  weight="bold"
                  style={[styles.statValue, { color: theme.colors.warning }]}
                >
                  {stats.pending}
                </ThemedText>
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={styles.statLabel}
                >
                  Pending
                </ThemedText>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <ThemedText
                  variant="h3"
                  weight="bold"
                  style={[styles.statValue, { color: theme.colors.info }]}
                >
                  {stats.underReview}
                </ThemedText>
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={styles.statLabel}
                >
                  In Review
                </ThemedText>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <ThemedText
                  variant="h3"
                  weight="bold"
                  style={[styles.statValue, { color: theme.colors.success }]}
                >
                  {stats.resolvedThisWeek}
                </ThemedText>
                <ThemedText
                  variant="small"
                  color="secondary"
                  style={styles.statLabel}
                >
                  Resolved (7d)
                </ThemedText>
              </View>
            </View>
          ) : null}

          {/* Filter Tabs */}
          <View style={styles.filterContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {(
                [
                  "all",
                  "review",
                  "restaurant",
                  "user",
                  "menu_item",
                ] as FilterType[]
              ).map((filterOption) => (
                <SimplePressable
                  key={filterOption}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        filter === filterOption
                          ? theme.colors.primary
                          : theme.colors.surface,
                    },
                  ]}
                  onPress={() => setFilter(filterOption)}
                >
                  <ThemedText
                    variant="small"
                    weight="semiBold"
                    style={[
                      styles.filterChipText,
                      {
                        color:
                          filter === filterOption
                            ? theme.colors.textInverse
                            : theme.colors.textSecondary,
                      },
                    ]}
                  >
                    {filterOption === "all"
                      ? "All"
                      : filterOption === "menu_item"
                        ? "Menu Items"
                        : filterOption.charAt(0).toUpperCase() +
                          filterOption.slice(1) +
                          "s"}
                  </ThemedText>
                </SimplePressable>
              ))}
            </ScrollView>
          </View>

          {/* Reports List */}
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              {filter === "all"
                ? "All Reports"
                : `${filter.charAt(0).toUpperCase() + filter.slice(1)} Reports`}{" "}
              ({totalReports})
            </ThemedText>

            {reports.length === 0 ? (
              <EmptyState
                variant="empty"
                icon="checkmark-circle"
                title="No pending reports"
                description="You're all caught up for this filter."
                compact
              />
            ) : (
              reports.map((report, index) => (
                <AnimatedCard key={report.id} delayIndex={index % 8}>
                  <SimplePressable
                    style={[
                      styles.reportCard,
                      {
                        backgroundColor: theme.colors.surface,
                        ...theme.shadows.sm,
                      },
                    ]}
                    onPress={() => setSelectedReport(report)}
                  >
                    <View style={styles.reportHeader}>
                      <View
                        style={[
                          styles.typeIcon,
                          {
                            backgroundColor:
                              getTargetTypeColor(report.target_type) + "20",
                          },
                        ]}
                      >
                        <Ionicons
                          name={getTargetTypeIcon(report.target_type)}
                          size={20}
                          color={getTargetTypeColor(report.target_type)}
                        />
                      </View>
                      <View style={styles.reportInfo}>
                        <ThemedText
                          variant="body"
                          weight="semiBold"
                          style={styles.reportCategory}
                        >
                          {REPORT_CATEGORIES[report.category].label}
                        </ThemedText>
                        <ThemedText
                          variant="caption"
                          color="secondary"
                          style={styles.reportType}
                        >
                          {report.target_type.replace("_", " ")} report
                        </ThemedText>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor:
                              report.status === "pending"
                                ? theme.colors.warningBackground
                                : theme.colors.infoBackground,
                          },
                        ]}
                      >
                        <ThemedText
                          variant="small"
                          weight="semiBold"
                          style={[
                            styles.statusText,
                            {
                              color:
                                report.status === "pending"
                                  ? theme.colors.warning
                                  : theme.colors.info,
                            },
                          ]}
                        >
                          {report.status === "under_review"
                            ? "In Review"
                            : "Pending"}
                        </ThemedText>
                      </View>
                    </View>

                    {report.description ? (
                      <ThemedText
                        variant="body"
                        style={[
                          styles.reportDescription,
                          { color: theme.colors.text },
                        ]}
                        numberOfLines={2}
                      >
                        {report.description}
                      </ThemedText>
                    ) : null}

                    <ThemedText
                      variant="caption"
                      color="secondary"
                      style={styles.reportDate}
                    >
                      Reported {formatDate(report.created_at)}
                    </ThemedText>
                  </SimplePressable>
                </AnimatedCard>
              ))
            )}
          </View>
        </AnimatedTabTransition>
      </ScrollView>

      {/* Report Detail Modal */}
      <Modal
        visible={!!selectedReport}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          setSelectedReport(null);
          setTargetStoreName(null);
        }}
      >
        {selectedReport ? (
          <SafeAreaView
            style={[
              styles.modalContainer,
              { backgroundColor: theme.colors.background },
            ]}
            edges={["top"]}
          >
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
              <View
                style={[
                  styles.modalHeader,
                  { borderBottomColor: theme.colors.border },
                ]}
              >
                <SimplePressable
                  onPress={() => {
                    setSelectedReport(null);
                    setTargetStoreName(null);
                  }}
                  style={styles.modalClose}
                >
                  <Ionicons name="close" size={24} color={theme.colors.text} />
                </SimplePressable>
                <ThemedText variant="h3">Report Details</ThemedText>
                <View style={{ width: 40 }} />
              </View>

              <ScrollView style={styles.modalContent}>
                {/* Report Info */}
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <View style={styles.detailRow}>
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Category
                    </Text>
                    <Text
                      style={[styles.detailValue, { color: theme.colors.text }]}
                    >
                      {REPORT_CATEGORIES[selectedReport.category].label}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Target ID
                    </Text>
                    <Text
                      style={[styles.detailValue, { color: theme.colors.text }]}
                      numberOfLines={1}
                    >
                      {selectedReport.target_id.slice(0, 8)}...
                    </Text>
                  </View>
                  {/* Show store name for restaurant reports */}
                  {selectedReport.target_type === "restaurant" && (
                    <View style={styles.detailRow}>
                      <Text
                        style={[
                          styles.detailLabel,
                          { color: theme.colors.textSecondary },
                        ]}
                      >
                        Store
                      </Text>
                      <Text
                        style={[
                          styles.detailValue,
                          { color: theme.colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {targetStoreName || "Loading..."}
                      </Text>
                    </View>
                  )}
                  {selectedReport.target_type === "user" && (
                    <>
                      <View style={styles.detailRow}>
                        <Text
                          style={[
                            styles.detailLabel,
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          Reported User
                        </Text>
                        <Text
                          style={[
                            styles.detailValue,
                            { color: theme.colors.text },
                          ]}
                          numberOfLines={1}
                        >
                          {targetUserProfile?.full_name?.trim() ||
                            "Unknown user"}
                        </Text>
                      </View>
                      {targetUserProfile?.email ? (
                        <View style={styles.detailRow}>
                          <Text
                            style={[
                              styles.detailLabel,
                              { color: theme.colors.textSecondary },
                            ]}
                          >
                            Email
                          </Text>
                          <Text
                            style={[
                              styles.detailValue,
                              { color: theme.colors.text },
                            ]}
                            numberOfLines={1}
                          >
                            {targetUserProfile.email}
                          </Text>
                        </View>
                      ) : null}
                    </>
                  )}
                  <View style={styles.detailRow}>
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Reported
                    </Text>
                    <Text
                      style={[styles.detailValue, { color: theme.colors.text }]}
                    >
                      {formatDate(selectedReport.created_at)}
                    </Text>
                  </View>
                </View>

                {/* Description */}
                {selectedReport.description ? (
                  <View
                    style={[
                      styles.detailCard,
                      { backgroundColor: theme.colors.surface },
                    ]}
                  >
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Reporter&apos;s Description
                    </Text>
                    <Text
                      style={[
                        styles.descriptionText,
                        { color: theme.colors.text },
                      ]}
                    >
                      {selectedReport.description}
                    </Text>
                  </View>
                ) : null}

                {selectedReport.target_type === "user" &&
                selectedReport.metadata &&
                typeof selectedReport.metadata === "object" ? (
                  <View
                    style={[
                      styles.detailCard,
                      { backgroundColor: theme.colors.surface },
                    ]}
                  >
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Pickup Context
                    </Text>

                    {(selectedReport.metadata as Record<string, unknown>)
                      .restaurantName ? (
                      <Text
                        style={[
                          styles.contextText,
                          { color: theme.colors.text },
                        ]}
                      >
                        Stall:{" "}
                        {String(
                          (selectedReport.metadata as Record<string, unknown>)
                            .restaurantName,
                        )}
                      </Text>
                    ) : null}
                    {(selectedReport.metadata as Record<string, unknown>)
                      .pickupOrderId ? (
                      <Text
                        style={[
                          styles.contextText,
                          { color: theme.colors.text },
                        ]}
                      >
                        Pickup Order: #
                        {String(
                          (selectedReport.metadata as Record<string, unknown>)
                            .pickupOrderId,
                        ).slice(0, 8)}
                      </Text>
                    ) : null}
                    {(selectedReport.metadata as Record<string, unknown>)
                      .pickupDate ? (
                      <Text
                        style={[
                          styles.contextText,
                          { color: theme.colors.text },
                        ]}
                      >
                        Schedule:{" "}
                        {String(
                          (selectedReport.metadata as Record<string, unknown>)
                            .pickupDate,
                        )}{" "}
                        {String(
                          (selectedReport.metadata as Record<string, unknown>)
                            .pickupTime || "",
                        )}
                      </Text>
                    ) : null}
                    {(selectedReport.metadata as Record<string, unknown>)
                      .pickupOrderStatus ? (
                      <Text
                        style={[
                          styles.contextText,
                          { color: theme.colors.text },
                        ]}
                      >
                        Order Status:{" "}
                        {String(
                          (selectedReport.metadata as Record<string, unknown>)
                            .pickupOrderStatus,
                        )}
                      </Text>
                    ) : null}
                    {(selectedReport.metadata as Record<string, unknown>)
                      .customerName ? (
                      <Text
                        style={[
                          styles.contextText,
                          { color: theme.colors.text },
                        ]}
                      >
                        Customer Name:{" "}
                        {String(
                          (selectedReport.metadata as Record<string, unknown>)
                            .customerName,
                        )}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {/* Resolution Notes */}
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Resolution Notes (Optional)
                  </Text>
                  <TextInput
                    style={[
                      styles.notesInput,
                      {
                        backgroundColor: theme.colors.background,
                        color: theme.colors.text,
                        borderColor: theme.colors.border,
                      },
                    ]}
                    placeholder="Add notes about how this was resolved..."
                    placeholderTextColor={theme.colors.textSecondary}
                    value={resolutionNotes}
                    onChangeText={setResolutionNotes}
                    multiline
                    numberOfLines={3}
                  />
                </View>

                {/* Actions for Review Reports */}
                {selectedReport.target_type === "review" && (
                  <View style={styles.actionSection}>
                    <ThemedText variant="h4" style={styles.actionTitle}>
                      Review Actions
                    </ThemedText>
                    <View style={styles.actionButtons}>
                      <SimplePressable
                        style={[
                          styles.actionButton,
                          { backgroundColor: theme.colors.warningBackground },
                        ]}
                        onPress={() => handleTakeAction("hide")}
                        disabled={isProcessing}
                      >
                        <Ionicons
                          name="eye-off"
                          size={20}
                          color={theme.colors.warning}
                        />
                        <Text
                          style={[
                            styles.actionButtonText,
                            { color: theme.colors.warning },
                          ]}
                        >
                          Hide Review
                        </Text>
                      </SimplePressable>
                      <SimplePressable
                        style={[
                          styles.actionButton,
                          { backgroundColor: theme.colors.errorBackground },
                        ]}
                        onPress={() => handleTakeAction("delete")}
                        disabled={isProcessing}
                      >
                        <Ionicons
                          name="trash"
                          size={20}
                          color={theme.colors.error}
                        />
                        <Text
                          style={[
                            styles.actionButtonText,
                            { color: theme.colors.error },
                          ]}
                        >
                          Delete Review
                        </Text>
                      </SimplePressable>
                    </View>
                  </View>
                )}
              </ScrollView>

              {/* Bottom Actions */}
              <View
                style={[
                  styles.modalFooter,
                  { borderTopColor: theme.colors.border },
                ]}
              >
                <SimplePressable
                  style={[
                    styles.footerButton,
                    { backgroundColor: theme.colors.successBackground },
                  ]}
                  onPress={() => handleResolve("resolve")}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.success}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={theme.colors.success}
                      />
                      <Text
                        style={[
                          styles.footerButtonText,
                          { color: theme.colors.success },
                        ]}
                      >
                        Mark Resolved
                      </Text>
                    </>
                  )}
                </SimplePressable>
                <SimplePressable
                  style={[
                    styles.footerButton,
                    { backgroundColor: theme.colors.backgroundSecondary },
                  ]}
                  onPress={() => handleResolve("dismiss")}
                  disabled={isProcessing}
                >
                  <Ionicons
                    name="close-circle"
                    size={20}
                    color={theme.colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.footerButtonText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Dismiss
                  </Text>
                </SimplePressable>
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        ) : null}
      </Modal>
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: DesignTokens.spacing.base,
    fontSize: DesignTokens.typography.fontSize.base,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 8,
  },
  headerContent: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: DesignTokens.spacing.lg,
  },
  statsRow: {
    flexDirection: "row",
    gap: DesignTokens.spacing.md,
    marginBottom: DesignTokens.spacing.lg,
  },
  statCard: {
    flex: 1,
    padding: DesignTokens.spacing.base,
    borderRadius: DesignTokens.radius.md,
    alignItems: "center",
  },
  statValue: {
    fontSize: DesignTokens.typography.fontSize["2xl"],
    fontWeight: "bold",
  },
  statLabel: {
    fontSize: DesignTokens.typography.fontSize.xs,
    marginTop: DesignTokens.spacing.xs,
  },
  filterContainer: {
    marginBottom: DesignTokens.spacing.lg,
  },
  filterChip: {
    paddingHorizontal: DesignTokens.spacing.base,
    paddingVertical: DesignTokens.spacing.sm,
    borderRadius: DesignTokens.radius.full,
    marginRight: DesignTokens.spacing.sm,
  },
  filterChipText: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "500",
  },
  section: {
    marginBottom: DesignTokens.spacing.xl,
  },
  sectionTitle: {
    fontSize: DesignTokens.typography.fontSize.lg,
    fontWeight: "bold",
    marginBottom: DesignTokens.spacing.base,
  },
  emptyState: {
    padding: DesignTokens.spacing["2xl"],
    borderRadius: DesignTokens.radius.md,
    alignItems: "center",
    gap: DesignTokens.spacing.md,
  },
  emptyText: {
    fontSize: DesignTokens.typography.fontSize.base,
  },
  reportCard: {
    padding: DesignTokens.spacing.base,
    borderRadius: DesignTokens.radius.md,
    marginBottom: DesignTokens.spacing.md,
    minHeight: DesignTokens.density.comfyCardMinHeight,
  },
  reportHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  typeIcon: {
    width: 40,
    height: 40,
    borderRadius: DesignTokens.radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginRight: DesignTokens.spacing.md,
  },
  reportInfo: {
    flex: 1,
  },
  reportCategory: {
    fontSize: DesignTokens.typography.fontSize.base,
    fontWeight: "600",
  },
  reportType: {
    fontSize: DesignTokens.typography.fontSize.sm,
    marginTop: 2,
    textTransform: "capitalize",
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },
  reportDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  reportDate: {
    fontSize: 12,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  modalClose: {
    padding: 8,
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  detailCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  detailLabel: {
    fontSize: 14,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  descriptionText: {
    fontSize: 14,
    lineHeight: 22,
    marginTop: 8,
  },
  contextText: {
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 6,
  },
  notesInput: {
    marginTop: 8,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: "top",
  },
  actionSection: {
    marginTop: 8,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
  },
  actionButtons: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalFooter: {
    flexDirection: "row",
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
  },
  footerButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 8,
    gap: 8,
  },
  footerButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
