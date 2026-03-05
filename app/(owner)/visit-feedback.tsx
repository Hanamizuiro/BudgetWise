import EmptyState from "@/components/common/EmptyState";
import VisitFeedbackInsights from "@/components/features/dashboard/VisitFeedbackInsights";
import { SalesHistorySkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { AnimatedCard } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { checkIsAdmin } from "@/services/adminService";
import {
  type RealtimePayload,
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
import {
  buildVisitFeedbackSummary,
  getVisitFeedbackForSpot,
  VisitFeedbackRecord,
  VisitFeedbackSummary,
} from "@/services/visitFeedbackService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { SafeAreaView } from "react-native-safe-area-context";

type RestaurantData = SpotSubmission | DiningSpot;

const EMPTY_VISIT_SUMMARY: VisitFeedbackSummary = {
  totalResponses: 0,
  enjoyedYes: 0,
  recommendYes: 0,
  avgOverall: 0,
  avgValue: 0,
  avgService: 0,
  dateBreakdown: {},
  ratingBreakdown: {
    overall: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    value: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    service: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
  },
};

export default function VisitFeedbackScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isCompact = width <= DesignTokens.density.compactWidth;
  const colors = theme.colors;
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const params = useLocalSearchParams<{
    adminMode?: string;
    restaurantId?: string;
  }>();
  const isAdminMode = params.adminMode === "true";

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [summary, setSummary] = useState<VisitFeedbackSummary>(
    EMPTY_VISIT_SUMMARY,
  );
  const [recent, setRecent] = useState<VisitFeedbackRecord[]>([]);

  const getRestaurantId = (rest: RestaurantData | null): string | null => {
    if (!rest) return null;
    if ("dining_spot_id" in rest && rest.dining_spot_id) return rest.dining_spot_id;
    if ("restaurant_id" in rest && rest.restaurant_id) return rest.restaurant_id;
    if ("id" in rest) return rest.id;
    return null;
  };

  const loadFeedback = useCallback(async (restaurantId: string) => {
    const rows = await getVisitFeedbackForSpot(restaurantId, 80);
    setRecent(rows);
    setSummary(buildVisitFeedbackSummary(rows));
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;

    try {
      if (isAdminMode && params.restaurantId) {
        const isAdmin = await checkIsAdmin(user.id);
        if (!isAdmin) {
          showAlert({
            title: "Access Denied",
            message: "You do not have admin privileges.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        const diningSpot = await getDiningSpotById(params.restaurantId);
        if (!diningSpot) {
          showAlert({
            title: "Error",
            message: "Store not found.",
            buttons: [{ text: "OK", onPress: () => router.back() }],
          });
          return;
        }

        setRestaurant(diningSpot);
        await loadFeedback(diningSpot.id);
      } else {
        const ownedRestaurants = await getOwnedRestaurants(true, true, {
          forceRefresh: true,
        });
        if (ownedRestaurants.length > 0) {
          const selectedRestaurant = ownedRestaurants[0];
          setRestaurant(selectedRestaurant);
          await loadFeedback(selectedRestaurant.id);
          setIsLoading(false);
          setIsRefreshing(false);
          return;
        }

        const ownerStatus = await getOwnerStatus(user.id);
        if (!ownerStatus || ownerStatus.verification_status !== "approved") {
          router.back();
          return;
        }

        const submissions = await getUserSubmissions(ownerStatus.id);
        const approved = submissions.filter(
          (s) => s.submission_status === "approved",
        );

        if (approved.length === 0) {
          router.back();
          return;
        }

        const selectedRestaurant = approved[0];
        setRestaurant(selectedRestaurant);
        const restaurantId =
          selectedRestaurant.dining_spot_id || selectedRestaurant.restaurant_id;
        if (restaurantId) {
          await loadFeedback(restaurantId);
        }
      }
    } catch (error) {
      logger.error("[VisitFeedbackScreen] Failed to load data:", error);
      showAlert({
        title: "Error",
        message: "Failed to load visit feedback.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [
    user,
    isAdminMode,
    params.restaurantId,
    loadFeedback,
    showAlert,
    router,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const shouldRefreshFeedback = useCallback(
    (payload: RealtimePayload) => {
      const restaurantId = getRestaurantId(restaurant);
      if (!restaurantId) return false;
      const row = (payload.new || payload.old) as
        | { dining_spot_id?: string | null }
        | null;
      return !!row?.dining_spot_id && row.dining_spot_id === restaurantId;
    },
    [restaurant],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!getRestaurantId(restaurant),
    debounceMs: 220,
    subscriptions: [{ table: "visit_feedback" }],
    shouldRefresh: shouldRefreshFeedback,
    onRefresh: () => {
      const restaurantId = getRestaurantId(restaurant);
      if (!restaurantId) return;
      void loadFeedback(restaurantId);
    },
  });

  const styles = useMemo(() => createStyles(theme, isCompact), [theme, isCompact]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        {AlertComponent}
        <SalesHistorySkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {AlertComponent}
      <View style={styles.header}>
        <SimplePressable
          style={[styles.backButton, { backgroundColor: colors.surface }]}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </SimplePressable>
        <View style={styles.headerTitleWrap} pointerEvents="none">
          <ThemedText variant="h3" weight="bold" style={styles.headerTitle}>
            Visit Feedback
          </ThemedText>
          <ThemedText
            variant="small"
            color="secondary"
            style={styles.headerSubtitle}
          >
            {restaurant
              ? ("name" in restaurant && restaurant.name) || "Selected store"
              : "Store insights"}
          </ThemedText>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadData();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {summary.totalResponses === 0 ? (
          <EmptyState
            variant="empty"
            icon="chatbubble-ellipses-outline"
            title="No visit feedback yet"
            description="Responses will appear here once customers submit visit surveys."
            action={{
              label: "Refresh",
              onPress: () => {
                setIsRefreshing(true);
                void loadData();
              },
              icon: "refresh",
              variant: "ghost",
            }}
            compact
          />
        ) : (
          <AnimatedCard style={styles.insightsCard}>
            <VisitFeedbackInsights summary={summary} recent={recent} />
          </AnimatedCard>
        )}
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
      backgroundColor: theme.colors.background,
    },
    centered: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 24,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: DesignTokens.spacing.base,
      paddingBottom: DesignTokens.spacing.sm + 4,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: DesignTokens.radius.md,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitleWrap: {
      flex: 1,
      minWidth: 0,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 8,
    },
    headerTitle: {
      textAlign: "center",
    },
    headerSubtitle: {
      textAlign: "center",
    },
    headerSpacer: {
      width: 40,
      height: 40,
    },
    content: {
      flex: 1,
    },
    contentContainer: {
      padding: isCompact ? DesignTokens.spacing.md : DesignTokens.spacing.base,
      paddingBottom: DesignTokens.spacing.xl,
    },
    insightsCard: {
      borderRadius: DesignTokens.radius.xl,
      overflow: "hidden",
      ...(theme.shadows?.sm || {}),
    },
  });
