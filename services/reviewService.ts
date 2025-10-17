import { supabase } from './supabase';

// Type definitions
export interface Review {
    review_id: string;
    user_id: string;
    dining_spot_id: string;
    rating: number;
    comment?: string;
    photos?: string[];
    helpful_count: number;
    created_at: string;
    updated_at: string;
    user_full_name?: string;
    user_avatar_url?: string;
}

export interface CreateReviewData {
    dining_spot_id: string;
    rating: number;
    comment?: string;
    photos?: string[];
}

export interface UpdateReviewData {
    rating?: number;
    comment?: string;
    photos?: string[];
}

export interface RatingDistribution {
    rating: number;
    count: number;
}

/**
 * Submit a new review for a restaurant
 */
export const submitReview = async (
    userId: string,
    reviewData: CreateReviewData
): Promise<{ data: Review | null; error: Error | null }> => {
    try {
        const { data, error } = await supabase
            .from('reviews')
            .insert({
                user_id: userId,
                dining_spot_id: reviewData.dining_spot_id,
                rating: reviewData.rating,
                comment: reviewData.comment,
                photos: reviewData.photos || [],
            })
            .select()
            .single();

        if (error) throw error;

        return { data: data as Review, error: null };
    } catch (error) {
        console.error('Error submitting review:', error);
        return { data: null, error: error as Error };
    }
};

/**
 * Get all reviews for a specific restaurant with user profile information
 */
export const getReviewsForRestaurant = async (
    diningSpotId: string,
    limit: number = 50,
    offset: number = 0
): Promise<{ data: Review[]; error: Error | null }> => {
    try {
        const { data, error } = await supabase
            .from('reviews_with_profiles')
            .select('*')
            .eq('dining_spot_id', diningSpotId)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);

        if (error) throw error;

        return { data: (data as Review[]) || [], error: null };
    } catch (error) {
        console.error('Error fetching reviews:', error);
        return { data: [], error: error as Error };
    }
};

/**
 * Get a user's review for a specific restaurant
 */
export const getUserReview = async (
    userId: string,
    diningSpotId: string
): Promise<{ data: Review | null; error: Error | null }> => {
    try {
        const { data, error } = await supabase
            .from('reviews')
            .select('*')
            .eq('user_id', userId)
            .eq('dining_spot_id', diningSpotId)
            .single();

        if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows

        return { data: data as Review | null, error: null };
    } catch (error) {
        console.error('Error fetching user review:', error);
        return { data: null, error: error as Error };
    }
};

/**
 * Update an existing review
 */
export const updateReview = async (
    reviewId: string,
    updates: UpdateReviewData
): Promise<{ data: Review | null; error: Error | null }> => {
    try {
        const { data, error } = await supabase
            .from('reviews')
            .update(updates)
            .eq('review_id', reviewId)
            .select()
            .single();

        if (error) throw error;

        return { data: data as Review, error: null };
    } catch (error) {
        console.error('Error updating review:', error);
        return { data: null, error: error as Error };
    }
};

/**
 * Delete a review
 */
export const deleteReview = async (
    reviewId: string
): Promise<{ error: Error | null }> => {
    try {
        const { error } = await supabase
            .from('reviews')
            .delete()
            .eq('review_id', reviewId);

        if (error) throw error;

        return { error: null };
    } catch (error) {
        console.error('Error deleting review:', error);
        return { error: error as Error };
    }
};

/**
 * Mark a review as helpful
 */
export const markReviewHelpful = async (
    userId: string,
    reviewId: string
): Promise<{ error: Error | null }> => {
    try {
        // Insert into review_helpful table
        const { error: insertError } = await supabase
            .from('review_helpful')
            .insert({
                user_id: userId,
                review_id: reviewId,
            });

        if (insertError) throw insertError;

        // Increment helpful_count
        const { error: updateError } = await supabase.rpc('increment_helpful_count', {
            review_id_param: reviewId,
        });

        if (updateError) {
            // If RPC doesn't exist, update manually
            const { data: review } = await supabase
                .from('reviews')
                .select('helpful_count')
                .eq('review_id', reviewId)
                .single();

            if (review) {
                await supabase
                    .from('reviews')
                    .update({ helpful_count: (review.helpful_count || 0) + 1 })
                    .eq('review_id', reviewId);
            }
        }

        return { error: null };
    } catch (error) {
        console.error('Error marking review helpful:', error);
        return { error: error as Error };
    }
};

/**
 * Remove helpful mark from a review
 */
export const unmarkReviewHelpful = async (
    userId: string,
    reviewId: string
): Promise<{ error: Error | null }> => {
    try {
        // Delete from review_helpful table
        const { error: deleteError } = await supabase
            .from('review_helpful')
            .delete()
            .eq('user_id', userId)
            .eq('review_id', reviewId);

        if (deleteError) throw deleteError;

        // Decrement helpful_count
        const { data: review } = await supabase
            .from('reviews')
            .select('helpful_count')
            .eq('review_id', reviewId)
            .single();

        if (review && review.helpful_count > 0) {
            await supabase
                .from('reviews')
                .update({ helpful_count: review.helpful_count - 1 })
                .eq('review_id', reviewId);
        }

        return { error: null };
    } catch (error) {
        console.error('Error unmarking review helpful:', error);
        return { error: error as Error };
    }
};

/**
 * Check if a user has marked a review as helpful
 */
export const hasMarkedHelpful = async (
    userId: string,
    reviewId: string
): Promise<boolean> => {
    try {
        const { data, error } = await supabase
            .from('review_helpful')
            .select('user_id')
            .eq('user_id', userId)
            .eq('review_id', reviewId)
            .single();

        if (error && error.code !== 'PGRST116') throw error;

        return !!data;
    } catch (error) {
        console.error('Error checking helpful status:', error);
        return false;
    }
};

/**
 * Get rating distribution for a restaurant
 */
export const getRatingDistribution = async (
    diningSpotId: string
): Promise<{ data: RatingDistribution[]; error: Error | null }> => {
    try {
        const { data, error } = await supabase.rpc('get_rating_distribution', {
            spot_id: diningSpotId,
        });

        if (error) {
            // Fallback: query manually if function doesn't exist
            const { data: reviews } = await supabase
                .from('reviews')
                .select('rating')
                .eq('dining_spot_id', diningSpotId);

            if (reviews) {
                const distribution = [5, 4, 3, 2, 1].map((rating) => ({
                    rating,
                    count: reviews.filter((r) => r.rating === rating).length,
                }));
                return { data: distribution, error: null };
            }
        }

        return { data: (data as RatingDistribution[]) || [], error: null };
    } catch (error) {
        console.error('Error fetching rating distribution:', error);
        return { data: [], error: error as Error };
    }
};

/**
 * Upload a review photo
 */
export const uploadReviewPhoto = async (
    userId: string,
    reviewId: string,
    imageUri: string
): Promise<{ url: string | null; error: Error | null }> => {
    try {
        // Convert URI to blob
        const response = await fetch(imageUri);
        const blob = await response.blob();
        const fileExt = imageUri.split('.').pop() || 'jpg';
        const fileName = `${userId}/${reviewId}-${Date.now()}.${fileExt}`;

        // Upload to Supabase Storage
        const { data, error: uploadError } = await supabase.storage
            .from('review-photos')
            .upload(fileName, blob, {
                contentType: `image/${fileExt}`,
                upsert: false,
            });

        if (uploadError) throw uploadError;

        // Get public URL
        const { data: publicData } = supabase.storage
            .from('review-photos')
            .getPublicUrl(data.path);

        return { url: publicData.publicUrl, error: null };
    } catch (error) {
        console.error('Error uploading review photo:', error);
        return { url: null, error: error as Error };
    }
};

/**
 * Delete a review photo
 */
export const deleteReviewPhoto = async (
    photoUrl: string
): Promise<{ error: Error | null }> => {
    try {
        // Extract the file path from the URL
        const urlParts = photoUrl.split('/review-photos/');
        if (urlParts.length < 2) {
            throw new Error('Invalid photo URL');
        }
        const filePath = urlParts[1];

        const { error } = await supabase.storage
            .from('review-photos')
            .remove([filePath]);

        if (error) throw error;

        return { error: null };
    } catch (error) {
        console.error('Error deleting review photo:', error);
        return { error: error as Error };
    }
};

/**
 * Subscribe to real-time review updates for a restaurant
 */
export const subscribeToReviews = (
    diningSpotId: string,
    callback: (review: Review) => void
) => {
    const subscription = supabase
        .channel(`reviews:${diningSpotId}`)
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'reviews',
                filter: `dining_spot_id=eq.${diningSpotId}`,
            },
            (payload) => {
                if (payload.new) {
                    callback(payload.new as Review);
                }
            }
        )
        .subscribe();

    return subscription;
};

/**
 * Unsubscribe from review updates
 */
export const unsubscribeFromReviews = async (subscription: any) => {
    await supabase.removeChannel(subscription);
};
