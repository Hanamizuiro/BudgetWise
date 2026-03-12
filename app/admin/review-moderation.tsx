import OptimizedImage from "@/components/common/OptimizedImage";
import { EmptyState } from "@/components/common/EmptyState";
import { AdminListSkeleton } from "@/components/features/dashboard/AdminOwnerSkeletons";
import { AnimatedCard } from "@/components/ui/motion";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScreenLayout } from "@/components/ui/ScreenLayout";
import { ThemedText } from "@/components/ui/ThemedComponents";
import { DesignTokens } from "@/constants/designTokens";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { checkIsAdmin } from "@/services/adminService";
import { type RealtimePayload } from "@/services/realtimeSync";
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
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SimplePressable } from "@/components/ui/ThemedPressable";

type FilterType = "all" | "visible" | "hidden";
type ReviewWithDiningSpot = ReviewWithProfile & {
  dining_spots?: { name?: string | null } | null;
};

export default function ReviewModerationScreen() {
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

  const applyLocalReviewPatch = useCallback(
    (reviewId: string, patch: Partial<ReviewWithProfile>) => {
      setReviews((prev) =>
        prev
          .map((review) =>
            review.id === reviewId
              ? {
                  ...review,
                  ...patch,
                }
              : review,
          )
          .filter((review) => {
            const isHidden = !!review.is_hidden;
            if (filter === "visible") return !isHidden;
            if (filter === "hidden") return isHidden;
            return true;
          }),
      );

      setSelectedReview((prev) =>
        prev?.id === reviewId
          ? {
              ...prev,
              ...patch,
            }
          : prev,
      );
    },
    [filter],
  );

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

  const applyRealtimeReviewPatch = useCallback(
    (payload: RealtimePayload) => {
      const nextRow = payload.new as Partial<ReviewWithProfile> | null;
      const previousRow = payload.old as Partial<ReviewWithProfile> | null;
      const reviewId = nextRow?.id ?? previousRow?.id;

      if (!reviewId) {
        if (page === 1) {
          void loadReviews();
        }
        return;
      }

      if (payload.eventType === "INSERT") {
        setTotalReviews((prev) => prev + 1);
        if (page === 1) {
          void loadReviews();
        }
        return;
      }

      if (payload.eventType === "DELETE") {
        setReviews((prev) => prev.filter((review) => review.id !== reviewId));
        setTotalReviews((prev) => Math.max(0, prev - 1));
        return;
      }

      let didPatchVisibleRow = false;
      const shouldHideRow = !!nextRow?.is_hidden;
      setReviews((prev) => {
        const next = prev
          .map((review) => {
            if (review.id !== reviewId) return review;
            didPatchVisibleRow = true;
            return { ...review, ...(nextRow || {}) };
          })
          .filter((review) => {
            const isHidden = !!review.is_hidden;
            if (filter === "visible") return !isHidden;
            if (filter === "hidden") return isHidden;
            return true;
          });
        return next;
      });

      setSelectedReview((prev) => {
        if (!prev || prev.id !== reviewId) return prev;
        if (payload.eventType === "DELETE") return null;
        if (shouldHideRow && filter === "visible") return null;
        return { ...prev, ...(nextRow || {}) };
      });

      if (!didPatchVisibleRow && page === 1) {
        void loadReviews();
      }
    },
    [filter, loadReviews, page],
  );

  useRealtimeRefresh({
    tables: ["reviews"],
    subscriptions: [{ table: "reviews" }],
    enabled: isAdmin,
    onRefresh: () => {},
    onEvent: applyRealtimeReviewPatch,
    shouldRefresh: () => false,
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
        const hiddenAt = new Date().toISOString();
        applyLocalReviewPatch(selectedReview.id, {
          is_hidden: true,
          moderation_reason: moderationReason,
          moderated_at: hiddenAt,
        });
        showAlert({
          title: "Success",
          message: "Review hidden successfully",
          buttons: [{ text: "OK" }],
        });
        setSelectedReview(null);
        setModerationReason("");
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
        applyLocalReviewPatch(selectedReview.id, {
          is_hidden: false,
          moderation_reason: null,
          moderated_at: new Date().toISOString(),
        });
        showAlert({
          title: "Success",
          message: "Review restored successfully",
          buttons: [{ text: "OK" }],
        });
        setSelectedReview(null);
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

    showAlert({
      title: "Delete Review",
      message:
        "This will permanently delete this review. This action cannot be undone.",
      buttons: [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsProcessing(true);
            try {
              const result = await adminDeleteReview(selectedReview.id);

              if (result.success) {
                setReviews((prev) =>
                  prev.filter((review) => review.id !== selectedReview.id),
                );
                setTotalReviews((prev) => Math.max(0, prev - 1));
                showAlert({
                  title: "Success",
                  message: "Review deleted successfully",
                  buttons: [{ text: "OK" }],
                });
                setSelectedReview(null);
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
    });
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
        applyLocalReviewPatch(selectedReview.id, {
          comment: editedComment,
          moderation_reason: moderationReason,
          moderated_at: new Date().toISOString(),
        });
        showAlert({
          title: "Success",
          message: "Review updated successfully",
          buttons: [{ text: "OK" }],
        });
        setSelectedReview(null);
        setEditMode(false);
        setEditedComment("");
        setModerationReason("");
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
        title="Review Moderation"
        subtitle="Manage all reviews"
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
          <EmptyState
            variant="empty"
            icon="chatbubbles-outline"
            title="No reviews found"
            description="Try a different filter or refresh."
            compact
          />
        ) : (
          reviews.map((review, index) => (
            <AnimatedCard key={review.id} delayIndex={index % 8}>
              <SimplePressable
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
                {review.is_hidden ? (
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
                    <ThemedText
                      variant="small"
                      weight="semiBold"
                      style={[
                        styles.hiddenBannerText,
                        { color: theme.colors.textInverse },
                      ]}
                    >
                      Hidden
                    </ThemedText>
                  </View>
                ) : null}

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
                      <ThemedText
                        variant="body"
                        weight="semiBold"
                        style={styles.userName}
                      >
                        {review.user_name || "Anonymous"}
                      </ThemedText>
                      <ThemedText
                        variant="caption"
                        color="secondary"
                        style={styles.restaurantName}
                        numberOfLines={1}
                      >
                        {(review as ReviewWithDiningSpot).dining_spots?.name ||
                          "Unknown Restaurant"}
                      </ThemedText>
                    </View>
                  </View>
                  {renderStars(review.rating)}
                </View>

                {review.title ? (
                  <ThemedText variant="subtitle" style={styles.reviewTitle}>
                    {review.title}
                  </ThemedText>
                ) : null}

                {review.comment ? (
                  <ThemedText
                    variant="body"
                    style={styles.reviewComment}
                    numberOfLines={3}
                  >
                    {review.comment}
                  </ThemedText>
                ) : null}

                <View style={styles.reviewFooter}>
                  <ThemedText
                    variant="caption"
                    color="secondary"
                    style={styles.reviewDate}
                  >
                    {formatDate(review.created_at)}
                  </ThemedText>
                  {review.is_verified ? (
                    <View style={styles.verifiedBadge}>
                      <Ionicons
                        name="checkmark-circle"
                        size={14}
                        color={theme.colors.success}
                      />
                      <ThemedText
                        variant="small"
                        weight="semiBold"
                        style={[
                          styles.verifiedText,
                          { color: theme.colors.success },
                        ]}
                      >
                        Verified
                      </ThemedText>
                    </View>
                  ) : null}
                </View>

                {review.moderation_reason ? (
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
                    <ThemedText
                      variant="small"
                      weight="medium"
                      style={[
                        styles.moderationNoteText,
                        { color: theme.colors.warning },
                      ]}
                    >
                      {review.moderation_reason}
                    </ThemedText>
                  </View>
                ) : null}
              </SimplePressable>
            </AnimatedCard>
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
        {selectedReview ? (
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
                    {selectedReview.title ? (
                      <ThemedText variant="subtitle" style={styles.reviewTitle}>
                        {selectedReview.title}
                      </ThemedText>
                    ) : null}
                    <ThemedText variant="body" style={styles.fullComment}>
                      {selectedReview.comment || "No comment provided"}
                    </ThemedText>
                  </>
                )}
              </View>

              {/* Photos */}
              {selectedReview.photo_urls &&
              selectedReview.photo_urls.length > 0 ? (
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
                    Photos ({selectedReview.photo_urls.length})
                  </ThemedText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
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
              ) : null}

              {/* Moderation Reason Input */}
              {editMode || selectedReview.is_hidden === false ? (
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
                    Moderation Reason{" "}
                    {editMode || !selectedReview.is_hidden ? "(Required)" : ""}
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
                    placeholder="Enter reason for this action..."
                    placeholderTextColor={theme.colors.textSecondary}
                    value={moderationReason}
                    onChangeText={setModerationReason}
                    multiline
                    numberOfLines={2}
                  />
                </View>
              ) : null}

              {/* Existing Moderation Info */}
              {selectedReview.moderation_reason && !editMode ? (
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: theme.colors.warningBackground },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    style={[
                      styles.detailLabel,
                      { color: theme.colors.warning },
                    ]}
                  >
                    Previous Moderation Action
                  </ThemedText>
                  <ThemedText
                    variant="body"
                    style={{ color: theme.colors.warning, marginTop: 4 }}
                  >
                    {selectedReview.moderation_reason}
                  </ThemedText>
                  {selectedReview.moderated_at ? (
                    <ThemedText
                      variant="small"
                      style={{
                        color: theme.colors.warning,
                        marginTop: 4,
                      }}
                    >
                      {formatDate(selectedReview.moderated_at)}
                    </ThemedText>
                  ) : null}
                </View>
              ) : null}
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
        ) : null}
      </Modal>
    </ScreenLayout>
  );
}

const createStyles = (
  theme: { colors: Record<string, string> },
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
      padding: isCompact ? DesignTokens.spacing.base : DesignTokens.spacing.lg,
    },
    filterContainer: {
      flexDirection: "row",
      gap: DesignTokens.spacing.sm,
      marginBottom: DesignTokens.spacing.base,
    },
    filterTab: {
      flex: 1,
      paddingVertical: DesignTokens.spacing.sm + 2,
      paddingHorizontal: DesignTokens.spacing.md,
      borderRadius: DesignTokens.radius.sm,
      borderWidth: 1,
      alignItems: "center",
    },
    filterTabText: {
      fontSize: DesignTokens.typography.fontSize.sm,
      fontWeight: "500",
    },
    reviewCount: {
      fontSize: DesignTokens.typography.fontSize.sm,
      marginBottom: DesignTokens.spacing.base,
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
      padding: isCompact ? DesignTokens.spacing.md : DesignTokens.spacing.base,
      borderRadius: DesignTokens.radius.md,
      marginBottom: DesignTokens.spacing.md,
      position: "relative",
      overflow: "hidden",
      minHeight: isCompact
        ? DesignTokens.density.compactCardMinHeight
        : DesignTokens.density.comfyCardMinHeight,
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
      gap: DesignTokens.spacing.xs + 2,
      marginTop: DesignTokens.spacing.md,
      padding: DesignTokens.spacing.sm,
      borderRadius: DesignTokens.radius.xs + 2,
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
