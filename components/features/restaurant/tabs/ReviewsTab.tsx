import EmptyState from "@/components/common/EmptyState";
import OptimizedImage from "@/components/common/OptimizedImage";
import ReportModal from "@/components/common/ReportModal";
import { ReviewsTabSkeleton } from "@/components/features/restaurant/tabs/TabSkeletons";
import ReviewSortSelector from "@/components/features/reviews/ReviewSortSelector";
import ReviewVoteButtons from "@/components/features/reviews/ReviewVoteButtons";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { AnimatedCard } from "@/components/ui/motion";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import { useAuth } from "@/contexts/AuthContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { type RealtimePayload } from "@/services/realtimeSync";
import {
  deleteReviewReply,
  deleteReview,
  getCurrentUserReviewReplyPermissionForSpot,
  getRestaurantReviewsSorted,
  ReviewSortOption,
  ReviewWithProfile,
  upsertReviewReply,
} from "@/services/reviewsService";
import { useNetworkCompat as useNetwork } from "@/stores/networkStore";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

interface ReviewsTabProps {
  restaurantId: string;
  onWriteReview: (existingReview?: ReviewWithProfile) => void;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
  refreshTrigger?: number; // Used to trigger refresh when reviews are updated
  scrollEnabled?: boolean;
  spotType?: "dining" | "campus_service";
}

export default function ReviewsTab({
  restaurantId,
  onWriteReview,
  useBottomSheet = true,
  refreshTrigger,
  scrollEnabled = true,
  spotType = "dining",
}: ReviewsTabProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { isOnline } = useNetwork();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [reviews, setReviews] = useState<ReviewWithProfile[]>([]);
  const [userReview, setUserReview] = useState<ReviewWithProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<ReviewSortOption>("newest");
  const [selectedReviewForReport, setSelectedReviewForReport] =
    useState<ReviewWithProfile | null>(null);
  const [replyPermission, setReplyPermission] = useState<{
    allowed: boolean;
    role?: "admin" | "owner" | "collaborator";
  }>({ allowed: false });
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);

  const palette = useMemo(
    () => ({
      canvas: theme.colors.surface,
      cardSurface: theme.colors.surfaceVariant,
      cardBorder: theme.colors.border,
      subtleSurface: theme.colors.surfaceVariant,
      photoPlaceholder: theme.colors.surfaceVariant,
    }),
    [theme.colors.surface, theme.colors.surfaceVariant, theme.colors.border],
  );

  const fetchReviews = useCallback(async () => {
    try {
      const reviewsData = await getRestaurantReviewsSorted(
        restaurantId,
        sortBy,
      );

      // Separate user's review from others
      if (user) {
        const userReviewData = reviewsData.find((r) => r.user_id === user.id);
        const otherReviews = reviewsData.filter((r) => r.user_id !== user.id);

        setUserReview(userReviewData || null);
        setReviews(otherReviews);
      } else {
        setUserReview(null);
        setReviews(reviewsData);
      }
    } catch (error) {
      logger.error("[ReviewsTab] Error fetching reviews:", error);
    } finally {
      setLoading(false);
    }
  }, [restaurantId, user, sortBy]);

  const loadReplyPermission = useCallback(async () => {
    if (!user) {
      setReplyPermission({ allowed: false });
      return;
    }

    const permission = await getCurrentUserReviewReplyPermissionForSpot(
      restaurantId,
      spotType,
    );

    setReplyPermission({ allowed: permission.allowed, role: permission.role });
  }, [restaurantId, spotType, user]);

  // Use standardized pull-to-refresh with haptic feedback
  const { isRefreshing: refreshing, handleRefresh } =
    usePullToRefresh(fetchReviews);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  useEffect(() => {
    loadReplyPermission();
  }, [loadReplyPermission]);

  // Fetch reviews when refreshTrigger changes
  useEffect(() => {
    if (refreshTrigger !== undefined) {
      fetchReviews();
    }
  }, [refreshTrigger, fetchReviews]);

  const onReviewRealtimeEvent = useCallback(
    (payload: RealtimePayload) => {
      logger.log(
        "[ReviewsTab] Review changed, refreshing reviews:",
        payload.eventType,
      );

      const changedReview = (payload.new ||
        payload.old) as ReviewWithProfile | null;
      if (!changedReview) return;

      const isRelevant =
        changedReview.dining_spot_id === restaurantId ||
        changedReview.campus_service_id === restaurantId;

      if (!isRelevant) return;

      if (user && changedReview.user_id === user.id) {
        setUserReview((prev) =>
          payload.eventType === "DELETE"
            ? null
            : changedReview.is_hidden || changedReview.is_visible === false
              ? null
              : {
                  ...(prev || {}),
                  ...changedReview,
                },
        );
        return;
      }

      setReviews((prev) => {
        if (payload.eventType === "DELETE") {
          return prev.filter((review) => review.id !== changedReview.id);
        }

        if (changedReview.is_hidden || changedReview.is_visible === false) {
          return prev.filter((review) => review.id !== changedReview.id);
        }

        const existingIndex = prev.findIndex(
          (review) => review.id === changedReview.id,
        );
        if (existingIndex >= 0) {
          const next = [...prev];
          next[existingIndex] = {
            ...next[existingIndex],
            ...changedReview,
          };
          return next;
        }

        return [changedReview, ...prev];
      });
    },
    [restaurantId, user],
  );

  const shouldRefreshReviews = useCallback(
    (payload: RealtimePayload) => {
      const reviewData = (payload.new || payload.old) as {
        dining_spot_id?: string | null;
        campus_service_id?: string | null;
      } | null;
      return !!(
        reviewData &&
        (reviewData.dining_spot_id === restaurantId ||
          reviewData.campus_service_id === restaurantId)
      );
    },
    [restaurantId],
  );

  useRealtimeRefresh({
    tables: [],
    enabled: !!restaurantId,
    debounceMs: 180,
    subscriptions: [{ table: "reviews" }],
    onEvent: onReviewRealtimeEvent,
    shouldRefresh: shouldRefreshReviews,
    onRefresh: () => {
      void fetchReviews();
    },
  });

  const handleDeleteReview = useCallback(
    async (reviewId: string) => {
      haptics.warning();
      showAlert({
        title: "Delete Your Review?",
        message:
          "This will permanently remove your review and rating. This action cannot be undone.",
        buttons: [
          { text: "Keep", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async () => {
              try {
                const result = await deleteReview(reviewId);
                if (!result.success) {
                  throw new Error(result.error || "Delete failed");
                }
                haptics.success();
                showAlert({
                  title: "Review Deleted",
                  message: "Your review has been removed.",
                  buttons: [{ text: "OK" }],
                });
                fetchReviews();
              } catch (error) {
                logger.error("[ReviewsTab] Error deleting review:", error);
                haptics.error();
                showAlert({
                  title: "Couldn't Delete Review",
                  message:
                    "Something went wrong. Please check your connection and try again.",
                  buttons: [{ text: "OK" }],
                });
              }
            },
          },
        ],
      });
    },
    [showAlert, fetchReviews],
  );

  const handleReplySave = useCallback(
    async (review: ReviewWithProfile) => {
      const draft = (replyDrafts[review.id] ?? review.reply_text ?? "").trim();

      const optimisticReply: Partial<ReviewWithProfile> = {
        reply_text: draft,
        reply_author_role: replyPermission.role ?? "owner",
        reply_author_name: user?.user_metadata?.full_name || "You",
        reply_updated_at: new Date().toISOString(),
        reply_created_at: review.reply_created_at || new Date().toISOString(),
      };

      setReviews((prev) =>
        prev.map((item) =>
          item.id === review.id
            ? {
                ...item,
                ...optimisticReply,
              }
            : item,
        ),
      );

      setSavingReplyId(review.id);
      try {
        const result = await upsertReviewReply(review.id, draft);
        if (!result.success) {
          throw new Error(result.error || "Failed to save reply");
        }

        haptics.success();
        await fetchReviews();
      } catch (error) {
        setReviews((prev) =>
          prev.map((item) =>
            item.id === review.id
              ? {
                  ...item,
                  reply_text: review.reply_text,
                  reply_author_role: review.reply_author_role,
                  reply_author_name: review.reply_author_name,
                  reply_updated_at: review.reply_updated_at,
                  reply_created_at: review.reply_created_at,
                }
              : item,
          ),
        );
        logger.error("[ReviewsTab] Error saving reply:", error);
        haptics.error();
        showAlert({
          title: "Couldn't Save Reply",
          message:
            error instanceof Error
              ? error.message
              : "Please try again in a moment.",
          buttons: [{ text: "OK" }],
        });
      } finally {
        setSavingReplyId(null);
      }
    },
    [
      fetchReviews,
      replyDrafts,
      replyPermission.role,
      showAlert,
      user?.user_metadata?.full_name,
    ],
  );

  const handleReplyDelete = useCallback(
    async (reviewId: string) => {
      const previousReview =
        reviews.find((review) => review.id === reviewId) || null;

      setReviews((prev) =>
        prev.map((item) =>
          item.id === reviewId
            ? {
                ...item,
                reply_text: null,
                reply_author_id: null,
                reply_author_role: null,
                reply_author_name: null,
                reply_updated_at: new Date().toISOString(),
                reply_created_at: null,
              }
            : item,
        ),
      );

      setSavingReplyId(reviewId);
      try {
        const result = await deleteReviewReply(reviewId);
        if (!result.success) {
          throw new Error(result.error || "Failed to delete reply");
        }

        haptics.success();
        setReplyDrafts((prev) => ({ ...prev, [reviewId]: "" }));
        await fetchReviews();
      } catch (error) {
        if (previousReview) {
          setReviews((prev) =>
            prev.map((item) =>
              item.id === reviewId
                ? {
                    ...item,
                    reply_text: previousReview.reply_text,
                    reply_author_id: previousReview.reply_author_id,
                    reply_author_role: previousReview.reply_author_role,
                    reply_author_name: previousReview.reply_author_name,
                    reply_updated_at: previousReview.reply_updated_at,
                    reply_created_at: previousReview.reply_created_at,
                  }
                : item,
            ),
          );
        }
        logger.error("[ReviewsTab] Error deleting reply:", error);
        haptics.error();
        showAlert({
          title: "Couldn't Remove Reply",
          message:
            error instanceof Error
              ? error.message
              : "Please try again in a moment.",
          buttons: [{ text: "OK" }],
        });
      } finally {
        setSavingReplyId(null);
      }
    },
    [fetchReviews, reviews, showAlert],
  );

  const formatReplyRole = useCallback(
    (role?: string | null) => {
      switch (role) {
        case "admin":
          return "Admin";
        case "collaborator":
          return "Store Team";
        case "owner":
        default:
          return spotType === "campus_service" ? "Service Owner" : "Owner";
      }
    },
    [spotType],
  );

  const renderStars = useCallback((rating: number) => {
    return (
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Ionicons
            key={star}
            name={star <= rating ? "star" : "star-outline"}
            size={16}
            color="#FFC107"
          />
        ))}
      </View>
    );
  }, []);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const renderReview = useCallback(
    ({ item }: { item: ReviewWithProfile }) => {
      const isUserReview = user?.id === item.user_id;

      return (
        <AnimatedCard
          style={[
            styles.reviewCard,
            {
              backgroundColor: palette.cardSurface,
              borderColor: palette.cardBorder,
            },
          ]}
        >
          <View style={styles.reviewHeader}>
            <View style={styles.userInfo}>
              {item.user_avatar ? (
                <OptimizedImage
                  source={item.user_avatar}
                  style={styles.avatar}
                  usage="avatar"
                  recyclingKey={`avatar-${item.id}`}
                  fallbackIcon="person"
                />
              ) : (
                <View
                  style={[
                    styles.avatar,
                    styles.avatarPlaceholder,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Ionicons
                    name="person"
                    size={20}
                    color={theme.colors.textInverse}
                  />
                </View>
              )}
              <View style={styles.userDetails}>
                <Text style={[styles.userName, { color: theme.colors.text }]}>
                  {item.user_name || "Anonymous"}
                  {isUserReview && " (You)"}
                </Text>
                <Text
                  style={[
                    styles.reviewDate,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {formatDate(item.created_at)}
                </Text>
              </View>
            </View>

            {isUserReview && (
              <View style={styles.reviewActions}>
                <SimplePressable
                  onPress={() => onWriteReview(item)}
                  style={[
                    styles.actionIcon,
                    {
                      backgroundColor: palette.subtleSurface,
                      borderColor: palette.cardBorder,
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name="pencil-outline"
                    size={20}
                    color={theme.colors.primary}
                  />
                </SimplePressable>
                <SimplePressable
                  onPress={() => handleDeleteReview(item.id)}
                  style={[
                    styles.actionIcon,
                    {
                      backgroundColor: palette.subtleSurface,
                      borderColor: palette.cardBorder,
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="trash-outline" size={20} color="#EF5350" />
                </SimplePressable>
              </View>
            )}
            {!isUserReview && (
              <View style={styles.reviewActions}>
                <SimplePressable
                  onPress={() => setSelectedReviewForReport(item)}
                  style={[
                    styles.actionIcon,
                    {
                      backgroundColor: palette.subtleSurface,
                      borderColor: palette.cardBorder,
                    },
                  ]}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name="flag-outline"
                    size={18}
                    color={theme.colors.textSecondary}
                  />
                </SimplePressable>
              </View>
            )}
          </View>

          <View style={styles.ratingRow}>
            {renderStars(item.rating)}
            {item.visit_date && (
              <Text
                style={[
                  styles.visitDate,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Visited: {formatDate(item.visit_date)}
              </Text>
            )}
          </View>

          {item.title && (
            <Text style={[styles.reviewTitle, { color: theme.colors.text }]}>
              {item.title}
            </Text>
          )}

          {item.comment && (
            <Text
              style={[
                styles.reviewComment,
                { color: theme.colors.textSecondary },
              ]}
            >
              {item.comment}
            </Text>
          )}

          {item.reply_text && (
            <View
              style={[
                styles.replyCard,
                {
                  backgroundColor: theme.colors.backgroundSecondary,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.replyHeader}>
                <View style={styles.replyTitleRow}>
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={16}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[styles.replyTitle, { color: theme.colors.text }]}
                  >
                    {item.reply_author_name ||
                      formatReplyRole(item.reply_author_role)}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.replyMeta,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {formatReplyRole(item.reply_author_role)}
                </Text>
              </View>
              <Text
                style={[
                  styles.replyBody,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {item.reply_text}
              </Text>
            </View>
          )}

          {/* Photo Gallery */}
          {item.photo_urls && item.photo_urls.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.photoGallery}
              contentContainerStyle={styles.photoGalleryContent}
            >
              {item.photo_urls.map((photoUrl, index) => (
                <OptimizedImage
                  key={index}
                  source={photoUrl}
                  style={[
                    styles.reviewPhoto,
                    { backgroundColor: palette.photoPlaceholder },
                  ]}
                  usage="thumbnail"
                  contentFit="cover"
                  recyclingKey={`review-photo-${item.id}-${index}`}
                  fallbackIcon="image-outline"
                />
              ))}
            </ScrollView>
          )}

          {/* Vote Buttons - Not for own review */}
          {!isUserReview && (
            <ReviewVoteButtons
              reviewId={item.id}
              helpfulCount={item.helpful_count || 0}
              unhelpfulCount={item.unhelpful_count || 0}
              userVote={item.user_vote}
              isOwnReview={isUserReview}
            />
          )}

          {replyPermission.allowed && (
            <View
              style={[
                styles.replyComposer,
                {
                  backgroundColor: theme.colors.backgroundSecondary,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.replyComposerLabel,
                  { color: theme.colors.text },
                ]}
              >
                {item.reply_text ? "Update reply" : "Reply as store"}
              </Text>
              <TextInput
                style={[
                  styles.replyInput,
                  {
                    color: theme.colors.text,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                placeholder="Write a helpful response to this review..."
                placeholderTextColor={theme.colors.textSecondary}
                multiline
                value={replyDrafts[item.id] ?? item.reply_text ?? ""}
                onChangeText={(value) =>
                  setReplyDrafts((prev) => ({ ...prev, [item.id]: value }))
                }
                textAlignVertical="top"
              />
              <View style={styles.replyActionsRow}>
                {item.reply_text ? (
                  <SimplePressable
                    onPress={() => handleReplyDelete(item.id)}
                    style={[
                      styles.replyDeleteButton,
                      { borderColor: theme.colors.error },
                    ]}
                    disabled={savingReplyId === item.id}
                  >
                    <Text
                      style={[
                        styles.replyDeleteText,
                        { color: theme.colors.error },
                      ]}
                    >
                      Remove
                    </Text>
                  </SimplePressable>
                ) : (
                  <View style={styles.replyActionsSpacer} />
                )}
                <SimplePressable
                  onPress={() => handleReplySave(item)}
                  style={[
                    styles.replySaveButton,
                    { backgroundColor: theme.colors.primary },
                  ]}
                  disabled={savingReplyId === item.id}
                >
                  {savingReplyId === item.id ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.textInverse}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.replySaveText,
                        { color: theme.colors.textInverse },
                      ]}
                    >
                      {item.reply_text ? "Update" : "Post Reply"}
                    </Text>
                  )}
                </SimplePressable>
              </View>
            </View>
          )}
        </AnimatedCard>
      );
    },
    [
      user,
      theme,
      palette,
      onWriteReview,
      handleDeleteReview,
      renderStars,
      replyPermission.allowed,
      replyDrafts,
      savingReplyId,
      handleReplyDelete,
      handleReplySave,
      formatReplyRole,
    ],
  );

  const renderEmpty = () => (
    <EmptyState
      icon={isOnline ? "chatbox-outline" : "cloud-offline-outline"}
      variant={isOnline ? "empty" : "offline"}
      title={isOnline ? "No reviews yet" : "Reviews Unavailable Offline"}
      description={
        isOnline
          ? user
            ? "Be the first to share your experience!"
            : "Sign in to add the first review for this spot."
          : "Reconnect to load the latest reviews and sync your changes."
      }
      action={{
        label: isOnline
          ? user
            ? "Write a Review"
            : "Sign In to Review"
          : "Retry",
        onPress: () => {
          if (isOnline) {
            onWriteReview();
            return;
          }
          void handleRefresh();
        },
        icon: isOnline
          ? user
            ? "create-outline"
            : "log-in-outline"
          : "refresh-outline",
        variant: isOnline ? "primary" : "ghost",
      }}
      compact
    />
  );

  const renderHeader = () => (
    <>
      {user && !userReview && reviews.length > 0 && (
        <SimplePressable
          style={[
            styles.writeReviewButton,
            { backgroundColor: theme.colors.primary },
          ]}
          onPress={() => onWriteReview()}
        >
          <Ionicons
            name="create-outline"
            size={20}
            color={theme.colors.textInverse}
          />
          <Text
            style={[
              styles.writeReviewText,
              { color: theme.colors.textInverse },
            ]}
          >
            Write a Review
          </Text>
        </SimplePressable>
      )}

      {userReview && (
        <View>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Your Review
          </Text>
          {renderReview({ item: userReview })}
          <View
            style={[styles.divider, { backgroundColor: theme.colors.border }]}
          />
        </View>
      )}

      {/* Sort Selector and Reviews Header */}
      {reviews.length > 0 && (
        <View style={styles.reviewsHeader}>
          <Text
            style={[
              styles.sectionTitle,
              { color: theme.colors.text, marginBottom: 0 },
            ]}
          >
            {userReview ? "Other Reviews" : "All Reviews"}
          </Text>
          <ReviewSortSelector value={sortBy} onChange={setSortBy} />
        </View>
      )}
    </>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ReviewsTabSkeleton />
      </View>
    );
  }

  // In BottomSheet, use ScrollView (parent handles scroll)
  // Outside BottomSheet, use FlatList
  if (useBottomSheet) {
    return (
      <>
        {AlertComponent}
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ backgroundColor: palette.canvas }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.primary}
            />
          }
        >
          <View style={[styles.container, { backgroundColor: palette.canvas }]}>
            {renderHeader()}
            {reviews.length === 0 && !userReview
              ? renderEmpty()
              : reviews.map((review) => (
                  <View key={review.id}>{renderReview({ item: review })}</View>
                ))}
          </View>
        </ScrollView>
        <ReportModal
          visible={!!selectedReviewForReport}
          onClose={() => setSelectedReviewForReport(null)}
          targetType="review"
          targetId={selectedReviewForReport?.id || ""}
          targetName={
            selectedReviewForReport?.title ||
            selectedReviewForReport?.comment ||
            "Review"
          }
        />
      </>
    );
  }

  return (
    <>
      {AlertComponent}
      <FlashList
        data={reviews}
        keyExtractor={(item: ReviewWithProfile) => item.id}
        renderItem={renderReview}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={userReview ? null : renderEmpty}
        contentContainerStyle={[
          styles.container,
          { backgroundColor: palette.canvas },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.colors.primary}
          />
        }
        scrollEnabled={scrollEnabled}
        {...FLASHLIST_CONFIG}
      />
      <ReportModal
        visible={!!selectedReviewForReport}
        onClose={() => setSelectedReviewForReport(null)}
        targetType="review"
        targetId={selectedReviewForReport?.id || ""}
        targetName={
          selectedReviewForReport?.title ||
          selectedReviewForReport?.comment ||
          "Review"
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 120,
  },
  loadingContainer: {
    paddingVertical: 8,
  },
  writeReviewButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 100, // Pill
    marginBottom: 24,
    // Add shadow
    shadowColor: "#000", // Will be overridden by dynamic style but good default
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, // Stronger for primary button
    shadowRadius: 8,
    elevation: 4,
  },
  writeReviewText: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 16,
    letterSpacing: -0.5,
  },
  reviewsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  divider: {
    height: 1,
    marginVertical: 24,
    opacity: 0.1, // Softer divider
  },
  reviewCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    // Premium Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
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
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  avatarPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  reviewDate: {
    fontSize: 12,
    fontWeight: "500",
  },
  reviewActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionIcon: {
    padding: 6,
    borderWidth: 1,
    borderRadius: 100,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  starsContainer: {
    flexDirection: "row",
    gap: 2,
  },
  visitDate: {
    fontSize: 12,
    fontStyle: "italic",
    opacity: 0.8,
  },
  reviewTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 8,
  },
  reviewComment: {
    fontSize: 15,
    lineHeight: 22,
  },
  replyCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  replyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  replyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  replyTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  replyMeta: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  replyBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  replyComposer: {
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  replyComposerLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  replyInput: {
    minHeight: 92,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
  },
  replyActionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  replyActionsSpacer: {
    flex: 1,
  },
  replyDeleteButton: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  replyDeleteText: {
    fontSize: 13,
    fontWeight: "700",
  },
  replySaveButton: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 110,
    alignItems: "center",
    justifyContent: "center",
  },
  replySaveText: {
    fontSize: 13,
    fontWeight: "700",
  },
  photoGallery: {
    marginTop: 16,
    marginHorizontal: -20, // Bleed to edge
  },
  photoGalleryContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  reviewPhoto: {
    width: 140,
    height: 100,
    borderRadius: 12,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 260,
  },
});
