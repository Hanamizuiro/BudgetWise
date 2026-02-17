import OptimizedImage from "@/components/common/OptimizedImage";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { checkIsAdmin } from "@/services/adminService";
import {
  adminDeleteReview,
  adminEditReview,
  getAllReviewsForAdmin,
  hideReview,
  ReviewWithProfile,
  unhideReview,
} from "@/services/reviewsService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { logger } from "@/utils/logger";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
    View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type FilterType = "all" | "visible" | "hidden";

export default function ReviewModerationScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const insets = useSafeAreaInsets();

  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reviews, setReviews] = useState<ReviewWithProfile[]>([]);
  const [totalReviews, setTotalReviews] = useState(0);
  const [filter, setFilter] = useState<FilterType>("all");
  const [page, setPage] = useState(1);
  const [selectedReview, setSelectedReview] =
    useState<ReviewWithProfile | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editedComment, setEditedComment] = useState("");
  const [moderationReason, setModerationReason] = useState("");

  const loadReviews = useCallback(async () => {
    try {
      const includeHidden = filter === "all" || filter === "hidden";

      const result = await getAllReviewsForAdmin({
        includeHidden,
        page,
        pageSize: 20,
      });

      // Filter client-side for visible/hidden when needed
      let filteredData = result.data;
      if (filter === "visible") {
        filteredData = result.data.filter((r) => !r.is_hidden);
      } else if (filter === "hidden") {
        filteredData = result.data.filter((r) => r.is_hidden);
      }

      setReviews(filteredData);
      setTotalReviews(result.total);
    } catch (error) {
      logger.error("[ReviewModeration] Error loading reviews:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filter, page]);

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
    loadReviews();
  }, [user, showAlert, router, loadReviews]);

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
      setPage(1);
      loadReviews();
    }
  }, [filter, isAdmin, loadReviews]);

  useRealtimeRefresh({
    tables: ["reviews"],
    enabled: isAdmin,
    onRefresh: () => {
      logger.log(
        "[ReviewModeration] Real-time review event detected, reloading list...",
      );
      loadReviews();
    },
  });

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadReviews();
  };

  const handleHideReview = async () => {
    if (!selectedReview) return;

    if (!moderationReason.trim()) {
      showAlert({
        title: "Reason Required",
        message: "Please provide a reason for hiding this review",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsProcessing(true);
    try {
      const result = await hideReview(selectedReview.id, moderationReason);

      if (result.success) {
        showAlert({
          title: "Success",
          message: "Review hidden successfully",
          buttons: [{ text: "OK" }],
        });
        setSelectedReview(null);
        setModerationReason("");
        loadReviews();
      } else {
        showAlert({
          title: "Error",
          message: result.error || "Failed to hide review",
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

  const handleUnhideReview = async () => {
    if (!selectedReview) return;

    setIsProcessing(true);
    try {
      const result = await unhideReview(selectedReview.id);

      if (result.success) {
        showAlert({
          title: "Success",
          message: "Review restored successfully",
          buttons: [{ text: "OK" }],
        });
        setSelectedReview(null);
        loadReviews();
      } else {
        showAlert({
          title: "Error",
          message: result.error || "Failed to restore review",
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

  const handleDeleteReview = async () => {
    if (!selectedReview) return;

    Alert.alert(
      "Delete Review",
      "This will permanently delete this review. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsProcessing(true);
            try {
              const result = await adminDeleteReview(selectedReview.id);

              if (result.success) {
                showAlert({
                  title: "Success",
                  message: "Review deleted successfully",
                  buttons: [{ text: "OK" }],
                });
                setSelectedReview(null);
                loadReviews();
              } else {
                showAlert({
                  title: "Error",
                  message: result.error || "Failed to delete review",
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
    );
  };

  const handleSaveEdit = async () => {
    if (!selectedReview) return;

    if (!moderationReason.trim()) {
      showAlert({
        title: "Reason Required",
        message: "Please provide a reason for editing this review",
        buttons: [{ text: "OK" }],
      });
      return;
    }

    setIsProcessing(true);
    try {
      const result = await adminEditReview(
        selectedReview.id,
        { comment: editedComment },
        moderationReason,
      );

      if (result.success) {
        showAlert({
          title: "Success",
          message: "Review updated successfully",
          buttons: [{ text: "OK" }],
        });
        setSelectedReview(null);
        setEditMode(false);
        setEditedComment("");
        setModerationReason("");
        loadReviews();
      } else {
        showAlert({
          title: "Error",
          message: result.error || "Failed to update review",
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

  const openEditMode = () => {
    if (selectedReview) {
      setEditedComment(selectedReview.comment || "");
      setEditMode(true);
    }
  };

  const closeModal = () => {
    setSelectedReview(null);
    setEditMode(false);
    setEditedComment("");
    setModerationReason("");
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const renderStars = (rating: number) => {
    return (
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Ionicons
            key={star}
            name={star <= rating ? "star" : "star-outline"}
            size={16}
            color={theme.colors.accent}
          />
        ))}
      </View>
    );
  };

  if (!isAdmin || isLoading) {
    return (
      <ScreenLayout centered>
        {AlertComponent}
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text
            style={[styles.loadingText, { color: theme.colors.textSecondary }]}
          >
            {isLoading ? "Loading reviews..." : "Checking access..."}
          </Text>
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout style={styles.container} edges={["top"]} noPadding>
      {AlertComponent}

      {/* Header */}
      <View
        style={[
          styles.header,
          {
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
          <ThemedText variant="h3">Review Moderation</ThemedText>
          <ThemedText
            variant="caption"
            style={{ color: theme.colors.textSecondary }}
          >
            Manage all reviews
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
        {/* Filter Tabs */}
        <View style={styles.filterContainer}>
          {(["all", "visible", "hidden"] as FilterType[]).map(
            (filterOption) => (
              <SimplePressable
                key={filterOption}
                style={[
                  styles.filterTab,
                  {
                    backgroundColor:
                      filter === filterOption
                        ? theme.colors.primary
                        : theme.colors.surface,
                    borderColor:
                      filter === filterOption
                        ? theme.colors.primary
                        : theme.colors.border,
                  },
                ]}
                onPress={() => setFilter(filterOption)}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    {
                      color:
                        filter === filterOption
                          ? theme.colors.textInverse
                          : theme.colors.text,
                    },
                  ]}
                >
                  {filterOption === "all"
                    ? "All Reviews"
                    : filterOption === "visible"
                      ? "Visible"
                      : "Hidden"}
                </Text>
              </SimplePressable>
            ),
          )}
        </View>

        {/* Reviews Count */}
        <Text
          style={[styles.reviewCount, { color: theme.colors.textSecondary }]}
        >
          {totalReviews} total reviews
        </Text>

        {/* Reviews List */}
        {reviews.length === 0 ? (
          <View
            style={[
              styles.emptyState,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Ionicons
              name="chatbubbles-outline"
              size={48}
              color={theme.colors.textSecondary}
            />
            <Text
              style={[styles.emptyText, { color: theme.colors.textSecondary }]}
            >
              No reviews found
            </Text>
          </View>
        ) : (
          reviews.map((review) => (
            <SimplePressable
              key={review.id}
              style={[
                styles.reviewCard,
                {
                  backgroundColor: theme.colors.surface,
                  ...theme.shadows.sm,
                  opacity: review.is_hidden ? 0.7 : 1,
                },
              ]}
              onPress={() => setSelectedReview(review)}
            >
              {review.is_hidden && (
                <View
                  style={[
                    styles.hiddenBanner,
                    { backgroundColor: theme.colors.warning },
                  ]}
                >
                  <Ionicons
                    name="eye-off"
                    size={12}
                    color={theme.colors.textInverse}
                  />
                  <Text
                    style={[
                      styles.hiddenBannerText,
                      { color: theme.colors.textInverse },
                    ]}
                  >
                    Hidden
                  </Text>
                </View>
              )}

              <View style={styles.reviewHeader}>
                <View style={styles.userInfo}>
                  {review.user_avatar ? (
                    <OptimizedImage
                      source={review.user_avatar}
                      style={styles.avatar}
                      recyclingKey={`admin-avatar-${review.id}`}
                      fallbackIcon="person"
                    />
                  ) : (
                    <View
                      style={[
                        styles.avatarPlaceholder,
                        { backgroundColor: theme.colors.primary + "30" },
                      ]}
                    >
                      <Ionicons
                        name="person"
                        size={20}
                        color={theme.colors.primary}
                      />
                    </View>
                  )}
                  <View style={styles.userDetails}>
                    <Text
                      style={[styles.userName, { color: theme.colors.text }]}
                    >
                      {review.user_name || "Anonymous"}
                    </Text>
                    <Text
                      style={[
                        styles.restaurantName,
                        { color: theme.colors.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {(review as any).dining_spots?.name ||
                        "Unknown Restaurant"}
                    </Text>
                  </View>
                </View>
                {renderStars(review.rating)}
              </View>

              {review.title && (
                <Text
                  style={[styles.reviewTitle, { color: theme.colors.text }]}
                >
                  {review.title}
                </Text>
              )}

              {review.comment && (
                <Text
                  style={[styles.reviewComment, { color: theme.colors.text }]}
                  numberOfLines={3}
                >
                  {review.comment}
                </Text>
              )}

              <View style={styles.reviewFooter}>
                <Text
                  style={[
                    styles.reviewDate,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {formatDate(review.created_at)}
                </Text>
                {review.is_verified && (
                  <View style={styles.verifiedBadge}>
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={theme.colors.success}
                    />
                    <Text
                      style={[
                        styles.verifiedText,
                        { color: theme.colors.success },
                      ]}
                    >
                      Verified
                    </Text>
                  </View>
                )}
              </View>

              {review.moderation_reason && (
                <View
                  style={[
                    styles.moderationNote,
                    { backgroundColor: theme.colors.warningBackground },
                  ]}
                >
                  <Ionicons
                    name="warning"
                    size={14}
                    color={theme.colors.warning}
                  />
                  <Text
                    style={[
                      styles.moderationNoteText,
                      { color: theme.colors.warning },
                    ]}
                  >
                    {review.moderation_reason}
                  </Text>
                </View>
              )}
            </SimplePressable>
          ))
        )}
      </ScrollView>

      {/* Review Detail Modal */}
      <Modal
        visible={!!selectedReview}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeModal}
      >
        {selectedReview && (
          <View
            style={[
              styles.modalContainer,
              { backgroundColor: theme.colors.background },
            ]}
          >
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: theme.colors.border },
              ]}
            >
              <SimplePressable onPress={closeModal} style={styles.modalClose}>
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </SimplePressable>
              <ThemedText variant="h3">
                {editMode ? "Edit Review" : "Review Details"}
              </ThemedText>
              <View style={{ width: 40 }} />
            </View>

            <ScrollView style={styles.modalContent}>
              {/* User Info */}
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <View style={styles.reviewHeader}>
                  <View style={styles.userInfo}>
                    {selectedReview.user_avatar ? (
                      <OptimizedImage
                        source={selectedReview.user_avatar}
                        style={styles.avatar}
                        recyclingKey={`admin-detail-avatar-${selectedReview.id}`}
                        fallbackIcon="person"
                      />
                    ) : (
                      <View
                        style={[
                          styles.avatarPlaceholder,
                          { backgroundColor: theme.colors.primary + "30" },
                        ]}
                      >
                        <Ionicons
                          name="person"
                          size={20}
                          color={theme.colors.primary}
                        />
                      </View>
                    )}
                    <View style={styles.userDetails}>
                      <Text
                        style={[styles.userName, { color: theme.colors.text }]}
                      >
                        {selectedReview.user_name || "Anonymous"}
                      </Text>
                      <Text
                        style={[
                          styles.reviewDate,
                          { color: theme.colors.textSecondary },
                        ]}
                      >
                        {formatDate(selectedReview.created_at)}
                      </Text>
                    </View>
                  </View>
                  {renderStars(selectedReview.rating)}
                </View>
              </View>

              {/* Review Content */}
              <View
                style={[
                  styles.detailCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                {editMode ? (
                  <>
                    <Text
                      style={[
                        styles.detailLabel,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Edit Review Content
                    </Text>
                    <TextInput
                      style={[
                        styles.editInput,
                        {
                          backgroundColor: theme.colors.background,
                          color: theme.colors.text,
                          borderColor: theme.colors.border,
                        },
                      ]}
                      value={editedComment}
                      onChangeText={setEditedComment}
                      multiline
                      numberOfLines={6}
                      textAlignVertical="top"
                    />
                  </>
                ) : (
                  <>
                    {selectedReview.title && (
                      <Text
                        style={[
                          styles.reviewTitle,
                          { color: theme.colors.text },
                        ]}
                      >
                        {selectedReview.title}
                      </Text>
                    )}
                    <Text
                      style={[styles.fullComment, { color: theme.colors.text }]}
                    >
                      {selectedReview.comment || "No comment provided"}
                    </Text>
                  </>
                )}
              </View>

              {/* Photos */}
              {selectedReview.photo_urls &&
                selectedReview.photo_urls.length > 0 && (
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
                      Photos ({selectedReview.photo_urls.length})
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                    >
                      {selectedReview.photo_urls.map((url, index) => (
                        <OptimizedImage
                          key={index}
                          source={url}
                          style={styles.reviewPhoto}
                          contentFit="cover"
                          recyclingKey={`admin-photo-${selectedReview.id}-${index}`}
                          fallbackIcon="image-outline"
                        />
                      ))}
                    </ScrollView>
                  </View>
                )}

              {/* Moderation Reason Input */}
              {(editMode || selectedReview.is_hidden === false) && (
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
                    Moderation Reason{" "}
                    {editMode || !selectedReview.is_hidden ? "(Required)" : ""}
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
                    placeholder="Enter reason for this action..."
                    placeholderTextColor={theme.colors.textSecondary}
                    value={moderationReason}
                    onChangeText={setModerationReason}
                    multiline
                    numberOfLines={2}
                  />
                </View>
              )}

              {/* Existing Moderation Info */}
              {selectedReview.moderation_reason && !editMode && (
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.warningBackground },
                  ]}
                >
                  <Text
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.warning },
                    ]}
                  >
                    Previous Moderation Action
                  </Text>
                  <Text style={{ color: theme.colors.warning, marginTop: 4 }}>
                    {selectedReview.moderation_reason}
                  </Text>
                  {selectedReview.moderated_at && (
                    <Text
                      style={{
                        color: theme.colors.warning,
                        fontSize: 12,
                        marginTop: 4,
                      }}
                    >
                      {formatDate(selectedReview.moderated_at)}
                    </Text>
                  )}
                </View>
              )}
            </ScrollView>

            {/* Action Buttons */}
            <View
              style={[
                styles.modalFooter,
                { borderTopColor: theme.colors.border },
              ]}
            >
              {editMode ? (
                <>
                  <SimplePressable
                    style={[
                      styles.footerButton,
                      { backgroundColor: theme.colors.backgroundSecondary },
                    ]}
                    onPress={() => {
                      setEditMode(false);
                      setEditedComment("");
                    }}
                    disabled={isProcessing}
                  >
                    <Text
                      style={[
                        styles.footerButtonText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      Cancel
                    </Text>
                  </SimplePressable>
                  <SimplePressable
                    style={[
                      styles.footerButton,
                      { backgroundColor: theme.colors.infoBackground },
                    ]}
                    onPress={handleSaveEdit}
                    disabled={isProcessing}
                  >
                    {isProcessing ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.colors.info}
                      />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark"
                          size={20}
                          color={theme.colors.info}
                        />
                        <Text
                          style={[
                            styles.footerButtonText,
                            { color: theme.colors.info },
                          ]}
                        >
                          Save Changes
                        </Text>
                      </>
                    )}
                  </SimplePressable>
                </>
              ) : (
                <>
                  <SimplePressable
                    style={[
                      styles.actionIconButton,
                      { backgroundColor: theme.colors.infoBackground },
                    ]}
                    onPress={openEditMode}
                    disabled={isProcessing}
                  >
                    <Ionicons
                      name="pencil"
                      size={20}
                      color={theme.colors.info}
                    />
                  </SimplePressable>

                  {selectedReview.is_hidden ? (
                    <SimplePressable
                      style={[
                        styles.footerButton,
                        {
                          backgroundColor: theme.colors.successBackground,
                          flex: 1,
                        },
                      ]}
                      onPress={handleUnhideReview}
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
                            name="eye"
                            size={20}
                            color={theme.colors.success}
                          />
                          <Text
                            style={[
                              styles.footerButtonText,
                              { color: theme.colors.success },
                            ]}
                          >
                            Restore Review
                          </Text>
                        </>
                      )}
                    </SimplePressable>
                  ) : (
                    <SimplePressable
                      style={[
                        styles.footerButton,
                        {
                          backgroundColor: theme.colors.warningBackground,
                          flex: 1,
                        },
                      ]}
                      onPress={handleHideReview}
                      disabled={isProcessing}
                    >
                      {isProcessing ? (
                        <ActivityIndicator
                          size="small"
                          color={theme.colors.warning}
                        />
                      ) : (
                        <>
                          <Ionicons
                            name="eye-off"
                            size={20}
                            color={theme.colors.warning}
                          />
                          <Text
                            style={[
                              styles.footerButtonText,
                              { color: theme.colors.warning },
                            ]}
                          >
                            Hide Review
                          </Text>
                        </>
                      )}
                    </SimplePressable>
                  )}

                  <SimplePressable
                    style={[
                      styles.actionIconButton,
                      { backgroundColor: theme.colors.errorBackground },
                    ]}
                    onPress={handleDeleteReview}
                    disabled={isProcessing}
                  >
                    <Ionicons
                      name="trash"
                      size={20}
                      color={theme.colors.error}
                    />
                  </SimplePressable>
                </>
              )}
            </View>
          </View>
        )}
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
    marginTop: 16,
    fontSize: 16,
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
    padding: 20,
  },
  filterContainer: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
  },
  filterTabText: {
    fontSize: 14,
    fontWeight: "500",
  },
  reviewCount: {
    fontSize: 14,
    marginBottom: 16,
  },
  emptyState: {
    padding: 40,
    borderRadius: 12,
    alignItems: "center",
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
  },
  reviewCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    position: "relative",
    overflow: "hidden",
  },
  hiddenBanner: {
    position: "absolute",
    top: 0,
    right: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomLeftRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  hiddenBannerText: {
    fontSize: 11,
    fontWeight: "600",
  },
  reviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  userDetails: {
    marginLeft: 12,
    flex: 1,
  },
  userName: {
    fontSize: 15,
    fontWeight: "600",
  },
  restaurantName: {
    fontSize: 13,
    marginTop: 2,
  },
  starsContainer: {
    flexDirection: "row",
    gap: 2,
  },
  reviewTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },
  reviewComment: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  reviewFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reviewDate: {
    fontSize: 12,
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: "500",
  },
  moderationNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    padding: 8,
    borderRadius: 6,
  },
  moderationNoteText: {
    fontSize: 12,
    flex: 1,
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
  detailLabel: {
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 8,
  },
  fullComment: {
    fontSize: 15,
    lineHeight: 22,
  },
  editInput: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 14,
    minHeight: 120,
  },
  reasonInput: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 14,
    minHeight: 60,
    textAlignVertical: "top",
  },
  reviewPhoto: {
    width: 120,
    height: 120,
    borderRadius: 8,
    marginRight: 8,
  },
  modalFooter: {
    flexDirection: "row",
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
  },
  footerButton: {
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
  actionIconButton: {
    width: 48,
    height: 48,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});

