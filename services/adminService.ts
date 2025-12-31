import { logger } from '@/utils/logger';
import { isOnline } from './networkDetector';
import { clearDiningSpotsCache, clearRecommendationsCache } from './offlineCache';
import { supabase } from './supabase';

// Network check helper - throws if offline
const requireOnline = (operation: string) => {
    if (!isOnline()) {
        throw new Error(`Cannot ${operation} while offline. Please check your connection.`);
    }
};

// ============================================================================
// Admin User Types
// ============================================================================

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

export type AdminUser = {
    id: string;
    user_id: string;
    role: AdminRole;
    permissions: {
        can_approve_owners: boolean;
        can_approve_submissions: boolean;
        can_edit_dining_spots: boolean;
        can_delete_content: boolean;
        can_manage_admins?: boolean;
    };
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

export type RestaurantSubmission = {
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
    submission_status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
    reviewed_at: string | null;
    reviewed_by: string | null;
    admin_notes: string | null;
    rejection_reason: string | null;
    dining_spot_id: string | null;
    created_at: string;
    updated_at: string;
};

export type DashboardStats = {
    total_dining_spots: number;
    total_users: number;
    total_reviews: number;
    pending_submissions: number;
    total_submissions: number;
    approved_submissions: number;
    rejected_submissions: number;
};

// ============================================================================
// Admin Check Functions
// ============================================================================

export const checkIsAdmin = async (userId: string): Promise<boolean> => {
    try {
        // Use maybeSingle() instead of single() to avoid errors when no record exists
        const { data, error } = await supabase
            .from('admin_users')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            logger.error('[AdminService] Error checking admin status:', error);
            return false;
        }

        // Return true only if data exists
        return data !== null;
    } catch (error) {
        logger.error('[AdminService] Unexpected error checking admin status:', error);
        return false;
    }
};

export const getAdminUser = async (userId: string): Promise<AdminUser | null> => {
    const { data, error } = await supabase
        .from('admin_users')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

    if (error) {
        logger.error('[Admin] Error fetching admin user:', error);
        return null;
    }

    return data;
};

// ============================================================================
// Dashboard Stats
// ============================================================================

export const getDashboardStats = async (): Promise<DashboardStats | null> => {
    try {
        // Get dining spots count
        const { count: spotsCount } = await supabase
            .from('dining_spots')
            .select('*', { count: 'exact', head: true });

        // Get users count from users_profiles table
        const { count: usersCount } = await supabase
            .from('users_profiles')
            .select('*', { count: 'exact', head: true });

        // Get reviews count
        const { count: reviewsCount } = await supabase
            .from('reviews')
            .select('*', { count: 'exact', head: true });

        // Get submissions stats
        const { count: pendingSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('submission_status', 'pending');

        const { count: totalSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true });

        const { count: approvedSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('submission_status', 'approved');

        const { count: rejectedSubmissions } = await supabase
            .from('restaurant_submissions')
            .select('*', { count: 'exact', head: true })
            .eq('submission_status', 'rejected');

        return {
            total_dining_spots: spotsCount || 0,
            total_users: usersCount || 0,
            total_reviews: reviewsCount || 0,
            pending_submissions: pendingSubmissions || 0,
            total_submissions: totalSubmissions || 0,
            approved_submissions: approvedSubmissions || 0,
            rejected_submissions: rejectedSubmissions || 0,
        };
    } catch (error) {
        logger.error('[Admin] Error fetching dashboard stats:', error);
        return null;
    }
};

// ============================================================================
// Restaurant Owners Management
// ============================================================================

export const getPendingOwners = async (): Promise<RestaurantOwner[]> => {
    const { data, error } = await supabase
        .from('restaurant_owners')
        .select('*')
        .eq('verification_status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching pending owners:', error);
        return [];
    }

    return data || [];
};

export const getAllOwners = async (): Promise<RestaurantOwner[]> => {
    const { data, error } = await supabase
        .from('restaurant_owners')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching all owners:', error);
        return [];
    }

    return data || [];
};

export const approveRestaurantOwner = async (
    ownerId: string,
    adminUserId: string
): Promise<boolean> => {
    try {
        requireOnline('approve restaurant owner');
        
        const { error } = await supabase.rpc('approve_restaurant_owner', {
            owner_uuid: ownerId,
            admin_uuid: adminUserId,
        });

        if (error) {
            logger.error('[Admin] Error approving owner:', error);
            return false;
        }

        return true;
    } catch (error) {
        logger.error('[Admin] Error in approveRestaurantOwner:', error);
        return false;
    }
};

export const rejectRestaurantOwner = async (
    ownerId: string,
    reason: string
): Promise<boolean> => {
    requireOnline('reject restaurant owner');
    
    const { error } = await supabase
        .from('restaurant_owners')
        .update({
            verification_status: 'rejected',
            rejection_reason: reason,
            updated_at: new Date().toISOString(),
        })
        .eq('id', ownerId);

    if (error) {
        logger.error('[Admin] Error rejecting owner:', error);
        return false;
    }

    return true;
};

// ============================================================================
// Restaurant Submissions Management
// ============================================================================

export const getPendingSubmissions = async (): Promise<RestaurantSubmission[]> => {
    const { data, error } = await supabase
        .from('restaurant_submissions')
        .select('*')
        .eq('submission_status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching pending submissions:', error);
        return [];
    }

    return data || [];
};

export const getAllSubmissions = async (): Promise<RestaurantSubmission[]> => {
    const { data, error } = await supabase
        .from('restaurant_submissions')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        logger.error('[Admin] Error fetching all submissions:', error);
        return [];
    }

    return data || [];
};

export const approveRestaurantSubmission = async (
    submissionId: string,
    adminUserId: string
): Promise<string | null> => {
    try {
        requireOnline('approve restaurant submission');
        
        // Step 1: Get the submission details
        const { data: submission, error: fetchError } = await supabase
            .from('restaurant_submissions')
            .select(`
                *,
                restaurant_owners!inner (
                    id,
                    user_id
                )
            `)
            .eq('id', submissionId)
            .single();

        if (fetchError || !submission) {
            logger.error('[Admin] Error fetching submission:', fetchError);
            return null;
        }

        // Get the actual user_id from restaurant_owners (not the owner record id)
        const userId = (submission as any).restaurant_owners?.user_id;
        
        // Step 2: Create the dining spot with the correct owner_id (user_id)
        const { data: diningSpot, error: createError } = await supabase
            .from('dining_spots')
            .insert({
                name: submission.name,
                description: submission.description,
                address: submission.address,
                latitude: submission.latitude,
                longitude: submission.longitude,
                price_range: submission.price_range,
                food_category: submission.food_category,
                image_url: submission.image_url,
                logo_image: submission.logo_image,
                phone: submission.phone,
                website: submission.website,
                foodpanda_url: submission.foodpanda_url,
                hours: submission.hours,
                owner_id: userId, // Use user_id, not restaurant_owner.id
                is_visible: true,
            })
            .select('id')
            .single();

        if (createError || !diningSpot) {
            logger.error('[Admin] Error creating dining spot:', createError);
            return null;
        }

        // Step 3: Update the submission status
        const { error: updateError } = await supabase
            .from('restaurant_submissions')
            .update({
                submission_status: 'approved',
                dining_spot_id: diningSpot.id,
                reviewed_at: new Date().toISOString(),
                reviewed_by: adminUserId,
                updated_at: new Date().toISOString(),
            })
            .eq('id', submissionId);

        if (updateError) {
            logger.error('[Admin] Error updating submission status:', updateError);
            // Rollback: delete the created dining spot
            await supabase.from('dining_spots').delete().eq('id', diningSpot.id);
            return null;
        }

        // Step 4: Log the audit action (ignore errors)
        try {
            await supabase.from('admin_audit_logs').insert({
                admin_user_id: adminUserId,
                action_type: 'approve_submission',
                target_type: 'restaurant_submission',
                target_id: submissionId,
                new_values: { dining_spot_id: diningSpot.id },
                notes: `Approved submission and created dining spot: ${submission.name}`,
            });
        } catch {
            // Ignore audit log errors
        }

        return diningSpot.id;
    } catch (error) {
        logger.error('[Admin] Error in approveRestaurantSubmission:', error);
        return null;
    }
};

export const rejectRestaurantSubmission = async (
    submissionId: string,
    reason: string
): Promise<boolean> => {
    requireOnline('reject restaurant submission');
    
    const { error } = await supabase
        .from('restaurant_submissions')
        .update({
            submission_status: 'rejected',
            rejection_reason: reason,
            reviewed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        })
        .eq('id', submissionId);

    if (error) {
        logger.error('[Admin] Error rejecting submission:', error);
        return false;
    }

    return true;
};

// ============================================================================
// Dining Spots Management (CRUD)
// ============================================================================

export const createDiningSpot = async (spot: {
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
}): Promise<string | null> => {
    requireOnline('create dining spot');
    
    const { data, error } = await supabase
        .from('dining_spots')
        .insert(spot)
        .select('id')
        .single();

    if (error) {
        logger.error('[Admin] Error creating dining spot:', error);
        return null;
    }

    // Clear caches to force fresh data on next load
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return data?.id || null;
};

export const updateDiningSpot = async (
    spotId: string,
    updates: Partial<{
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
    }>
): Promise<boolean> => {
    requireOnline('update dining spot');
    
    const { error } = await supabase
        .from('dining_spots')
        .update({
            ...updates,
            updated_at: new Date().toISOString(),
        })
        .eq('id', spotId);

    if (error) {
        logger.error('[Admin] Error updating dining spot:', error);
        return false;
    }

    // Clear caches to force fresh data on next load
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return true;
};

export const deleteDiningSpot = async (spotId: string): Promise<boolean> => {
    requireOnline('delete dining spot');
    
    const { error } = await supabase
        .from('dining_spots')
        .delete()
        .eq('id', spotId);

    if (error) {
        logger.error('[Admin] Error deleting dining spot:', error);
        return false;
    }

    // Clear caches to force fresh data on next load
    clearDiningSpotsCache();
    clearRecommendationsCache();

    return true;
};

// ============================================================================
// Audit Log
// ============================================================================

export const getAuditLogs = async (limit: number = 50) => {
    const { data, error } = await supabase
        .from('admin_audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

    if (error) {
        logger.error('[Admin] Error fetching audit logs:', error);
        return [];
    }

    return data || [];
};
