import { logger } from '@/utils/logger';
import { isOnline } from './networkDetector';
import { supabase } from './supabase';

// Network check helper - returns error result if offline
const checkOnline = (operation: string): { success: false; error: string } | null => {
    if (!isOnline()) {
        return { success: false, error: `Cannot ${operation} while offline. Please check your connection.` };
    }
    return null;
};

export type SpotSubmissionStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested';

export type SpotSubmission = {
    id: string;
    owner_id: string;
    name: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    price_range: number;
    food_category: string | null;
    image_url: string | null;
    logo_image: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
    submission_status: SpotSubmissionStatus;
    reviewed_at: string | null;
    reviewed_by: string | null;
    admin_notes: string | null;
    rejection_reason: string | null;
    dining_spot_id: string | null;
    restaurant_id?: string | null; // Alias for dining_spot_id for compatibility
    created_at: string;
    updated_at: string;
};

export type RestaurantOwner = {
    id: string;
    user_id: string;
    business_name: string;
    owner_name: string;
    phone: string;
    email: string;
    business_permit_url: string | null;
    valid_id_url: string | null;
    verification_status: 'pending' | 'approved' | 'rejected';
    verified_at: string | null;
    verified_by: string | null;
    rejection_reason: string | null;
    created_at: string;
    updated_at: string;
};

/**
 * Register as a restaurant owner
 */
export const registerAsOwner = async (data: {
    business_name: string;
    owner_name: string;
    phone: string;
    email: string;
    user_id: string;
}): Promise<{ success: boolean; error?: string; ownerId?: string }> => {
    // Check network connectivity first
    const offlineError = checkOnline('register as owner');
    if (offlineError) return offlineError;
    
    try {
        // Check if user is already registered
        const { data: existingOwner } = await supabase
            .from('restaurant_owners')
            .select('id, verification_status')
            .eq('user_id', data.user_id)
            .maybeSingle();

        if (existingOwner) {
            return {
                success: false,
                error: `You are already registered as a restaurant owner (Status: ${existingOwner.verification_status})`,
            };
        }

        const { data: owner, error } = await supabase
            .from('restaurant_owners')
            .insert({
                user_id: data.user_id,
                business_name: data.business_name,
                owner_name: data.owner_name,
                phone: data.phone,
                email: data.email,
                verification_status: 'approved',
                verified_at: new Date().toISOString(),
            })
            .select('id')
            .single();

        if (error) {
            logger.error('[SpotSubmission] Error registering owner:', error);
            return {
                success: false,
                error: error.message || 'Failed to register as restaurant owner',
            };
        }

        return {
            success: true,
            ownerId: owner.id,
        };
    } catch (error) {
        logger.error('[SpotSubmission] Error in registerAsOwner:', error);
        return {
            success: false,
            error: 'An unexpected error occurred',
        };
    }
};

/**
 * Check if user is a registered owner
 */
export const getOwnerStatus = async (userId: string): Promise<RestaurantOwner | null> => {
    try {
        const { data, error } = await supabase
            .from('restaurant_owners')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            logger.error('[SpotSubmission] Error fetching owner status:', error);
            return null;
        }

        return data;
    } catch (error) {
        logger.error('[SpotSubmission] Error in getOwnerStatus:', error);
        return null;
    }
};

/**
 * Submit a new dining spot for admin approval
 * Each user can only submit ONE dining spot
 */
export const submitDiningSpot = async (data: {
    owner_id: string;
    name: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    price_range: number;
    food_category: string | null;
    phone: string | null;
    website: string | null;
    foodpanda_url: string | null;
    hours: string | null;
    image_url: string | null;
    logo_image: string | null;
}): Promise<{ success: boolean; error?: string; submissionId?: string }> => {
    // Check network connectivity first
    const offlineError = checkOnline('submit dining spot');
    if (offlineError) return offlineError;
    
    try {
        // Check if user already has a submission (limit to 1 per user)
        const { data: existingSubmissions, error: checkError } = await supabase
            .from('restaurant_submissions')
            .select('id, name')
            .eq('owner_id', data.owner_id);

        if (checkError) {
            logger.error('[SpotSubmission] Error checking existing submissions:', checkError);
        }

        if (existingSubmissions && existingSubmissions.length > 0) {
            return {
                success: false,
                error: `You have already submitted a dining spot ("${existingSubmissions[0].name}"). Each user can only submit one dining spot.`,
            };
        }

        const { data: submission, error } = await supabase
            .from('restaurant_submissions')
            .insert({
                ...data,
                submission_status: 'pending',
            })
            .select('id')
            .single();

        if (error) {
            logger.error('[SpotSubmission] Error submitting spot:', error);
            return {
                success: false,
                error: error.message || 'Failed to submit dining spot',
            };
        }

        return {
            success: true,
            submissionId: submission.id,
        };
    } catch (error) {
        logger.error('[SpotSubmission] Error in submitDiningSpot:', error);
        return {
            success: false,
            error: 'An unexpected error occurred',
        };
    }
};

/**
 * Get user's submissions
 */
export const getUserSubmissions = async (ownerId: string): Promise<SpotSubmission[]> => {
    try {
        const { data, error } = await supabase
            .from('restaurant_submissions')
            .select('*')
            .eq('owner_id', ownerId)
            .order('created_at', { ascending: false });

        if (error) {
            logger.error('[SpotSubmission] Error fetching submissions:', error);
            return [];
        }

        return data || [];
    } catch (error) {
        logger.error('[SpotSubmission] Error in getUserSubmissions:', error);
        return [];
    }
};

/**
 * Get submission by ID
 */
export const getSubmissionById = async (submissionId: string): Promise<SpotSubmission | null> => {
    try {
        const { data, error } = await supabase
            .from('restaurant_submissions')
            .select('*')
            .eq('id', submissionId)
            .single();

        if (error) {
            logger.error('[SpotSubmission] Error fetching submission:', error);
            return null;
        }

        return data;
    } catch (error) {
        logger.error('[SpotSubmission] Error in getSubmissionById:', error);
        return null;
    }
};

/**
 * Update a submission (for resubmitting after changes requested)
 */
export const updateSubmission = async (
    submissionId: string,
    updates: Partial<{
        name: string;
        description: string | null;
        address: string;
        latitude: number;
        longitude: number;
        price_range: number;
        food_category: string | null;
        phone: string | null;
        website: string | null;
        foodpanda_url: string | null;
        hours: string | null;
        image_url: string | null;
        logo_image: string | null;
    }>
): Promise<{ success: boolean; error?: string }> => {
    // Check network connectivity first
    const offlineError = checkOnline('update submission');
    if (offlineError) return offlineError;
    
    try {
        const { error } = await supabase
            .from('restaurant_submissions')
            .update({
                ...updates,
                submission_status: 'pending', // Reset to pending after update
                updated_at: new Date().toISOString(),
            })
            .eq('id', submissionId);

        if (error) {
            logger.error('[SpotSubmission] Error updating submission:', error);
            return {
                success: false,
                error: error.message || 'Failed to update submission',
            };
        }

        return { success: true };
    } catch (error) {
        logger.error('[SpotSubmission] Error in updateSubmission:', error);
        return {
            success: false,
            error: 'An unexpected error occurred',
        };
    }
};

/**
 * Delete a submission (only if pending)
 */
export const deleteSubmission = async (submissionId: string): Promise<{ success: boolean; error?: string }> => {
    // Check network connectivity first
    const offlineError = checkOnline('delete submission');
    if (offlineError) return offlineError;
    
    try {
        const { error } = await supabase
            .from('restaurant_submissions')
            .delete()
            .eq('id', submissionId)
            .eq('submission_status', 'pending'); // Only allow deleting pending submissions

        if (error) {
            logger.error('[SpotSubmission] Error deleting submission:', error);
            return {
                success: false,
                error: error.message || 'Failed to delete submission',
            };
        }

        return { success: true };
    } catch (error) {
        logger.error('[SpotSubmission] Error in deleteSubmission:', error);
        return {
            success: false,
            error: 'An unexpected error occurred',
        };
    }
};

/**
 * Toggle visibility of a dining spot (hide/show from public)
 */
export const toggleDiningSpotVisibility = async (
    diningSpotId: string,
    isVisible: boolean
): Promise<{ success: boolean; error?: string }> => {
    // Validate diningSpotId
    if (!diningSpotId) {
        return {
            success: false,
            error: 'Invalid dining spot ID',
        };
    }
    
    // Check network connectivity first
    const offlineError = checkOnline('update visibility');
    if (offlineError) return offlineError;
    
    try {
        const { error } = await supabase
            .from('dining_spots')
            .update({
                is_visible: isVisible,
                updated_at: new Date().toISOString(),
            })
            .eq('id', diningSpotId);

        if (error) {
            logger.error('[SpotSubmission] Error toggling visibility:', error);
            return {
                success: false,
                error: error.message || 'Failed to update visibility',
            };
        }

        return { success: true };
    } catch (error) {
        logger.error('[SpotSubmission] Error in toggleDiningSpotVisibility:', error);
        return {
            success: false,
            error: 'An unexpected error occurred',
        };
    }
};

/**
 * Get visibility status of a dining spot
 */
export const getDiningSpotVisibility = async (
    diningSpotId: string
): Promise<{ isVisible: boolean | null; error?: string }> => {
    try {
        const { data, error } = await supabase
            .from('dining_spots')
            .select('is_visible')
            .eq('id', diningSpotId)
            .single();

        if (error) {
            logger.error('[SpotSubmission] Error getting visibility:', error);
            return { isVisible: null, error: error.message };
        }

        return { isVisible: data?.is_visible ?? true };
    } catch (error) {
        logger.error('[SpotSubmission] Error in getDiningSpotVisibility:', error);
        return { isVisible: null, error: 'An unexpected error occurred' };
    }
};
