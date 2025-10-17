import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import {
    deleteReview,
    getReviewsForRestaurant,
    getUserReview,
    hasMarkedHelpful,
    markReviewHelpful,
    Review,
    unmarkReviewHelpful,
} from '@/services/reviewService';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

interface ReviewsTabProps {
    diningSpotId: string;
    onWriteReview: () => void;
}

export default function ReviewsTab({ diningSpotId, onWriteReview }: ReviewsTabProps) {
    const { user } = useAuth();
    const { theme } = useTheme();
    const [reviews, setReviews] = useState<Review[]>([]);
    const [userReview, setUserReview] = useState<Review | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [helpfulStates, setHelpfulStates] = useState<{ [key: string]: boolean }>({});

    const fetchReviews = useCallback(async () => {
        try {
            const { data: reviewsData } = await getReviewsForRestaurant(diningSpotId);
            setReviews(reviewsData);

            if (user) {
                const { data: userReviewData } = await getUserReview(user.id, diningSpotId);
                setUserReview(userReviewData);

                // Check helpful states for all reviews
                const states: { [key: string]: boolean } = {};
                for (const review of reviewsData) {
                    const isHelpful = await hasMarkedHelpful(user.id, review.review_id);
                    states[review.review_id] = isHelpful;
                }
                setHelpfulStates(states);
            }
        } catch (error) {
            console.error('Error fetching reviews:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [diningSpotId, user]);

    useEffect(() => {
        fetchReviews();
    }, [fetchReviews]);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchReviews();
    };

    const handleToggleHelpful = async (reviewId: string) => {
        if (!user) {
            Alert.alert('Sign In Required', 'Please sign in to mark reviews as helpful');
            return;
        }

        try {
            const isCurrentlyHelpful = helpfulStates[reviewId];

            if (isCurrentlyHelpful) {
                await unmarkReviewHelpful(user.id, reviewId);
            } else {
                await markReviewHelpful(user.id, reviewId);
            }

            setHelpfulStates((prev) => ({
                ...prev,
                [reviewId]: !isCurrentlyHelpful,
            }));

            // Update the helpful count in the local state
            setReviews((prev) =>
                prev.map((review) =>
                    review.review_id === reviewId
                        ? {
                              ...review,
                              helpful_count: review.helpful_count + (isCurrentlyHelpful ? -1 : 1),
                          }
                        : review
                )
            );
        } catch (error) {
            console.error('Error toggling helpful:', error);
            Alert.alert('Error', 'Failed to update. Please try again.');
        }
    };

    const handleDeleteReview = async (reviewId: string) => {
        Alert.alert('Delete Review', 'Are you sure you want to delete this review?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await deleteReview(reviewId);
                        Alert.alert('Success', 'Review deleted successfully');
                        fetchReviews();
                    } catch (error) {
                        console.error('Error deleting review:', error);
                        Alert.alert('Error', 'Failed to delete review');
                    }
                },
            },
        ]);
    };

    const renderStars = (rating: number) => {
        return (
            <View style={styles.starsContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                        key={star}
                        name={star <= rating ? 'star' : 'star-outline'}
                        size={16}
                        color="#FFC107"
                    />
                ))}
            </View>
        );
    };

    const renderReview = ({ item }: { item: Review }) => {
        const isUserReview = user?.id === item.user_id;

        return (
            <View style={[styles.reviewCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <View style={styles.reviewHeader}>
                    <View style={styles.userInfo}>
                        {item.user_avatar_url ? (
                            <Image source={{ uri: item.user_avatar_url }} style={styles.avatar} />
                        ) : (
                            <View style={[styles.avatarPlaceholder, { backgroundColor: theme.colors.background }]}>
                                <Ionicons name="person" size={20} color={theme.colors.textSecondary} />
                            </View>
                        )}
                        <View style={styles.userDetails}>
                            <Text style={[styles.userName, { color: theme.colors.text }]}>{item.user_full_name || 'Anonymous'}</Text>
                            <Text style={[styles.reviewDate, { color: theme.colors.textSecondary }]}>
                                {new Date(item.created_at).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                })}
                            </Text>
                        </View>
                    </View>
                    {isUserReview && (
                        <TouchableOpacity
                            onPress={() => handleDeleteReview(item.review_id)}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Ionicons name="trash-outline" size={20} color="#FF4444" />
                        </TouchableOpacity>
                    )}
                </View>

                {renderStars(item.rating)}

                {item.comment && <Text style={[styles.reviewComment, { color: theme.colors.text }]}>{item.comment}</Text>}

                {item.photos && item.photos.length > 0 && (
                    <View style={styles.photosContainer}>
                        {item.photos.slice(0, 3).map((photo, index) => (
                            <Image key={index} source={{ uri: photo }} style={styles.reviewPhoto} />
                        ))}
                    </View>
                )}

                <View style={styles.reviewFooter}>
                    <TouchableOpacity
                        style={styles.helpfulButton}
                        onPress={() => handleToggleHelpful(item.review_id)}
                        disabled={isUserReview}
                    >
                        <Ionicons
                            name={helpfulStates[item.review_id] ? 'thumbs-up' : 'thumbs-up-outline'}
                            size={18}
                            color={helpfulStates[item.review_id] ? theme.colors.primary : theme.colors.textSecondary}
                        />
                        <Text
                            style={[
                                styles.helpfulText,
                                { color: theme.colors.textSecondary },
                                helpfulStates[item.review_id] && { color: theme.colors.primary, fontWeight: '600' },
                            ]}
                        >
                            Helpful ({item.helpful_count})
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    if (loading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Write Review Button */}
            {!userReview && user && (
                <TouchableOpacity 
                    style={[styles.writeReviewButton, { backgroundColor: theme.colors.primary }]} 
                    onPress={onWriteReview}
                >
                    <Ionicons name="create-outline" size={20} color="white" />
                    <Text style={styles.writeReviewText}>Write a Review</Text>
                </TouchableOpacity>
            )}

            {userReview && (
                <View style={[styles.userReviewBanner, { backgroundColor: theme.colors.primaryLight }]}>
                    <Text style={[styles.userReviewText, { color: theme.colors.text }]}>You&apos;ve reviewed this place</Text>
                    <TouchableOpacity onPress={onWriteReview}>
                        <Text style={[styles.editReviewText, { color: theme.colors.primary }]}>Edit</Text>
                    </TouchableOpacity>
                </View>
            )}

            <FlatList
                data={reviews}
                renderItem={renderReview}
                keyExtractor={(item) => item.review_id}
                contentContainerStyle={styles.listContainer}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Ionicons name="chatbox-outline" size={64} color={theme.colors.textSecondary} />
                        <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No Reviews Yet</Text>
                        <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>Be the first to review this place!</Text>
                    </View>
                }
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[theme.colors.primary]} />}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    writeReviewButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#4CAF50',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 24,
        marginBottom: 16,
        gap: 8,
    },
    writeReviewText: {
        color: 'white',
        fontSize: 16,
        fontWeight: '600',
    },
    userReviewBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#E8F5E9',
        padding: 12,
        borderRadius: 8,
        marginBottom: 16,
    },
    userReviewText: {
        color: '#2E7D32',
        fontSize: 14,
        fontWeight: '600',
    },
    editReviewText: {
        color: '#4CAF50',
        fontSize: 14,
        fontWeight: '600',
    },
    listContainer: {
        paddingBottom: 20,
    },
    reviewCard: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#E0E0E0',
    },
    reviewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    userInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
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
        backgroundColor: '#F5F5F5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    userDetails: {
        gap: 2,
    },
    userName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#212121',
    },
    reviewDate: {
        fontSize: 12,
        color: '#757575',
    },
    starsContainer: {
        flexDirection: 'row',
        gap: 4,
        marginBottom: 12,
    },
    reviewComment: {
        fontSize: 14,
        lineHeight: 20,
        color: '#424242',
        marginBottom: 12,
    },
    photosContainer: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    reviewPhoto: {
        width: 80,
        height: 80,
        borderRadius: 8,
    },
    reviewFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F5F5F5',
    },
    helpfulButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    helpfulText: {
        fontSize: 14,
        color: '#757575',
    },
    helpfulTextActive: {
        color: '#4CAF50',
        fontWeight: '600',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#424242',
        marginTop: 16,
        marginBottom: 8,
    },
    emptyText: {
        fontSize: 16,
        color: '#757575',
    },
});
