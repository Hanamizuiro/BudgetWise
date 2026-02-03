import EmptyState from "@/components/common/EmptyState";
import OptimizedImage from "@/components/common/OptimizedImage";
import ReviewSortSelector from "@/components/features/reviews/ReviewSortSelector";
import ReviewVoteButtons from "@/components/features/reviews/ReviewVoteButtons";
import { useCustomAlert } from "@/components/ui/CustomAlert";
import { useAuth } from "@/contexts/AuthContext";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  subscribeToReviewsChanges,
  unsubscribeChannel,
} from "@/services/realtimeSync";
import {
  deleteReview,
  getRestaurantReviewsSorted,
  ReviewSortOption,
  ReviewWithProfile,
} from "@/services/reviewsService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { haptics } from "@/utils/haptics";
import { logger } from "@/utils/logger";
import { FLASHLIST_CONFIG } from "@/utils/performance";
import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { RealtimeChannel } from "@supabase/supabase-js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

interface ReviewsTabProps {
  restaurantId: string;
  onWriteReview: (existingReview?: ReviewWithProfile) => void;
  useBottomSheet?: boolean; // Whether this is used in BottomSheet context
  refreshTrigger?: number; // Used to trigger refresh when reviews are updated
}

export default function ReviewsTab({
  restaurantId,
  onWriteReview,
  useBottomSheet = true,
  refreshTrigger,
}: ReviewsTabProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { showAlert, AlertComponent } = useCustomAlert();
  const [reviews, setReviews] = useState<ReviewWithProfile[]>([]);
  const [userReview, setUserReview] = useState<ReviewWithProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<ReviewSortOption>("newest");

  // Real-time sync refs
  const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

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

  // Use standardized pull-to-refresh with haptic feedback
  const { isRefreshing: refreshing, handleRefresh } =
    usePullToRefresh(fetchReviews);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Fetch reviews when refreshTrigger changes
  useEffect(() => {
    if (refreshTrigger !== undefined) {
      fetchReviews();
    }
  }, [refreshTrigger, fetchReviews]);

  // Real-time synchronization: Refresh reviews when new reviews are added
  useEffect(() => {
    logger.log(
      "[ReviewsTab] Setting up real-time subscriptions for restaurant:",
      restaurantId,
    );

    // Subscribe to reviews changes
    const reviewsChannel = subscribeToReviewsChanges((payload) => {
      logger.log(
        "[ReviewsTab] Review changed, refreshing reviews:",
        payload.eventType,
      );
      // Only refresh if the change is for this restaurant
      const reviewData = (payload.new || payload.old) as any;
      if (reviewData && reviewData.dining_spot_id === restaurantId) {
        fetchReviews();
      }
    });

    realtimeChannelsRef.current = [reviewsChannel];

    // Cleanup subscriptions on unmount
    return () => {
      logger.log("[ReviewsTab] Cleaning up real-time subscriptions");
      realtimeChannelsRef.current.forEach((channel) => {
        unsubscribeChannel(channel);
      });
      realtimeChannelsRef.current = [];
    };
  }, [restaurantId, fetchReviews]);

  const handleDeleteReview = async (reviewId: string) => {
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
              await deleteReview(reviewId);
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
  };

  const renderStars = (rating: number) => {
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
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const renderReview = ({ item }: { item: ReviewWithProfile }) => {
    const isUserReview = user?.id === item.user_id;

    return (
      <View
        style={[
          styles.reviewCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.reviewHeader}>
          <View style={styles.userInfo}>
            {item.user_avatar ? (
              <OptimizedImage
                source={item.user_avatar}
                style={styles.avatar}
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
              <TouchableOpacity
                onPress={() => onWriteReview(item)}
                style={styles.actionIcon}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name="pencil-outline"
                  size={20}
                  color={theme.colors.primary}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleDeleteReview(item.id)}
                style={styles.actionIcon}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="trash-outline" size={20} color="#EF5350" />
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.ratingRow}>
          {renderStars(item.rating)}
          {item.visit_date && (
            <Text
              style={[styles.visitDate, { color: theme.colors.textSecondary }]}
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
                style={styles.reviewPhoto}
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
      </View>
    );
  };

  const renderEmpty = () => (
    <EmptyState
      icon="chatbox-outline"
      title="No reviews yet"
      description="Be the first to share your experience!"
      action={
        user
          ? {
              label: "Write a Review",
              onPress: () => onWriteReview(),
              icon: "create-outline",
            }
          : undefined
      }
    />
  );

  const renderHeader = () => (
    <>
      {user && !userReview && (
        <TouchableOpacity
          style={[
            styles.writeReviewButton,
            { backgroundColor: theme.colors.primary },
          ]}
          onPress={() => onWriteReview()}
          activeOpacity={0.8}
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
        </TouchableOpacity>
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
        <ActivityIndicator size="large" color={theme.colors.primary} />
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.primary}
            />
          }
        >
          <View style={styles.container}>
            {renderHeader()}
            {reviews.length === 0
              ? renderEmpty()
              : reviews.map((review) => (
                  <View key={review.id}>{renderReview({ item: review })}</View>
                ))}
          </View>
        </ScrollView>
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
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.colors.primary}
          />
        }
        {...FLASHLIST_CONFIG}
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
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  writeReviewButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginBottom: 20,
  },
  writeReviewText: {
    fontSize: 16,
    fontWeight: "600",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 16,
  },
  reviewsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  divider: {
    height: 1,
    marginVertical: 20,
  },
  reviewCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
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
    fontWeight: "600",
    marginBottom: 4,
  },
  reviewDate: {
    fontSize: 12,
  },
  reviewActions: {
    flexDirection: "row",
    gap: 12,
  },
  actionIcon: {
    padding: 4,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  starsContainer: {
    flexDirection: "row",
    gap: 4,
  },
  visitDate: {
    fontSize: 12,
    fontStyle: "italic",
  },
  reviewTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },
  reviewComment: {
    fontSize: 14,
    lineHeight: 20,
  },
  photoGallery: {
    marginTop: 12,
    marginHorizontal: -16,
  },
  photoGalleryContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  reviewPhoto: {
    width: 120,
    height: 90,
    borderRadius: 8,
    backgroundColor: "#f0f0f0",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "600",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
  },
});
