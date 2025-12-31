import { useCustomAlert } from '@/components/ui/CustomAlert';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { subscribeToReviewsChanges, unsubscribeChannel } from '@/services/realtimeSync';
import {
    deleteReview,
    getRestaurantReviews,
    ReviewWithProfile,
} from '@/services/reviewsService';
import { logger } from '@/utils/logger';
import { FLATLIST_CONFIG } from '@/utils/performance';
import { Ionicons } from '@expo/vector-icons';
import { RealtimeChannel } from '@supabase/supabase-js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

interface ReviewsTabProps {
    restaurantId: string;
    onWriteReview: (existingReview?: ReviewWithProfile) => void;
    useBottomSheet?: boolean; // Whether this is used in BottomSheet context
    refreshTrigger?: number; // Used to trigger refresh when reviews are updated
}

export default function ReviewsTab({ restaurantId, onWriteReview, useBottomSheet = true, refreshTrigger }: ReviewsTabProps) {
    const { user } = useAuth();
    const { theme } = useTheme();
    const { showAlert, AlertComponent } = useCustomAlert();
    const [reviews, setReviews] = useState<ReviewWithProfile[]>([]);
    const [userReview, setUserReview] = useState<ReviewWithProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    
    // Real-time sync refs
    const realtimeChannelsRef = useRef<RealtimeChannel[]>([]);

    const fetchReviews = useCallback(async () => {
        try {
            const reviewsData = await getRestaurantReviews(restaurantId);
            
            // Separate user's review from others
            if (user) {
                const userReviewData = reviewsData.find(r => r.user_id === user.id);
                const otherReviews = reviewsData.filter(r => r.user_id !== user.id);
                
                setUserReview(userReviewData || null);
                setReviews(otherReviews);
            } else {
                setUserReview(null);
                setReviews(reviewsData);
            }
        } catch (error) {
            logger.error('[ReviewsTab] Error fetching reviews:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [restaurantId, user]);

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
        logger.log('[ReviewsTab] Setting up real-time subscriptions for restaurant:', restaurantId);

        // Subscribe to reviews changes
        const reviewsChannel = subscribeToReviewsChanges((payload) => {
            logger.log('[ReviewsTab] Review changed, refreshing reviews:', payload.eventType);
            // Only refresh if the change is for this restaurant
            const reviewData = (payload.new || payload.old) as any;
            if (reviewData && reviewData.restaurant_id === restaurantId) {
                fetchReviews();
            }
        });

        realtimeChannelsRef.current = [reviewsChannel];

        // Cleanup subscriptions on unmount
        return () => {
            logger.log('[ReviewsTab] Cleaning up real-time subscriptions');
            realtimeChannelsRef.current.forEach(channel => {
                unsubscribeChannel(channel);
            });
            realtimeChannelsRef.current = [];
        };
    }, [restaurantId, fetchReviews]);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchReviews();
    };

    const handleDeleteReview = async (reviewId: string) => {
        showAlert({
            title: 'Delete Review',
            message: 'Are you sure you want to delete this review?',
            buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteReview(reviewId);
                            showAlert({
                                title: 'Success',
                                message: 'Review deleted successfully',
                                buttons: [{ text: 'OK' }],
                            });
                            fetchReviews();
                        } catch (error) {
                            logger.error('[ReviewsTab] Error deleting review:', error);
                            showAlert({
                                title: 'Error',
                                message: 'Failed to delete review. Please try again.',
                                buttons: [{ text: 'OK' }],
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
                        name={star <= rating ? 'star' : 'star-outline'}
                        size={16}
                        color="#FFC107"
                    />
                ))}
            </View>
        );
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
        });
    };

    const renderReview = ({ item }: { item: ReviewWithProfile }) => {
        const isUserReview = user?.id === item.user_id;

        return (
            <View style={[styles.reviewCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
                <View style={styles.reviewHeader}>
                    <View style={styles.userInfo}>
                        {item.user_avatar ? (
                            <Image source={{ uri: item.user_avatar }} style={styles.avatar} />
                        ) : (
                            <View style={[styles.avatar, styles.avatarPlaceholder, { backgroundColor: theme.colors.primaryLight }]}>
                                <Ionicons name="person" size={20} color={theme.colors.primary} />
                            </View>
                        )}
                        <View style={styles.userDetails}>
                            <Text style={[styles.userName, { color: theme.colors.text }]}>
                                {item.user_name || 'Anonymous'}
                                {isUserReview && ' (You)'}
                            </Text>
                            <Text style={[styles.reviewDate, { color: theme.colors.textSecondary }]}>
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
                                <Ionicons name="pencil-outline" size={20} color={theme.colors.primary} />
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
                        <Text style={[styles.visitDate, { color: theme.colors.textSecondary }]}>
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
                    <Text style={[styles.reviewComment, { color: theme.colors.textSecondary }]}>
                        {item.comment}
                    </Text>
                )}
            </View>
        );
    };

    const renderEmpty = () => (
        <View style={styles.emptyContainer}>
            <Ionicons name="chatbox-outline" size={64} color={theme.colors.textSecondary} />
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No reviews yet</Text>
            <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
                Be the first to share your experience!
            </Text>
        </View>
    );

    const renderHeader = () => (
        <>
            {user && !userReview && (
                <TouchableOpacity
                    style={[styles.writeReviewButton, { backgroundColor: theme.colors.primary }]}
                    onPress={() => onWriteReview()}
                    activeOpacity={0.8}
                >
                    <Ionicons name="create-outline" size={20} color="#fff" />
                    <Text style={styles.writeReviewText}>Write a Review</Text>
                </TouchableOpacity>
            )}

            {userReview && (
                <View>
                    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Your Review</Text>
                    {renderReview({ item: userReview })}
                    <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
                    <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Other Reviews</Text>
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
                        {reviews.length === 0 ? renderEmpty() : reviews.map((review) => (
                            <View key={review.id}>
                                {renderReview({ item: review })}
                            </View>
                        ))}
                    </View>
                </ScrollView>
            </>
        );
    }

    return (
        <>
            {AlertComponent}
            <FlatList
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
                {...FLATLIST_CONFIG}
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
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    writeReviewButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 12,
        marginBottom: 20,
    },
    writeReviewText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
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
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    userInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        marginRight: 12,
    },
    avatarPlaceholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    userDetails: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 4,
    },
    reviewDate: {
        fontSize: 12,
    },
    reviewActions: {
        flexDirection: 'row',
        gap: 12,
    },
    actionIcon: {
        padding: 4,
    },
    ratingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    starsContainer: {
        flexDirection: 'row',
        gap: 4,
    },
    visitDate: {
        fontSize: 12,
        fontStyle: 'italic',
    },
    reviewTitle: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 8,
    },
    reviewComment: {
        fontSize: 14,
        lineHeight: 20,
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        marginTop: 16,
        marginBottom: 8,
    },
    emptyText: {
        fontSize: 14,
        textAlign: 'center',
    },
});
