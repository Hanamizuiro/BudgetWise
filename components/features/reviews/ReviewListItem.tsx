/**
 * ReviewListItem Component
 *
 * Memoized review item for optimal FlashList performance.
 * Prevents unnecessary re-renders in review lists.
 */

import OptimizedImage from "@/components/common/OptimizedImage";
import ReviewVoteButtons from "@/components/features/reviews/ReviewVoteButtons";
import { SimplePressable } from "@/components/ui/ThemedPressable";
import type { ReviewWithProfile } from "@/services/reviewsService";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import { Ionicons } from "@expo/vector-icons";
import React, { memo, useCallback } from "react";
import {
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

interface ReviewListItemProps {
  review: ReviewWithProfile;
  isUserReview?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * Format date to readable string
 */
const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

/**
 * Render star rating
 */
const StarRating = memo<{ rating: number }>(({ rating }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Ionicons
          key={star}
          name={star <= rating ? "star" : "star-outline"}
          size={16}
          color={star <= rating ? theme.colors.accent : theme.colors.textSecondary}
          style={styles.star}
        />
      ))}
    </View>
  );
});
StarRating.displayName = "StarRating";

/**
 * Memoized review list item component
 */
const ReviewListItem = memo<ReviewListItemProps>(
  ({ review, isUserReview = false, onEdit, onDelete }) => {
    const { theme } = useTheme();

    const handleEdit = useCallback(() => {
      onEdit?.();
    }, [onEdit]);

    const handleDelete = useCallback(() => {
      onDelete?.();
    }, [onDelete]);

    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: isUserReview
              ? theme.colors.primaryLight || `${theme.colors.primary}15`
              : theme.colors.surface,
            borderColor: isUserReview
              ? theme.colors.primary
              : theme.colors.border,
          },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.authorSection}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: theme.colors.surfaceVariant },
              ]}
            >
              {(review.user_avatar || review.user_avatar_url) ? (
                <OptimizedImage
                  source={review.user_avatar || review.user_avatar_url || ""}
                  style={styles.avatarImage}
                  contentFit="cover"
                  fallbackIcon="person"
                  fallbackIconSize={16}
                />
              ) : (
                <Ionicons
                  name="person"
                  size={16}
                  color={theme.colors.textSecondary}
                />
              )}
            </View>
            <View style={styles.authorInfo}>
              <Text style={[styles.authorName, { color: theme.colors.text }]}>
                {review.user_name || "Anonymous"}
                {isUserReview && " (You)"}
              </Text>
              <Text
                style={[styles.timestamp, { color: theme.colors.textSecondary }]}
              >
                {formatDate(review.created_at)}
              </Text>
            </View>
          </View>

          {/* Edit/Delete for own review */}
          {isUserReview && (
            <View style={styles.actions}>
              <SimplePressable
                onPress={handleEdit}
                style={styles.actionButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="pencil"
                  size={18}
                  color={theme.colors.primary}
                />
              </SimplePressable>
              <SimplePressable
                onPress={handleDelete}
                style={styles.actionButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="trash" size={18} color={theme.colors.error} />
              </SimplePressable>
            </View>
          )}
        </View>

        {/* Rating Row */}
        <View style={styles.ratingRow}>
          <StarRating rating={review.rating} />
          {review.visit_date && (
            <Text
              style={[styles.visitDate, { color: theme.colors.textSecondary }]}
            >
              Visited: {formatDate(review.visit_date)}
            </Text>
          )}
        </View>

        {/* Title */}
        {review.title && (
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {review.title}
          </Text>
        )}

        {/* Comment */}
        {review.comment && (
          <Text style={[styles.comment, { color: theme.colors.textSecondary }]}>
            {review.comment}
          </Text>
        )}

        {/* Photo Gallery */}
        {review.photo_urls && review.photo_urls.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.photoGallery}
            contentContainerStyle={styles.photoGalleryContent}
          >
            {review.photo_urls.map((photoUrl, index) => (
              <OptimizedImage
                key={index}
                source={photoUrl}
                style={styles.photo}
                contentFit="cover"
                recyclingKey={`review-photo-${review.id}-${index}`}
                fallbackIcon="image-outline"
              />
            ))}
          </ScrollView>
        )}

        {/* Vote Buttons - Not for own review */}
        {!isUserReview && (
          <ReviewVoteButtons
            reviewId={review.id}
            helpfulCount={review.helpful_count || 0}
            unhelpfulCount={review.unhelpful_count || 0}
            userVote={review.user_vote}
            isOwnReview={isUserReview}
          />
        )}
      </View>
    );
  },
  // Custom comparison for memo
  (prevProps, nextProps) => {
    return (
      prevProps.review.id === nextProps.review.id &&
      prevProps.review.rating === nextProps.review.rating &&
      prevProps.review.comment === nextProps.review.comment &&
      prevProps.review.helpful_count === nextProps.review.helpful_count &&
      prevProps.review.unhelpful_count === nextProps.review.unhelpful_count &&
      prevProps.review.user_vote === nextProps.review.user_vote &&
      prevProps.isUserReview === nextProps.isUserReview
    );
  }
);

ReviewListItem.displayName = "ReviewListItem";

const styles = StyleSheet.create({
  container: {
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  authorSection: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  authorInfo: {
    marginLeft: 10,
    flex: 1,
  },
  authorName: {
    fontSize: 14,
    fontWeight: "600",
  },
  timestamp: {
    fontSize: 12,
    marginTop: 2,
  },
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    padding: 4,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 12,
  },
  stars: {
    flexDirection: "row",
  },
  star: {
    marginRight: 2,
  },
  visitDate: {
    fontSize: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 6,
  },
  comment: {
    fontSize: 14,
    lineHeight: 20,
  },
  photoGallery: {
    marginTop: 12,
    marginHorizontal: -4,
  },
  photoGalleryContent: {
    paddingHorizontal: 4,
    gap: 8,
  },
  photo: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
});

export default ReviewListItem;

