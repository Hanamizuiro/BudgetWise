import { EmptyState } from "@/components/common/EmptyState";
import OptimizedImage from "@/components/common/OptimizedImage";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { AnimatedCard } from "@/components/ui/motion";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  approveRestaurantSubmission,
  finalizeApprovedSubmission,
  findExistingDiningSpotMatch,
  getPendingSubmissions,
  rejectRestaurantSubmission,
  RestaurantSubmission,
} from "@/services/adminService";
import { useRealtimeTableVersion } from "@/stores/realtimeStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

export default function PendingSubmissionsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isLoading, setIsLoading] = useState(true);
  const [submissions, setSubmissions] = useState<RestaurantSubmission[]>([]);
  const [selectedSubmission, setSelectedSubmission] =
    useState<RestaurantSubmission | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const latestLoadRequestRef = useRef(0);

  const submissionsRealtimeVersion = useRealtimeTableVersion(
    "restaurant_submissions",
  );

  const loadSubmissions = useCallback(async () => {
    const requestId = latestLoadRequestRef.current + 1;
    latestLoadRequestRef.current = requestId;

    try {
      logger.log("[PendingSubmissions] Loading submissions...");
      const data = await getPendingSubmissions();
      if (latestLoadRequestRef.current !== requestId) {
        logger.log("[PendingSubmissions] Ignoring stale submissions response");
        return;
      }
      logger.log("[PendingSubmissions] Loaded submissions:", data.length);
      setSubmissions(data);
    } catch (error) {
      if (latestLoadRequestRef.current !== requestId) {
        return;
      }
      logger.error("[PendingSubmissions] Error loading submissions:", error);
      showAlert({
        title: "Couldn't Load Submissions",
        message:
          "Unable to fetch pending submissions. Please check your connection and try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      if (latestLoadRequestRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [showAlert]);

  // Pull-to-refresh with haptics
  const { isRefreshing, handleRefresh } = usePullToRefresh(loadSubmissions);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  useFocusEffect(
    useCallback(() => {
      loadSubmissions();
    }, [loadSubmissions]),
  );

  // Reload list when submissions table changes.
  useEffect(() => {
    if (submissionsRealtimeVersion === 0) return;
    logger.log(
      "[PendingSubmissions] Real-time event detected, reloading list...",
    );
    loadSubmissions();
  }, [submissionsRealtimeVersion, loadSubmissions]);

  const handleApprove = async (submission: RestaurantSubmission) => {
    if (!user?.id) return;

    haptics.warning();
    showAlert({
      title: "Approve Submission?",
      message: `This will make "${submission.name}" live on BudgetWise. The owner will be notified.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Approve",
          style: "destructive",
          onPress: async () => {
            setIsProcessing(true);
            try {
              const approvalResult = await approveRestaurantSubmission(
                submission.id,
                user.id,
              );
              if (approvalResult.success && approvalResult.diningSpotId) {
                setSubmissions((current) =>
                  current.filter((item) => item.id !== submission.id),
                );
                haptics.success();
                showAlert({
                  title: "Approved!",
                  message: `"${submission.name}" is now live on BudgetWise. The owner has been notified.`,
                  buttons: [{ text: "OK" }],
                });
                loadSubmissions(); // Reload list
              } else {
                // The RPC may have succeeded on the DB side (SECURITY DEFINER
                // bypasses RLS) but the client didn't recognise the success.
                // Check whether the submission is still pending before falling
                // back to client-side finalization.
                const refreshed = await getPendingSubmissions();
                const stillPending = refreshed.some(
                  (s) => s.id === submission.id,
                );

                if (!stillPending) {
                  // Submission already approved by the RPC — treat as success.
                  setSubmissions((current) =>
                    current.filter((item) => item.id !== submission.id),
                  );
                  haptics.success();
                  showAlert({
                    title: "Approved!",
                    message: `"${submission.name}" is now live on BudgetWise. The owner has been notified.`,
                    buttons: [{ text: "OK" }],
                  });
                  return;
                }

                const matchedSpot =
                  await findExistingDiningSpotMatch(submission);
                if (matchedSpot) {
                  const finalized = await finalizeApprovedSubmission(
                    submission.id,
                    user.id,
                    matchedSpot.id,
                  );
                  if (!finalized) {
                    // Re-check once more — the RPC might have committed
                    // between the first check and this point.
                    const recheckRefreshed = await getPendingSubmissions();
                    const recheckStillPending = recheckRefreshed.some(
                      (s) => s.id === submission.id,
                    );
                    if (!recheckStillPending) {
                      setSubmissions((current) =>
                        current.filter((item) => item.id !== submission.id),
                      );
                      haptics.success();
                      showAlert({
                        title: "Approved!",
                        message: `"${submission.name}" is now live on BudgetWise.`,
                        buttons: [{ text: "OK" }],
                      });
                      return;
                    }

                    haptics.error();
                    showAlert({
                      title: "Approval Incomplete",
                      message:
                        "The stall was created, but we couldn't finish marking this submission as approved. Please refresh and try again.",
                      buttons: [{ text: "OK" }],
                    });
                    return;
                  }

                  setSubmissions((current) =>
                    current.filter((item) => item.id !== submission.id),
                  );
                  haptics.success();
                  showAlert({
                    title: "Approved!",
                    message: `"${submission.name}" is now live on BudgetWise. The owner has been notified.`,
                    buttons: [{ text: "OK" }],
                  });
                  loadSubmissions();
                  return;
                }

                haptics.error();
                showAlert({
                  title: "Approval Failed",
                  message:
                    approvalResult.error ||
                    "We couldn't approve this submission right now. Please try again in a moment.",
                  buttons: [{ text: "OK" }],
                });
              }
            } catch (error) {
              logger.error("[PendingSubmissions] Error approving:", error);
              haptics.error();
              showAlert({
                title: "Something Went Wrong",
                message:
                  "An unexpected error occurred. Please try again or contact support if this continues.",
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

  const handleRejectClick = (submission: RestaurantSubmission) => {
    setSelectedSubmission(submission);
    setRejectionReason("");
    setShowRejectModal(true);
  };

  const handleRejectConfirm = async () => {
    if (!selectedSubmission || !rejectionReason.trim()) {
      showAlert({
        title: "Reason Required",
        message:
          "Please explain why this submission is being rejected so the owner can make improvements.",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsProcessing(true);
    try {
      const success = await rejectRestaurantSubmission(
        selectedSubmission.id,
        rejectionReason,
      );
      if (success) {
        showAlert({
          title: "Submission Rejected",
          message: `"${selectedSubmission.name}" has been rejected. The owner will be notified with your feedback.`,
          buttons: [{ text: "OK" }],
        });
        setShowRejectModal(false);
        setSelectedSubmission(null);
        loadSubmissions(); // Reload list
      } else {
        showAlert({
          title: "Rejection Failed",
          message:
            "We couldn't reject this submission right now. Please try again.",
          buttons: [{ text: "OK" }],
        });
      }
    } catch (error) {
      logger.error("[PendingSubmissions] Error rejecting:", error);
      showAlert({
        title: "Something Went Wrong",
        message: "An unexpected error occurred. Please try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const renderSubmissionItem = ({
    item,
    index,
  }: {
    item: RestaurantSubmission;
    index: number;
  }) => (
    <AnimatedCard delayIndex={index % 8}>
      <View
        style={[
          styles.submissionCard,
          { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
        ]}
      >
        {/* Image */}
        {item.image_url ? (
          <OptimizedImage
            source={item.image_url}
            style={[
              styles.submissionImage,
              { backgroundColor: theme.colors.backgroundSecondary },
            ]}
            contentFit="cover"
            recyclingKey={`submission-${item.id}`}
            fallbackIcon="restaurant-outline"
          />
        ) : null}

        {/* Content */}
        <View style={styles.submissionContent}>
          {/* Name and Category */}
          <View style={styles.submissionHeader}>
            <ThemedText
              variant="title"
              weight="semiBold"
              style={styles.submissionName}
            >
              {item.name}
            </ThemedText>
            {item.food_category ? (
              <View
                style={[
                  styles.categoryBadge,
                  { backgroundColor: theme.colors.primary + "20" },
                ]}
              >
                <ThemedText
                  variant="small"
                  weight="semiBold"
                  style={[styles.categoryText, { color: theme.colors.primary }]}
                >
                  {item.food_category}
                </ThemedText>
              </View>
            ) : null}
          </View>

          {/* Description */}
          {item.description ? (
            <ThemedText
              variant="body"
              color="secondary"
              style={[
                styles.description,
                { color: theme.colors.textSecondary },
              ]}
              numberOfLines={2}
            >
              {item.description}
            </ThemedText>
          ) : null}

          {/* Details */}
          <View style={styles.detailsRow}>
            <Ionicons
              name="location-outline"
              size={16}
              color={theme.colors.textSecondary}
            />
            <ThemedText
              variant="caption"
              color="secondary"
              style={styles.detailText}
              numberOfLines={1}
            >
              {item.address}
            </ThemedText>
          </View>

          {item.phone ? (
            <View style={styles.detailsRow}>
              <Ionicons
                name="call-outline"
                size={16}
                color={theme.colors.textSecondary}
              />
              <ThemedText
                variant="caption"
                color="secondary"
                style={styles.detailText}
              >
                {item.phone}
              </ThemedText>
            </View>
          ) : null}

          <View style={styles.detailsRow}>
            <Ionicons
              name="time-outline"
              size={16}
              color={theme.colors.textSecondary}
            />
            <ThemedText
              variant="caption"
              color="secondary"
              style={styles.detailText}
            >
              Submitted: {new Date(item.created_at).toLocaleDateString()}
            </ThemedText>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <SimplePressable
              style={[
                styles.actionButton,
                { backgroundColor: theme.colors.success },
              ]}
              onPress={() => handleApprove(item)}
              disabled={isProcessing}
            >
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={theme.colors.textInverse}
              />
              <ThemedText
                variant="body"
                weight="semiBold"
                style={[
                  styles.actionButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Approve
              </ThemedText>
            </SimplePressable>

            <SimplePressable
              style={[
                styles.actionButton,
                { backgroundColor: theme.colors.error },
              ]}
              onPress={() => handleRejectClick(item)}
              disabled={isProcessing}
            >
              <Ionicons
                name="close-circle"
                size={20}
                color={theme.colors.textInverse}
              />
              <ThemedText
                variant="body"
                weight="semiBold"
                style={[
                  styles.actionButtonText,
                  { color: theme.colors.textInverse },
                ]}
              >
                Reject
              </ThemedText>
            </SimplePressable>
          </View>
        </View>
      </View>
    </AnimatedCard>
  );

  if (isLoading) {
    return (
      <ScreenLayout
        noPadding
        style={{ backgroundColor: theme.colors.background }}
      >
        <PageHeader
          title="Pending Submissions"
          subtitle="Review new dining spot submissions"
          align="center"
          containerStyle={{
            borderBottomColor: theme.colors.border,
            paddingHorizontal: 16,
            paddingVertical: 14,
          }}
        />
        <AdminListSkeleton />
        {AlertComponent}
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      <PageHeader
        title="Pending Submissions"
        subtitle="Review new dining spot submissions"
        align="center"
        containerStyle={{
          borderBottomColor: theme.colors.border,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />

      {/* Content */}
      {AlertComponent}
      {submissions.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.primary}
            />
          }
        >
          <EmptyState
            variant="empty"
            icon="checkmark-done-circle-outline"
            title="All caught up"
            description="No pending restaurant submissions at the moment."
            compact
          />
        </ScrollView>
      ) : (
        <FlashList
          data={submissions}
          renderItem={renderSubmissionItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.primary}
            />
          }
          {...FLASHLIST_CONFIG}
        />
      )}

      {/* Reject Modal */}
      <Modal
        visible={showRejectModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRejectModal(false)}
      >
        <KeyboardAvoidingView
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.colors.overlay },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View
            style={[
              styles.modalContent,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <ThemedText variant="title" weight="bold" style={styles.modalTitle}>
              Reject Submission
            </ThemedText>

            {selectedSubmission ? (
              <ThemedText
                variant="body"
                color="secondary"
                align="center"
                style={styles.modalSubtitle}
              >
                {selectedSubmission.name}
              </ThemedText>
            ) : null}

            <ThemedText variant="subtitle" style={styles.modalLabel}>
              Rejection Reason *
            </ThemedText>
            <TextInput
              style={[
                styles.reasonInput,
                {
                  backgroundColor: theme.colors.background,
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                },
              ]}
              value={rejectionReason}
              onChangeText={setRejectionReason}
              placeholder="Provide a reason for rejection..."
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <View style={styles.modalButtons}>
              <SimplePressable
                style={[
                  styles.modalButton,
                  { backgroundColor: theme.colors.background },
                ]}
                onPress={() => setShowRejectModal(false)}
                disabled={isProcessing}
              >
                <ThemedText
                  variant="body"
                  weight="semiBold"
                  style={[styles.modalButtonText, { color: theme.colors.text }]}
                >
                  Cancel
                </ThemedText>
              </SimplePressable>

              <SimplePressable
                style={[
                  styles.modalButton,
                  { backgroundColor: theme.colors.error },
                ]}
                onPress={handleRejectConfirm}
                disabled={isProcessing || !rejectionReason.trim()}
              >
                {isProcessing ? (
                  <ActivityIndicator color={theme.colors.textInverse} />
                ) : (
                  <ThemedText
                    variant="body"
                    weight="semiBold"
                    style={[
                      styles.modalButtonTextPrimary,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    Reject
                  </ThemedText>
                )}
              </SimplePressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: DesignTokens.spacing.base,
  },
  submissionCard: {
    marginBottom: DesignTokens.spacing.base,
    borderRadius: DesignTokens.radius.md,
    overflow: "hidden",
  },
  submissionImage: {
    width: "100%",
    height: 200,
  },
  submissionContent: {
    padding: DesignTokens.spacing.base,
  },
  submissionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: DesignTokens.spacing.sm,
  },
  submissionName: {
    flex: 1,
    marginRight: 8,
  },
  categoryBadge: {
    paddingHorizontal: DesignTokens.spacing.md,
    paddingVertical: DesignTokens.spacing.xs,
    borderRadius: DesignTokens.radius.md,
  },
  categoryText: {
    fontSize: DesignTokens.typography.fontSize.xs,
    fontWeight: "600",
  },
  description: {
    fontSize: DesignTokens.typography.fontSize.sm,
    marginBottom: DesignTokens.spacing.md,
    lineHeight: 20,
  },
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: DesignTokens.spacing.sm,
  },
  detailText: {
    fontSize: DesignTokens.typography.fontSize.sm,
    marginLeft: DesignTokens.spacing.sm,
    flex: 1,
  },
  actionButtons: {
    flexDirection: "row",
    marginTop: DesignTokens.spacing.base,
    gap: DesignTokens.spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: DesignTokens.spacing.md,
    borderRadius: DesignTokens.radius.sm,
    gap: 6,
  },
  actionButtonText: {
    fontSize: DesignTokens.typography.fontSize.base,
    fontWeight: "600",
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: DesignTokens.spacing["2xl"],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: DesignTokens.spacing.lg,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    borderRadius: DesignTokens.radius.md,
    padding: DesignTokens.spacing.lg,
  },
  modalTitle: {
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: DesignTokens.typography.fontSize.base,
    marginBottom: DesignTokens.spacing.lg,
  },
  modalLabel: {
    fontSize: DesignTokens.typography.fontSize.sm,
    fontWeight: "600",
    marginBottom: DesignTokens.spacing.sm,
  },
  reasonInput: {
    borderWidth: 1,
    borderRadius: DesignTokens.radius.sm,
    padding: DesignTokens.spacing.md,
    fontSize: DesignTokens.typography.fontSize.base,
    minHeight: 100,
    marginBottom: DesignTokens.spacing.lg,
  },
  modalButtons: {
    flexDirection: "row",
    gap: DesignTokens.spacing.md,
  },
  modalButton: {
    flex: 1,
    paddingVertical: DesignTokens.spacing.md,
    borderRadius: DesignTokens.radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  modalButtonText: {
    fontSize: DesignTokens.typography.fontSize.base,
    fontWeight: "600",
  },
  modalButtonTextPrimary: {
    fontSize: DesignTokens.typography.fontSize.base,
    fontWeight: "600",
  },
});
