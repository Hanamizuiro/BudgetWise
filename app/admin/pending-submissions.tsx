import OptimizedImage from "@/components/common/OptimizedImage";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
    approveRestaurantSubmission,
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

export default function PendingSubmissionsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [isLoading, setIsLoading] = useState(true);
  const [submissions, setSubmissions] = useState<RestaurantSubmission[]>([]);
  const [selectedSubmission, setSelectedSubmission] =
    useState<RestaurantSubmission | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const submissionsRealtimeVersion = useRealtimeTableVersion(
    "restaurant_submissions",
  );

  const loadSubmissions = useCallback(async () => {
    try {
      logger.log("[PendingSubmissions] Loading submissions...");
      const data = await getPendingSubmissions();
      logger.log("[PendingSubmissions] Loaded submissions:", data.length);
      setSubmissions(data);
    } catch (error) {
      logger.error("[PendingSubmissions] Error loading submissions:", error);
      showAlert({
        title: "Couldn't Load Submissions",
        message:
          "Unable to fetch pending submissions. Please check your connection and try again.",
        buttons: [{ text: "OK" }],
      });
    } finally {
      setIsLoading(false);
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
    logger.log("[PendingSubmissions] Real-time event detected, reloading list...");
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
              const diningSpotId = await approveRestaurantSubmission(
                submission.id,
                user.id,
              );
              if (diningSpotId) {
                haptics.success();
                showAlert({
                  title: "Approved! 🎉",
                  message: `"${submission.name}" is now live on BudgetWise. The owner has been notified.`,
                  buttons: [{ text: "OK" }],
                });
                loadSubmissions(); // Reload list
              } else {
                haptics.error();
                showAlert({
                  title: "Approval Failed",
                  message:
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

  const renderSubmissionItem = ({ item }: { item: RestaurantSubmission }) => (
    <View
      style={[
        styles.submissionCard,
        { backgroundColor: theme.colors.surface, ...theme.shadows.sm },
      ]}
    >
      {/* Image */}
      {item.image_url && (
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
      )}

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
          {item.food_category && (
            <View
              style={[
                styles.categoryBadge,
                { backgroundColor: theme.colors.primary + "20" },
              ]}
            >
              <Text
                style={[styles.categoryText, { color: theme.colors.primary }]}
              >
                {item.food_category}
              </Text>
            </View>
          )}
        </View>

        {/* Description */}
        {item.description && (
          <Text
            style={[styles.description, { color: theme.colors.textSecondary }]}
            numberOfLines={2}
          >
            {item.description}
          </Text>
        )}

        {/* Details */}
        <View style={styles.detailsRow}>
          <Ionicons
            name="location-outline"
            size={16}
            color={theme.colors.textSecondary}
          />
          <Text
            style={[styles.detailText, { color: theme.colors.textSecondary }]}
            numberOfLines={1}
          >
            {item.address}
          </Text>
        </View>

        {item.phone && (
          <View style={styles.detailsRow}>
            <Ionicons
              name="call-outline"
              size={16}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.detailText, { color: theme.colors.textSecondary }]}
            >
              {item.phone}
            </Text>
          </View>
        )}

        <View style={styles.detailsRow}>
          <Ionicons
            name="time-outline"
            size={16}
            color={theme.colors.textSecondary}
          />
          <Text
            style={[styles.detailText, { color: theme.colors.textSecondary }]}
          >
            Submitted: {new Date(item.created_at).toLocaleDateString()}
          </Text>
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
            <Text
              style={[
                styles.actionButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Approve
            </Text>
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
            <Text
              style={[
                styles.actionButtonText,
                { color: theme.colors.textInverse },
              ]}
            >
              Reject
            </Text>
          </SimplePressable>
        </View>
      </View>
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
          <ThemedText
            variant="subtitle"
            weight="semiBold"
            style={styles.headerTitle}
          >
            Pending Submissions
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
      {/* Header */}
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
        <ThemedText
          variant="subtitle"
          weight="semiBold"
          style={styles.headerTitle}
        >
          Pending Submissions
        </ThemedText>
        <View style={styles.backButton} />
      </View>

      {/* Content */}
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
          <Ionicons
            name="checkmark-done-circle-outline"
            size={80}
            color={theme.colors.textSecondary}
          />
          <ThemedText
            variant="title"
            weight="semiBold"
            style={styles.emptyTitle}
          >
            All Caught Up!
          </ThemedText>
          <Text
            style={[styles.emptyText, { color: theme.colors.textSecondary }]}
          >
            No pending restaurant submissions at the moment
          </Text>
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

            {selectedSubmission && (
              <Text
                style={[
                  styles.modalSubtitle,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {selectedSubmission.name}
              </Text>
            )}

            <Text style={[styles.modalLabel, { color: theme.colors.text }]}>
              Rejection Reason *
            </Text>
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
                <Text
                  style={[styles.modalButtonText, { color: theme.colors.text }]}
                >
                  Cancel
                </Text>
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
                  <Text
                    style={[
                      styles.modalButtonTextPrimary,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    Reject
                  </Text>
                )}
              </SimplePressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {AlertComponent}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
  headerTitle: {
    flex: 1,
    textAlign: "center",
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: 16,
  },
  submissionCard: {
    marginBottom: 16,
    borderRadius: 12,
    overflow: "hidden",
  },
  submissionImage: {
    width: "100%",
    height: 200,
  },
  submissionContent: {
    padding: 16,
  },
  submissionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  submissionName: {
    flex: 1,
    marginRight: 8,
  },
  categoryBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: "600",
  },
  description: {
    fontSize: 14,
    marginBottom: 12,
    lineHeight: 20,
  },
  detailsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  detailText: {
    fontSize: 14,
    marginLeft: 8,
    flex: 1,
  },
  actionButtons: {
    flexDirection: "row",
    marginTop: 16,
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  emptyTitle: {
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 16,
    marginBottom: 20,
  },
  modalLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  reasonInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 100,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  modalButtonTextPrimary: {
    fontSize: 16,
    fontWeight: "600",
  },
});
