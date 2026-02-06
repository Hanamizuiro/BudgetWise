import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedSwitch, ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import {
    checkIsAdmin,
    DashboardStats,
    getDashboardStats,
} from "@/services/adminService";
import { getSetting, setSetting } from "@/services/appSettings";
import { getReportStats } from "@/services/reportService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { AppRoute, safePush } from "@/utils/router";
import { Ionicons } from "@expo/vector-icons";
import { Href, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
        View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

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
  "/(owner)/dashboard",
]);

// Routes that show "Coming Soon" alert (none remaining)
const PLANNED_ADMIN_ROUTES = new Set<string>([]);

export default function AdminDashboardScreen() {
  const { theme } = useTheme();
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

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadStats();
  };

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
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <ThemedText variant="body" color="secondary" style={styles.loadingText}>
          Loading admin dashboard...
        </ThemedText>
      </View>
    );
  }

  if (!isAdmin) {
    return <>{AlertComponent}</>;
  }

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {AlertComponent}
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <SimplePressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
        </SimplePressable>
        <View style={styles.headerContent}>
          <ThemedText variant="h2" style={styles.headerTitle}>
            Admin Dashboard
          </ThemedText>
          <ThemedText
            variant="caption"
            style={{ color: theme.colors.textSecondary }}
          >
            Management & Analytics
          </ThemedText>
        </View>
        <View style={{ width: 40 }} />
      </View>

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
        {/* Stats Overview */}
        <View style={styles.section}>
          <ThemedText variant="h3" style={styles.sectionTitle}>
            Overview Statistics
          </ThemedText>
          <View style={styles.statsGrid}>
            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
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
                Eateries
              </ThemedText>
            </View>

            <View
              style={[
                styles.statCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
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
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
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
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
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
                  Review new eatery submissions
                </Text>
              </View>
            </View>
            <View style={styles.actionRight}>
              {stats && stats.pending_submissions > 0 && (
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
              )}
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
              {reportStats && reportStats.pending > 0 && (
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
              )}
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
                <Ionicons name="image" size={24} color={theme.colors.success} />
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
                  Manage Eateries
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
                <Ionicons name="list" size={24} color={theme.colors.warning} />
              </View>
              <View>
                <Text
                  style={[styles.actionTitle, { color: theme.colors.text }]}
                >
                  Manage Menus
                </Text>
                <Text
                  style={[
                    styles.actionSubtitle,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Add sections and items to store menus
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
            onPress={() => safePush("/(owner)/dashboard?adminMode=true" as any)}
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
                  Owner Dashboard
                </Text>
                <Text
                  style={[
                    styles.actionSubtitle,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Manage stores & view price history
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
        </View>

        {/* Quick Stats */}
        {stats && (
          <View style={styles.section}>
            <ThemedText variant="h3" style={styles.sectionTitle}>
              Submission Statistics
            </ThemedText>
            <View
              style={[
                styles.detailCard,
                { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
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
                  style={[styles.detailValue, { color: theme.colors.success }]}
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
                  style={[styles.detailValue, { color: theme.colors.warning }]}
                >
                  {stats.pending_submissions}
                </Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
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
    marginTop: 16,
    fontSize: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 60,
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
    padding: 20,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statCard: {
    width: "48%",
    padding: 20,
    borderRadius: 16,
    alignItems: "center",
    gap: 8,
  },
  statValue: {
    fontSize: 32,
    fontWeight: "bold",
  },
  statLabel: {
    fontSize: 14,
    textAlign: "center",
  },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  actionLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 12,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  actionSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  actionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  badge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "bold",
  },
  detailCard: {
    padding: 20,
    borderRadius: 12,
    gap: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  detailLabel: {
    fontSize: 15,
  },
  detailValue: {
    fontSize: 18,
    fontWeight: "bold",
  },
});

