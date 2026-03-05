import { AdminDashboardSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { AnimatedTabTransition } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ThemedSwitch, ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import {
  checkIsAdmin,
  DashboardStats,
  getDashboardStats,
} from "@/services/adminService";
import { getSetting, setSetting } from "@/services/appSettings";
import { getReportStats } from "@/services/reportService";
import { useRealtimeTableVersion } from "@/stores/realtimeStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { AppRoute, safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { Href, useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const IMPLEMENTED_ADMIN_ROUTES = new Set<AppRoute>([
  "/admin/dining-spots",
  "/admin/menu-management",
  "/admin/pending-submissions",
  "/admin/audit-logs",
  "/admin/manage-admins",
  "/admin/platform-analytics",
  "/admin/campus-services",
  "/admin/reports",
  "/admin/review-moderation",
  "/admin/support-messages",
  "/admin/offline-queue",
  "/(owner)/dashboard",
]);

// Routes that show "Coming Soon" alert (none remaining)
const PLANNED_ADMIN_ROUTES = new Set<string>([]);

export default function AdminDashboardScreen() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isCompact = width <= DesignTokens.density.compactWidth;
  const styles = useMemo(
    () => createStyles(theme, isCompact),
    [theme, isCompact],
  );
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [reportStats, setReportStats] = useState<{
    pending: number;
    underReview: number;
  } | null>(null);
  const [allowReviewImages, setAllowReviewImages] = useState(true);
  const dashboardRealtimeVersion =
    useRealtimeTableVersion("dining_spots") +
    useRealtimeTableVersion("users_profiles") +
    useRealtimeTableVersion("reviews") +
    useRealtimeTableVersion("restaurant_submissions") +
    useRealtimeTableVersion("reports");

  const loadStats = useCallback(async () => {
    const [dashboardStats, reportsData, reviewImagesSetting] =
      await Promise.all([
        getDashboardStats(),
        getReportStats(),
        getSetting("allowReviewImages"),
      ]);
    setStats(dashboardStats);
    setReportStats(reportsData);
    setAllowReviewImages(reviewImagesSetting);
    setIsRefreshing(false);
  }, []);

  const handleToggleReviewImages = async (value: boolean) => {
    setAllowReviewImages(value);
    await setSetting("allowReviewImages", value);
  };

  const checkAdminAccess = useCallback(async () => {
    if (!user) {
      showAlert({
        title: "Access Denied",
        message: "Please log in to access the admin dashboard",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      setIsAdmin(false);
      setIsLoading(false);
      return;
    }

    const adminStatus = await checkIsAdmin(user.id);
    setIsAdmin(adminStatus);

    if (!adminStatus) {
      showAlert({
        title: "Access Denied",
        message: "You do not have admin privileges",
        buttons: [{ text: "OK", onPress: () => router.back() }],
      });
      setIsLoading(false);
      return;
    }

    await loadStats();
    setIsLoading(false);
  }, [user, router, loadStats, showAlert]);

  useEffect(() => {
    checkAdminAccess();
  }, [checkAdminAccess]);

  useFocusEffect(
    useCallback(() => {
      checkAdminAccess();
    }, [checkAdminAccess]),
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadStats();
  };

  // Reload dashboard stats when any relevant admin table changes.
  useEffect(() => {
    if (dashboardRealtimeVersion === 0) return;
    logger.log("[AdminDashboard] Real-time event detected, reloading stats...");
    loadStats();
  }, [dashboardRealtimeVersion, loadStats]);

  const navigateTo = (screen: string) => {
    if (PLANNED_ADMIN_ROUTES.has(screen)) {
      showAlert({
        title: "Coming Soon",
        message:
          "This feature is under development and will be available soon.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    if (IMPLEMENTED_ADMIN_ROUTES.has(screen as AppRoute)) {
      safePush(screen as AppRoute);
      return;
    }

    // Fallback for unknown routes
    router.push(screen as Href);
  };

  if (isLoading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <AdminDashboardSkeleton />
      </SafeAreaView>
    );
  }

  if (!isAdmin) {
    return <>{AlertComponent}</>;
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={["top", "left", "right"]}
    >
      {AlertComponent}
      <PageHeader
        title="Admin Dashboard"
        subtitle="Operations, Moderation & Analytics"
        align="center"
      />

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
      >
        <AnimatedTabTransition style={styles.scrollContent}>
          {/* Stats Overview */}
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              Overview Statistics
            </ThemedText>
            <View style={styles.statsGrid}>
              <View
                style={[
                  styles.statCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
              >
                <Ionicons
                  name="restaurant"
                  size={32}
                  color={theme.colors.success}
                />
                <ThemedText variant="h2" weight="bold" style={styles.statValue}>
                  {stats?.total_dining_spots || 0}
                </ThemedText>
                <ThemedText variant="caption" color="secondary">
                  Stalls
                </ThemedText>
              </View>

              <View
                style={[
                  styles.statCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
              >
                <Ionicons name="people" size={32} color={theme.colors.info} />
                <ThemedText variant="h2" weight="bold" style={styles.statValue}>
                  {stats?.total_users || 0}
                </ThemedText>
                <ThemedText variant="caption" color="secondary">
                  Total Users
                </ThemedText>
              </View>

              <View
                style={[
                  styles.statCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
              >
                <Ionicons name="star" size={32} color={theme.colors.accent} />
                <ThemedText variant="h2" weight="bold" style={styles.statValue}>
                  {stats?.total_reviews || 0}
                </ThemedText>
                <ThemedText variant="caption" color="secondary">
                  Reviews
                </ThemedText>
              </View>

              <View
                style={[
                  styles.statCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
              >
                <Ionicons
                  name="document-text"
                  size={32}
                  color={theme.colors.purple}
                />
                <ThemedText variant="h2" weight="bold" style={styles.statValue}>
                  {stats?.pending_submissions || 0}
                </ThemedText>
                <ThemedText variant="caption" color="secondary">
                  Pending
                </ThemedText>
              </View>
            </View>
          </View>

          {/* Pending Actions */}
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              Pending Actions
            </ThemedText>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/pending-submissions")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.successBackground },
                  ]}
                >
                  <Ionicons
                    name="document-text"
                    size={24}
                    color={theme.colors.success}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Pending Submissions
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Review new stall submissions
                  </Text>
                </View>
              </View>
              <View style={styles.actionRight}>
                {stats && stats.pending_submissions > 0 ? (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: theme.colors.warning },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: theme.colors.textInverse },
                      ]}
                    >
                      {stats.pending_submissions}
                    </Text>
                  </View>
                ) : null}
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={theme.colors.textSecondary}
                />
              </View>
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/reports")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.errorBackground },
                  ]}
                >
                  <Ionicons name="flag" size={24} color={theme.colors.error} />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    User Reports
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Review flagged content
                  </Text>
                </View>
              </View>
              <View style={styles.actionRight}>
                {reportStats && reportStats.pending > 0 ? (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: theme.colors.error },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: theme.colors.textInverse },
                      ]}
                    >
                      {reportStats.pending}
                    </Text>
                  </View>
                ) : null}
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={theme.colors.textSecondary}
                />
              </View>
            </SimplePressable>
          </View>

          {/* Content Moderation */}
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              Content Moderation
            </ThemedText>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/review-moderation")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.warningBackground },
                  ]}
                >
                  <Ionicons
                    name="chatbubbles"
                    size={24}
                    color={theme.colors.warning}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Review Moderation
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Hide, edit, or delete reviews
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            {/* Review Images Toggle */}
            <View
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.successBackground },
                  ]}
                >
                  <Ionicons
                    name="image"
                    size={24}
                    color={theme.colors.success}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Review Images
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Allow users to upload photos in reviews
                  </Text>
                </View>
              </View>
              <ThemedSwitch
                value={allowReviewImages}
                onValueChange={handleToggleReviewImages}
              />
            </View>

            {/* Support Messages */}
            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/support-messages")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.infoBackground },
                  ]}
                >
                  <Ionicons name="mail" size={24} color={theme.colors.info} />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Support Messages
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    View user feedback & questions
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          </View>

          {/* Management Tools */}
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              Management Tools
            </ThemedText>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/dining-spots")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.infoBackground },
                  ]}
                >
                  <Ionicons
                    name="restaurant"
                    size={24}
                    color={theme.colors.info}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Manage Stalls
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Create, edit, or delete stores
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/menu-management")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.warningBackground },
                  ]}
                >
                  <Ionicons
                    name="list"
                    size={24}
                    color={theme.colors.warning}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Menu Management
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Manage sections, items, and pricing
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() =>
                safePush({
                  pathname: "/(owner)/dashboard",
                  params: { adminMode: "true" },
                })
              }
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.successBackground },
                  ]}
                >
                  <Ionicons
                    name="storefront"
                    size={24}
                    color={theme.colors.success}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Dashboard
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Open operations view for any restaurant
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/audit-logs")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.accentBackground },
                  ]}
                >
                  <Ionicons name="list" size={24} color={theme.colors.accent} />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Audit Logs
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    View activity history
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/manage-admins")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.purpleBackground },
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark"
                    size={24}
                    color={theme.colors.purple}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Manage Admins
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Promote users & manage roles
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          </View>

          {/* Analytics & Services Section */}
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              Analytics & Services
            </ThemedText>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/platform-analytics")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.successBackground },
                  ]}
                >
                  <Ionicons
                    name="analytics"
                    size={24}
                    color={theme.colors.success}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Platform Analytics
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    View total sales across all stores
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/campus-services")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.infoBackground },
                  ]}
                >
                  <Ionicons
                    name="storefront"
                    size={24}
                    color={theme.colors.info}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Campus Services
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Manage printing, souvenir shops, etc.
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
              ]}
              onPress={() => navigateTo("/admin/offline-queue")}
            >
              <View style={styles.actionLeft}>
                <View
                  style={[
                    styles.actionIcon,
                    { backgroundColor: theme.colors.purpleBackground },
                  ]}
                >
                  <Ionicons
                    name="cloud-upload-outline"
                    size={24}
                    color={theme.colors.purple}
                  />
                </View>
                <View>
                  <Text
                    style={[styles.actionTitle, { color: theme.colors.text }]}
                  >
                    Offline Queue Inspector
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Inspect outbox, conflicts, and sync retries
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.textSecondary}
              />
            </SimplePressable>
          </View>

          {/* Quick Stats */}
          {stats ? (
            <View style={styles.section}>
              <ThemedText variant="h3" style={styles.sectionTitle}>
                Submission Statistics
              </ThemedText>
              <View
                style={[
                  styles.detailCard,
                  {
                    backgroundColor: theme.colors.surface,
                    ...theme.shadows.sm,
                  },
                ]}
              >
                <View style={styles.detailRow}>
                  <Text
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Total Submissions
                  </Text>
                  <Text
                    style={[styles.detailValue, { color: theme.colors.text }]}
                  >
                    {stats.total_submissions}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Approved Submissions
                  </Text>
                  <Text
                    style={[
                      styles.detailValue,
                      { color: theme.colors.success },
                    ]}
                  >
                    {stats.approved_submissions}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Rejected Submissions
                  </Text>
                  <Text
                    style={[styles.detailValue, { color: theme.colors.error }]}
                  >
                    {stats.rejected_submissions}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Pending Review
                  </Text>
                  <Text
                    style={[
                      styles.detailValue,
                      { color: theme.colors.warning },
                    ]}
                  >
                    {stats.pending_submissions}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </AnimatedTabTransition>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (
  theme: { colors: Record<string, string>; shadows?: Record<string, object> },
  isCompact: boolean,
) =>
  StyleSheet.create({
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
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      padding: isCompact ? DesignTokens.spacing.base : DesignTokens.spacing.lg,
    },
    section: {
      marginBottom: DesignTokens.spacing["2xl"],
    },
    sectionTitle: {
      fontSize: DesignTokens.typography.fontSize.lg,
      fontWeight: "bold",
      marginBottom: DesignTokens.spacing.base,
    },
    statsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: DesignTokens.spacing.md,
    },
    statCard: {
      width: "48%",
      padding: isCompact ? DesignTokens.spacing.base : DesignTokens.spacing.lg,
      borderRadius: DesignTokens.radius.lg,
      alignItems: "center",
      gap: DesignTokens.spacing.sm,
      minHeight: isCompact
        ? DesignTokens.density.compactCardMinHeight
        : DesignTokens.density.comfyCardMinHeight,
    },
    statValue: {
      fontSize: isCompact
        ? DesignTokens.typography.fontSize["2xl"]
        : DesignTokens.typography.fontSize["3xl"],
      fontWeight: "bold",
    },
    statLabel: {
      fontSize: DesignTokens.typography.fontSize.sm,
      textAlign: "center",
    },
    actionCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      padding: DesignTokens.spacing.base,
      borderRadius: DesignTokens.radius.md,
      marginBottom: DesignTokens.spacing.md,
      ...(theme.shadows?.sm || {}),
    },
    actionLeft: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
      gap: DesignTokens.spacing.md,
    },
    actionIcon: {
      width: 48,
      height: 48,
      borderRadius: DesignTokens.radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    actionTitle: {
      fontSize: DesignTokens.typography.fontSize.base,
      fontWeight: "600",
    },
    actionSubtitle: {
      fontSize: DesignTokens.typography.fontSize.sm,
      marginTop: 2,
    },
    actionRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: DesignTokens.spacing.sm,
    },
    badge: {
      minWidth: 24,
      height: 24,
      borderRadius: DesignTokens.radius.full,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: DesignTokens.spacing.sm,
    },
    badgeText: {
      fontSize: DesignTokens.typography.fontSize.xs,
      fontWeight: "bold",
    },
    detailCard: {
      padding: DesignTokens.spacing.lg,
      borderRadius: DesignTokens.radius.md,
      gap: DesignTokens.spacing.md,
    },
    detailRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: DesignTokens.spacing.sm,
    },
    detailLabel: {
      fontSize: DesignTokens.typography.fontSize.base,
    },
    detailValue: {
      fontSize: DesignTokens.typography.fontSize.lg,
      fontWeight: "bold",
    },
  });
